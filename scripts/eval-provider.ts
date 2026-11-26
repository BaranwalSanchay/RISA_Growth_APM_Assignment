
import {strict as assert} from 'node:assert'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {providerConfig,providersForTurn} from '../server/ai-provider.ts'

const config=providerConfig()
if(!config){
  console.log('SKIP real-provider evaluation: configure an AI provider in the server environment.')
  process.exit(0)
}
const origin=process.env.TEST_ORIGIN||'http://127.0.0.1:3000'
let cookie=''
const trace:Record<string,unknown>[]=[]
type RecordValue=Record<string,any>
async function request(path:string,data?:RecordValue,raw?:{name:string,bytes:Buffer}){
  const headers:Record<string,string>={}
  if(cookie)headers.Cookie=cookie
  if(path==='bootstrap'&&process.env.DEMO_ACCESS_KEY)headers['X-Demo-Access-Key']=process.env.DEMO_ACCESS_KEY
  if(data)headers['Content-Type']='application/json'
  if(raw)headers['X-File-Name']=encodeURIComponent(raw.name)
  const response=await fetch(origin+'/api/'+path,{headers,method:data||raw?'POST':'GET',
    ...(data?{body:JSON.stringify(data)}:raw?{body:new Uint8Array(raw.bytes)}:{})})
  if(response.headers.get('set-cookie'))cookie=response.headers.get('set-cookie')!.split(';')[0]
  const result=await response.json() as RecordValue
  if(!response.ok)throw new Error(path+' returned '+response.status+': '+result.error)
  return result
}
async function ask(message:string,mode='auto',method='funnel'){
  const reply=await request('chat',{message,mode,method,thread:'provider-eval'})
  assert.ok(providersForTurn(false).some(route=>route.name===reply.provider),'The running application must use a provider configured for the evaluator')
  trace.push({step:'chat',message,provider:reply.provider,model:reply.model,mode:reply.mode,method:reply.method,dataset:reply.datasetId,revision:reply.revision,evidence:reply.evidence,answer:reply.text,proposal:reply.proposal?.id})
  assert.equal(typeof reply.text,'string')
  return reply
}
const rows=(reply:RecordValue)=>reply.evidence.flatMap((entry:RecordValue)=>entry.rows??(entry.value!=null?[{value:entry.value}]:[]))
const near=(numbers:unknown[],value:number)=>numbers.some(item=>typeof item==='number'&&Math.abs(item-value)<1e-7)
try{
  const boot=await request('bootstrap')
  assert.equal(boot.ai,true,'The running application needs provider configuration as well')
  const comparison=await ask('Compare Paid Social and College Partnerships by visitor CPA. Cite the campaign performance tool evidence.','analyze')
  assert.ok(near(rows(comparison).map((row:RecordValue)=>row.cpa),93000/340))
  assert.ok(near(rows(comparison).map((row:RecordValue)=>row.cpa),31000/385))
  const transfer=await ask('Estimate the historical-proxy impact of shifting ₹15000 from Paid Social to College Partnerships. No write.','optimize')
  assert.ok(near(rows(transfer).map((row:RecordValue)=>row.raw),15000*(385/31000-340/93000)))
  const followup=await ask('What if only ₹10000?')
  assert.ok(near(rows(followup).map((row:RecordValue)=>row.raw),10000*(385/31000-340/93000)))
  const missing=await ask('Can this historical dataset tell us the guardian consent rate? Explain which field is missing.','analyze')
  assert.ok(/consent/i.test(missing.text))
  const file=await request('upload',undefined,{name:'renamed-growth.csv',bytes:readFileSync('data/fixtures/renamed-growth.csv')})
  const imported=await request('upload/commit',{hash:file.hash,confirm:true,mapping:{table:'Table',grain:'daily_aggregate',currency:'INR',timezone:'Asia/Kolkata',fields:{date:'report_day',group:'channel_label',registrations:'leads_signed_up',visitors:'verified_visitors',spend:'net_inr'}}})
  const aggregate=await ask('What are the reported visitor count and cost per reported visitor in the active import?','analyze')
  assert.ok(near(rows(aggregate).map((row:RecordValue)=>row.value),190))
  const fork=await request('fork',{id:imported.dataset.id})
  const context=await request('bootstrap')
  await request('fork/edit',{id:fork.id,row:5,field:'net_inr',value:12000,revision:context.revision})
  const updated=await ask('What is the current cost per reported visitor after the row edit?','analyze')
  assert.ok(near(rows(updated).map((row:RecordValue)=>row.value),205))
  await request('activate',{id:'plan'})
  const proposal=await ask('Draft a ₹15000 transfer from B5 Targeted digital to B3 College clubs plus a task titled Verify pilot readiness, owned by operations_lead, due 2027-12-15, KPI confirm venue capacity. Show the draft for confirmation.','execute')
  assert.ok(proposal.proposal)
  assert.equal(proposal.proposal.diff.transfer.amount,15000)
  assert.equal(proposal.proposal.diff.task.title,'Verify pilot readiness')
  await request('proposal/confirm',{id:proposal.proposal.id,hash:proposal.proposal.hash})
  const persisted=await request('plan')
  assert.equal(persisted.campaigns.find((row:RecordValue)=>row.id==='B3').budget,125000)
  assert.ok(persisted.tasks.some((row:RecordValue)=>row.title==='Verify pilot readiness'))
  trace.push({step:'confirm proposal',result:'persisted transfer and task'})
  const models=[...new Set(trace.flatMap(row=>typeof row.model==='string'?[row.model]:[]))]
  console.log('Real provider journey passed using '+models.join(', '))
}finally{
  mkdirSync('.runtime',{recursive:true})
  writeFileSync('.runtime/provider-eval.json',JSON.stringify({provider:config.name,primaryModel:config.model,trace},null,2))
}
