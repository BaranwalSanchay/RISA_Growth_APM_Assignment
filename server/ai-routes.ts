
import {workspace,ownerKey} from './db.ts'
import {chat,chatThreads,pinMessage} from './ai.ts'
export function aiRoutes({route,json}:Record<string,any>){
  route('GET','/api/chat',async({session,url}:any)=>chatThreads(await workspace(session),session,url.searchParams.get('thread')||'default'))
  route('POST','/api/chat',async({session,req}:any)=>chat(session,await json(req)))
  route('POST','/api/pin',async({session,req}:any)=>pinMessage(session,(await json(req)).id))
  route('GET','/api/pins',async({session}:any)=>(await workspace(session)).pins[ownerKey(session)]??[])
}
