import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {completeTurn,ProviderError,providerOptions,providersForTurn} from '../server/ai-provider.ts'
import {observeProviderResponse,providerHeadroom,recordProviderAttempt,recordProviderUsage} from '../server/ai-quota.ts'

process.env.SQLITE_PATH=':memory:'
const {openDemo,newSession,workspace}=await import('../server/db.ts')
const {chat}=await import('../server/ai.ts')
const {savePreferences}=await import('../server/preferences.ts')
const account='a'.repeat(32)
const credentials={GROQ_API_KEY:'groq-fixture',OPENROUTER_API_KEY:'openrouter-fixture',MISTRAL_API_KEY:'mistral-fixture',
  CLOUDFLARE_API_TOKEN:'cloudflare-fixture',CLOUDFLARE_ACCOUNT_ID:account}

test('Automatic routing defaults to free-tier choices and supports explicit OpenAI and Mistral opt-ins',()=>{
  const env={...credentials,AI_PROVIDER:'auto',OPENAI_API_KEY:'openai-fixture',AI_MODEL:'gpt-fixture',GEMINI_API_KEY:'gemini-fixture'}
  assert.deepEqual(providerOptions(env),{name:'auto'})
  assert.deepEqual([...new Set(providersForTurn(false,env).map(route=>route.name))],['gemini','groq','cloudflare','openrouter'])
  const ordered={...env,AI_PROVIDER_ORDER:'mistral,gemini,openai,groq,gemini',
    GEMINI_MODELS:'gemini-3.6-fixture, gemini-3.5-flash-lite, gemini-3.6-fixture'}
  assert.deepEqual(providersForTurn(true,ordered).map(route=>[route.name,route.model]),[
    ['mistral','mistral-small-latest'],['gemini','gemini-3.6-fixture'],['gemini','gemini-3.5-flash-lite'],['openai','gpt-fixture'],['groq','openai/gpt-oss-20b']
  ])
  assert.deepEqual(providersForTurn(false,{...env,AI_PROVIDER_ORDER:'openai',AI_MODEL:''}),[])
  assert.deepEqual(providersForTurn(false,{...env,AI_PROVIDER_ORDER:'mistral'}).map(route=>route.name),['mistral'])
  assert.deepEqual(providersForTurn(false,{...env,AI_PROVIDER:'openrouter',OPENROUTER_MODEL:'openrouter/auto'}),[])
  assert.deepEqual(providersForTurn(false,{...env,AI_PROVIDER:'cloudflare',CLOUDFLARE_ACCOUNT_ID:'invalid'}),[])
})

const toolResult=(args:unknown={keys:['verified_visitors']})=>({
  choices:[{message:{content:null,tool_calls:[{id:'Abc123Def',type:'function',function:{name:'get_metrics',arguments:args}}]}}]
})

test('Groq retries a rejected tool generation once without changing the allowed tools',async(t)=>{
  const [config]=providersForTurn(false,{...credentials,AI_PROVIDER:'groq'})
  const tools=[{name:'get_metrics',description:'Read a metric.',parameters:{type:'object'}}]
  const requests:Record<string,unknown>[]=[]
  const failedGeneration={failed_generation:'private provider text'}
  let responses:Response[]=[]
  const fetchMock:typeof fetch=async(_url,init)=>{
    requests.push(JSON.parse(String(init?.body)))
    const response=responses.shift()
    assert.ok(response,'No unexpected retries')
    return response
  }
  t.mock.method(globalThis,'fetch',fetchMock)
  const reject=(error:Record<string,string>)=>Response.json({error},{status:400})
  const complete=()=>completeTurn(config,[{role:'user',content:'Read the total.'}],tools,true,
    'Use workspace tools.',{type:'object'},AbortSignal.timeout(5000))

  responses=[reject({code:'tool_use_failed'}),Response.json(toolResult())]
  assert.equal((await complete())[1].type,'function_call')
  assert.equal(requests.length,2)
  assert.equal(requests[0].tool_choice,'required')
  assert.deepEqual(requests[1],{...requests[0],temperature:0.2})

  requests.length=0
  responses=[reject(failedGeneration),reject(failedGeneration)]
  await assert.rejects(complete(),error=>error instanceof ProviderError&&error.canSwitch&&
    /could not generate a valid tool call/.test(error.message)&&!error.message.includes('private provider text'))
  assert.equal(requests.length,2)

  requests.length=0
  responses=[reject({code:'invalid_request_error'})]
  await assert.rejects(complete(),error=>error instanceof ProviderError&&!error.canSwitch&&
    /rejected the request format/.test(error.message))
  assert.equal(requests.length,1)
})

test('All four chat adapters preserve typed calls and server tool results on their documented endpoints',async()=>{
  const original=globalThis.fetch
  const previous=process.env.CLOUDFLARE_ACCOUNT_ID
  process.env.CLOUDFLARE_ACCOUNT_ID=account
  const endpoints={
    groq:'https://api.groq.com/openai/v1/chat/completions',
    mistral:'https://api.mistral.ai/v1/chat/completions',
    openrouter:'https://openrouter.ai/api/v1/chat/completions',
    cloudflare:'https://api.cloudflare.com/client/v4/accounts/'+account+'/ai/v1/chat/completions'
  }
  const tools=[{name:'get_metrics',description:'Read a metric.',parameters:{type:'object'}}]
  const schema={type:'object'}
  const signal=AbortSignal.timeout(5000)
  try{
    for(const [name,endpoint] of Object.entries(endpoints)){
      const [config]=providersForTurn(false,{...credentials,AI_PROVIDER:name})
      let requests=0
      globalThis.fetch=async(url,init)=>{
        assert.equal(url,endpoint)
        assert.equal(new Headers(init?.headers).get('Authorization'),'Bearer '+config.key)
        const body=JSON.parse(String(init?.body))
        assert.equal(body.messages[0].role,'system')
        assert.equal(body.tools[0].function.name,'get_metrics')
        if(name==='openrouter')assert.deepEqual(body.provider,{require_parameters:true,data_collection:'deny',max_price:{prompt:0,completion:0}})
        if(requests++===0)return Response.json(toolResult())
        assert.equal(body.messages.at(-2).tool_calls[0].id,'Abc123Def')
        assert.deepEqual(body.messages.at(-1),{role:'tool',tool_call_id:'Abc123Def',content:'{"value":42}',...(name==='mistral'?{name:'get_metrics'}:{})})
        return Response.json({choices:[{message:{content:'{"answer":"See evidence.","evidenceIds":[]}'}}]})
      }
      const question=[{role:'user',content:'Ask for the total.'}]
      const output=await completeTurn(config,question,tools,true,'Use local tools.',schema,signal)
      assert.equal(output[1].type,'function_call')
      const final=await completeTurn(config,[...question,...output,{type:'function_call_output',call_id:'Abc123Def',output:'{"value":42}'}],tools,false,'Use local tools.',schema,signal)
      assert.match(final[0].content[0].text,/See evidence/)
    }
  }finally{
    globalThis.fetch=original
    if(previous===undefined)delete process.env.CLOUDFLARE_ACCOUNT_ID;else process.env.CLOUDFLARE_ACCOUNT_ID=previous
  }
})

test('Quota observations honor reset windows and keep local estimates separate from provider limits',()=>{
  const groq={name:'groq',model:'quota-fixture'}
  observeProviderResponse(groq,new Response(null,{headers:{
    'x-ratelimit-limit-requests':'100','x-ratelimit-remaining-requests':'50','x-ratelimit-reset-requests':'1h',
    'x-ratelimit-limit-tokens':'1000','x-ratelimit-remaining-tokens':'100','x-ratelimit-reset-tokens':'500ms'
  }}),1000)
  assert.equal(providerHeadroom(groq,1000),0.1)
  assert.equal(providerHeadroom(groq,1500),0.5)
  observeProviderResponse(groq,new Response(null,{status:429,headers:{'Retry-After':'3'}}),2000)
  assert.equal(providerHeadroom(groq,4999),0)
  assert.equal(providerHeadroom(groq,5000),0.5)
  const cloudflare={name:'cloudflare',model:'@cf/meta/llama-3.3-70b-instruct-fp8-fast'}
  recordProviderUsage(cloudflare,{prompt_tokens:1000,completion_tokens:1000},0)
  assert.ok(Math.abs(providerHeadroom(cloudflare,0)!-(1-231.473/10000))<1e-10)
  assert.equal(providerHeadroom(cloudflare,86_400_000),undefined)
  const openrouter={name:'openrouter',model:'openrouter/free'}
  for(let attempt=0;attempt<50;attempt++)recordProviderAttempt(openrouter,86_400_000)
  assert.equal(providerHeadroom(openrouter,86_400_000),0)
  assert.equal(providerHeadroom(openrouter,172_800_000),undefined)
})

test('Automatic chat follows provider and model order, skips cooldowns, and reuses evidence with the saved reply length',async()=>{
  const original=globalThis.fetch
  const env={...credentials,AI_PROVIDER:'auto',AI_PROVIDER_ORDER:'gemini,groq,openrouter',GEMINI_API_KEY:'gemini-fixture',
    AI_MODEL:'gpt-fixture',GEMINI_MODELS:'gemini-routing-fixture,gemini-3.5-routing-fixture,gemini-3.6-routing-fixture,gemini-routing-fixture'}
  const former=Object.fromEntries(Object.keys(env).map(key=>[key,process.env[key]]))
  Object.assign(process.env,env)
  const attempted:string[]=[]
  let failGroqAnswer=false
  let detailed=false
  globalThis.fetch=async(url,init)=>{
    const {host,pathname}=new URL(String(url))
    const body=JSON.parse(String(init?.body))
    if(host==='generativelanguage.googleapis.com'){
      attempted.push(pathname.split('/').at(-1)!.split(':')[0])
      assert.match(body.systemInstruction.parts[0].text,/Keep the answer brief/)
      return Response.json({error:{status:'RESOURCE_EXHAUSTED'}},{status:429,headers:{'Retry-After':'60'}})
    }
    attempted.push(host)
    assert.match(body.messages[0].content,detailed?/explain the relevant calculation or comparison/:/Keep the answer brief/)
    const headers=host==='api.groq.com'?{
      'x-ratelimit-remaining-requests':'100','x-ratelimit-limit-requests':'1000','x-ratelimit-reset-requests':'1h',
      'x-ratelimit-remaining-tokens':'900','x-ratelimit-limit-tokens':'1000','x-ratelimit-reset-tokens':'1m'
    }:undefined
    if(body.tools)return Response.json(toolResult(),{headers})
    assert.equal(body.response_format.type,'json_object')
    if(failGroqAnswer&&host==='api.groq.com')return Response.json({error:{code:503}},{status:503})
    assert.ok(body.messages.every((message:Record<string,unknown>)=>message.role!=='tool'&&message.role!=='assistant'))
    const content=body.messages.at(-1).content
    const [evidence]=JSON.parse(content.split('Fresh authorized results (JSON data): ')[1])[0].result.metrics
    assert.equal(evidence.value,2050)
    assert.ok(!content.includes('gemini-routing-fixture'))
    return Response.json({choices:[{message:{content:JSON.stringify({answer:'See the verified total.',evidenceIds:[evidence.id]})}}]},{headers})
  }
  try{
    const actor=await openDemo()
    const question={message:'How many verified visitors attended?'}
    assert.partialDeepStrictEqual(await chat(actor,question),{provider:'groq',replyLength:'concise'})
    assert.deepEqual(attempted.splice(0),['gemini-routing-fixture','gemini-3.5-routing-fixture','gemini-3.6-routing-fixture','api.groq.com','api.groq.com'])
    assert.equal((await chat(actor,question)).provider,'groq')
    assert.deepEqual(attempted.splice(0),['api.groq.com','api.groq.com'])
    await assert.rejects(async()=>savePreferences(actor,{revision:0,replyLength:'verbose'}),/Choose Concise or Detailed/)
    await savePreferences(actor,{revision:0,replyLength:'detailed'})
    detailed=failGroqAnswer=true
    assert.partialDeepStrictEqual(await chat(actor,question),{provider:'openrouter',replyLength:'detailed'})
    assert.deepEqual(attempted.splice(0),['api.groq.com','api.groq.com','openrouter.ai'])
    detailed=false
    const otherProfile=await newSession(actor.workspace,'data_analyst')
    assert.equal((await chat(otherProfile,question)).replyLength,'concise')
    assert.equal(Object.values((await workspace(actor)).preferences)[0].replyLength,'detailed')
  }finally{
    globalThis.fetch=original
    for(const [key,value] of Object.entries(former))if(value===undefined)delete process.env[key];else process.env[key]=value
  }
})

test('OpenAI joins automatic fallback and hands fresh evidence to the next provider on throttling',async(t)=>{
  const env={AI_PROVIDER:'auto',AI_PROVIDER_ORDER:'gemini,openai,groq',AI_MODEL:'gpt-routing-fixture',
    OPENAI_API_KEY:'openai-fixture',GEMINI_API_KEY:'gemini-fixture',GEMINI_MODELS:'gemini-openai-fallback-fixture',
    GROQ_API_KEY:'groq-fixture',GROQ_MODEL:'groq-openai-fallback-fixture'}
  const former=Object.fromEntries(Object.keys(env).map(key=>[key,process.env[key]]))
  Object.assign(process.env,env)
  t.after(()=>{for(const [key,value] of Object.entries(former))if(value===undefined)delete process.env[key];else process.env[key]=value})
  const attempted:string[]=[]
  let throttleOpenAI=false
  t.mock.method(globalThis,'fetch',async(url:URL,init:RequestInit)=>{
    const {host,pathname}=new URL(url)
    const body=JSON.parse(String(init.body))
    attempted.push(host)
    if(host==='generativelanguage.googleapis.com'){
      assert.equal(pathname,'/v1beta/models/gemini-openai-fallback-fixture:generateContent')
      return Response.json({}, {status:404})
    }
    if(host==='api.openai.com'){
      assert.equal(pathname,'/v1/responses')
      assert.equal(body.model,'gpt-routing-fixture')
      if(body.tools)return Response.json({output:[{type:'function_call',name:'get_metrics',call_id:'fixture',arguments:'{"keys":["verified_visitors"]}'}]})
      if(throttleOpenAI)return Response.json({}, {status:429,headers:{'Retry-After':'60'}})
    }else{
      assert.equal(host,'api.groq.com')
      assert.equal(body.tools,undefined)
    }
    const content=(body.input??body.messages).at(-1).content
    const [evidence]=JSON.parse(content.split('Fresh authorized results (JSON data): ')[1])[0].result.metrics
    assert.equal(evidence.value,2050)
    const answer=JSON.stringify({answer:'See the verified total.',evidenceIds:[evidence.id]})
    return host==='api.openai.com'
      ?Response.json({output:[{type:'message',content:[{type:'output_text',text:answer}]}]})
      :Response.json({choices:[{message:{content:answer}}]})
  })
  const actor=await openDemo(),question={message:'How many verified visitors attended?'}
  assert.equal((await chat(actor,question)).provider,'openai')
  assert.deepEqual(attempted.splice(0),['generativelanguage.googleapis.com','api.openai.com','api.openai.com'])
  throttleOpenAI=true
  assert.equal((await chat(actor,question)).provider,'groq')
  assert.deepEqual(attempted,['api.openai.com','api.openai.com','api.groq.com'])
})
