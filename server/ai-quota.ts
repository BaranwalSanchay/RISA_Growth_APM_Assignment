export function providerHeadroom(route:Route,now=Date.now()) {
  const quota=read(route)
  if((quota.cooldown??0)>now)return 0
  const windows=[quota.requests,quota.tokens].filter((window):window is Window=>!!window&&window.until>now)
  if(windows.length)return Math.min(1,...windows.map(window=>window.remaining/window.limit))
  if(quota.day!==undefined&&quota.day<=now&&quota.day+day>now&&quota.used!==undefined){
    const limit=route.name==='openrouter'?50:10_000
    return Math.max(0,1-quota.used/limit)
  }
  return undefined
}

const day=86_400_000
type Route={name:string,model:string}
type Window={until:number,remaining:number,limit:number}
type Quota={cooldown?:number,requests?:Window,tokens?:Window,used?:number,day?:number}
const quotas=new Map<string,Quota>()
const routeKey=({name,model}:Route)=>name==='gemini'||name==='groq'?name+':'+model:name
const read=(route:Route)=>quotas.get(routeKey(route))??{}
const update=(route:Route)=>{const quota=read(route);quotas.set(routeKey(route),quota);return quota}
const count=(value:unknown)=>value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value))&&Number(value)>=0?Number(value):undefined

function duration(value:string|null) {
  if(!value)return undefined
  if(/^\d+(\.\d+)?$/.test(value))return Number(value)*1000
  if(!/^(?:\d+(?:\.\d+)?(?:ms|[dhms]))+$/.test(value))return undefined
  const units={d:day,h:3_600_000,m:60_000,s:1000,ms:1} as const
  return [...value.matchAll(/(\d+(?:\.\d+)?)(ms|[dhms])/g)].reduce((total,[,amount,unit])=>total+Number(amount)*units[unit as keyof typeof units],0)
}

export function observeProviderResponse(route:Route,response:Response,now=Date.now()) {
  const quota=update(route)
  const headers=response.headers
  if(response.status===429||response.status===402||response.status===404||response.status>=500){
    const retry=headers.get('retry-after')
    const delay=duration(retry)
    const retryAt=delay===undefined?Date.parse(retry??''):now+delay
    quota.cooldown=Number.isFinite(retryAt)&&retryAt>now?retryAt:now+60_000
  }
  if(route.name==='groq'){
    for(const dimension of ['requests','tokens'] as const){
      const remaining=count(headers.get('x-ratelimit-remaining-'+dimension))
      const limit=count(headers.get('x-ratelimit-limit-'+dimension))
      const reset=duration(headers.get('x-ratelimit-reset-'+dimension))
      if(remaining!==undefined&&limit&&reset!==undefined)quota[dimension]={remaining,limit,until:now+reset}
    }
  }
  if(route.name==='mistral'&&headers.get('x-ratelimit-remaining')==='0'){
    quota.cooldown=Math.max(quota.cooldown??0,now+1000)
  }
}

export function deferProviderAfterConnectionFailure(route:Route) {
  const quota=update(route)
  quota.cooldown=Math.max(quota.cooldown??0,Date.now()+30_000)
}

export function recordProviderAttempt(route:Route,now=Date.now()) {
  if(route.name!=='openrouter')return
  const quota=update(route)
  // This conservative app-local counter includes failed requests. OpenRouter enforces its own account quota.
  if(quota.day===undefined||quota.day>now||quota.day+day<=now){quota.day=now;quota.used=0}
  quota.used=(quota.used??0)+1
}

export function recordProviderUsage(route:Route,usage:{prompt_tokens?:unknown,completion_tokens?:unknown}|undefined,now=Date.now()) {
  if(route.name!=='cloudflare'||route.model!=='@cf/meta/llama-3.3-70b-instruct-fp8-fast')return
  const prompt=count(usage?.prompt_tokens),completion=count(usage?.completion_tokens)
  if(prompt===undefined||completion===undefined)return
  const quota=update(route),date=Math.floor(now/day)*day
  if(quota.day!==date){quota.day=date;quota.used=0}
  quota.used=(quota.used??0)+(26668*prompt+204805*completion)/1_000_000
}

