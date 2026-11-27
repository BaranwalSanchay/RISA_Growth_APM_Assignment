import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {createHash, randomBytes} from 'node:crypto'
import {once} from 'node:events'
import {readFileSync} from 'node:fs'

for (const key of ['DATABASE_URL','NEON_REALTIME_URL','NEON_REALTIME_SECRET']) {
  assert.ok(process.env[key],`${key} is required for the live Neon smoke test`)
}

let server
const stream = new AbortController()
async function start(hosted=false) {
  server=spawn(process.execPath,[hosted?'server/hosted.ts':'server/index.ts'],{
    windowsHide:true,
    env:{...process.env,PORT:'0',BIND_HOST:'127.0.0.1',DEMO_DISABLED:'0',APP_ORIGIN:'https://neon-smoke.invalid',
      DEMO_ACCESS_KEY:hosted?randomBytes(24).toString('hex'):'',WORKSPACE_ACCOUNTS:''},
    stdio:['ignore','pipe','pipe']
  })
  return new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(new Error('Neon-backed app startup timed out')),30000)
    server.once('error',error=>{clearTimeout(timeout);reject(error)})
    server.once('exit',code=>{clearTimeout(timeout);reject(new Error(`Neon-backed app failed to start (exit ${code})`))})
    server.stdout.on('data',chunk=>{
      const port=chunk.toString().match(/http:\/\/(?:127\.0\.0\.1|0\.0\.0\.0):(\d+)/)?.[1]
      if(port){clearTimeout(timeout);resolve(`http://127.0.0.1:${port}`)}
    })
    server.stderr.resume()
  })
}
async function stop() {
  if(server?.exitCode===null&&server.signalCode===null){
    const exited=once(server,'exit')
    server.kill()
    await exited
  }
}
async function request(origin,path,{cookie,data,signal}={}) {
  const response=await fetch(origin+path,{
    signal:signal??AbortSignal.timeout(15000),
    method:data?'POST':'GET',
    headers:{...(cookie?{Cookie:cookie}:{}),...(data?{'Content-Type':'application/json'}:{})},
    body:data?JSON.stringify(data):undefined
  })
  assert.ok(response.ok,`${path} returned HTTP ${response.status}`)
  return response
}
async function* revisions(response) {
  const decoder=new TextDecoder()
  let pending=''
  for await (const chunk of response.body) {
    pending+=decoder.decode(chunk,{stream:true})
    while(pending.includes('\n\n')) {
      const end=pending.indexOf('\n\n')
      const event=pending.slice(0,end)
      pending=pending.slice(end+2)
      if(event.startsWith('event: unavailable')) throw new Error('Neon Realtime subscription failed upstream')
      if(event.startsWith('event: revision')) yield Number(event.split('\ndata: ')[1])
    }
  }
}

try {
  let origin=await start()
  assert.deepEqual(await (await request(origin,'/health')).json(),{status:'ready'})
  console.log('PASS: the Neon-backed app started and /health returned ready')
  const anon=await fetch(origin+'/api/workspace/revisions',{signal:AbortSignal.timeout(10000)})
  assert.equal(anon.status,401)
  const session=await request(origin,'/api/bootstrap')
  const cookie=session.headers.get('set-cookie').split(';',1)[0]
  const boot=await session.json()
  assert.equal(boot.realtime,true)
  const separate=(await request(origin,'/api/bootstrap')).headers.get('set-cookie').split(';',1)[0]
  const activated=await (await request(origin,'/api/activate',{cookie,data:{id:'plan'}})).json()
  const signal=AbortSignal.any([stream.signal,AbortSignal.timeout(25000)])
  const response=await request(origin,'/api/workspace/revisions',{cookie,signal})
  assert.match(response.headers.get('content-type'),/^text\/event-stream/)
  const updates=revisions(response)
  assert.deepEqual(await updates.next(),{value:activated.revision,done:false})
  const created=await (await request(origin,'/api/plan',{cookie,data:{kind:'task',title:'Neon verification task',due:'2027-01-01',revision:activated.revision}})).json()
  assert.equal(created.revision,activated.revision+1)
  assert.deepEqual(await updates.next(),{value:created.revision,done:false})
  console.log('PASS: Neon Realtime streamed the initial revision and the committed task revision')
  const isolated=await (await request(origin,'/api/plan',{cookie:separate})).json()
  assert.equal(isolated.tasks.length,0)
  assert.equal(isolated.revision,0)
  const separateLive=revisions(await request(origin,'/api/workspace/revisions',{cookie:separate,signal}))
  assert.deepEqual(await separateLive.next(),{value:isolated.revision,done:false})
  await separateLive.return()
  console.log('PASS: anonymous access was denied and the separate workspace received only its own revision')
  stream.abort()
  await stop()
  origin=await start(true)
  const reopened=await (await request(origin,'/api/plan',{cookie})).json()
  assert.equal(reopened.revision,created.revision)
  assert.equal(reopened.tasks.find(task=>task.id===created.record.id)?.title,'Neon verification task')
  console.log('PASS: Postgres retained the workspace session and committed task after a server restart')
  const original=await request(origin,'/api/source',{cookie})
  const manifest=JSON.parse(readFileSync('data/source-manifest.json','utf8'))
  const checksum=createHash('sha256').update(Buffer.from(await original.arrayBuffer())).digest('hex')
  assert.equal(checksum,manifest.sha256)
  console.log('PASS: the hosted entry point served the checksum-verified workbook from private Postgres storage')
} finally {
  stream.abort()
  await stop()
}
