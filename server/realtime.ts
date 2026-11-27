import type {ServerResponse} from 'node:http'
import {createRealtime, rawSql} from '@neon/realtime/server'
import type {Identity} from './db.ts'
import {fail, sha} from './ingestion.ts'

const {DATABASE_URL, NEON_REALTIME_URL, NEON_REALTIME_SECRET}=process.env
const database=DATABASE_URL && URL.parse(DATABASE_URL)
const databaseName=database && decodeURIComponent(database.pathname.slice(1))
const realtimeUrl=NEON_REALTIME_URL && URL.parse(NEON_REALTIME_URL)
const realtimeOptions=databaseName && realtimeUrl && realtimeUrl.protocol==='wss:' && NEON_REALTIME_SECRET
  ? {url:realtimeUrl.href, secret:NEON_REALTIME_SECRET, db:databaseName}
  : null
const activeStreams=new Map<string,number>()
let streamCount=0
let upstream:ReturnType<typeof makeClient>|undefined

function makeClient() {
  if (!realtimeOptions) fail('Live workspace updates are unavailable', 503)
  return createRealtime(realtimeOptions)
}

export const realtimeEnabled=Boolean(realtimeOptions)

export async function streamWorkspaceRevisions(res:ServerResponse,session:Identity,isMember:()=>boolean) {
  const active=activeStreams.get(session.workspace)??0
  if (active>=4 || streamCount>=24) fail('Too many live workspace connections', 429)
  const client=upstream??=makeClient()
  activeStreams.set(session.workspace,active+1)
  streamCount++

  const query=rawSql<{id:string, revision:number, expires:string}>(
    `SELECT workspaces.id, (workspaces.document::jsonb->>'revision')::int AS revision, sessions.expires
     FROM workspaces JOIN sessions ON sessions.workspace=workspaces.id
     WHERE workspaces.id=$1 AND sessions.token_hash=$2 AND sessions.expires>$3`,
    [session.workspace,sha(session.token),Date.now()]
  )
  let subscription:Awaited<ReturnType<typeof client.subscribe>>|undefined
  try {
    const live=await client.subscribe(query)
    subscription=live
    if (res.destroyed) return
    res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store, no-transform'})
    res.write('retry: 5000\n\n')
    await new Promise<void>(resolve=>{
      const lifetime=setTimeout(()=>res.end(),30000)
      res.once('close',()=>{clearTimeout(lifetime);resolve()})
      let sent=-1
      const push:Parameters<typeof live.onChange>[0]=snapshot=>{
        if (res.destroyed || res.writableEnded) return
        if (snapshot.status==='error') {
          res.end('event: unavailable\ndata: {}\n\n')
          return
        }
        if (snapshot.status!=='live' || !snapshot.data) return
        const row=snapshot.data[0]
        if (!row || Number(row.expires)<=Date.now() || !isMember()) {res.end();return}
        if (Number.isSafeInteger(row.revision) && row.revision>sent) {
          sent=row.revision
          res.write(`event: revision\ndata: ${sent}\n\n`)
        }
      }
      live.onChange(push)
      push(live.getSnapshot())
    })
  } catch {
    if (res.headersSent || res.destroyed) {res.end();return}
    fail('Live workspace updates are unavailable',503)
  } finally {
    subscription?.unsubscribe()
    const remaining=(activeStreams.get(session.workspace)??1)-1
    if (remaining) activeStreams.set(session.workspace,remaining)
    else activeStreams.delete(session.workspace)
    if (--streamCount===0) {
      client.close()
      upstream=undefined
    }
  }
}
