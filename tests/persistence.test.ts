
import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,rmSync,rmdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

test('E25 workspace records and session reopen after a Node process restart',()=>{
  const directory=mkdtempSync(join(tmpdir(),'risa-db-test-'))
  const env={...process.env,SQLITE_PATH:join(directory,'workspace.sqlite'),DATABASE_URL:'',DEMO_DISABLED:'0'}
  const run=(script:string,overrides:NodeJS.ProcessEnv={})=>{
    const result=spawnSync(process.execPath,['--input-type=module','-e',script],{env:{...env,...overrides},encoding:'utf8',windowsHide:true})
    assert.equal(result.status,0,result.stderr)
    return result.stdout.trim()
  }
  try{
    const token=run("import {openDemo,mutate} from './server/db.ts'; const user=await openDemo(); await mutate(user,state=>{state.plan.tasks.push({id:'restart-test',title:'Persisted verification task'})}); console.log(user.token)")
    assert.equal(run("import {identity,workspace} from './server/db.ts'; const user=await identity(process.env.FIXTURE_TOKEN); console.log((await workspace(user)).plan.tasks[0].title)",{FIXTURE_TOKEN:token}),'Persisted verification task')
  }finally{
    for(const suffix of ['', '-wal', '-shm'])rmSync(join(directory,'workspace.sqlite'+suffix),{force:true})
    rmdirSync(directory)
  }
})
