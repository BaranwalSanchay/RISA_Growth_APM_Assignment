import { createHash } from 'node:crypto'
import { readFileSync, existsSync } from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'

export type Scalar = string | number | boolean | null
export type Row = Record<string, Scalar>
export type Table = { columns: string[], rows: Row[], rowNumbers: number[] }
export type Tables = Record<string, Table>

export const sha = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex')
export function readJson(path: string) { return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')) }
export function fail(message: string, status = 400): never { throw Object.assign(new Error(message), { status }) }
function parserCommand(kind:string) {
  if (!['xlsx','json','csv'].includes(kind)) fail('Choose an XLSX, CSV or JSON file')
  const localPython = process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python'
  const python = process.env.PYTHON_EXECUTABLE || (existsSync(localPython) ? localPython : 'python3')
  return {python,args:['scripts/parse_upload.py',kind]}
}
export function parseUpload(bytes: Buffer, kind: string): Tables {
  const {python,args}=parserCommand(kind)
  const result = spawnSync(python, args, {
    input: bytes, encoding: 'utf8', timeout: 15_000, maxBuffer: 96 * 1024 * 1024, windowsHide: true
  })
  if (result.error) fail('File parser unavailable or exceeded its processing limit', 422)
  if (result.status !== 0) fail(result.stderr.slice(0, 600) || 'Unable to parse the file', 422)
  return JSON.parse(result.stdout)
}
let activeParsers=0
export async function parseUploadBackground(bytes:Buffer,kind:string,signal?:AbortSignal):Promise<Tables> {
  const {python,args}=parserCommand(kind)
  if(activeParsers>=3)fail('File profiler is busy. Retry shortly.',429)
  activeParsers++
  try {
    return await new Promise<Tables>((resolve,reject)=>{
      const child=spawn(python,args,{windowsHide:true,signal:signal?AbortSignal.any([signal,AbortSignal.timeout(15000)]):AbortSignal.timeout(15000)})
      const output:Buffer[]=[], errors:Buffer[]=[]
      let size=0
      child.stdout.on('data',(chunk:Buffer)=>{
        size+=chunk.length
        if(size>96*1024*1024){child.kill();return}
        output.push(chunk)
      })
      child.stderr.on('data',(chunk:Buffer)=>{if(errors.length<8)errors.push(chunk)})
      child.stdin.on('error',()=>{})
      child.on('error',()=>reject(Object.assign(new Error('File parser was cancelled, unavailable or timed out'),{status:422})))
      child.on('close',code=>{
        if(code!==0||size>96*1024*1024){
          reject(Object.assign(new Error(Buffer.concat(errors).toString('utf8').slice(0,600)||'Unable to parse the file within processing limits'),{status:422}))
          return
        }
        try {resolve(JSON.parse(Buffer.concat(output).toString('utf8')))} catch(error) {reject(error)}
      })
      child.stdin.end(bytes)
    })
  } finally {activeParsers--}
}

export const sourceSheets = {
  guide: 'Read me', dictionary: 'Field guide', event: 'Event', targets: 'Targets', campaigns: 'Campaigns',
  campaign_daily: 'Daily Marketing', people: 'People', lead_interactions: 'Interest and Engagement',
  registrations: 'Registrations', registration_history: 'Registration History', checkins: 'Check-ins'
}
const stableKeys: Record<string, string> = {
  campaigns: 'campaign_id', campaign_daily: 'activity_id', people: 'person_id', lead_interactions: 'interaction_id',
  registrations: 'registration_id', registration_history: 'history_id', checkins: 'event_id', targets: 'effective_at'
}
const rowTime: Record<string, string> = {
  targets: 'effective_at', campaigns: 'created_at', campaign_daily: 'activity_date', people: 'first_seen_at',
  lead_interactions: 'occurred_at', registrations: 'registered_at', registration_history: 'effective_at', checkins: 'occurred_at'
}
export function instant(value: Scalar | undefined) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(value)) return NaN
  const day = value.slice(0, 10)
  const normalized = new Date(day)
  if (!Number.isFinite(+normalized) || normalized.toISOString().slice(0, 10) !== day) return NaN
  return Date.parse(value.length === 10 ? value + 'T00:00:00+05:30' : /(?:Z|[+-]\d\d:\d\d)$/.test(value) ? value : value + '+05:30')
}
export function prepareSource(tables: Tables, validateAllReferences=false) {
  const rows: Record<string, Row[]> = Object.create(null)
  const report: Record<string, {raw: number, distinct: number, copies: number, quarantined: {rows: number[], reason: string}[]}> = {}
  for (const [logical, sheet] of Object.entries(sourceSheets)) {
    const table = tables[sheet] ?? tables[logical] ?? {rows: [], rowNumbers: []}
    const key = stableKeys[logical]
    const grouped = new Map<Scalar, {row: Row, number: number}[]>()
    const quarantined = []
    let copies = 0
    for (const [index, row] of table.rows.entries()) {
      const number = table.rowNumbers[index] ?? index + 1
      if ((key && (typeof row[key] !== 'string' || !row[key])) || (rowTime[logical] && !Number.isFinite(instant(row[rowTime[logical]])))) {
        quarantined.push({rows: [number], reason: 'Missing stable ID or invalid source date'})
        continue
      }
      const id = key ? row[key] : number
      const group = grouped.get(id) ?? []
      group.push({row, number})
      grouped.set(id, group)
    }
    rows[logical] = []
    for (const group of grouped.values()) {
      const first = group[0]
      const signature = (row: Row) => JSON.stringify(Object.entries(row).sort(([a], [b]) => a.localeCompare(b)))
      if (group.some(entry => signature(entry.row) !== signature(first.row))) {
        quarantined.push({rows: group.map(entry => entry.number), reason: 'Conflicting duplicate stable ID'})
      } else {
        copies += group.length - 1
        rows[logical].push(first.row)
      }
    }
    report[logical] = {raw: table.rows.length, distinct: rows[logical].length, copies, quarantined}
  }
  const ids = (key: string, field: string) => new Map(rows[key].map(row => [row[field], row]))
  const people = ids('people','person_id')
  const campaigns = ids('campaigns','campaign_id')
  const registrations = ids('registrations','registration_id')
  const sourceRefs = (logical: string) => {
    const table = tables[sourceSheets[logical as keyof typeof sourceSheets]] ?? tables[logical]
    const refs = new Map<Scalar,number[]>()
    table?.rows.forEach((row,index)=>{
      const id=row[stableKeys[logical]], positions=refs.get(id)??[]
      positions.push(table.rowNumbers[index]??index+1)
      refs.set(id,positions)
    })
    return refs
  }
  const historyTies = new Map<string, Set<Scalar>>()
  for (const row of rows.registration_history) {
    const key = JSON.stringify([row.registration_id, instant(row.effective_at)])
    const statuses = historyTies.get(key) ?? new Set()
    statuses.add(row.status)
    historyTies.set(key, statuses)
  }
  for (const logical of Object.keys(stableKeys)) {
    const refs=sourceRefs(logical)
    rows[logical] = rows[logical].filter(row => {
      let reason = ''
      if (logical !== 'people' && row.person_id && !people.has(row.person_id)) reason = 'Unresolved person ID'
      if (logical !== 'campaigns' && (validateAllReferences||campaigns.size) && (row.campaign_id || row.first_campaign_id) && !campaigns.has(row.campaign_id || row.first_campaign_id)) reason = 'Unresolved campaign ID'
      if(validateAllReferences&&['lead_interactions','registrations','registration_history','checkins'].includes(logical)&&!row.person_id)reason='Missing person ID'
      if(validateAllReferences&&logical==='campaign_daily'&&!row.campaign_id)reason='Missing campaign ID'
      if(validateAllReferences&&logical==='registration_history'&&!row.registration_id)reason='Missing registration ID'
      if (logical === 'registration_history' || logical === 'checkins') {
        const registration = registrations.get(row.registration_id)
        if (row.registration_id && (!registration || (row.person_id && registration.person_id !== row.person_id))) reason = 'Unresolved or contradictory registration reference'
        if (logical === 'registration_history' && (historyTies.get(JSON.stringify([row.registration_id, instant(row.effective_at)]))?.size ?? 0) > 1) reason = 'Contradictory registration states at the same timestamp'
      }
      if(reason){
        report[logical].quarantined.push({rows:refs.get(row[stableKeys[logical]])??[],reason})
        if(logical==='registrations')registrations.delete(row.registration_id)
      }
      return !reason
    })
    report[logical].distinct = rows[logical].length
  }
  return {rows, report}
}

function loadOriginal(workbook?: Buffer) {
  const manifest = readJson('data/source-manifest.json')
  const bytes = workbook ?? readFileSync(manifest.workbook)
  if (bytes.length !== manifest.bytes || sha(bytes) !== manifest.sha256) fail('Original workbook checksum mismatch', 500)
  const tables = parseUpload(bytes, 'xlsx')
  if (JSON.stringify(Object.keys(tables)) !== JSON.stringify(manifest.worksheet_names)) fail('Original worksheet registry mismatch', 500)
  return {bytes, tables, hash: manifest.sha256 as string, ...prepareSource(tables)}
}
let original: ReturnType<typeof loadOriginal> | undefined
export const loadSource=(workbook?: Buffer)=>original??=loadOriginal(workbook)

const attendeeLinks=[
  ['people','first_campaign_id','campaigns'],['campaign_daily','campaign_id','campaigns'],
  ...['lead_interactions','registrations','registration_history','checkins'].flatMap(table=>[
    [table,'person_id','people'],[table,'campaign_id','campaigns']
  ]),
  ['registration_history','registration_id','registrations'],['checkins','registration_id','registrations']
]

export function inspectAttendee(tables:Tables) {
  if(Object.keys(tables).length!==Object.keys(sourceSheets).length||!Object.values(sourceSheets).every(name=>Object.hasOwn(tables,name)))return null
  const reference=loadSource()
  if(!Object.values(sourceSheets).every(name=>JSON.stringify(tables[name].columns)===JSON.stringify(reference.tables[name].columns)))return null
  const issues:{sheet:string,field:string,count:number}[]=[]
  for(const {source_table,field,data_type} of reference.rows.dictionary){
    const logical=String(source_table).replace(/\.csv$/,'') as keyof typeof sourceSheets
    const sheet=sourceSheets[logical]
    if(!sheet||!tables[sheet].columns.includes(String(field)))continue
    const column=String(field)
    const count=tables[sheet].rows.filter(row=>{
      const value=row[column]
      if(value==null||value==='')return ['date','datetime','number','boolean'].includes(String(data_type))
      if(data_type==='number')return typeof value!=='number'||!Number.isFinite(value)
      if(data_type==='boolean')return typeof value!=='boolean'
      if(data_type==='date')return typeof value!=='string'||value.length!==10||!Number.isFinite(instant(value))
      if(data_type==='datetime')return typeof value!=='string'||!value.includes('T')||!Number.isFinite(instant(value))
      return typeof value!=='string'
    }).length
    if(count)issues.push({sheet,field:column,count})
  }
  const [event]=tables.Event.rows
  if(tables.Event.rows.length!==1||!event||event.timezone!=='Asia/Kolkata'||event.currency!=='INR'||
    !(instant(event.history_start)<=instant(event.event_starts_at)&&instant(event.event_starts_at)<=instant(event.event_ends_at)&&instant(event.event_ends_at)<instant(event.history_end)+86400000)){
    issues.push({sheet:'Event',field:'coverage, timezone or currency',count:1})
  }
  const prepared=prepareSource(tables,true)
  const relationships=attendeeLinks.map(([left,leftKey,right])=>{
    const leftTable=sourceSheets[left as keyof typeof sourceSheets],rightTable=sourceSheets[right as keyof typeof sourceSheets]
    const rightKey=stableKeys[right],targets=new Set(prepared.rows[right].map(row=>row[rightKey]))
    const values=tables[leftTable].rows.map(row=>row[leftKey]).filter(Boolean)
    const matched=values.filter(value=>targets.has(value)).length
    return {leftTable,leftKey,rightTable,rightKey,cardinality:'many-to-one' as const,matched,unmatched:values.length-matched}
  })
  const keys=Object.entries(stableKeys).map(([logical,key])=>({table:sourceSheets[logical as keyof typeof sourceSheets],key}))
  return {...prepared,issues,keys,relationships}
}

const numberPattern = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/i
export function numeric(value: unknown): number | null {
  if (typeof value === 'string' && numberPattern.test(value.trim())) value = Number(value)
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER ? value : null
}
export function privateField(field: string) {
  return /name|mail|phone|address|person|note|detail|message|secret|token|identifier|id$|hash|credential|ssn/i.test(field)
}
const aliases: Record<string, string[]> = {
  date: ['report_day','date','day','activity_date'], group: ['channel_label','channel','campaign','campaign_label'],
  registrations: ['leads_signed_up','reported_registrations','registrations','signups'],
  visitors: ['verified_visitors','reported_visitors','reported_attendees','attendees'], spend: ['net_inr','spend_inr','net_spend','spend','cost'],
  reach: ['reported_reach','reach'], impressions: ['impressions'], clicks: ['clicks'],
  sessions: ['landing_page_sessions','sessions'], form_starts: ['registration_starts','form_starts'], track: []
}
export const mappingRoles = Object.keys(aliases)
export function profileTables(tables: Tables) {
  return Object.entries(tables).map(([name, table]) => ({
    name, rowCount: table.rows.length, duplicateRows: table.rows.length - new Set(table.rows.map(row => JSON.stringify(table.columns.map(field => row[field] ?? null)))).size,
    fields: table.columns.map(field => {
      const values = table.rows.map(row => row[field] ?? null).filter(value => value !== null && value !== '')
      const distinct = new Set(values).size
      const literalDate = values.length > 0 && values.every(value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(instant(value)))
      const timestamp = !literalDate && values.length > 0 && values.every(value => typeof value === 'string' && value.includes('T') && Number.isFinite(instant(value)))
      const numbers = values.length > 0 && values.every(value => numeric(value) !== null)
      const type = literalDate ? 'date' : timestamp ? 'timestamp' : numbers ? values.every(value => Number.isInteger(numeric(value))) ? 'integer' : 'decimal' : values.length && values.every(value => typeof value === 'boolean') ? 'boolean' : 'string'
      let min: Scalar = null, max: Scalar = null
      if (numbers || literalDate || timestamp) for (const value of values) {
        const comparable = numbers ? numeric(value)! : String(value)
        if (min === null || comparable < min) min = comparable
        if (max === null || comparable > max) max = comparable
      }
      const normalized = field.toLowerCase().replace(/[^a-z0-9]+/g, '_')
      return {field, type, missing: table.rows.length - values.length, distinct, keyCandidate: distinct > 0 && distinct === table.rows.length, min, max,
        suggested: Object.keys(aliases).find(role => aliases[role].includes(normalized)) ?? null,
        sample: privateField(field) ? [] : [...new Set(values)].slice(0, 3).map(value => typeof value === 'string' ? value.slice(0, 100) : value)}
    })
  }))
}
export type Mapping = {table: string, grain: 'generic' | 'daily_aggregate' | 'aggregate' | 'attendee', currency?: string, timezone?: string, fields: Record<string, string>, key?: string}
export function suggestMappings(profile:ReturnType<typeof profileTables>){
  return profile.map(table=>{
    const fields:Mapping['fields']={}
    const ambiguous:string[]=[]
    for(const role of mappingRoles){
      const candidates=table.fields.filter(row=>row.suggested===role&&row.missing<table.rowCount&&
        (role==='date'?['date','timestamp'].includes(row.type):role==='group'?row.type==='string':
          role==='spend'?['integer','decimal'].includes(row.type):row.type==='integer'&&Number(row.min)>=0))
      if(candidates.length===1)fields[role]=candidates[0].field
      if(candidates.length>1)ambiguous.push(role)
    }
    const metrics=Object.keys(fields).filter(role=>!['date','group'].includes(role))
    const currency=fields.spend?.match(/(?:^|[_ -])(inr|usd|eur|gbp)$/i)?.[1].toUpperCase()
    return {table:table.name,grain:metrics.length?(fields.date?'daily_aggregate':'aggregate'):'generic',
      fields:metrics.length?fields:{},currency,ambiguous}
  })
}
export function reportedDate(value:Scalar|undefined,timezone?:string):string|null{
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/.test(value)||!Number.isFinite(instant(value)))return null
  if(value.length===10)return value
  const timestamp=timezone==='UTC'&&!/(?:Z|[+-]\d\d:\d\d)$/.test(value)?Date.parse(value+'Z'):instant(value)
  return new Date(timestamp+(timezone==='UTC'?0:19800000)).toISOString().slice(0,10)
}
export function validateMapping(tables: Tables, mapping: Mapping) {
  if (!mapping || !Object.hasOwn(tables, mapping.table) || !['generic','daily_aggregate','aggregate'].includes(mapping.grain)) fail('Select a supported table and grain')
  const table = tables[mapping.table]
  if (!mapping.fields || typeof mapping.fields !== 'object' || Array.isArray(mapping.fields)) fail('Confirm a field mapping')
  if (mapping.grain === 'generic' && Object.keys(mapping.fields).length) fail('Generic tables cannot publish growth metrics')
  if (mapping.grain === 'daily_aggregate' && !mapping.fields.date) fail('Daily aggregate grain requires a date field')
  if (mapping.fields.spend && !/^[A-Z]{3}$/.test(mapping.currency ?? '')) fail('Confirm the spend currency')
  if (mapping.fields.date && mapping.timezone !== 'Asia/Kolkata' && mapping.timezone !== 'UTC') fail('Confirm the reporting timezone')
  const used = new Set()
  for (const [role, field] of Object.entries(mapping.fields)) {
    if (!mappingRoles.includes(role) || !table.columns.includes(field) || used.has(field)) fail('Each role must map to a distinct known column')
    if(role==='track'&&(!mapping.fields.registrations&&!mapping.fields.visitors||privateField(field)&&!/^event_track(?:_id|_name)?$/i.test(field)))fail('Map a non-sensitive event track and at least one additive registration or visitor count')
    used.add(field)
    for (const row of table.rows) {
      if (row[field] == null || row[field] === '') continue
      if (role === 'group') continue
      if (role === 'track') {
        if(!['string','number'].includes(typeof row[field])||String(row[field]).length>120)fail('Track categories need short display labels or stable codes')
        continue
      }
      if (role === 'date') {
        if (!reportedDate(row[field],mapping.timezone)) fail('Mapped reporting dates must be valid ISO dates or date-times')
      } else {
        const value = numeric(row[field])
        if (value === null || (role !== 'spend' && (!Number.isSafeInteger(value) || value < 0))) fail('Mapped metrics contain invalid numeric values')
      }
    }
  }
  if (mapping.key && (!table.columns.includes(mapping.key) || !/\bid\b|key|_id$/i.test(mapping.key))) fail('Choose a stable ID or key column')
  return mapping
}
export function mappedRows(table: Table, key?: string) {
  if (!key) return {rows: table.rows, copies: 0, conflicts: []}
  const grouped = new Map<Scalar, number[]>()
  const conflicts = []
  let copies = 0
  for (const [index, row] of table.rows.entries()) {
    const id = row[key]
    if (id === null || id === undefined || id === '') {
      conflicts.push({rows: [table.rowNumbers[index]], reason: 'Missing stable ID'})
      continue
    }
    const group = grouped.get(id) ?? []
    group.push(index)
    grouped.set(id, group)
  }
  const rows = []
  for (const indices of grouped.values()) {
    const signature = (index: number) => JSON.stringify(table.columns.map(field => table.rows[index][field] ?? null))
    if (indices.some(index => signature(index) !== signature(indices[0]))) conflicts.push({rows: indices.map(index => table.rowNumbers[index]), reason: 'Conflicting stable ID'})
    else { rows.push(table.rows[indices[0]]); copies += indices.length - 1 }
  }
  return {rows, copies, conflicts}
}
