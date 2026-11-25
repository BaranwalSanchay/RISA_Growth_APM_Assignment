import {fail} from './ingestion.ts'
import type {Input} from './execution.ts'

export function providerConfig(env=process.env) {
  const selection=env.AI_PROVIDER?.trim()||(!env.OPENAI_API_KEY?.trim()&&env.GEMINI_API_KEY?.trim()?'gemini':'openai')
  if(selection!=='openai'&&selection!=='gemini')return null
  const model=env.AI_MODEL?.trim()||(selection==='gemini'?'gemini-3.8-flash':'')
  const key=(selection==='gemini'?env.GEMINI_API_KEY:env.OPENAI_API_KEY)?.trim()
  return key&&model?{name:selection,model,key}:null
}
type ProviderConfig=NonNullable<ReturnType<typeof providerConfig>>
type Tool={name:string,description:string,parameters:Input}
type Content={role:'user'|'model',parts:Input[]}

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
  const repairing=!required&&input.at(-1)?.role==='developer'
  const functions=repairing?[]:tools
  const response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(config.model)+':generateContent',{
    signal,method:'POST',headers:{'x-goog-api-key':config.key,'Content-Type':'application/json'},
    body:JSON.stringify({
      systemInstruction:{parts:[{text:policy}]},contents:geminiContents(input),
      generationConfig:{maxOutputTokens:4096,...(functions.length?{}:{responseMimeType:'application/json',responseJsonSchema:answerSchema})},
      ...(functions.length?{
        tools:[{functionDeclarations:functions.map(({name,description,parameters})=>({name,description,parametersJsonSchema:parameters}))}],
        toolConfig:{functionCallingConfig:{mode:required?'ANY':'AUTO'}}
      }:{})
    })
  })
  if(!response.ok)fail('Gemini returned an error. Check the model, API key and quota, then retry.',502)
  const data=await response.json() as Input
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

export async function completeTurn(config:ProviderConfig,input:Input[],tools:Tool[],required:boolean,policy:string,answerSchema:Input,signal:AbortSignal):Promise<Input[]> {
  if(config.name==='gemini')return gemini(config,input,tools,required,policy,answerSchema,signal)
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
