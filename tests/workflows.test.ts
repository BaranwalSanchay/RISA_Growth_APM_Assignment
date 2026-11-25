
import {test} from 'node:test'
import {strict as assert} from 'node:assert'
process.env.SQLITE_PATH=':memory:'
const {openDemo,workspace,seedWorkspace,newSession}=await import('../server/db.ts')
const {draft,settle,updatePlan}=await import('../server/execution.ts')
const {activateDataset}=await import('../server/datasets.ts')
const {forecast,forecastBaseline,experiment,optimize,transferProjection}=await import('../server/decisions.ts')
const {snapshot,diagnosis}=await import('../server/analytics.ts')
const task={title:'Pilot campus hosts',owner:'operations_lead',due:'2027-01-01',kpi:'25 confirmed people per club'}
const transfer={from:'B5',to:'B3',amount:15000}
test('E16–E18/V21 exact draft, cancellation, atomic transfer/task, stale and double approval',async()=>{
  const actor=await openDemo()
  await activateDataset(actor,'plan')
  const cancelled=await draft(actor,{task,transfer})
  assert.equal((await workspace(actor)).plan.tasks.length,0)
  await settle(actor,cancelled.id,cancelled.hash,false)
  assert.equal((await workspace(actor)).plan.tasks.length,0)
  const stale=await draft(actor,{transfer})
  await updatePlan(actor,'task',{...task,title:'Concurrent edit'})
  await assert.rejects(settle(actor,stale.id,stale.hash,true),/changed/)
  const pending=await draft(actor,{task,transfer})
  await assert.rejects(settle(actor,pending.id,'bad',true),/payload/)
  await Promise.all([settle(actor,pending.id,pending.hash,true),settle(actor,pending.id,pending.hash,true)])
  const {plan,audit}=await workspace(actor)
  assert.equal(plan.tasks.length,2)
  assert.equal(plan.campaigns.find(row=>row.id==='B5')?.budget,50000)
  assert.equal(plan.campaigns.find(row=>row.id==='B3')?.budget,125000)
  assert.equal(plan.ledger.length,0)
  assert.equal(audit.filter(row=>row.action==='proposal.confirm').length,1)
  await assert.rejects(draft(actor,{transfer:{...transfer,amount:100000}}),/violates/)
})
test('E25 task changes, archive and goal persist independently of observations',async()=>{
  const actor=await openDemo()
  await assert.rejects(updatePlan(actor,'task',task),/Growth plan/)
  await activateDataset(actor,'plan')
  const added=await updatePlan(actor,'task',task)
  await updatePlan(actor,'task',{...added.record,status:'done'})
  await updatePlan(actor,'goal',{registrations:4500,visitors:3500,capacity:4000,cap:300000,effective:'2026-11-25'})
  const data=await snapshot(actor,await workspace(actor),'plan')
  assert.equal(data.values.reported_visitors,null)
  assert.equal(data.values.visitor_goal,3500)
  await updatePlan(actor,'task',{id:added.record.id,archive:true})
  assert.equal((await workspace(actor)).plan.tasks[0].archived,true)
})
test('V25 campaign manager cannot confirm finance changes or edit a different workspace',async()=>{
  const actor=await openDemo()
  await activateDataset(actor,'plan')
  const manager=await newSession(actor.workspace,'campaign_manager')
  const other=await openDemo()
  const proposal=await draft(manager,{transfer})
  await assert.rejects(settle(manager,proposal.id,proposal.hash,true),/role/)
  await assert.rejects(settle(other,proposal.id,proposal.hash,true),/not found/)
})
test('E09–E10/V18/V19 reallocation and commitments',()=>{
  const state=seedWorkspace()
  for(const amount of [15000,10000]){
    const expected=amount*(385/31000-340/93000)
    assert.ok(Math.abs(transferProjection({from:'C02',to:'C04',amount},state).raw-expected)<1e-9)
  }
  assert.equal(optimize({budget:100,capacity:10,channels:[{id:'a',commitments:101,max:150,efficiency:.1}]}).feasible,false)
})
test('E20/V20 experiment maturity, exact thresholds and guardrail precedence',()=>{
  const input={control:{eligible:100,converted:60},treatment:{eligible:100,converted:75}}
  const result=experiment('B2',input)
  assert.ok(Math.abs((result.lift??0)-.15)<1e-9)
  assert.ok(Math.abs((result.relative??0)-.25)<1e-9)
  assert.equal(result.gate,'insufficient evidence')
  assert.equal(experiment('B2',{...input,treatment:{eligible:100,converted:70},mature:true,assignment:'randomized'}).gate,'scale')
  assert.equal(experiment('B2',{...input,hardStop:true}).gate,'stop')
  assert.equal(experiment('B4',{eligible:30,acceptance:.9,consent:.59,supervision:true}).gate,'stop')
})
test('E21/V16/V17/V22/V34 forecast methods and capacity',()=>{
  const state=seedWorkspace(),baseline=forecastBaseline(state,'historical',{})
  assert.equal(forecast({method:'historical',registrations:3500},baseline,state).raw,2406.25)
  for(const capacity of [4000,3500]){
    const result=forecast({method:'funnel',registrations:4500,showRate:.90,capacity},baseline,state)
    assert.deepEqual([result.raw,result.constrained,result.overflow],[4050,capacity,4050-capacity])
  }
  assert.throws(()=>forecast({method:'top_down',showRate:.7},baseline,state),/audience/)
  assert.throws(()=>forecast({method:'historical',registrations:3500},forecastBaseline(state,'historical',{asOf:'2025-04-12'}),state),/completed/)
  assert.equal(forecast({method:'top_down',showRate:.7,audience:10000,coverage:.5,conversion:.2},baseline,state).raw,700)
  assert.equal(forecast({method:'bottom_up',registrations:1000,showRate:.5,cohorts:[400,100],overlap:50,recovery:100},baseline,state).raw,550)
  const run={method:'run_rate',cumulative:1000,observed:100,elapsed:5,remaining:10,showRate:.75,windowStart:'2025-03-01',windowEnd:'2025-03-05',eventClose:'2025-03-15'}
  assert.equal(forecast(run,baseline,state).raw,900)
  assert.throws(()=>forecast({...run,remaining:11},baseline,state),/event close/)
})
test('V15 ranked observed losses include 875 and 825',async()=>{
  const actor=await openDemo()
  const report=diagnosis(await snapshot(actor,await workspace(actor),'historical',{},false))
  assert.deepEqual(report.losses.map(row=>row.loss),[875,825])
})
