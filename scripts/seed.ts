import { mkdirSync, writeFileSync } from 'node:fs'
import { loadSource, readJson, sha } from '../server/ingestion.ts'
import { readFileSync } from 'node:fs'
const source = loadSource()
const manifest = readJson('data/source-manifest.json')
if (sha(readFileSync(manifest.assignment)) !== manifest.assignment_sha256) throw new Error('Assignment checksum differs')
mkdirSync('.runtime', {recursive:true})
writeFileSync('.runtime/source-report.json', JSON.stringify({hash:source.hash, sheets:Object.keys(source.tables), tables:source.report},null,2))
console.log(JSON.stringify(source.report,null,2))
