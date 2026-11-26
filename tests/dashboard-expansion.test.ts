import assert from 'node:assert/strict'
import {test} from 'node:test'
import modules from '../public/dashboard-modules.json' with {type:'json'}

process.env.SQLITE_PATH=':memory:'
const {openDemo,workspace,mutate}=await import('../server/db.ts')
const {snapshot}=await import('../server/analytics.ts')
const {metricRegistry}=await import('../server/metric-registry.ts')
const {upload,commitUpload}=await import('../server/datasets.ts')
const {savePreferences}=await import('../server/preferences.ts')
const {createTurn}=await import('../server/ai.ts')
const {experiment,recordScenarioOutcome}=await import('../server/decisions.ts')

test('dashboard registry, scoped replay, and attached Copilot evidence reconcile',async()=>{
  const session=await openDemo()
  const state=await workspace(session)
  for(const [, ,metrics] of Object.values(modules.pages))for(const metric of metrics as string[])assert.ok(metricRegistry[metric],metric)
  for(const [, ,metrics] of Object.values(modules.charts))for(const metric of metrics as string[])assert.ok(metricRegistry[metric],metric)
  const data=await snapshot(session,state,'historical')
  assert.equal(data.values.repeat_admissions,1200)
  assert.equal(data.values.attendance_dropoff,875)
  assert.equal(data.values.visitor_gap,150)
  assert.ok(data.values.posted_credits!==null&&data.values.posted_credits>=500)
  assert.equal(data.values.burn_rate,274000/96)
  assert.equal(data.values.duplicate_rate,26/(7+483+3685+11650+2840+5911+3390+2))
  assert.equal(data.values.projected_spend,null)
  assert.equal(data.values.marginal_cpa,null)
  assert.equal(data.hasTracks,false)
  assert.equal(data.charts.track_visitors,undefined)
  assert.ok(data.charts.attendee_funnel.formats.includes('sankey'))
  assert.equal(data.charts.finance_bridge.rows.at(-1)?.values[0],-500)
  assert.deepEqual(data.series.filter(point=>['2025-04-11','2025-04-12','2025-04-13'].includes(point.day)).map(point=>point.visitors),[0,1430,2050])
  const filtered=await snapshot(session,state,'historical',{asOf:'2025-04-11',campaign:'C02'})
  assert.equal(filtered.values.repeat_admissions,0)
  assert.ok(filtered.series.every(point=>point.day<='2025-04-11'))
  assert.equal(filtered.values.attendance_dropoff,null)
  assert.equal(filtered.values.visitor_gap,null)
  assert.ok(filtered.values.spend_share!>0&&filtered.values.spend_share!<1)
  assert.equal(filtered.charts.marketing_registrations.rows.length,1)
  const chart=data.charts.attendance_first_repeat
  const result=await createTurn(session,state,data,'analyze','funnel',chart).tool('get_dashboard_chart',{})
  assert.equal(result.id?.length,14)
  assert.equal(result.datasetId,'historical')
  const displayed=(result.rows as {value2:number}[]).map(row=>row.value2)
  assert.deepEqual(displayed,chart.rows.map(row=>row.values[1]))
  assert.equal(displayed.reduce((sum,value)=>sum+value,0),data.values.repeat_admissions)
})

test('event tracks require an explicit compatible mapping and preserve zero and missing observations',async()=>{
  const session=await openDemo()
  const bytes=Buffer.from('record_id,day,track,registrations,visitors,spend,clicks\n1,2025-04-12,Main,20,15,30,10\n2,2025-04-12,Studio,10,0,-5,2\n3,2025-04-13,Main,5,,5,0\n4,2025-04-13,Studio,0,0,0,0')
  const {hash,suggestions}=await upload(session,'track-report.csv',bytes)
  assert.equal(suggestions[0].fields.track,undefined)
  const {dataset}=await commitUpload(session,hash,{table:'Table',grain:'daily_aggregate',timezone:'Asia/Kolkata',currency:'INR',
    key:'record_id',fields:{date:'day',track:'track',registrations:'registrations',visitors:'visitors',spend:'spend',clicks:'clicks'}},true)
  const state=await workspace(session)
  const data=await snapshot(session,state,dataset.id)
  assert.equal(data.hasTracks,true)
  assert.equal(data.values.track_registrations,35)
  assert.equal(data.values.track_visitors,null)
  assert.equal(data.values.verified_visitors,null)
  assert.deepEqual(data.charts.track_visitors.rows.map(row=>row.values[0]),[null,0])
  assert.deepEqual(data.series.map(point=>point.metrics?.reported_registrations),[30,5])
  assert.deepEqual(data.series.map(point=>point.metrics?.reported_visitors),[15,null])
  assert.deepEqual(data.series.map(point=>point.metrics?.cpa),[25/15,null])
  const daily=await snapshot(session,state,dataset.id,{asOf:'2025-04-12'})
  assert.equal(daily.values.track_visitors,15)
  assert.equal(daily.values.cpc,25/12)
  assert.equal(daily.values.posted_credits,null)
  const track=await snapshot(session,state,dataset.id,{asOf:'2025-04-12',track:'Studio'})
  assert.equal(track.values.track_visitors,0)
  assert.equal(track.values.cpc,-2.5)
  assert.equal(track.charts.track_visitors.rows.length,1)
  await savePreferences(session,{revision:0,comparisonAction:'save',name:'Track benchmark',
    left:dataset.id,right:'historical',scope:{asOf:'2025-04-12'}})
  const saved=(await workspace(session)).preferences.growth_lead.comparisons[0]
  assert.equal(saved.scope.asOf,'2025-04-12')
  assert.equal(saved.left,dataset.id)
  const other=await openDemo()
  await assert.rejects(savePreferences(other,{revision:0,comparisonAction:'save',name:'Invalid',left:dataset.id,right:'historical'}),/available dataset/)
})

test('experiment uncertainty requires independent mature randomized arms, and task analytics stay in the plan',async()=>{
  const control={eligible:100,converted:30},treatment={eligible:100,converted:45}
  assert.equal(experiment('B2',{control,treatment,assignment:'randomized',mature:true}).interval,null)
  const result=experiment('B2',{control,treatment,assignment:'randomized',mature:true,independent:true})
  assert.ok(result.interval!.low>0&&result.interval!.low<result.lift!&&result.interval!.high>result.lift!)
  const session=await openDemo()
  await mutate(session,state=>{
    state.plan.tasks.push({id:'one',status:'todo',due:'2020-01-01',owner:'growth_lead',campaign:'B2'},
      {id:'two',status:'doing',due:'2020-01-02',owner:'operations_lead',campaign:'B2',dependency:'one'},
      {id:'three',status:'done',due:'2020-01-03',owner:'operations_lead',campaign:'B3'})
    state.plan.experiments.B2={control,treatment,assignment:'randomized',mature:true,independent:true,outcome:'verified_visitors',controlCost:1000,treatmentCost:1750}
    state.active='plan'
    state.plan.scenarios.push({id:'evaluation',eventClose:'2025-04-13',issuedAt:'2025-03-14T01:00:00Z',result:{constrained:950}})
  })
  await assert.rejects(recordScenarioOutcome(session,{id:'evaluation',actual:900,revision:0}),/Confirm the finalized/)
  await recordScenarioOutcome(session,{id:'evaluation',actual:900,revision:0,comparable:true})
  const state=await workspace(session)
  const scoped=await snapshot(session,state,'plan',{campaign:'B2'})
  assert.equal(scoped.values.overdue_rate,1)
  assert.equal(scoped.values.blocked_tasks,1)
  assert.equal(scoped.values.completion_rate,0)
  assert.equal(scoped.values.experiment_ci_low,result.interval!.low)
  assert.equal(scoped.values.experiment_lift,result.lift)
  assert.ok(Math.abs(scoped.values.marginal_cpa!-50)<1e-9)
  assert.equal(scoped.charts.execution_owners.rows.length,2)
  assert.equal((await snapshot(session,state,'plan',{},false)).values.forecast_error,50)
  const historic=await snapshot(session,state,'historical',{},false)
  assert.equal(historic.values.active_tasks,null)
  assert.equal(historic.values.experiment_ci_low,null)
})

