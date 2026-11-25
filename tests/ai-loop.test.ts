
import {test} from 'node:test'
import {strict as assert} from 'node:assert'
process.env.SQLITE_PATH=':memory:'
const {openDemo,workspace}=await import('../server/db.ts')
const {activateDataset}=await import('../server/datasets.ts')
const {chat,chatThreads}=await import('../server/ai.ts')
const {settle}=await import('../server/execution.ts')
type RequestBody={input:Record<string,any>[],tools?:{name:string}[]}
const tool=(name:string,args:Record<string,unknown>)=>new Response(JSON.stringify({output:[{type:'function_call',name,arguments:JSON.stringify(args),call_id:'fixture-call'}]}))
const answer=(text:string,ids:string[]=[])=>new Response(JSON.stringify({output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({answer:text,evidenceIds:ids})}]}]}))
test('V12/E22 mocked transport: changed context blocks late replies and numeric follow-ups query new scope',async()=>{
  const original=globalThis.fetch
  process.env.OPENAI_API_KEY='fixture-key'
  process.env.AI_MODEL='fixture-model'
  const seen:number[]=[]
  let enter!:()=>void,unblock!:()=>void
  const entered=new Promise<void>(resolve=>enter=resolve)
  const pause=new Promise<void>(resolve=>unblock=resolve)
  let block=false
  globalThis.fetch=async(url,init)=>{
    assert.equal(url,'https://api.openai.com/v1/responses')
    const body=JSON.parse(String(init?.body)) as RequestBody
    const last=body.input.at(-1)!
    if(last.type==='function_call_output'){
      const {metrics}=JSON.parse(last.output)
      seen.push(metrics[0].value)
      if(block){enter();await pause}
      return answer('The current cutoff determines eligible attendance.',[metrics[0].id])
    }
    assert.ok(body.tools?.some(row=>row.name==='get_metrics'))
    return tool('get_metrics',{keys:['verified_visitors']})
  }
  try{
    const client=await openDemo()
    const first=await chat(client,{message:'Verified visitor totals?',mode:'analyze'})
    const next=await chat(client,{message:'How about earlier?',mode:'analyze',scope:{asOf:'2025-04-11'}})
    assert.equal(first.evidence[0].value,2050)
    assert.equal(next.evidence[0].value,0)
    assert.equal(next.stale,true)
    block=true
    const late=chat(client,{message:'Compare these counts again',mode:'analyze'})
    const rejected=assert.rejects(late,/Context changed/)
    await entered
    await activateDataset(client,'plan')
    unblock()
    await rejected
    assert.deepEqual(seen,[2050,0,2050])
    const messages=chatThreads(await workspace(client),client,'default')
    assert.equal(messages.messages.length,4)
  }finally{globalThis.fetch=original;delete process.env.OPENAI_API_KEY;delete process.env.AI_MODEL}
})
test('E16–E17/V21 mocked transport: model tool drafts an exact action and UI endpoint confirms it',async()=>{
  const original=globalThis.fetch
  process.env.OPENAI_API_KEY='fixture-key'
  process.env.AI_MODEL='fixture-model'
  globalThis.fetch=async(_url,init)=>{
    const body=JSON.parse(String(init?.body)) as RequestBody
    const last=body.input.at(-1)!
    if(last.type==='function_call_output'){
      const result=JSON.parse(last.output)
      assert.equal(result.confirmationRequired,true)
      return answer('The draft needs confirmation before it changes the plan.')
    }
    assert.ok(body.tools?.some(item=>item.name==='propose_action'))
    return tool('propose_action',{inputs:JSON.stringify({transfer:{from:'B5',to:'B3',amount:15000},task:{title:'Verify college pilot capacity',owner:'operations_lead',due:'2027-01-10',kpi:'Confirm venue availability'}})})
  }
  try{
    const client=await openDemo()
    await activateDataset(client,'plan')
    const result=await chat(client,{message:'Draft the digital-to-college transfer and a task',mode:'execute',dataset:'plan'})
    const draft=result.proposal!
    assert.equal((await workspace(client)).plan.tasks.length,0)
    assert.equal(draft.diff.transfer.fromAfter,50000)
    await settle(client,draft.id,draft.hash,true)
    const saved=await workspace(client)
    assert.equal(saved.plan.tasks[0].title,'Verify college pilot capacity')
    assert.equal(saved.plan.campaigns.find(row=>row.id==='B3')?.budget,125000)
    assert.equal(chatThreads(saved,client,'default').messages.at(-1)?.proposal?.state,'confirmed')
  }finally{globalThis.fetch=original;delete process.env.OPENAI_API_KEY;delete process.env.AI_MODEL}
})
