
import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync,existsSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {historical,source} from '../server/analytics.ts'
import {loadSource,prepareSource,parseUpload,readJson,sha,type Tables} from '../server/ingestion.ts'
import {queryTable} from '../server/query.ts'
const oracles=readJson('evals/historical-oracles.json')
test('E01 original checksums, all sheets and exact stable-ID copies',()=>{
  const again=loadSource()
  assert.equal(source.hash,again.hash)
  assert.equal(Object.keys(source.tables).length,11)
  const manifest=readJson('data/source-manifest.json')
  assert.equal(sha(readFileSync(manifest.assignment)),manifest.assignment_sha256)
  for(const [key,expected] of Object.entries(oracles.raw_distinct_counts) as [string,{raw:number,distinct:number}][]){
    assert.equal(source.report[key].raw,expected.raw,key)
    assert.equal(again.report[key].distinct,expected.distinct,key)
    assert.equal(again.report[key].quarantined.length,0)
  }
})
test('E02–E04 all five independent historical replays',()=>{
  for(const {as_of,...metrics} of oracles.snapshots){
    const {values}=historical(source.rows,{asOf:as_of})
    for(const [key,value] of Object.entries(metrics))assert.equal(values[key],value,as_of+' '+key)
  }
})
test('E05/E15 stable identity, conflicts, eligibility and mutation',()=>{
  const fixture=readJson('data/fixtures/adversarial-small.json')
  const tables:Tables=Object.fromEntries(Object.entries(fixture).filter(([,value])=>Array.isArray(value)).map(([key,rows]:[string,any])=>[key,{columns:Object.keys(rows[0]),rows,rowNumbers:rows.map((_:unknown,i:number)=>i+1)}]))
  for(const day of ['2025-04-12','2025-04-13']){
    const values=historical(prepareSource(tables).rows,{asOf:day}).values
    for(const [key,value] of Object.entries(fixture.expected[day]))assert.equal(values[key],value,key)
  }
  const checkins=tables.checkins.rows
  const admission={...checkins[0],event_id:'e7',person_id:'p2',occurred_at:'2025-04-13T12:00:00+05:30'}
  checkins.push(admission,admission)
  const values=historical(prepareSource(tables).rows,{asOf:'2025-04-13'}).values
  for(const [key,value] of Object.entries(fixture.expected.mutation_add_verified_p2_on_2025_04_13))assert.equal(values[key],value,key)
  checkins.push({...admission,result:'denied'})
  assert.equal(prepareSource(tables).report.checkins.quarantined.length,1)
})
test('E06–E08 ratios, channel attribution and budget',()=>{
  const {values,byCampaign}=historical(source.rows)
  assert.equal(values.strict_showup_rate,oracles.strict_showup_rate)
  assert.equal(values.gross_visitor_yield,oracles.gross_visitor_yield)
  assert.equal(values.cpa,oracles.overall_cpa)
  assert.equal(values.budget_remaining,26000)
  assert.equal(values.visitor_attainment,oracles.historical_goal_achievement)
  for(const channel of oracles.final_channels){
    const row=byCampaign.find(item=>item.id===channel.id)!
    assert.deepEqual([row.name,row.spend,row.reach,row.registrations,row.visitors],[channel.name,channel.net_spend_inr,channel.reported_reach,channel.registered_people,channel.verified_visitors])
  }
})
test('E19 coverage and unavailable pre-event conversion',()=>{
  assert.equal(historical(source.rows,{asOf:'2026-01-01'}).values.verified_visitors,null)
  assert.equal(historical(source.rows,{asOf:'2025-04-11'}).values.cpa,null)
  assert.equal(historical(source.rows,{asOf:'2025-04-11'}).values.strict_showup_rate,null)
})
test('V03 generic inventory and restricted operations',()=>{
  const tables=parseUpload(readFileSync('data/fixtures/generic-inventory.json'),'json')
  const table=Object.values(tables)[0], group=table.columns.find(field=>/category/i.test(field))!
  const result=queryTable(table,{tableId:'inventory',groupBy:[group],aggregates:[{op:'sum',fieldId:'units',alias:'units_total'}]})
  assert.deepEqual(result.rows.map(row=>[row[group],row.units_total]),[['A',12],['B',3]])
  assert.throws(()=>queryTable(table,{tableId:'inventory',aggregates:[{op:'execute SQL',alias:'x'}]}))
})
test('V30 malformed inputs',()=>{
  assert.throws(()=>parseUpload(Buffer.from('not a zip'),'xlsx'))
  assert.throws(()=>parseUpload(Buffer.from('{"table":[{"nested":{"x":1}}]}'),'json'))
  assert.throws(()=>parseUpload(Buffer.from('x,y\n1,2,3'),'csv'))
  const venv=process.platform==='win32'?'.venv/Scripts/python.exe':'.venv/bin/python'
  const fixture=spawnSync(process.env.PYTHON_EXECUTABLE||(existsSync(venv)?venv:'python3'),['-c',[
    'import io, struct, sys, zipfile',
    'buf = io.BytesIO()',
    'with zipfile.ZipFile(buf, "w") as archive: archive.writestr("xl/workbook.xml", "test fixture")',
    'data = bytearray(buf.getvalue())',
    'offset = data.index(b"PK\\x01\\x02")',
    'struct.pack_into("<I", data, offset + 24, 121 * 1024 * 1024)',
    'sys.stdout.buffer.write(data)'
  ].join('\n')],{windowsHide:true})
  assert.equal(fixture.status,0,fixture.stderr.toString())
  assert.throws(()=>parseUpload(fixture.stdout,'xlsx'),/decompressed size limit/)
})
