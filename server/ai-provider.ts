import {fail} from './ingestion.ts'
import type {Input} from './execution.ts'
import {observeProviderResponse,providerHeadroom,recordProviderAttempt,recordProviderUsage} from './ai-quota.ts'

const defaultGeminiModels=['gemini-3.8-flash','gemini-3.5-flash-lite','gemini-3.6-flash'] as const
const chatProviders={
  groq:{key:'GROQ_API_KEY',model:'GROQ_MODEL',defaultModel:'openai/gpt-oss-20b',url:'https://api.groq.com/openai/v1/chat/completions'},
  mistral:{key:'MISTRAL_API_KEY',model:'MISTRAL_MODEL',defaultModel:'mistral-small-latest',url:'https://api.mistral.ai/v1/chat/completions'},
  openrouter:{key:'OPENROUTER_API_KEY',model:'OPENROUTER_MODEL',defaultModel:'openrouter/free',url:'https://openrouter.ai/api/v1/chat/completions'},
  cloudflare:{key:'CLOUDFLARE_API_TOKEN',model:'CLOUDFLARE_AI_MODEL',defaultModel:'@cf/meta/llama-3.3-70b-instruct-fp8-fast',url:'https://api.cloudflare.com/client/v4/accounts/'}
} as const
type ChatProvider=keyof typeof chatProviders
type ProviderConfig={name:'openai'|'gemini'|ChatProvider,model:string,key:string}
type ChatConfig=ProviderConfig&{name:ChatProvider}
function isChatProvider(name:string):name is ChatProvider {return Object.hasOwn(chatProviders,name)}
function providerSelection(env:NodeJS.ProcessEnv) {
  return env.AI_PROVIDER?.trim()||(!env.OPENAI_API_KEY?.trim()&&env.GEMINI_API_KEY?.trim()?'gemini':'openai')
}

function configuredProvider(selection:string,env:NodeJS.ProcessEnv):ProviderConfig|null {
  if(isChatProvider(selection)){
    const provider=chatProviders[selection]
    const key=env[provider.key]?.trim()
    const model=env[provider.model]?.trim()||provider.defaultModel
    if(!key)return null
    if(selection==='cloudflare'&&!/^[a-f\d]{32}$/i.test(env.CLOUDFLARE_ACCOUNT_ID?.trim()??''))return null
    if(selection==='openrouter'&&model!=='openrouter/free'&&!/^[\w.-]+\/[\w.-]+:free$/.test(model))return null
    return {name:selection,key,model}
  }
  if(selection!=='openai'&&selection!=='gemini')return null
  const model=env.AI_MODEL?.trim()||(selection==='gemini'?defaultGeminiModels[0]:'')
  const key=(selection==='gemini'?env.GEMINI_API_KEY:env.OPENAI_API_KEY)?.trim()
  return key&&model?{name:selection,model,key}:null
}
export function providerConfig(env=process.env) {return providersForTurn(false,env)[0]??null}
type Tool={name:string,description:string,parameters:Input}
type Content={role:'user'|'model',parts:Input[]}
type ChatToolCall={id:string,type:string,function:{name:string,arguments:string}}

function geminiModels(defaultModel:string,env=process.env) {
  const configured=env.GEMINI_MODELS?.split(',').map(model=>model.trim()).filter(model=>/^gemini-[a-z0-9-]+$/.test(model))
  return [...new Set([defaultModel,...(configured?.length?configured:defaultGeminiModels)])]
}

export function providerOptions(env=process.env) {
  const config=providerConfig(env)
  if(!config)return null
  if(providerSelection(env)==='auto')return {name:'auto'}
  const {name,model}=config
  return name==='gemini'?{name}:{name,model}
}

export function providersForTurn(simple:boolean,env=process.env):ProviderConfig[] {
  const selection=providerSelection(env)
  if(selection!=='auto'){
    const config=configuredProvider(selection,env)
    return config?.name==='gemini'?geminiRoutes(config,simple,env):config?[config]:[]
  }
  const order=(env.AI_PROVIDER_ORDER?.trim()||'gemini,groq,cloudflare,openrouter').split(',').map(name=>name.trim())
  const configured=[...new Set(order)].filter(name=>name!=='openai').flatMap(name=>{
    const config=configuredProvider(name,env)
    return config?[config]:[]
  })
  const routes=configured.map(config=>config.name==='gemini'?geminiRoutes(config,simple,env)[0]:config)
  const gemini=configured.find(config=>config.name==='gemini')
  const alternate=gemini&&geminiRoutes(gemini,simple,env)[1]
  if(alternate)routes.push(alternate)
  return routes
}

export function availableProviders(routes:ProviderConfig[]) {
  if(!automaticProviderRouting())return routes
  const now=Date.now()
  const candidates=routes.map(route=>({route,headroom:providerHeadroom(route,now)??0.8}))
  return candidates.filter(row=>row.headroom>0).sort((left,right)=>
    Number(left.route.name==='mistral')-Number(right.route.name==='mistral')||right.headroom-left.headroom).map(row=>row.route)
}
export const automaticProviderRouting=()=>providerSelection(process.env)==='auto'
export const providerHasCapacity=(route:ProviderConfig)=>!automaticProviderRouting()||providerHeadroom(route)!==0

function geminiRoutes(config:ProviderConfig,simple:boolean,env:NodeJS.ProcessEnv) {
  const models=geminiModels(config.model,env)
  const lite=models.find(model=>model.endsWith('-flash-lite'))
  const primary=simple&&lite?lite:config.model
  const alternate=models.find(model=>model!==primary)
  return [primary,...(alternate?[alternate]:[])].map(model=>({...config,model}))
}

export class ProviderError extends Error {
  status:number
  canSwitch:boolean

  constructor(http:number,phase:string,model:string,apiStatus?:unknown,invalidKey=false,provider='Gemini') {
    const quota=http===429
    const unavailable=http===404||http===408||http>=500
    const access=invalidKey||http===401||http===403
    const toolGenerationFailed=apiStatus==='TOOL_GENERATION_FAILED'
    const reason=quota?'quota or rate limit reached. Check the provider limits and retry when quota is available.'
      :access?'denied API access. Check the server API key and its permissions.'
      :toolGenerationFailed?'could not generate a valid tool call. Retry the question.'
      :apiStatus==='FAILED_PRECONDITION'?'rejected the project configuration. Check region availability and free-tier access.'
      :http===404?'model is unavailable to the configured project.'
      :http===400?'rejected the request format.'
      :http===402?'has exhausted its available balance or requires billing.'
      :unavailable?'is temporarily unavailable. Retry shortly.'
      :'could not complete the request.'
    super(provider+' '+reason+' ('+model+', '+phase+', HTTP '+http+')')
    this.status=quota?429:access||unavailable?503:502
    this.canSwitch=!access&&(quota||unavailable||toolGenerationFailed||http===402)
  }
}

export class ProviderRequestBudgetError extends Error {
  status=422

  constructor(provider:string) {
    super('This analysis exceeds the '+provider+' request budget. Narrow the date range, select fewer groups, or ask one question at a time.')
  }
}

function geminiRequestBudget() {
  const configured=Number(process.env.GEMINI_MAX_REQUEST_BYTES)
  return Number.isInteger(configured)&&configured>=8192&&configured<=65536?configured:24576
}

function geminiContents(input:Input[]) {
  const contents:Content[]=[]
  const calls=new Map<string,Input>()
  const userPart=(part:Input)=>{
    const last=contents.at(-1)
    if(last?.role==='user')last.parts.push(part)
    else contents.push({role:'user',parts:[part]})
  }
  for(const item of input){
    if(item.type==='gemini_content'){
      // Gemini thought signatures must be replayed on their original parts.
      contents.push(item.content)
      for(const [callId,call] of item.calls as [string,Input][])calls.set(callId,call)
    }else if(item.type==='function_call_output'){
      const call=calls.get(item.call_id)
      if(!call)fail('The Gemini tool response could not be matched.',502)
      const result=JSON.parse(item.output)
      const response=result&&typeof result==='object'&&!Array.isArray(result)?result:{output:result}
      userPart({functionResponse:{name:call.name,...(call.id?{id:call.id}:{}),response}})
    }else if((item.role==='user'||item.role==='developer')&&typeof item.content==='string')userPart({text:item.content})
  }
  return contents
}

async function gemini(config:ProviderConfig,input:Input[],tools:Tool[],required:boolean,policy:string,answerSchema:Input,signal:AbortSignal) {
  const phase=required?'tool selection':tools.length?'tool follow-up':'structured answer'
  const thinkingLevel=config.model==='gemini-3.5-flash-lite'?'MINIMAL'
    :config.model==='gemini-3.6-flash'||config.model==='gemini-3.8-flash'?'LOW':undefined
  const body=JSON.stringify({
    systemInstruction:{parts:[{text:policy}]},contents:geminiContents(input),
    generationConfig:{maxOutputTokens:2048,...(thinkingLevel?{thinkingConfig:{thinkingLevel}}:{}),...(tools.length?{}:{responseMimeType:'application/json',responseJsonSchema:answerSchema})},
    ...(tools.length?{
      tools:[{functionDeclarations:tools.map(({name,description,parameters})=>({name,description,parametersJsonSchema:parameters}))}],
      toolConfig:{functionCallingConfig:{mode:required?'ANY':'AUTO'}}
    }:{})
  })
  const requestBytes=Buffer.byteLength(body)
  if(requestBytes>geminiRequestBudget())throw new ProviderRequestBudgetError('Gemini')
  const response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(config.model)+':generateContent',{
    signal,method:'POST',headers:{'x-goog-api-key':config.key,'Content-Type':'application/json'},body
  })
  observeProviderResponse(config,response)
  if(!response.ok){
    const body=await response.json().catch(()=>null)
    const details:unknown=body?.error?.details
    const invalidKey=Array.isArray(details)&&details.some(detail=>detail?.reason==='API_KEY_INVALID'||detail?.reason==='API_KEY_SERVICE_BLOCKED')
    throw new ProviderError(response.status,phase,config.model,body?.error?.status,invalidKey)
  }
  const data=await response.json() as Input
  if(process.env.GEMINI_LOG_USAGE==='1'){
    const usage=data.usageMetadata
    const count=(key:string)=>Number.isSafeInteger(usage?.[key])&&usage[key]>=0?usage[key]:undefined
    console.info(JSON.stringify({provider:'gemini',model:config.model,phase,requestBytes,
      inputTokens:count('promptTokenCount'),outputTokens:count('candidatesTokenCount'),
      thinkingTokens:count('thoughtsTokenCount'),totalTokens:count('totalTokenCount')}))
  }
  const candidate=data.candidates?.[0]?.content
  if(!Array.isArray(candidate?.parts))return []
  const calls: [string,Input][]=[]
  const modelParts=candidate.parts as Input[]
  for(const [index,part] of modelParts.entries()){
    if(typeof part.functionCall?.name!=='string')continue
    const id='gemini-'+input.length+'-'+index
    calls.push([id,part.functionCall])
  }
  const history={type:'gemini_content',content:{role:'model',parts:modelParts},calls}
  if(calls.length)return [history,...calls.map(([id,call])=>({type:'function_call',name:call.name,arguments:JSON.stringify(call.args??{}),call_id:id}))]
  const answer=modelParts.filter(part=>!part.thought&&typeof part.text==='string').map(part=>part.text).join('')
  return [history,{type:'message',content:[{type:'output_text',text:answer}]}]
}

const chatNames={groq:'Groq',mistral:'Mistral',openrouter:'OpenRouter',cloudflare:'Cloudflare Workers AI'}

async function groqToolGenerationFailed(response:Response) {
  if(response.status!==400)return false
  const data=await response.json().catch(()=>null)
  return data?.error?.code==='tool_use_failed'||Boolean(data?.error?.failed_generation)
}

async function chatCompletion(config:ChatConfig,input:Input[],tools:Tool[],required:boolean,policy:string,signal:AbortSignal) {
  const messages:Input[]=[{role:'system',content:policy}]
  const callNames=new Map<string,string>()
  for(const item of input){
    if(item.type==='chat_history'){
      messages.push(item.message)
      for(const call of item.message.tool_calls as Input[])callNames.set(call.id,call.function.name)
    }else if(item.type==='function_call_output'){
      const name=callNames.get(item.call_id)
      if(!name)fail('A provider tool response could not be matched.',502)
      messages.push({role:'tool',tool_call_id:item.call_id,content:item.output,...(config.name==='mistral'?{name}:{})})
    }else if((item.role==='user'||item.role==='developer')&&typeof item.content==='string'){
      messages.push({role:'user',content:item.content})
    }
  }
  const {name,model,key}=config
  const url=chatProviders[name].url+(name==='cloudflare'?process.env.CLOUDFLARE_ACCOUNT_ID!.trim()+'/ai/v1/chat/completions':'')
  const request={model,messages,...(name==='groq'?{max_completion_tokens:1200}:{max_tokens:1200}),
    ...(tools.length?{
      tools:tools.map(tool=>({type:'function',function:tool})),
      ...(name==='cloudflare'?{}:{tool_choice:required?(name==='mistral'?'any':'required'):'auto'})
    }:{response_format:{type:'json_object'}}),
    ...(name==='openrouter'?{provider:{require_parameters:true,data_collection:'deny',max_price:{prompt:0,completion:0}}}:{})
  }
  async function send(temperature?:number) {
    const body=JSON.stringify({...request,temperature})
    if(Buffer.byteLength(body)>24576)throw new ProviderRequestBudgetError(chatNames[name])
    recordProviderAttempt(config)
    const response=await fetch(url,{signal,method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body})
    observeProviderResponse(config,response)
    return response
  }
  const phase=required?'tool selection':tools.length?'tool follow-up':'structured answer'
  let response=await send()
  const usesGroqTools=name==='groq'&&tools.length>0
  let toolGenerationFailed=usesGroqTools&&await groqToolGenerationFailed(response)
  if(toolGenerationFailed&&!signal.aborted){
    // Groq recommends lowering the temperature after a tool generation error.
    response=await send(0.2)
    toolGenerationFailed=await groqToolGenerationFailed(response)
  }
  if(!response.ok)throw new ProviderError(response.status,phase,model,
    toolGenerationFailed?'TOOL_GENERATION_FAILED':undefined,false,chatNames[name])
  const data=await response.json() as Input
  recordProviderUsage(config,data.usage)
  if(data.error){
    const code=Number(data.error.code)
    const status=Number.isInteger(code)&&code>=400&&code<=599?code:502
    observeProviderResponse(config,new Response(null,{status,headers:response.headers}))
    throw new ProviderError(status,phase,model,undefined,false,chatNames[name])
  }
  const choice=data.choices?.[0]?.message
  if(!choice)return []
  const toolCalls:ChatToolCall[]=Array.isArray(choice.tool_calls)?choice.tool_calls.flatMap((call:Input)=>{
    if(typeof call?.id!=='string'||typeof call.function?.name!=='string')return []
    const args=call.function.arguments
    if(typeof args!=='string'&&(!args||typeof args!=='object'||Array.isArray(args)))return []
    return [{id:call.id,type:'function',function:{name:call.function.name,arguments:typeof args==='string'?args:JSON.stringify(args)}}]
  }):[]
  if(toolCalls.length){
    const message={role:'assistant',content:typeof choice.content==='string'?choice.content:null,
      tool_calls:toolCalls}
    return [{type:'chat_history',message},...toolCalls.map(call=>({type:'function_call',call_id:call.id,name:call.function.name,arguments:call.function.arguments}))]
  }
  const modelUsed=typeof data.model==='string'&&/^[a-zA-Z0-9@:/._-]{1,120}$/.test(data.model)?data.model:model
  return [{type:'message',modelUsed,content:[{type:'output_text',text:typeof choice.content==='string'?choice.content:''}]}]
}

export async function completeTurn(config:ProviderConfig,input:Input[],tools:Tool[],required:boolean,policy:string,answerSchema:Input,signal:AbortSignal):Promise<Input[]> {
  if(config.name==='gemini')return gemini(config,input,tools,required,policy,answerSchema,signal)
  if(isChatProvider(config.name))return chatCompletion({...config,name:config.name},input,tools,required,policy,signal)
  const response=await fetch('https://api.openai.com/v1/responses',{
    signal,method:'POST',
    headers:{Authorization:'Bearer '+config.key,'Content-Type':'application/json'},
    body:JSON.stringify({model:config.model,store:false,instructions:policy,input,max_output_tokens:1600,parallel_tool_calls:false,
      ...(tools.length?{tools:tools.map(tool=>({type:'function',...tool,strict:false})),tool_choice:required?'required':'auto'}:{}),
      text:{format:{type:'json_schema',name:'campusfest_analysis',strict:true,schema:answerSchema}}})
  })
  if(!response.ok)fail('The AI provider returned an error. Check the configured model and access, then retry.',502)
  const data=await response.json() as Input
  return Array.isArray(data.output)?data.output:[]
}
