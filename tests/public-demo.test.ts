import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {test} from 'node:test'

test('public dashboard sessions stay isolated and evaluator features require a code',async t=>{
  const code=randomBytes(24).toString('hex')
  const child=spawn(process.execPath,['server/index.ts'],{
    windowsHide:true,
    env:{...process.env,PORT:'0',BIND_HOST:'127.0.0.1',SQLITE_PATH:':memory:',DATABASE_URL:'',PUBLIC_DEMO:'1',DEMO_DISABLED:'0',DEMO_ACCESS_KEY:code,WORKSPACE_ACCOUNTS:''}
  })
  t.after(()=>{child.kill()})
  const origin=await new Promise<string>((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(new Error('Public demo test server did not start')),15000)
    child.once('error',error=>{clearTimeout(timeout);reject(error)})
    child.once('exit',status=>{clearTimeout(timeout);reject(new Error(`Test server exited with ${status}`))})
    child.stdout.on('data',chunk=>{
      const match=chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
      if(match){clearTimeout(timeout);resolve(match)}
    })
    child.stderr.resume()
  })
  const request=(path:string,options?:RequestInit)=>fetch(origin+'/api/'+path,{signal:AbortSignal.timeout(10000),...options})
  const cookie=(response:Response)=>response.headers.get('set-cookie')!.split(';',1)[0]
  const post=(path:string,Cookie:string,data:object)=>request(path,{method:'POST',headers:{Cookie,'Content-Type':'application/json'},body:JSON.stringify(data)})

  const first=await request('bootstrap')
  assert.equal(first.status,200)
  const guest=cookie(first)
  const settings=await first.json()
  assert.equal(settings.publicDemo,true)
  assert.equal(settings.ai,false)
  assert.equal((await request('snapshot',{headers:{Cookie:guest}})).status,200)
  assert.equal((await post('chat',guest,{message:'A test question'})).status,403)
  assert.equal((await post('upload',guest,{})).status,403)
  assert.equal((await request('source',{headers:{Cookie:guest}})).status,403)
  const fork=await (await post('fork',guest,{id:'historical'})).json()
  assert.ok(fork.id)
  assert.equal((await request('source?dataset='+fork.id,{headers:{Cookie:guest}})).status,403)

  const second=await request('bootstrap')
  assert.equal((await second.json()).active,'historical')
  const reset=await post('reset',guest,{confirm:true})
  assert.equal(reset.status,200)
  const resetGuest=cookie(reset)
  assert.equal((await request('source',{headers:{Cookie:resetGuest}})).status,403)
  assert.equal((await request('bootstrap?evaluator=1',{headers:{Cookie:resetGuest,'X-Demo-Access-Key':'invalid'}})).status,401)
  const authorized=await request('bootstrap?evaluator=1',{headers:{Cookie:resetGuest,'X-Demo-Access-Key':code}})
  assert.equal(authorized.status,200)
  assert.equal((await authorized.json()).publicDemo,false)
  const source=await request('source',{headers:{Cookie:cookie(authorized)}})
  assert.equal(source.status,200)
  await source.body?.cancel()
})
