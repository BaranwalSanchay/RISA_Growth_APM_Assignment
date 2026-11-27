import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {test} from 'node:test'

test('public visitors can open the dashboard and Copilot while the original source stays private',async t=>{
  const code=randomBytes(24).toString('hex')
  const child=spawn(process.execPath,['server/index.ts'],{
    windowsHide:true,
    env:{...process.env,PORT:'0',BIND_HOST:'127.0.0.1',SQLITE_PATH:':memory:',DATABASE_URL:'',PUBLIC_DEMO:'1',DEMO_DISABLED:'0',DEMO_ACCESS_KEY:code,WORKSPACE_ACCOUNTS:'',AI_PROVIDER:'openrouter',OPENROUTER_API_KEY:'test-key',OPENROUTER_MODEL:'openrouter/free'}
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
  assert.equal(settings.ai,true)
  assert.equal((await request('snapshot',{headers:{Cookie:guest}})).status,200)
  assert.equal((await post('chat',guest,{message:'A test question',mode:'invalid'})).status,400)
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
  const withCode=await request('bootstrap',{headers:{'X-Demo-Access-Key':code}})
  assert.equal((await withCode.json()).publicDemo,true)
  assert.equal((await request('source',{headers:{Cookie:cookie(withCode)}})).status,403)
})
