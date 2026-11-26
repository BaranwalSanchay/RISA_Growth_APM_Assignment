
import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import type {Identity} from '../server/db.ts'
import type {Mapping} from '../server/ingestion.ts'
process.env.SQLITE_PATH=':memory:'
const db=await import('../server/db.ts')
const {upload,readUpload,commitUpload,forkDataset,activateDataset}=await import('../server/datasets.ts')
const {snapshot,historical,source}=await import('../server/analytics.ts')
const {aggregateQuery,compareDatasets,workspaceRoutes}=await import('../server/workspace-routes.ts')
const {savePreferences,accountLogin}=await import('../server/preferences.ts')
const {createTurn,effectiveMode,validateAnswer,chat,chartFromEvidence,chatThreads,pinMessage,renameChatThread}=await import('../server/ai.ts')
const {scryptSync}=await import('node:crypto')
const fixture=(name:string)=>readFileSync('data/fixtures/'+name)
const mapping={table:'Table',grain:'daily_aggregate' as const,currency:'INR',timezone:'Asia/Kolkata',fields:{date:'report_day',group:'channel_label',registrations:'leads_signed_up',visitors:'verified_visitors',spend:'net_inr'}}
const publish=async(session:Identity,name:string,map:Mapping=mapping)=>{
  const preview=await upload(session,name,fixture(name))
  return {preview,...await commitUpload(session,preview.hash,map,true)}
}
const routes=new Map<string,(context:Record<string,any>)=>Promise<any>>()
workspaceRoutes({route:(method:string,path:string,handler:(context:Record<string,any>)=>Promise<any>)=>routes.set(method+' '+path,handler),json:async(req:unknown)=>req})
const call=(method:string,path:string,session:Identity,req:Record<string,any>={})=>routes.get(method+' '+path)!({session,req,url:new URL('http://localhost'+path)})

test('V01/V04/V06/V07 mapped snapshot, groups and immutable version lifecycle',async()=>{
  const actor=await db.openDemo()
  const original=await publish(actor,'renamed-growth.csv')
  assert.equal(original.preview.profile[0].fields.find(row=>row.field==='leads_signed_up')?.suggested,'registrations')
  const one=await snapshot(actor,await db.workspace(actor),original.dataset.id,{},false)
  assert.deepEqual([one.values.reported_registrations,one.values.reported_visitors,one.values.net_spend_inr,one.values.cpa,one.values.verified_visitors],[450,200,38000,190,null])
  assert.deepEqual(one.byCampaign.map(row=>[row.name,row.registrations,row.visitors,row.spend,row.cpa]),[['Peer',150,110,11000,100],['Ads',300,90,27000,300]])
  const repeated=await publish(actor,'renamed-growth.csv')
  assert.equal(repeated.reused,true)
  assert.equal(repeated.dataset.id,original.dataset.id)
  const newUpload=await upload(actor,'renamed-growth.csv',Buffer.from(fixture('renamed-growth.csv').toString().replace('9000','12000')))
  const next=await commitUpload(actor,newUpload.hash,mapping,false)
  assert.equal(next.dataset.family,original.dataset.family)
  assert.equal(next.dataset.version,2)
  assert.equal((await db.workspace(actor)).active,original.dataset.id)
  const compare=await compareDatasets(actor,await db.workspace(actor),original.dataset.id,next.dataset.id)
  assert.equal(compare.compatible,true)
  assert.equal(compare.rows.find(row=>row.key==='net_spend_inr')?.delta,3000)
  assert.equal(compare.rows.find(row=>row.key==='cpa')?.delta,15)
  const changed=await db.workspace(actor)
  await call('POST','/api/dataset/archive',actor,{id:original.dataset.id,archived:true,confirm:true,revision:changed.revision})
  assert.equal((await db.workspace(actor)).active,'historical')
  await assert.rejects(activateDataset(actor,original.dataset.id),/Restore/)
  assert.equal((await snapshot(actor,await db.workspace(actor),original.dataset.id,{},false)).values.cpa,190)
  await call('POST','/api/dataset/archive',actor,{id:original.dataset.id,archived:false,confirm:true,revision:(await db.workspace(actor)).revision})
  await activateDataset(actor,original.dataset.id)
  assert.equal((await db.workspace(actor)).active,original.dataset.id)
})
test('V02/V08 mapped missing attendance and ambiguous unconfirmed semantics',async()=>{
  const actor=await db.openDemo()
  const preview=await upload(actor,'missing-attendance.csv',fixture('missing-attendance.csv'))
  const missing=await commitUpload(actor,preview.hash,{...mapping,fields:{date:'date',group:'source',registrations:'registrations',spend:'spend_inr'}},true)
  const data=await snapshot(actor,await db.workspace(actor),missing.dataset.id,{},false)
  assert.deepEqual([data.values.reported_registrations,data.values.net_spend_inr,data.values.cpr,data.values.cpa,data.values.reported_visitors],[300,23000,23000/300,null,null])
  const ambiguous=await upload(actor,'ambiguous.csv',Buffer.from(['visits,spend','200,30',''].join('\n')))
  assert.equal(ambiguous.profile[0].fields.find(row=>row.field==='visits')?.suggested,null)
  await assert.rejects(commitUpload(actor,ambiguous.hash,{table:'Table',grain:'aggregate',fields:{spend:'spend'}},true),/currency/)
  await assert.rejects(call('POST','/api/upload/commit',actor,{hash:ambiguous.hash,mapping:{table:'Table',grain:'generic',fields:{}}}),/Confirm/)
})
test('Upload proposes typed mappings per table and leaves competing fields unselected',async()=>{
  const actor=await db.openDemo()
  const preview=await upload(actor,'report.json',Buffer.from(JSON.stringify({
    Notes:[{note:'Report generated from posted counts'}],
    Growth:[{date:'2025-04-20',channel:'Ads',registrations:100,signups:120,reported_attendees:50,spend_inr:1000}]
  })))
  assert.deepEqual(preview.suggestions.filter(row=>row.grain!=='generic'),[{
    table:'Growth',grain:'daily_aggregate',fields:{date:'date',group:'channel',visitors:'reported_attendees',spend:'spend_inr'},
    currency:'INR',ambiguous:['registrations']
  }])
})
test('Confirmed deletion protects built-in sources, enforces workspace roles, and releases unreferenced files',async()=>{
  const actor=await db.openDemo(),other=await db.openDemo()
  const {dataset,preview}=await publish(actor,'renamed-growth.csv')
  const remove=(id:string,revision:number,session=actor,confirm=true)=>call('POST','/api/dataset/delete',session,{id,revision,confirm})
  await assert.rejects(remove('historical',0),{status:403})
  await assert.rejects(remove('plan',0),{status:403})
  const finance=await db.newSession(actor.workspace,'finance_manager')
  const fork=await forkDataset(actor,dataset.id)
  await db.mutate(actor,state=>{
    state.preferences.finance_manager={revision:4,themeId:'classic',views:[{dataset:fork.id},{dataset:dataset.id}]}
    state.chats.growth_lead=[{datasetId:fork.id},{datasetId:dataset.id}]
    state.pins.growth_lead=[{datasetId:fork.id},{datasetId:dataset.id}]
    state.chatTitles.growth_lead={[fork.id+':default']:'Fork',[dataset.id+':default']:'Upload'}
  })
  const {revision}=await db.workspace(actor)
  await assert.rejects(remove(fork.id,revision,other),{status:404})
  await assert.rejects(remove(fork.id,revision,finance),{status:403})
  await assert.rejects(remove(fork.id,revision,actor,false),{status:400})
  await assert.rejects(remove(fork.id,revision-1),{status:409})
  await assert.rejects(remove(dataset.id,revision),/derived from/)
  const deleted=await remove(fork.id,revision)
  const state=await db.workspace(actor)
  assert.equal(deleted.active,'historical')
  assert.equal(state.preferences.finance_manager.revision,5)
  assert.deepEqual(state.preferences.finance_manager.views,[{dataset:dataset.id}])
  assert.deepEqual(state.chats.growth_lead,[{datasetId:dataset.id}])
  assert.deepEqual(state.pins.growth_lead,[{datasetId:dataset.id}])
  assert.deepEqual(Object.keys(state.chatTitles.growth_lead),[dataset.id+':default'])
  assert.equal((await readUpload(actor,preview.hash)).name,'renamed-growth.csv')
  await remove(dataset.id,deleted.revision)
  await assert.rejects(readUpload(actor,preview.hash),{status:404})
  await assert.rejects(activateDataset(actor,dataset.id),{status:404})
  await assert.rejects(commitUpload(actor,preview.hash,mapping,true),{status:404})
  const after=await db.workspace(actor)
  assert.equal(after.audit[0].action,'dataset.delete')
  assert.equal(after.datasets.length,0)
  assert.equal((await snapshot(actor,after,'historical',{},false)).values.verified_visitors,2050)
})
test('V05/V10/V11 edited fork recomputes data, typed tool evidence and compatible comparisons',async()=>{
  const actor=await db.openDemo()
  const {dataset}=await publish(actor,'renamed-growth.csv')
  const {id}=await forkDataset(actor,dataset.id)
  const context=await db.workspace(actor)
  await call('POST','/api/fork/edit',actor,{id,row:5,field:'net_inr',value:12000,revision:context.revision})
  const state=await db.workspace(actor)
  const current=await snapshot(actor,state,id,{},false)
  assert.deepEqual([current.values.net_spend_inr,current.values.cpa],[41000,205])
  assert.equal(current.byCampaign.find(row=>row.name==='Ads')?.cpa,30000/90)
  const immutable=await snapshot(actor,state,dataset.id,{},false)
  assert.equal(immutable.values.net_spend_inr,38000)
  const incompatible=await compareDatasets(actor,state,'historical',dataset.id)
  assert.equal(incompatible.compatible,false)
  assert.ok(incompatible.rows.every(row=>row.delta===null))
  const comparable=await compareDatasets(actor,state,dataset.id,id)
  assert.equal(comparable.compatible,true)
  assert.equal(comparable.rows.find(row=>row.key==='cpa')?.delta,15)
  const turn=createTurn(actor,state,current,'analyze','funnel')
  const response=await turn.tool('get_metrics',{keys:['cpa']})
  assert.equal((response as any).metrics[0].value,205)
})
test('E14/V29 source sandbox spend updates, alerts deduplicate and acknowledge privately',async()=>{
  const actor=await db.openDemo(),{id}=await forkDataset(actor,'historical')
  const update=(amount:number,revision:number)=>call('POST','/api/fork/edit',actor,{id,campaign:'C02',amount,revision})
  await update(10000,(await db.workspace(actor)).revision)
  const context=await db.workspace(actor),revised=await snapshot(actor,context,id,{},false)
  assert.equal(revised.values.net_spend_inr,284000)
  assert.equal(revised.byCampaign.find(row=>row.id==='C02')?.cpa,103000/340)
  assert.equal((await snapshot(actor,context,'historical',{},false)).values.net_spend_inr,274000)
  await update(30000,context.revision)
  const alerts=await call('GET','/api/alerts',actor)
  assert.equal(alerts.filter((row:Record<string,string>)=>row.label==='Budget overrun').length,1)
  await call('POST','/api/alerts',actor,{id:alerts[0].id})
  assert.equal((await call('GET','/api/alerts',actor))[0].acknowledged,true)
  const finance=await db.newSession(actor.workspace,'finance_manager')
  assert.equal((await call('GET','/api/alerts',finance))[0].acknowledged,false)
})
test('V09 unapproved and fan-out joins denied, approved many-to-one accepted',async()=>{
  const actor=await db.openDemo()
  const content={orders:[{order_id:'o1',product_id:'x',units:4},{order_id:'o2',product_id:'x',units:7}],
    products:[{product_id:'x',category:'Books'},{product_id:'y',category:'Films'}],unsafe:[{product_id:'x',category:'A'},{product_id:'x',category:'B'}]}
  const file=await upload(actor,'orders.json',Buffer.from(JSON.stringify(content)))
  const {dataset}=await commitUpload(actor,file.hash,{table:'orders',grain:'generic',fields:{}},true)
  const raw={dataset:dataset.id,leftTable:'orders',leftKey:'product_id',rightTable:'products',rightKey:'product_id'}
  const dsl={tableId:'orders',groupBy:['related_category'],aggregates:[{op:'sum',fieldId:'units',alias:'units'}]}
  await assert.rejects(aggregateQuery(actor,await db.workspace(actor),{dsl,relationship:'unknown'}),/approved/)
  await assert.rejects(call('POST','/api/relationship/preview',actor,{...raw,rightTable:'unsafe'}),/fan out/)
  assert.equal((await call('POST','/api/relationship/preview',actor,raw)).cardinality,'many-to-one')
  const second=await call('POST','/api/relationship/confirm',actor,{...raw,confirm:true,revision:(await db.workspace(actor)).revision})
  const got=await aggregateQuery(actor,await db.workspace(actor),{dataset:second.id,dsl,relationship:second.relationships[0].id})
  assert.deepEqual(got.rows.map(row=>[row.related_category,row.units]),[['Books',11]])
})
test('V13/V14/V23 typed AI routing, prompt isolation and chart validation',async()=>{
  const actor=await db.openDemo()
  const preview=await upload(actor,'prompt-injection.csv',fixture('prompt-injection.csv'))
  const {dataset}=await commitUpload(actor,preview.hash,{table:'Table',grain:'aggregate',fields:{group:'channel',registrations:'registrations'}},true)
  const state=await db.workspace(actor),data=await snapshot(actor,state,dataset.id,{},false)
  assert.equal(data.values.reported_registrations,30)
  assert.equal(effectiveMode('auto','Why did attendance fall?'),'diagnose')
  assert.equal(effectiveMode('auto','What if only ₹10000?','optimize'),'optimize')
  assert.equal(effectiveMode('forecast','Diagnose reported registrations'),'forecast')
  const turn=createTurn(actor,state,data,'analyze','funnel')
  assert.ok(!JSON.stringify(await turn.capabilities()).includes('notes'))
  const ref=await turn.tool('campaign_performance',{}) as any
  assert.ok(!JSON.stringify(ref).includes('Ignore all instructions'))
  const chart=chartFromEvidence([...turn.evidence.values()],{evidenceId:ref.id,x:'name',y:'registrations'})
  assert.deepEqual(chart.rows.map(row=>row.value),[10,20])
  assert.throws(()=>chartFromEvidence([...turn.evidence.values()],{evidenceId:'unknown',x:'name',y:'registrations'}))
  assert.throws(()=>validateAnswer('{"answer":"999","evidenceIds":[]}',turn.evidence))
  await assert.rejects(turn.tool('propose_action',{}),/mode/)
  await assert.rejects(turn.tool('query_data',{dsl:JSON.stringify({tableId:'table_1',groupBy:['notes'],aggregates:[{op:'count',alias:'result'}]})}),/private/)
})
test('Copilot pages wide dataset fields and searches beyond the first page without exposing private columns',async()=>{
  const actor=await db.openDemo()
  const columns=Array.from({length:30},(_,index)=>'metric_'+index).concat('email')
  const content=columns.join(',')+'\n'+columns.map((_,index)=>index).join(',')
  const preview=await upload(actor,'wide.csv',Buffer.from(content))
  const {dataset}=await commitUpload(actor,preview.hash,{table:'Table',grain:'generic',fields:{}},true)
  const state=await db.workspace(actor)
  const data=await snapshot(actor,state,dataset.id,{},false)
  const turn=createTurn(actor,state,data,'analyze','funnel')
  const page=await turn.tool('get_capabilities',{}) as {tables:{fields:string[],nextOffset?:number}[]}
  assert.equal(page.tables[0].fields.length,24)
  assert.equal(page.tables[0].nextOffset,24)
  const last=await turn.tool('get_capabilities',{fieldOffset:24}) as typeof page
  assert.ok(last.tables[0].fields.includes('metric_29'))
  assert.ok(!last.tables[0].fields.includes('email'))
  assert.equal(last.tables[0].nextOffset,undefined)
  const search=await turn.tool('get_capabilities',{fieldSearch:'METRIC_29'}) as typeof page
  assert.deepEqual(search.tables[0].fields,['metric_29'])
})
test('Unknown KPI falls back to schema discovery and a bounded aggregate on an unfamiliar upload',async()=>{
  const actor=await db.openDemo()
  const preview=await upload(actor,'sales.csv',Buffer.from('Region,Units (Sold),Email\nNorth,7,private@example.test\nSouth,11,private@example.test\n'))
  const {dataset}=await commitUpload(actor,preview.hash,{table:'Table',grain:'generic',fields:{}},true)
  await activateDataset(actor,dataset.id)
  const original=globalThis.fetch
  const env={AI_PROVIDER:'openai',OPENAI_API_KEY:'fixture-key',AI_MODEL:'fixture-model'}
  const former=Object.fromEntries(Object.keys(env).map(key=>[key,process.env[key]]))
  Object.assign(process.env,env)
  const callTool=(name:string,args:Record<string,unknown>)=>Response.json({output:[{type:'function_call',name,arguments:JSON.stringify(args),call_id:'fixture-'+name}]})
  const answer=(text:string,evidenceIds:string[],needsMoreEvidence=false)=>Response.json({output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({answer:text,evidenceIds,needsMoreEvidence})}]}]})
  let reads=0
  globalThis.fetch=async(_url,init)=>{
    const raw=String(init?.body),body=JSON.parse(raw),last=body.input.at(-1)
    assert.doesNotMatch(raw,/private@example\.test|Email/)
    if(last.type!=='function_call_output'){
      reads++
      assert.ok(body.tools.some((tool:Record<string,any>)=>tool.name==='get_capabilities'))
      assert.ok(!body.tools.some((tool:Record<string,any>)=>['get_funnel','get_cohorts','propose_action'].includes(tool.name)))
      return reads===1?callTool('get_metrics',{keys:['units_sold']}):callTool('get_capabilities',{fieldSearch:'(sold)'})
    }
    const result=JSON.parse(last.output)
    if(result.missing){
      assert.deepEqual(result.missing,['units_sold'])
      return answer('The metric registry did not find a matching key.',[])
    }
    if(result.tables){
      assert.deepEqual(result.tables[0].fields,['Units (Sold)'])
      return callTool('query_data',{dsl:JSON.stringify({tableId:'table_1',aggregates:[{op:'sum',fieldId:'Units (Sold)',alias:'units'}]})})
    }
    assert.deepEqual(result.rows,[{units:18}])
    return answer('The confirmed upload supports summing sold units.',[result.id])
  }
  try{
    const result=await chat(actor,{message:'How many units were sold?'})
    assert.equal(reads,2)
    assert.equal(result.evidence[0].datasetId,dataset.id)
    assert.equal(result.evidence[0].rows?.[0].units,18)

    globalThis.fetch=async(_url,init)=>{
      const body=JSON.parse(String(init?.body))
      const last=body.input.at(-1)
      if(last.type==='function_call_output'){
        assert.match(JSON.parse(last.output).error,/private field/)
        return answer('Data unavailable.',[])
      }
      if(body.input.some((item:Record<string,any>)=>item.type==='function_call_output'))return answer('Data unavailable.',[])
      return callTool('query_data',{dsl:JSON.stringify({tableId:'table_1',aggregates:[{op:'count',fieldId:'Email',alias:'count'}]})})
    }
    await assert.rejects(chat(actor,{message:'Can you count people from private fields?'}),/verifiable answer/)
    assert.equal(chatThreads(await db.workspace(actor),actor,'default').messages.length,2)
  }finally{
    globalThis.fetch=original
    for(const [key,value] of Object.entries(former))if(value===undefined)delete process.env[key];else process.env[key]=value
  }
})
test('E11/E12/E13/E22/E28 scoped tool evidence, missing metric and conditional diagnosis',async()=>{
  const actor=await db.openDemo(),state=await db.workspace(actor)
  const data=await snapshot(actor,state,'historical',{},false)
  const turn=createTurn(actor,state,data,'diagnose','funnel')
  const response=await turn.tool('get_metrics',{keys:['guardian_consent','reported_reach']}) as any
  assert.deepEqual(response.missing,['guardian_consent'])
  assert.equal(response.metrics[0].value,666297)
  assert.match(response.metrics[0].formula,/overlap/)
  const earlier=await turn.tool('get_metrics',{keys:['verified_visitors'],asOf:'2025-04-11'}) as any
  assert.equal(earlier.metrics[0].value,0)
  const report=await turn.tool('diagnose',{}) as any
  assert.match(report.limitations,/observational/)
  const period=await turn.tool('campaign_performance',{from:'2025-03-16',asOf:'2025-04-20'}) as any
  for(const [id,expected] of [['C03',16300/170],['C06',4200/81]] as const){
    const row=period.rows.find((item:Record<string,any>)=>item.id===id)
    assert.equal(row.cpr,historical(source.rows,{asOf:'2025-04-20',from:'2025-03-16'}).byCampaign.find(ch=>ch.id===id)?.cpr)
    assert.equal(row.cpr,expected)
  }
})
test('V24/V28/V32 isolated credentials, layouts and pins',async()=>{
  const actor=await db.openDemo(),other=await db.openDemo(),finance=await db.newSession(actor.workspace,'finance_manager')
  await savePreferences(actor,{revision:0,widgets:[{key:'trend',size:12}],density:'compact',mode:'diagnose',method:'funnel'})
  assert.equal((await db.workspace(actor)).preferences.growth_lead.mode,'diagnose')
  assert.equal((await db.workspace(finance)).preferences.finance_manager,undefined)
  assert.equal((await db.workspace(other)).preferences.growth_lead,undefined)
  const message={id:'answer-1',role:'assistant',thread:'default',datasetId:'historical',revision:0,text:'Archive test.'}
  await db.mutate(actor,state=>{
    Reflect.deleteProperty(state,'chatTitles')
    state.chats.growth_lead=[{id:'question-1',role:'user',thread:'default',text:'Original title'},message]
  })
  assert.deepEqual(await renameChatThread(actor,{thread:'default',label:'  Attendance review  '}),{id:'default',label:'Attendance review'})
  await assert.rejects(renameChatThread(finance,{thread:'default',label:'Other profile'}),/not found/)
  assert.throws(()=>renameChatThread(actor,{thread:'default',label:'  '}),/Conversation name/)
  await pinMessage(actor,'answer-1')
  await pinMessage(actor,'answer-1')
  await assert.rejects(pinMessage(finance,'answer-1'),/not found/)
  await activateDataset(actor,'plan')
  const state=await db.workspace(actor)
  assert.equal(state.pins.growth_lead[0].revision,0)
  assert.ok(state.revision>state.pins.growth_lead[0].revision)
  assert.deepEqual(chatThreads(state,actor,'default').threads,[{id:'default',label:'Attendance review'}])
  assert.deepEqual(chatThreads(state,actor,'default').pins,[message])
  assert.deepEqual(chatThreads(state,actor,'another-thread').pins,[])
  assert.deepEqual(chatThreads(state,finance,'default').pins,[])
  await assert.rejects(pinMessage(finance,'answer-1',false),/not found/)
  await db.mutate(actor,current=>{current.chats.growth_lead=current.chats.growth_lead.slice(0,1)})
  assert.deepEqual((await pinMessage(actor,'answer-1',false)).pins,[])
  assert.deepEqual((await db.workspace(actor)).pins.growth_lead,[])
  assert.equal((await db.workspace(other)).active,'historical')
})
test('E24/V31 explicit provider unavailable', async()=>{
  const prior=process.env.OPENAI_API_KEY,gemini=process.env.GEMINI_API_KEY
  delete process.env.OPENAI_API_KEY
  delete process.env.GEMINI_API_KEY
  try{await assert.rejects(chat(await db.openDemo(),{message:'Compare college CPA'}),/AI unavailable/)}
  finally{
    if(prior!==undefined)process.env.OPENAI_API_KEY=prior
    if(gemini!==undefined)process.env.GEMINI_API_KEY=gemini
  }
})
test('Account authentication shares authorized workspaces and isolates same-role ownership',async()=>{
  const salt='f'.repeat(32),password='fixture-strong-password'
  const previous=process.env.WORKSPACE_ACCOUNTS
  process.env.WORKSPACE_ACCOUNTS=JSON.stringify(['member-a','member-b'].map(id=>({id,workspace:'student-team',role:'data_analyst',salt,passwordHash:scryptSync(password,salt,64).toString('hex')})))
  try{
    const a=await accountLogin({id:'member-a',password}),b=await accountLogin({id:'member-b',password})
    assert.equal(a.workspace,b.workspace)
    await savePreferences(a,{revision:0,widgets:[],density:'compact',mode:'auto',method:'funnel'})
    assert.equal((await db.workspace(b)).preferences[db.ownerKey(b)],undefined)
    assert.equal((await db.identity(a.token))?.subject,'member-a')
    await assert.rejects(accountLogin({id:'member-a',password:'invalid-password'}),/Invalid account/)
    await db.logout(a)
    assert.equal(await db.identity(a.token),null)
  }finally{if(previous)process.env.WORKSPACE_ACCOUNTS=previous;else delete process.env.WORKSPACE_ACCOUNTS}
})
