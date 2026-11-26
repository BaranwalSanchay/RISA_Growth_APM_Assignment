import assert from 'node:assert/strict'
import {spawn,spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import {chromium} from 'playwright'

const pack='Attendee_Workbook_Test_Pack'
const output='test-results/attendee-pack'
const live=process.argv.includes('--live')
const phase=process.argv.find(arg=>arg.startsWith('--phase='))?.split('=')[1]
const selectedDataset=Number(process.argv.find(arg=>arg.startsWith('--dataset='))?.split('=')[1]??0)
const selectedQuestion=Number(process.argv.find(arg=>arg.startsWith('--question='))?.split('=')[1]??0)
const pause=Number(process.argv.find(arg=>arg.startsWith('--pause='))?.split('=')[1]??0)
const noBrowser=live||process.argv.includes('--no-browser')
const files=readdirSync(pack+'/datasets').filter(file=>file.endsWith('.xlsx')).sort()
const prompts=readFileSync(pack+'/evaluation/questions.md','utf8')
const common=[...prompts.matchAll(/^\d+\. (.+)$/gm)].map(match=>match[1].split(' Correct behavior:')[0].replace(/; test cancellation and confirmed persistence.*$/i,'.'))
const specific=[...prompts.matchAll(/^- \d+ [^:]+: (.+)$/gm)].map(match=>match[1])
const modes=['auto','analyze','optimize','analyze','forecast','analyze','diagnose','what_if','experiment','execute']
const themes=JSON.parse(readFileSync('design/themes/theme-tokens.json','utf8')).themes
const roles=Object.keys(JSON.parse(readFileSync('data/profile-defaults.json','utf8')).roles)
const summary={provider:live?'live':'scripted transport',datasets:[],failures:[]}
const env={...process.env,SQLITE_PATH:':memory:',DATABASE_URL:'',PORT:'0',BIND_HOST:'127.0.0.1',APP_ORIGIN:'',DEMO_ACCESS_KEY:'',DEMO_DISABLED:'0',WORKSPACE_ACCOUNTS:''}
const childArgs=live?['--env-file-if-exists=.env.local','--import','./tests/attendee-provider-live-guard.mjs']:
  ['--import','./tests/attendee-provider-fixture.mjs']
if(!live)Object.assign(env,{AI_PROVIDER:'openai',OPENAI_API_KEY:'local-test',AI_MODEL:'attendee-fixture'})
const server=spawn(process.execPath,[...childArgs,'server/index.ts'],{env,windowsHide:true})
server.stderr.on('data',data=>process.stderr.write(data))
mkdirSync(output,{recursive:true})
let base,browser
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const fmt=value=>new Intl.NumberFormat('en-IN',{maximumFractionDigits:2}).format(value)

async function client(){
  let cookie=''
  return async (path,data,options={})=>{
    const response=await fetch(base+'/api/'+path,{method:data===undefined?'GET':'POST',
      headers:{Cookie:cookie,...(data===undefined?{}:{'Content-Type':'application/json'}),...options.headers},
      body:options.raw??(data===undefined?undefined:JSON.stringify(data))})
    const set=response.headers.get('set-cookie')
    if(set)cookie=set.split(';')[0]
    if(options.status){assert.equal(response.status,options.status);return}
    if(options.bytes){assert.equal(response.status,200);return Buffer.from(await response.arrayBuffer())}
    const result=await response.json()
    if(!response.ok)throw new Error(path+' '+response.status+': '+result.error)
    return result
  }
}
const snapshotFields={external_people:'identified_external',registered_people:'registered_external',confirmed_people:'confirmed_external',
  verified_visitors:'verified_external',registered_visitors:'registered_visitors',walk_ins:'walkins',eligible_admission_events:'verified_external_admission_events',
  net_spend_inr:'net_spend',reported_reach:'reported_reach',strict_showup_rate:'strict_show_rate',cpa:'cpa'}
const goalFields={people_goal:'identified_external_people_goal',registration_goal:'registration_goal',visitor_goal:'unique_external_visitors_goal',budget_inr:'marketing_budget_inr'}
const orderedRatios={people_attainment:['identified_external','identified_external_people_goal'],registration_attainment:['registered_external','registration_goal'],
  visitor_attainment:['verified_external','unique_external_visitors_goal'],budget_utilization:['net_spend','marketing_budget_inr']}
function near(actual,expected,description,tolerance=0){
  if(expected===null||tolerance===0)assert.equal(actual,expected,description)
  else assert.ok(typeof actual==='number'&&Math.abs(actual-expected)<=tolerance,description+' actual='+actual+' expected='+expected)
}
function compareChannels(rows,expected,ai=false){
  assert.equal(rows.length,8)
  for(const channel of expected.channels){
    const row=rows.find(item=>item.id===channel.campaign_id)
    assert.equal(row.name,channel.campaign)
    for(const [field,key,tolerance] of [['identified','identified',0],['registrations','registrations',0],['visitors','verified_visitors',0],
      ['spend','spend',0],['cpa','cpa',.000051],['showRate','show_rate',.00000051]])near(row[field],channel[key],row.id+' '+field,tolerance)
    near(row.registrationConversion,channel.registrations/channel.identified,row.id+' registration conversion',1e-12)
  }
  assert.equal(rows.find(row=>row.id==='unattributed').visitors,expected.walkins)
  if(!ai)assert.equal(rows.find(row=>row.id==='unattributed').cpa,null)
}
function verifySnapshot(actual,expected,id){
  assert.equal(actual.datasetId,id)
  assert.equal(actual.scope.asOf,expected.date)
  assert.equal(actual.kind,'historical')
  assert.equal(actual.attendee,true)
  for(const [field,key] of Object.entries(snapshotFields))near(actual.values[field],expected[key],expected.date+' '+field,field==='cpa'?.000051:field==='strict_showup_rate'?.00000051:0)
  for(const [field,key] of Object.entries(goalFields))assert.equal(actual.values[field],expected.target[key])
  for(const [field,[key,goal]] of Object.entries(orderedRatios))near(actual.values[field],expected[key]/expected.target[goal],field,1e-12)
  assert.equal(actual.values.budget_remaining,expected.target.marketing_budget_inr-expected.net_spend)
  assert.equal(actual.targetVersion.label,expected.target.target_version)
  assert.deepEqual(actual.funnel.map(row=>row.value),[expected.identified_external,expected.registered_external,expected.registered_visitors])
  assert.equal(actual.statuses.confirmed,expected.confirmed_external)
  assert.equal(actual.cohorts.reduce((sum,row)=>sum+row.registered,0),expected.registered_external)
  assert.equal(actual.cohorts.reduce((sum,row)=>sum+row.attended,0),expected.registered_visitors)
  const {metrics:pointMetrics,...point}=actual.series.at(-1)
  assert.equal(pointMetrics.registration_ma7,actual.values.registration_ma7)
  assert.deepEqual(point,{day:expected.date,registrations:expected.registered_external,visitors:expected.verified_external,spend:expected.net_spend,goal:expected.target.unique_external_visitors_goal})
  const v=actual.values
  assert.equal(v.repeat_admissions,expected.verified_external_admission_events-expected.verified_external)
  assert.equal(v.attendance_dropoff,expected.strict_show_rate===null?null:expected.registered_external-expected.registered_visitors)
  assert.equal(v.visitor_target_variance,expected.verified_external-expected.target.unique_external_visitors_goal)
  assert.equal(v.cpm,1000*(v.net_spend_inr/v.impressions))
  near(v.engagement_events,v.engaged_people===0?0:v.interaction_intensity*v.engaged_people,'Engagement count reconciles with intensity',1e-9)
  assert.equal(v.admission_exceptions,v.external_attempts-v.eligible_admission_events)
  assert.equal(v.verification_rate,v.external_attempts?v.eligible_admission_events/v.external_attempts:null)
  assert.equal(v.marginal_cpa,null)
  assert.equal(actual.hasTracks,false)
  assert.equal(actual.charts.attendance_first_repeat.rows.reduce((sum,row)=>sum+row.values[1],0),v.repeat_admissions)
  assert.ok(actual.series.every(point=>point.day<=expected.date))
  assert.ok(actual.evidence.every(row=>row.datasetId===id&&row.revision===actual.revision&&row.scope.asOf===expected.date&&row.formula&&row.source))
  compareChannels(actual.byCampaign,expected)
}

async function upload(api,bytes,name){
  const preview=await api('upload',{},{
    raw:bytes,headers:{'X-File-Name':name,'Content-Type':'application/octet-stream'}
  })
  const {dataset,report}=await api('upload/commit',{hash:preview.hash,confirm:true,mapping:{grain:'attendee'}})
  return {preview,dataset,report}
}
const pickEvidence=(turn,key,date)=>turn.evidence.find(row=>row.key===key&&(!date||row.scope.asOf===date))
const metricValue=(turn,key,date)=>pickEvidence(turn,key,date)??turn.evidence.find(row=>row.label==='IST cutoff comparison')?.rows
  .filter(row=>row.date===date&&Object.hasOwn(row,key)).map(row=>({value:row[key]}))[0]
  ??(!date?turn.evidence.find(row=>row.label==='Attendee funnel')?.rows.find(row=>row.key===key):undefined)
function checkGrounding(turn,oracle,test){
  const final=oracle.snapshots.at(-1)
  const at=date=>oracle.snapshots.find(row=>row.date==='2025-'+date)
  const metric=(field,expected,date=null,tolerance=0)=>{
    const evidence=metricValue(turn,field,date)
    assert.ok(evidence,'Missing evidence for '+field+' '+(date??''))
    near(evidence.value,expected,field,tolerance)
  }
  const table=label=>{
    const evidence=turn.evidence.find(row=>row.label===label)
    assert.ok(evidence,'Missing '+label+' evidence')
    return evidence.rows
  }
  if(test===1)for(const key of ['external_people','registered_people','confirmed_people','verified_visitors','registered_visitors','walk_ins'])metric(key,final[snapshotFields[key]])
  if(test===2){
    metric('identified_conversion',final.registered_external/final.identified_external,null,1e-12)
    metric('strict_showup_rate',final.strict_show_rate,null,.00000051)
    metric('gross_visitor_yield',final.verified_external/final.registered_external,null,1e-12)
    if(live){assert.match(turn.text,/walk.?ins|all (?:verified )?visitors/i);assert.match(turn.text,/registered visitors|registered attendees/i)}
  }
  if(test===3)compareChannels(table('Campaign performance'),final,true)
  if(test===4)for(const date of ['03-14','03-15']){
    for(const [key,source] of Object.entries(goalFields))metric(key,at(date).target[source],'2025-'+date)
    for(const [key,[value,goal]] of Object.entries(orderedRatios).slice(0,3))metric(key,at(date)[value]/at(date).target[goal],'2025-'+date,1e-12)
  }
  if(test===5){
    metric('verified_visitors',0,'2025-04-11')
    metric('strict_showup_rate',null,'2025-04-11')
    assert.ok(turn.evidence.every(row=>!row.scope.asOf||row.scope.asOf<='2025-04-11'))
  }
  if(test===6)for(const date of ['04-12','04-13','04-20'])
    for(const key of ['verified_visitors','eligible_admission_events','net_spend_inr'])metric(key,at(date)[snapshotFields[key]],'2025-'+date)
  if(test===7){
    const expected=[final.identified_external-final.registered_external,final.registered_external-final.registered_visitors]
    const [largest]=table('Nested stage losses')
    assert.equal(largest.loss,Math.max(...expected))
    assert.equal(largest.to,expected[0]>=expected[1]?'Registered in cohort':'Registered and attended')
  }
  if(test===8){
    const [row]=table('Registered show-up lift')
    near(row.additionalVisitors,Math.min(final.registered_external-final.registered_visitors,final.registered_external*.05),'incremental show-up',1e-9)
  }
  if(test===9){assert.match(turn.text,/capacity/i);assert.match(turn.text,/track/i);assert.equal(turn.proposal,undefined)}
  if(test===10){assert.match(turn.text,/plan/i);assert.equal(turn.proposal,undefined)}
}

async function runChat(bytes,oracle,index){
  const api=await client()
  await api('bootstrap')
  const {dataset}=await upload(api,bytes,'sample.xlsx')
  const record={dataset:index,turns:[]}
  summary.datasets.push(record)
  const scenarioMode=['optimize','optimize','diagnose','optimize','analyze','analyze'][index-1]
  const cases=[...common.map((question,i)=>[question,modes[i]]),[specific[index-1],scenarioMode]]
  for(const [i,[message,mode]] of cases.entries()){
    if(selectedQuestion&&i+1!==selectedQuestion)continue
    const item={question:i+1,requestedMode:mode}
    record.turns.push(item)
    try{
      const turn=await api('chat',{message,mode,method:'funnel',thread:'default',dataset:dataset.id,scope:i===4?{asOf:'2025-04-11'}:{}})
      item.mode=turn.mode;item.model=turn.model;item.provider=turn.provider;item.text=turn.text
      item.evidence=turn.evidence
      assert.equal(turn.datasetId,dataset.id)
      if(mode!=='auto')assert.equal(turn.mode,mode)
      assert.ok(turn.evidence.every(row=>row.datasetId===dataset.id&&row.source))
      if(i<10)checkGrounding(turn,oracle,i+1)
      else {
        const final=oracle.snapshots.at(-1)
        if(index<=4)compareChannels(turn.evidence.find(row=>row.label==='Campaign performance')?.rows??[],final,true)
        if(index===2){
          const paid=turn.evidence.find(row=>row.label==='Campaign performance').rows.find(row=>row.id==='C02')
          near(paid.spendShare,final.channels[1].spend/final.net_spend,'Paid Social spend share',1e-12)
          near(paid.identifiedShare,final.channels[1].identified/final.identified_external,'Paid Social lead share',1e-12)
        }
        if(index===5){
          const [before,after]=turn.evidence.find(row=>row.label==='Registration pace')?.rows??[]
          const march=oracle.snapshots[0].registered_external
          assert.equal(before.registrations,march)
          assert.equal(after.registrations+before.registrations,final.registered_external)
          near(before.perDay,march/59,'early pace',1e-12)
          near(after.perDay,(final.registered_external-march)/37,'late pace',1e-12)
        }
        if(index===6)for(const key of ['walk_ins','verified_visitors','eligible_admission_events','net_spend_inr']){
          assert.equal(metricValue(turn,key,'2025-04-13')?.value,oracle.snapshots.at(-2)[snapshotFields[key]])
          assert.equal(metricValue(turn,key,'2025-04-20')?.value,final[snapshotFields[key]])
        }
        if(index===6)near(metricValue(turn,'walk_in_share','2025-04-20')?.value,final.walkins/final.verified_external,'walk-in share',1e-12)
      }
      item.status='pass'
    }catch(error){item.status='fail';item.error=error.message;summary.failures.push('Chat workbook '+index+' question '+(i+1)+': '+error.message)}
  }
  console.log('Workbook',index,record.turns.filter(item=>item.status==='pass').length,'/',record.turns.length,'chat checks passed')
}

async function runDashboard(inputs){
  const api=await client()
  await api('bootstrap')
  const ids=[]
  const answers=[]
  const original=(await api('snapshot')).values
  for(const [index,{bytes,oracle}] of inputs.entries()){
    const {preview,dataset,report}=await upload(api,bytes,'source-'+(index+1)+'.xlsx')
    ids.push(dataset.id)
    assert.deepEqual(Object.fromEntries(preview.profile.map(row=>[row.name,row.rowCount])),oracle.row_counts)
    assert.deepEqual(preview.attendee.issues,[])
    assert.equal(preview.attendee.keys.length,8)
    assert.equal(preview.attendee.relationships.length,12)
    assert.ok(preview.attendee.relationships.every(rel=>rel.unmatched===0))
    assert.deepEqual(report.quarantined,[])
    assert.equal(report.copies,Object.entries(oracle.deduplicated_counts).reduce((sum,[name,count])=>sum+oracle.row_counts[name]-count,0))
    const confirmed=await api('upload/commit',{hash:preview.hash,confirm:true,mapping:{grain:'attendee'}})
    assert.equal(confirmed.dataset.id,dataset.id)
    assert.equal(confirmed.reused,true)
    const profile=await api('profile-data')
    for(const [table,logical] of [['Daily Marketing','campaign_daily'],['Registration History','registration_history'],['Check-ins','checkins']])
      assert.equal(profile.report[logical].distinct,oracle.deduplicated_counts[table])
    for(const expected of oracle.snapshots)verifySnapshot(await api('snapshot?asOf='+expected.date),expected,dataset.id)
    assert.equal(digest(await api('source?dataset='+dataset.id,undefined,{bytes:true})),digest(bytes))
    const final=oracle.snapshots.at(-1),diagnosis=await api('diagnosis')
    const {series}=await api('snapshot')
    for(const expected of oracle.snapshots.filter(row=>row.date>='2025-04-11')){
      assert.equal(series.find(point=>point.day===expected.date)?.visitors,expected.verified_external)
    }
    const losses=[final.identified_external-final.registered_external,final.registered_external-final.registered_visitors]
    assert.equal(diagnosis.losses[0].loss,Math.max(...losses))
    const cheapest=final.channels.filter(row=>row.verified_visitors>=20).sort((a,b)=>a.cpa-b.cpa)
    assert.equal(diagnosis.efficiencies[0].id,cheapest[0].campaign_id)
    const chat=await api('chat',{message:'How many verified visitors attended?',mode:'analyze',dataset:dataset.id})
    assert.equal(chat.evidence[0].value,final.verified_external)
    answers.push(chat.id)
    assert.equal((await api('chat')).messages.length,2)
    await api('chat/thread',{thread:'default',label:'Workbook review '+(index+1)})
    await api('pin',{id:chat.id,pinned:true})
    console.log('Workbook',index+1,'profile, six snapshots, diagnosis, source export and active chat verified')
  }
  for(const [iteration,index] of [5,0,3,1,4,2,0].entries()){
    await api('activate',{id:ids[index]})
    const final=inputs[index].oracle.snapshots.at(-1)
    verifySnapshot(await api('snapshot'),final,ids[index])
    const conversations=await api('chat')
    assert.equal(conversations.messages.length,2)
    assert.ok(conversations.messages.every(row=>row.datasetId===ids[index]))
    assert.deepEqual(conversations.threads,[{id:'default',label:'Workbook review '+(index+1)}])
    assert.deepEqual(conversations.pins.map(row=>row.id),[answers[index]])
    assert.deepEqual((await api('pins')).map(row=>row.id),[answers[index]])
    await api('pin',{id:answers[(index+1)%ids.length],pinned:true},{status:404})
    if(iteration<2)await api('chat',{message:'How many verified visitors attended?',dataset:ids[(index+1)%ids.length]}, {status:409})
  }
  const separate=await client()
  await separate('bootstrap')
  await separate('snapshot?dataset='+ids[0],undefined,{status:404})
  await separate('source?dataset='+ids[0],undefined,{status:404})
  const python=process.env.PYTHON_EXECUTABLE??(existsSync('.venv/Scripts/python.exe')?'.venv/Scripts/python.exe':existsSync('.venv/bin/python')?'.venv/bin/python':'python3')
  const change=1234
  const amended=spawnSync(python,['-B','tests/amend-attendee.py',pack+'/datasets/'+files[0],String(change)],{maxBuffer:25*1024*1024,windowsHide:true})
  assert.equal(amended.status,0,amended.stderr?.toString()??amended.error?.message)
  const version=await upload(api,amended.stdout,'source-1.xlsx')
  const next=await api('snapshot'),before=inputs[0].oracle.snapshots.at(-1)
  assert.equal(version.dataset.version,2)
  assert.equal(version.dataset.parent,ids[0])
  assert.equal(next.values.net_spend_inr,before.net_spend+change)
  assert.equal(next.values.verified_visitors,before.verified_external)
  near(next.values.cpa,(before.net_spend+change)/before.verified_external,'Reimported overall CPA',1e-12)
  assert.equal(next.series.at(-1).spend,before.net_spend+change)
  verifySnapshot(await api('snapshot?dataset='+ids[0]),before,ids[0])
  console.log('One-cell expense revision recomputed CPA and preserved its parent version')
  const pilotKpi=(await api('diagnosis?dataset='+ids[2])).suggestions[0].kpi
  await api('activate',{id:'historical'})
  assert.deepEqual((await api('snapshot')).values,original)
  assert.deepEqual((await api('chat')).messages,[])
  await api('activate',{id:'plan'})
  for(const decision of ['cancel','confirm']){
    const start=(await api('plan')).tasks.length
    const {proposal}=await api('chat',{message:'Prepare the approved task for an attendee pilot. KPI: '+pilotKpi,mode:'execute',dataset:'plan'})
    assert.equal(proposal.state,'pending')
    assert.equal((await api('plan')).tasks.length,start)
    await api('proposal/'+decision,{id:proposal.id,hash:proposal.hash})
    const plan=await api('plan')
    assert.equal(plan.tasks.length,start+(decision==='confirm'?1:0))
    if(decision==='confirm')assert.equal(plan.tasks.at(-1).kpi,pilotKpi)
  }
  console.log('Dataset switching, workspace isolation, original dataset, and task cancellation/confirmation verified')
}

async function runBrowser(inputs){
  const executablePath=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync)
  browser=await chromium.launch({executablePath})
  const page=await browser.newPage({viewport:{width:1440,height:1000}})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto(base)
  const nav=name=>page.getByRole('button',{name,exact:true})
  const json=async path=>(await page.request.get(base+'/api/'+path)).json()
  for(const [index,{bytes,oracle}] of inputs.entries()){
    const final=oracle.snapshots.at(-1)
    await nav('Data Workspace & Quality').click()
    await page.locator('input[type=file]').setInputFiles({name:'test-'+(index+1)+'.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:bytes})
    await nav('Profile file').click()
    await page.getByText('Attendee workbook · 11 sheets · IST · INR',{exact:true}).waitFor()
    await page.getByLabel('Confirm attendee workbook import in IST and INR.').check()
    await nav('Commit and activate').click()
    await page.getByText(/Committed version .* exact copies skipped/).first().waitFor()
    await nav('Funnel & Conversion').click()
    const trend=page.locator('section').filter({has:page.getByRole('heading',{name:'Attendance & registration trend',exact:true})})
    const chart=trend.locator('[data-chart-point]').last()
    await chart.waitFor()
    const admission=page.getByRole('region',{name:'Attendance reconciliation'})
    await admission.getByRole('row',{name:'Unique visitors '+fmt(final.verified_external)}).waitFor()
    await admission.getByRole('row',{name:'Eligible admission events '+fmt(final.verified_external_admission_events)}).waitFor()
    await page.getByRole('region',{name:'Effective target attainment'}).getByRole('row',{name:new RegExp('^Registered external '+fmt(final.registered_external))}).waitFor()
    await chart.focus()
    await trend.locator('.chart-tooltip').filter({hasText:/registered|visitors|goal/i}).waitFor({timeout:3000})
    await trend.getByText('View chart data',{exact:true}).click()
    const finalTrend=await trend.getByRole('region',{name:'Chart data'}).getByRole('row').last().locator('td').allTextContents()
    assert.deepEqual(finalTrend.slice(1),[final.registered_external,final.verified_external,final.target.unique_external_visitors_goal].map(fmt))
    await nav('Campaign Performance').click()
    const campaign=page.getByRole('region',{name:'Campaign performance'}).getByRole('button',{name:final.channels[0].campaign})
    await Promise.all([page.waitForResponse(response=>response.url().includes('/api/snapshot?')&&response.url().includes('campaign=C01')),campaign.click()])
    await page.waitForFunction(()=>document.querySelectorAll('[aria-label="Campaign performance"] tr').length===2)
    await page.getByRole('region',{name:'Campaign performance'}).getByRole('row').nth(1).waitFor()
    assert.equal(await page.getByRole('region',{name:'Campaign performance'}).getByRole('row').count(),2)
    await nav('Reset').click()
    await page.getByLabel('As of',{exact:true}).fill('2025-04-11')
    await nav('Apply').click()
    await nav('Funnel & Conversion').click()
    await page.getByRole('region',{name:'Attendance reconciliation'}).getByRole('row',{name:'Unique visitors 0'}).waitFor()
    await nav('Reset').click()
    await admission.getByRole('row',{name:'Unique visitors '+fmt(final.verified_external)}).waitFor()
    await nav('Forecasting & Scenario Intelligence').click()
    assert.equal(await page.getByLabel('Capacity assumption',{exact:true}).inputValue(),'')
    await nav('Budget & Financial Intelligence').click()
    const byCost=final.channels.toSorted((a,b)=>a.cpa-b.cpa)
    const transfer=page.locator('[data-form="optimize"]')
    assert.equal(await transfer.locator('select[name="from"]').inputValue(),byCost.at(-1).campaign_id)
    assert.equal(await transfer.locator('select[name="to"]').inputValue(),byCost[0].campaign_id)
    if(index===0){
      const routes=['Marketing & Acquisition','Audience & Engagement','Attendance & Event Operations','AI Insights']
      for(const name of routes){
        await nav(name).click()
        await page.getByRole('heading',{name,exact:true}).waitFor()
        assert.ok(await page.locator('.analytical-kpis .kpi').count()>=6)
        assert.ok(await page.locator('[data-dashboard-chart]').count()>=4)
      }
      assert.equal(await nav('Event Track Analytics').count(),0)
      await nav('Attendance & Event Operations').click()
      const chart=page.locator('[data-dashboard-chart="attendance_first_repeat"]')
      await chart.getByLabel('View').selectOption('table')
      await chart.getByRole('checkbox',{name:'First admissions'}).uncheck()
      assert.equal(await chart.getByRole('columnheader',{name:'First admissions'}).count(),0)
      await chart.getByRole('button',{name:'Save chart view'}).click()
      await page.getByText('Chart view saved for this dataset and profile.',{exact:true}).waitFor()
      await chart.getByRole('button',{name:'Expand'}).click()
      const dialog=page.getByRole('dialog',{name:'First and repeat admissions by hour (IST)'})
      await dialog.getByRole('columnheader',{name:'Repeat admissions'}).waitFor()
      await dialog.getByRole('button',{name:'Close',exact:true}).click()
      const [exported]=await Promise.all([page.waitForEvent('download'),chart.getByRole('button',{name:'CSV'}).click()])
      assert.equal(exported.suggestedFilename(),'attendance_first_repeat.csv')
      const csv=readFileSync(await exported.path(),'utf8')
      assert.match(csv,/"IST hour","Repeat admissions"/)
      assert.doesNotMatch(csv,/"First admissions"/)
      const rendered=await json('snapshot')
      await chart.getByRole('button',{name:'Ask AI'}).click()
      const view=page.getByRole('dialog',{name:'Growth Copilot'})
      await view.getByText('Attached chart', {exact:false}).waitFor()
      const reply=page.waitForResponse(response=>response.url().endsWith('/api/chat')&&response.request().method()==='POST')
      await view.getByRole('button',{name:'Send',exact:true}).click()
      const response=await reply
      assert.equal(response.status(),200)
      const answer=await response.json()
      assert.deepEqual(answer.evidence[0].rows.map(row=>row.value2),rendered.charts.attendance_first_repeat.rows.map(row=>row.values[1]))
      await view.getByRole('button',{name:'Close',exact:true}).click()
      await chart.getByRole('button',{name:'Pin widget'}).click()
      await chart.getByText('Pinned',{exact:true}).waitFor()
      await page.reload()
      assert.ok((await json('preferences')).widgets.some(row=>row.key==='chart_attendance_first_repeat'))
      await nav('Executive Overview').click()
      const pinned=page.locator('[data-dashboard-chart="attendance_first_repeat"]')
      await pinned.getByRole('columnheader',{name:'Repeat admissions'}).waitFor()
      assert.equal(await pinned.getByRole('columnheader',{name:'First admissions'}).count(),0)
    }
    await nav('Funnel & Conversion').click()
    const reference=(await json('snapshot')).values
    for(const role of roles){
      if(await page.getByLabel('Demo profile').inputValue()!==role)await Promise.all([
        page.waitForResponse(response=>response.url().includes('/api/snapshot?')),page.getByLabel('Demo profile').selectOption(role)])
      await page.getByRole('heading',{name:'Funnel & Conversion'}).waitFor()
      await admission.getByRole('row',{name:'Unique visitors '+fmt(final.verified_external)}).waitFor()
      assert.equal((await json('bootstrap')).actor,role)
      assert.deepEqual((await json('snapshot')).values,reference)
    }
    await Promise.all([page.waitForResponse(response=>response.url().includes('/api/snapshot?')),page.getByLabel('Demo profile').selectOption('growth_lead')])
    await admission.waitFor()
    for(const theme of themes){
      await page.locator('#theme-trigger').click()
      const choice=nav('Use '+theme.name)
      if(await choice.getAttribute('aria-pressed')==='true')await page.keyboard.press('Escape')
      else await choice.click()
      await page.locator('#theme-picker').waitFor({state:'hidden'})
      await page.waitForFunction(id=>document.documentElement.dataset.theme===id,theme.id)
      assert.equal((await json('preferences')).themeId,theme.id)
      assert.deepEqual((await json('snapshot')).values,reference)
    }
    await page.screenshot({path:output+'/dashboard-'+(index+1)+'.png',animations:'disabled'})
    console.log('Browser workbook',index+1,'upload, charts, drill-down, dates,',roles.length,'profiles and',themes.length,'themes verified')
  }
  const tracks=await page.request.post(base+'/api/upload',{
    data:Buffer.from('row_id,day,track,registrations,visitors\n1,2025-04-12,Main,30,16\n2,2025-04-12,Studio,10,0'),
    headers:{'X-File-Name':'mapped-tracks.csv','Content-Type':'application/octet-stream'}
  })
  assert.equal(tracks.status(),200)
  const {hash}=await tracks.json()
  const committed=await page.request.post(base+'/api/upload/commit',{data:{hash,confirm:true,mapping:{table:'Table',grain:'daily_aggregate',
    timezone:'Asia/Kolkata',key:'row_id',fields:{date:'day',track:'track',registrations:'registrations',visitors:'visitors'}}}})
  assert.equal(committed.status(),200)
  const {dataset}=await committed.json()
  await page.reload()
  await nav('Event Track Analytics').click()
  const trackVisitors=page.locator('[data-dashboard-chart="track_visitors"]')
  await trackVisitors.getByRole('button',{name:/Studio.*0/}).click()
  await page.waitForFunction(()=>document.querySelector('[name="track"]')?.value==='Studio')
  assert.equal((await json('snapshot?track=Studio')).values.track_visitors,0)
  await nav('Data Workspace & Quality').click()
  const comparison=page.locator('[data-form="compare"]')
  await comparison.getByLabel('Left dataset').selectOption(dataset.id)
  await comparison.getByLabel('Right dataset').selectOption('historical')
  await comparison.getByRole('button',{name:'Compare datasets'}).click()
  await page.getByLabel('Comparison name').fill('Track benchmark')
  await nav('Save comparison').click()
  await page.getByRole('region',{name:'Saved comparisons'}).getByText('Track benchmark').waitFor()
  await page.reload()
  const saved=page.getByRole('region',{name:'Saved comparisons'})
  await saved.getByRole('button',{name:'Open'}).click()
  await page.getByRole('region',{name:'Dataset comparison'}).waitFor()
  await Promise.all([page.waitForResponse(response=>response.url().includes('/api/snapshot?')),page.getByLabel('Demo profile').selectOption('finance_manager')])
  await page.waitForFunction(()=>!document.querySelector('[aria-label="Saved comparisons"]'))
  assert.deepEqual(errors,[])
}

try{
  base=await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(new Error('Server startup timed out')),20000)
    server.once('error',reject)
    server.once('exit',code=>reject(new Error('Server exited with '+code)))
    server.stdout.on('data',data=>{
      const address=String(data).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
      if(address){clearTimeout(timeout);resolve(address)}
    })
  })
  assert.equal(files.length,6)
  assert.equal(common.length,10)
  const inputs=files.map(file=>({bytes:readFileSync(pack+'/datasets/'+file),oracle:JSON.parse(readFileSync(pack+'/evaluation/'+file.replace(/\.xlsx$/,'.json'),'utf8'))}))
  if(!live&&(!phase||phase==='dashboard')){
    try{await runDashboard(inputs);summary.dashboard='pass'}
    catch(error){summary.failures.push('Dashboard: '+error.stack);summary.dashboard='fail'}
  }
  if(!noBrowser&&(!phase||phase==='browser')){
    try{await runBrowser(inputs);summary.browser='pass'}
    catch(error){summary.failures.push('Browser: '+error.stack);summary.browser='fail'}
  }
  if(!phase||phase==='chat'){
    const entries=inputs.entries()
    const workers=Array.from({length:live&&!selectedDataset&&!pause?2:1},async()=>{
      for(const [index,{bytes,oracle}] of entries)if(!selectedDataset||selectedDataset===index+1){
        if(index>0&&pause)await delay(pause)
        await runChat(bytes,oracle,index+1)
      }
    })
    await Promise.all(workers)
  }
}catch(error){summary.failures.push(error.stack)}
finally{
  if(browser)await browser.close()
  server.kill()
  const tag=[live?'live':'local',phase,selectedDataset||null,selectedQuestion||null].filter(Boolean).join('-')
  const target=output+'/'+tag+'.json'
  writeFileSync(target,JSON.stringify(summary,null,2))
  for(const failure of summary.failures)console.error(failure)
  console.log('Results saved to '+target)
  if(summary.failures.length)process.exitCode=1
}
