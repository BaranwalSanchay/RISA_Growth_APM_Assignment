
import {readdirSync,readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {loadSource,readJson,sha} from '../server/ingestion.ts'
for(const directory of ['server','scripts','public','tests'])for(const file of readdirSync(directory)){
  if(!/\.(?:ts|js|mjs)$/.test(file))continue
  const result=spawnSync(process.execPath,['--check',directory+'/'+file],{stdio:'inherit',windowsHide:true})
  if(result.status!==0)process.exit(1)
}
const source=loadSource(),manifest=readJson('data/source-manifest.json')
if(Object.keys(source.tables).length!==11||sha(readFileSync(manifest.assignment))!==manifest.assignment_sha256)throw new Error('Source verification failed')
console.log('Production source check passed: TypeScript entrypoints, browser modules, parser and original source hashes.')
