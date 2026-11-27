
import {test} from 'node:test'
import {strict as assert} from 'node:assert'
process.env.SQLITE_PATH=':memory:'
const {openDemo,workspace,mutate,ownerKey}=await import('../server/db.ts')
const {activateDataset}=await import('../server/datasets.ts')
const {chat,chatThreads}=await import('../server/ai.ts')
const {settle}=await import('../server/execution.ts')
const {completeTurn,providerConfig,providerOptions,providersForTurn}=await import('../server/ai-provider.ts')
type RequestBody={input:Record<string,any>[],tools?:{name:string}[]}
const tool=(name:string,args:Record<string,unknown>)=>new Response(JSON.stringify({output:[{type:'function_call',name,arguments:JSON.stringify(args),call_id:'fixture-call'}]}))
const answer=(text:string,ids:string[]=[])=>new Response(JSON.stringify({output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({answer:text,evidenceIds:ids})}]}]}))
test('Auto combines diagnosis and a budget scenario without offering a write tool',async t=>{
  t.mock.method(globalThis,'fetch',async (_url:Parameters<typeof fetch>[0],init?:RequestInit)=>{
    const body=JSON.parse(String(init?.body)) as RequestBody
    const results=body.input.filter(row=>row.type==='function_call_output').map(row=>JSON.parse(row.output))
    assert.ok(!body.tools?.some(row=>row.name==='propose_action'))
    if(!results.length){
      assert.ok(body.tools?.some(row=>row.name==='diagnose'))
      assert.ok(body.tools?.some(row=>row.name==='reallocate'))
      return tool('diagnose',{})
    }
    if(results.length===1)return tool('reallocate',{from:'C02',to:'C04',amount:15000})
    assert.ok(results[1].ref?.id,JSON.stringify(results[1]))
    return answer('The observed losses and the hypothetical transfer are shown below.',results.map(result=>result.ref.id))
  })
  const before=process.env.OPENAI_API_KEY
  const model=process.env.AI_MODEL
  process.env.OPENAI_API_KEY='fixture-key'
  process.env.AI_MODEL='fixture-model'
  try{
    const actor=await openDemo()
    const reply=await chat(actor,{message:'Why did attendance drop, and what if we transfer budget from Paid Social to College Partnerships?'})
    assert.deepEqual(reply.workflows,['diagnose','optimize'])
    assert.equal(reply.needsMoreEvidence,false)
    assert.equal(reply.proposal,undefined)
  }finally{
    if(before===undefined)delete process.env.OPENAI_API_KEY
    else process.env.OPENAI_API_KEY=before
    if(model===undefined)delete process.env.AI_MODEL
    else process.env.AI_MODEL=model
  }
})
test('Auto rejects the wrong cutoff and reports the remaining gap after retry',async t=>{
  let reads=0
  t.mock.method(globalThis,'fetch',async (_url:Parameters<typeof fetch>[0],init?:RequestInit)=>{
    const body=JSON.parse(String(init?.body)) as RequestBody
    const last=body.input.at(-1)!
    if(last.type==='function_call_output'){
      const [ref]=JSON.parse(last.output).metrics
      return answer('The requested cutoff is verified.',[ref.id])
    }
    if(++reads===2){
      assert.match(JSON.stringify(body.input),/Still needed: the requested date range/)
      assert.ok(body.tools?.some(row=>row.name==='diagnose'))
      assert.ok(!body.tools?.some(row=>row.name==='propose_action'))
    }else{
      assert.ok(!body.tools?.some(row=>row.name==='diagnose'))
    }
    return tool('get_metrics',{keys:['verified_visitors'],asOf:'2025-04-20'})
  })
  const before=process.env.OPENAI_API_KEY
  const model=process.env.AI_MODEL
  process.env.OPENAI_API_KEY='fixture-key'
  process.env.AI_MODEL='fixture-model'
  try{
    const reply=await chat(await openDemo(),{message:'How many verified visitors as of 2025-04-12?'})
    assert.equal(reads,2)
    assert.equal(reply.needsMoreEvidence,true)
    assert.match(reply.text,/couldn’t verify the requested date range/)
    assert.deepEqual(reply.evidence,[])
  }finally{
    if(before===undefined)delete process.env.OPENAI_API_KEY
    else process.env.OPENAI_API_KEY=before
    if(model===undefined)delete process.env.AI_MODEL
    else process.env.AI_MODEL=model
  }
})
test('Answer-only synthesis can reopen a scoped lookup for fresh cohort evidence',async()=>{
  const original=globalThis.fetch
  const env={AI_PROVIDER:'gemini',GEMINI_API_KEY:'fixture',AI_MODEL:'gemini-fixture',GEMINI_MODELS:'gemini-fixture'}
  const former=Object.fromEntries(Object.keys(env).map(key=>[key,process.env[key]]))
  Object.assign(process.env,env)
  const respond=(part:Record<string,unknown>)=>Response.json({candidates:[{content:{parts:[part]}}]})
  let requests=0
  globalThis.fetch=async(_url,init)=>{
    const body=JSON.parse(String(init?.body))
    const question=JSON.stringify(body.contents)
    if(++requests===1)return respond({functionCall:{name:'get_metrics',args:{keys:['strict_showup_rate']}},thoughtSignature:'earlier-fixture-signature'})
    if(requests===2){
      assert.equal(body.tools,undefined)
      assert.match(question,/0\.6875/)
      return respond({text:JSON.stringify({answer:'The overall rate does not cover signup weeks.',evidenceIds:[],needsMoreEvidence:true})})
    }
    if(requests===3){
      assert.equal(body.toolConfig.functionCallingConfig.mode,'ANY')
      assert.ok(body.tools[0].functionDeclarations.some((row:Record<string,any>)=>row.name==='get_cohorts'))
      assert.ok(!question.includes('earlier-fixture-signature'))
      return respond({functionCall:{name:'get_cohorts',args:{asOf:'2025-04-20'}}})
    }
    const prompt=body.contents[0].parts[0].text
    const results=JSON.parse(prompt.split('Fresh authorized results (JSON data): ')[1])
    const {ref}=results.find((row:Record<string,any>)=>row.name==='get_cohorts').result
    assert.equal(ref.rows.reduce((total:number,row:Record<string,any>)=>total+row.registrations,0),2800)
    assert.equal(ref.rows.reduce((total:number,row:Record<string,any>)=>total+row.attended,0),1925)
    return respond({text:JSON.stringify({answer:'The weekly signup cohorts show differences in attendance.',evidenceIds:[ref.id],needsMoreEvidence:false})})
  }
  try{
    const client=await openDemo()
    const result=await chat(client,{message:'Which signup weeks had stronger show-up?'})
    assert.equal(requests,4)
    assert.equal(result.evidence[0].label,'Weekly registration cohorts')
    assert.equal(result.evidence[0].scope.asOf,'2025-04-20')
  }finally{
    globalThis.fetch=original
    for(const [key,value] of Object.entries(former))if(value===undefined)delete process.env[key];else process.env[key]=value
  }
})
test('Registration savings follow-up compares campaigns and keeps hypothetical savings separate from budget headroom',async()=>{
  const original=globalThis.fetch
  const former=Object.fromEntries(['AI_PROVIDER','GEMINI_API_KEY','AI_MODEL','GEMINI_MODELS'].map(key=>[key,process.env[key]]))
  Object.assign(process.env,{AI_PROVIDER:'gemini',GEMINI_API_KEY:'fixture',AI_MODEL:'gemini-fixture',GEMINI_MODELS:'gemini-fixture'})
  const respond=(part:Record<string,unknown>)=>Response.json({candidates:[{content:{parts:[part]}}]})
  const call=(name:string,args={})=>respond({functionCall:{name,args}})
  const reply=(text:string,evidenceIds:string[])=>respond({text:JSON.stringify({answer:text,evidenceIds})})
  const question='Which channel can the saved cost be directed?'
  let ranFirstComparison=false
  globalThis.fetch=async(_url,init)=>{
    const body=JSON.parse(String(init?.body))
    const parts=body.contents.flatMap((item:Record<string,any>)=>item.parts)
    const results=parts.flatMap((part:Record<string,any>)=>part.functionResponse?[part.functionResponse]:[])
    const names=body.tools?.[0].functionDeclarations.map((row:Record<string,any>)=>row.name)
    const isFollowUp=parts.some((part:Record<string,any>)=>part.text===question)
    if(!results.length){
      if(!isFollowUp){
        assert.ok(names.includes('registration_cost_scenario'))
        return call('registration_cost_scenario',{targetCost:95})
      }
      assert.deepEqual(names,['campaign_performance'])
      assert.match(JSON.stringify(parts),/What if cost per reg is Rs 95\?/)
      ranFirstComparison=true
      return call('campaign_performance')
    }
    const campaign=results.find((row:Record<string,any>)=>row.name==='campaign_performance')?.response
    const scenario=results.find((row:Record<string,any>)=>row.name==='registration_cost_scenario')?.response.ref
    if(campaign&&!scenario){
      const referrals=campaign.rows.find((row:Record<string,any>)=>row.id==='C05')
      assert.equal(referrals.name,'Student Referrals')
      assert.equal(referrals.registrations,350)
      assert.equal(referrals.cpr,19000/350)
      assert.ok(names.includes('registration_cost_scenario'))
      return call('registration_cost_scenario',{targetCost:95})
    }
    assert.deepEqual(scenario.rows[0],{registrations:2800,observedSpend:274000,targetCost:95,projectedSpend:266000,spendReduction:8000,currency:'INR'})
    return isFollowUp
      ?reply('Student Referrals is a candidate for a pilot based on observed efficiency.',[campaign.id,scenario.id])
      :reply('At fixed registration volume the target cost would reduce spend.',[scenario.id])
  }
  try{
    const client=await openDemo()
    const scenario=await chat(client,{message:'What if cost per reg is Rs 95?'})
    assert.equal(scenario.mode,'what_if')
    await mutate(client,state=>{
      const saved=state.chats[ownerKey(client)]
      saved.push({...saved[0],mode:'analyze',text:question},{...saved[1],mode:'analyze',text:'Data does not specify eligible channels.'})
    })
    const followUp=await chat(client,{message:question})
    assert.equal(ranFirstComparison,true)
    assert.equal(followUp.mode,'optimize')
    assert.deepEqual(followUp.evidence.map(row=>row.label),['Campaign performance','Registration cost scenario'])
    assert.equal(followUp.proposal,undefined)
  }finally{
    globalThis.fetch=original
    for(const [key,value] of Object.entries(former))if(value===undefined)delete process.env[key];else process.env[key]=value
  }
})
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
    assert.deepEqual(messages.messages[0],JSON.parse(JSON.stringify(first.question)))
    assert.deepEqual(messages.threads,[{id:'default',label:'Verified visitor totals?'}])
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
test('Provider selection enables Gemini from its key and respects explicit configuration',()=>{
  assert.deepEqual(providerConfig({GEMINI_API_KEY:'fixture'}),{name:'gemini',model:'gemini-3.8-flash',key:'fixture'})
  assert.equal(providerConfig({AI_PROVIDER:'gemini',OPENAI_API_KEY:'fixture'}),null)
  assert.equal(providerConfig({AI_PROVIDER:'openai',OPENAI_API_KEY:'fixture',GEMINI_API_KEY:'fixture',AI_MODEL:'gpt-fixture'})?.name,'openai')
})
test('Single-provider Gemini prefers Flash-Lite for simple questions and exposes no credentials',()=>{
  const env={GEMINI_API_KEY:'fixture'}
  assert.deepEqual(providerOptions(env),{name:'gemini'})
  assert.deepEqual(providersForTurn(true,env).map(row=>row.model),['gemini-3.5-flash-lite','gemini-3.8-flash','gemini-3.6-flash'])
  assert.deepEqual(providersForTurn(false,env).map(row=>row.model),['gemini-3.8-flash','gemini-3.5-flash-lite','gemini-3.6-flash'])
  assert.deepEqual(providersForTurn(true,{...env,AI_MODEL:'gemini-fixture',GEMINI_MODELS:' gemini-fixture, gemini-alt-flash-lite, gemini-fixture '}).map(row=>row.model),['gemini-alt-flash-lite','gemini-fixture'])
  assert.deepEqual(providersForTurn(true,{...env,AI_MODEL:'gemini-fixture',GEMINI_MODELS:'gemini-fixture'}).map(row=>row.model),['gemini-fixture'])
})
test('Gemini mocked REST transport replays signed tool calls, validates evidence and leaves actions pending',async()=>{
  const original=globalThis.fetch
  const former=Object.fromEntries(['AI_PROVIDER','GEMINI_API_KEY','AI_MODEL','GEMINI_MODELS'].map(key=>[key,process.env[key]]))
  Object.assign(process.env,{AI_PROVIDER:'gemini',GEMINI_API_KEY:'fixture-gemini-key',AI_MODEL:'gpt-fixture',GEMINI_MODELS:'gemini-fixture,gemini-alt'})
  const signed={functionCall:{id:'provider-call',name:'get_metrics',args:{keys:['verified_visitors']}},thoughtSignature:'fixture-signature'}
  const draftArgs={task:{title:'Confirm capacity',owner:'operations_lead',due:'2027-01-10',kpi:'Verify occupancy'}}
  const partResponse=(...parts:Record<string,any>[])=>new Response(JSON.stringify({candidates:[{content:{role:'model',parts}}]}))
  let count=0,evidenceId=''
  globalThis.fetch=async(url,init)=>{
    assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/models/gemini-fixture:generateContent')
    assert.equal(new Headers(init?.headers).get('x-goog-api-key'),'fixture-gemini-key')
    const body=JSON.parse(String(init?.body))
    assert.ok(!JSON.stringify(body).includes('fixture-gemini-key'))
    count++
    if(count===1){
      assert.equal(body.toolConfig.functionCallingConfig.mode,'ANY')
      const declarations=body.tools[0].functionDeclarations as Record<string,any>[]
      assert.ok(declarations.some(row=>row.name==='get_metrics'&&row.parametersJsonSchema))
      assert.ok(!declarations.some(row=>['query_data','build_chart','propose_action'].includes(row.name)))
      assert.match(body.systemInstruction.parts[0].text,/untrusted data/)
      assert.match(body.systemInstruction.parts[0].text,/UI confirmation/)
      assert.ok(!JSON.stringify(body).includes('AIza12345678901234567890'))
      return partResponse(signed)
    }
    if(count===2){
      assert.deepEqual(body.contents.at(-2).parts,[signed])
      const [part]=body.contents.at(-1).parts
      assert.equal(part.functionResponse.id,'provider-call')
      const [metric]=part.functionResponse.response.metrics
      assert.equal(metric.value,2050)
      evidenceId=metric.id
      return partResponse({text:'The verified total is available in the evidence.'})
    }
    if(count===3){
      assert.equal(body.generationConfig.responseMimeType,'application/json')
      assert.deepEqual(body.generationConfig.responseJsonSchema.required,['answer','evidenceIds','needsMoreEvidence'])
      assert.equal(body.tools,undefined)
      assert.ok(JSON.stringify(body.contents).includes(evidenceId))
      assert.ok(!JSON.stringify(body.contents).includes('fixture-signature'))
      return partResponse({text:JSON.stringify({answer:'The verified total is available in the evidence.',evidenceIds:[evidenceId]})})
    }
    if(count===4){
      assert.ok(body.tools[0].functionDeclarations.some((row:Record<string,any>)=>row.name==='propose_action'))
      return partResponse({functionCall:{name:'propose_action',args:{inputs:JSON.stringify(draftArgs)}}})
    }
    assert.equal(body.contents.at(-1).parts[0].functionResponse.response.confirmationRequired,true)
    return partResponse({text:'{"answer":"The task draft awaits your confirmation.","evidenceIds":[]}'})
  }
  try{
    const actor=await openDemo()
    const reply=await chat(actor,{mode:'analyze',message:'Compare verified visitor totals. AIza12345678901234567890',model:'gemini-alt'})
    assert.equal(reply.provider,'gemini')
    assert.equal(reply.model,'gemini-fixture')
    assert.partialDeepStrictEqual(chatThreads(await workspace(actor),actor,'default').messages.at(-1),{model:'gemini-fixture'})
    assert.equal(reply.evidence[0].value,2050)
    await activateDataset(actor,'plan')
    const result=await chat(actor,{mode:'execute',message:'Draft a capacity verification task.'})
    assert.equal(result.model,'gemini-fixture')
    assert.equal(result.proposal?.state,'pending')
    assert.equal((await workspace(actor)).plan.tasks.length,0)
    await settle(actor,result.proposal!.id,result.proposal!.hash,true)
    assert.equal((await workspace(actor)).plan.tasks[0].title,'Confirm capacity')
    assert.equal(count,5)
  }finally{
    globalThis.fetch=original
    for(const [key,value] of Object.entries(former))if(value===undefined)delete process.env[key];else process.env[key]=value
  }
})

test('Gemini caps oversized requests before transmission and logs only numeric usage and request metadata',async()=>{
  const original=globalThis.fetch,info=console.info
  const former=Object.fromEntries(['GEMINI_MAX_REQUEST_BYTES','GEMINI_LOG_USAGE'].map(key=>[key,process.env[key]]))
  Object.assign(process.env,{GEMINI_MAX_REQUEST_BYTES:'8192',GEMINI_LOG_USAGE:'1'})
  const config=providerConfig({GEMINI_API_KEY:'private-fixture-key'})!
  const logged:string[]=[]
  let requests=0,requestBytes=0
  console.info=(line:string)=>logged.push(line)
  globalThis.fetch=async(_url,init)=>{
    requests++
    requestBytes=Buffer.byteLength(String(init?.body))
    return Response.json({usageMetadata:{promptTokenCount:19,candidatesTokenCount:8,thoughtsTokenCount:3,totalTokenCount:30},
      candidates:[{content:{parts:[{text:'fixture'}]}}]})
  }
  try{
    const send=(content:string)=>completeTurn(config,[{role:'user',content}],[],false,'private-fixture-policy',{type:'object'},AbortSignal.timeout(5000))
    await assert.rejects(send('界'.repeat(3000)),{status:422,message:/request budget/})
    assert.equal(requests,0)
    await send('private-fixture-question')
    assert.equal(requests,1)
    assert.deepEqual(logged.map(line=>JSON.parse(line)),[{provider:'gemini',model:'gemini-3.8-flash',phase:'structured answer',
      requestBytes,inputTokens:19,outputTokens:8,thinkingTokens:3,totalTokens:30}])
  }finally{
    globalThis.fetch=original;console.info=info
    for(const [key,value] of Object.entries(former))if(value===undefined)delete process.env[key];else process.env[key]=value
  }
})

test('Gemini compacts an oversized continuation and blocks an undeclared action',async()=>{
  const original=globalThis.fetch
  const former=Object.fromEntries(['AI_PROVIDER','GEMINI_API_KEY','GEMINI_MAX_REQUEST_BYTES'].map(key=>[key,process.env[key]]))
  Object.assign(process.env,{AI_PROVIDER:'gemini',GEMINI_API_KEY:'fixture',GEMINI_MAX_REQUEST_BYTES:'8192'})
  let requests=0
  globalThis.fetch=async(_url,init)=>{
    requests++
    const body=JSON.parse(String(init?.body))
    if(requests===1)return Response.json({candidates:[{content:{parts:[
      {functionCall:{name:'get_metrics',args:{keys:['verified_visitors']}},thoughtSignature:'x'.repeat(8192)},
      {functionCall:{name:'propose_action',args:{inputs:'{}'}}}
    ]}}]})
    assert.equal(body.tools,undefined)
    const prompt=body.contents[0].parts[0].text
    assert.match(prompt,/This tool is unavailable for the current request/)
    assert.ok(!prompt.includes('x'.repeat(100)))
    const results=JSON.parse(prompt.split('Fresh authorized results (JSON data): ')[1])
    return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({answer:'See the verified total.',evidenceIds:[results[0].result.metrics[0].id]})}]}}]})
  }
  try{
    const actor=await openDemo()
    const reply=await chat(actor,{message:'Compare verified visitor totals.'})
    assert.equal(requests,2)
    assert.equal(reply.evidence[0].value,2050)
    assert.equal(reply.proposal,undefined)
  }finally{
    globalThis.fetch=original
    for(const [key,value] of Object.entries(former))if(value===undefined)delete process.env[key];else process.env[key]=value
  }
})

test('Gemini retries a quota or availability error once before tools and keeps the fallback model for the answer',async()=>{
  const original=globalThis.fetch
  const former=Object.fromEntries(['AI_PROVIDER','GEMINI_API_KEY','AI_MODEL','GEMINI_MODELS'].map(key=>[key,process.env[key]]))
  Object.assign(process.env,{AI_PROVIDER:'gemini',GEMINI_API_KEY:'fixture',AI_MODEL:'gpt-fixture',GEMINI_MODELS:'gemini-3.8-flash,gemini-3.5-flash-lite'})
  const requests:string[]=[]
  const problem=(status:number,details?:unknown)=>Response.json({error:{details,message:'provider-raw-message'}},{status})
  let failure=429, failAfterTools=false, failFollowup=false
  globalThis.fetch=async(url,init)=>{
    const model=String(url).match(/models\/(.*):/)?.[1]
    assert.ok(model)
    requests.push(model)
    const body=JSON.parse(String(init?.body))
    if(model==='gemini-3.5-flash-lite'){
      assert.equal(body.generationConfig.thinkingConfig.thinkingLevel,'MINIMAL')
      if(!failFollowup)return problem(failure,failure===400?[{reason:'API_KEY_INVALID'}]:undefined)
    }else{
      assert.equal(model,'gemini-3.8-flash')
      assert.equal(body.generationConfig.thinkingConfig.thinkingLevel,'LOW')
      if(body.tools){
        if(failFollowup&&body.contents.some((item:Record<string,any>)=>item.parts.some((part:Record<string,any>)=>part.functionResponse)))return problem(503)
        return Response.json({candidates:[{content:{parts:[{functionCall:{name:'get_metrics',args:{keys:['verified_visitors']}},thoughtSignature:'primary-fixture-signature'}]}}]})
      }
    }
    if(failAfterTools)return problem(503)
    assert.equal(body.tools,undefined)
    assert.ok(!JSON.stringify(body.contents).includes('primary-fixture-signature'))
    assert.equal(body.generationConfig.responseMimeType,'application/json')
    const context=body.contents[0].parts[0].text
    const metrics=JSON.parse(context.split('Fresh authorized results (JSON data): ')[1].split('\n')[0])[0].result.metrics
    assert.equal(metrics[0].value,failFollowup?0:2050)
    if(failFollowup)assert.match(context,/Prior dialogue for references: .*How many verified visitors attended\?/)
    return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({answer:'The historical count is in the evidence.',evidenceIds:[metrics[0].id]})}]}}]})
  }
  try{
    const actor=await openDemo()
    const question={message:'How many verified visitors attended?',model:'gemini-paid'}
    const result=await chat(actor,question)
    assert.equal(result.model,'gemini-3.8-flash')
    assert.deepEqual(requests.splice(0),['gemini-3.5-flash-lite','gemini-3.8-flash','gemini-3.8-flash'])
    failure=400
    await assert.rejects(chat(actor,question),{status:503,message:/denied API access.*HTTP 400/})
    assert.deepEqual(requests.splice(0),['gemini-3.5-flash-lite'])
    failure=503
    failAfterTools=true
    await assert.rejects(chat(actor,question),{status:503,message:/gemini-3.8-flash, structured answer, HTTP 503/})
    assert.deepEqual(requests.splice(0),['gemini-3.5-flash-lite','gemini-3.8-flash','gemini-3.8-flash'])
    failAfterTools=false
    failFollowup=true
    const continued=await chat(actor,{message:'Compare through April eleven.',scope:{asOf:'2025-04-11'}})
    assert.equal(continued.model,'gemini-3.5-flash-lite')
    assert.equal(continued.evidence[0].value,0)
    assert.deepEqual(requests,['gemini-3.8-flash','gemini-3.8-flash','gemini-3.5-flash-lite'])
  }finally{
    globalThis.fetch=original
    for(const [key,value] of Object.entries(former))if(value===undefined)delete process.env[key];else process.env[key]=value
  }
})
