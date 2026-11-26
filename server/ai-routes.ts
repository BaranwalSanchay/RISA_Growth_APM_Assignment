
import {workspace,ownerKey} from './db.ts'
import {chat,chatThreads,pinMessage,renameChatThread} from './ai.ts'
export function aiRoutes({route,json}:Record<string,any>){
  route('GET','/api/chat',async({session,url}:any)=>{
    const state=await workspace(session)
    return chatThreads(state,session,url.searchParams.get('thread')||'default',state.active)
  })
  route('POST','/api/chat',async({session,req}:any)=>chat(session,await json(req)))
  route('POST','/api/chat/thread',async({session,req}:any)=>renameChatThread(session,await json(req),true))
  route('POST','/api/pin',async({session,req}:any)=>{
    const {id,pinned}=await json(req)
    return pinMessage(session,id,pinned,true)
  })
  route('GET','/api/pins',async({session}:any)=>{
    const state=await workspace(session)
    return (state.pins[ownerKey(session)]??[]).filter(row=>row.datasetId===state.active)
  })
}
