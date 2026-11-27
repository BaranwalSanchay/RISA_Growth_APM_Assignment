import { DatabaseSync } from 'node:sqlite'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { randomBytes, randomUUID } from 'node:crypto'
import { fail, sha, readJson, type Mapping } from './ingestion.ts'

type Param = string | number | Buffer
type RecordValue = Record<string, any>
type Database = {
  run(sql: string, ...args: Param[]): Promise<number>
  one(sql: string, ...args: Param[]): Promise<RecordValue | undefined>
  releaseUpload(document:string, workspace:string, serial:number, hash:string):Promise<number>
}
const updateWorkspace='UPDATE workspaces SET serial=serial+1,document=? WHERE id=? AND serial=?'

async function connect(): Promise<Database> {
  const schema = readFileSync('migrations/001.sql','utf8')
  if (process.env.DATABASE_URL) {
    const moduleName = 'pg'
    const {Pool} = (await import(moduleName)).default
    const connectionString=(url:string)=>url.replace(/([?&]sslmode=)require(?=&|$)/,'$1verify-full')
    const pool = new Pool({connectionString:connectionString(process.env.DATABASE_URL), connectionTimeoutMillis:10000, max:8, allowExitOnIdle:true})
    pool.on('error',()=>console.error('An idle PostgreSQL connection closed'))
    if (process.env.DATABASE_URL_UNPOOLED) {
      const migrations=new Pool({connectionString:connectionString(process.env.DATABASE_URL_UNPOOLED), connectionTimeoutMillis:10000, max:1})
      try {await migrations.query(schema)} finally {await migrations.end()}
    } else {
      await pool.query(schema)
    }
    const translated = (sql: string) => { let index = 0; return sql.replace(/\?/g, () => '$' + (++index)) }
    return {
      async run(sql, ...args) { return (await pool.query(translated(sql), args)).rowCount ?? 0 },
      async one(sql, ...args) { return (await pool.query(translated(sql), args)).rows[0] },
      async releaseUpload(document,id,serial,hash){
        const result=await pool.query(translated(`WITH changed AS (${updateWorkspace} RETURNING id),
          released AS (DELETE FROM uploads WHERE workspace IN (SELECT id FROM changed) AND hash=?)
          SELECT id FROM changed`),[document,id,serial,hash])
        return result.rowCount??0
      }
    }
  }
  const path = process.env.SQLITE_PATH || '.runtime/campusfest.sqlite'
  if (path !== ':memory:' && !existsSync(dirname(path))) mkdirSync(dirname(path), {recursive:true})
  const db = new DatabaseSync(path)
  db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON')
  db.exec(schema)
  return {
    async run(sql, ...args) { return Number(db.prepare(sql).run(...args).changes) },
    async one(sql, ...args) { return db.prepare(sql).get(...args) as RecordValue | undefined },
    async releaseUpload(document,id,serial,hash){
      db.exec('BEGIN IMMEDIATE')
      try{
        const updated=Number(db.prepare(updateWorkspace).run(document,id,serial).changes)
        if(updated)db.prepare('DELETE FROM uploads WHERE workspace=? AND hash=?').run(id,hash)
        db.exec('COMMIT')
        return updated
      }catch(error){db.exec('ROLLBACK');throw error}
    }
  }
}

export const db = await connect()
export const roles = ['growth_lead','campaign_manager','data_analyst','finance_manager','operations_lead'] as const
export type Role = typeof roles[number]
export type Dataset = {id: string, family: string, version: number, mappingVersion: number, name: string, hash: string, mapping: Mapping, fork?: boolean, archived?: boolean, parent?: string, edits?: Record<string, Record<string, string | number | null>>, spend?: Record<string,number>, relationships?: {id:string,leftTable:string,leftKey:string,rightTable:string,rightKey:string,cardinality:'one-to-one'|'many-to-one',matched:number,unmatched:number}[]}
export type Workspace = ReturnType<typeof seedWorkspace>
export type Identity = { workspace: string, actor: Role, token: string, subject?: string }

export function seedWorkspace() {
  const defaults = readJson('data/strategy-defaults.json')
  return {
    revision: 0, active: 'historical', datasets: [] as Dataset[],
    plan: {
      cap: defaults.budget_cap as number, capacity: defaults.capacity_provisional as number,
      defaults:defaults.scenarios as Record<string,{reach:number,registrations:number,visitors:number}>,
      campaigns: defaults.bets.map((bet: RecordValue) => ({...bet, title: bet.name, owner: 'campaign_manager', status:'planned', channel:bet.type, min:0, max:defaults.budget_cap, archived:false})) as RecordValue[],
      tasks: [] as RecordValue[], ledger: [] as RecordValue[], observations: [] as RecordValue[],
      experiments: {} as Record<string,RecordValue>, goals: [] as RecordValue[], scenarios: [] as RecordValue[]
    },
    preferences: {} as Record<string, RecordValue>, approvals: {} as Record<string,RecordValue>,
    audit: [] as RecordValue[], chats: {} as Record<string,RecordValue[]>, pins: {} as Record<string,RecordValue[]>,
    chatTitles: {} as Record<string,Record<string,string>>,
    alerts: {} as Record<string,string[]>
  }
}

export const isPublicDemo=(session:Identity)=>session.workspace.startsWith('public:')

export async function openDemo(actor:Role='growth_lead',publicAccess=false): Promise<Identity> {
  if (process.env.DEMO_DISABLED === '1') fail('Evaluator demo is disabled', 503)
  const workspace = (publicAccess?'public:':'')+randomUUID()
  await db.run('INSERT INTO workspaces(id,document) VALUES (?,?)', workspace, JSON.stringify(seedWorkspace()))
  return newSession(workspace,actor)
}
export async function newSession(workspace: string, actor: Role, subject?: string) {
  const token = randomBytes(32).toString('base64url')
  await db.run('INSERT INTO sessions(token_hash,workspace,actor,expires) VALUES (?,?,?,?)',sha(token),workspace,actor,Date.now() + 7 * 86400000)
  if(subject) await db.run('INSERT INTO account_sessions(token_hash,subject) VALUES (?,?)',sha(token),subject)
  return {workspace,actor,token,subject}
}
export async function identity(token: string): Promise<Identity | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null
  const row = await db.one('SELECT sessions.workspace,sessions.actor,account_sessions.subject FROM sessions LEFT JOIN account_sessions ON account_sessions.token_hash=sessions.token_hash WHERE sessions.token_hash=? AND expires>?',sha(token),Date.now())
  return row && roles.includes(row.actor) ? {workspace:row.workspace, actor:row.actor, token, subject:row.subject??undefined} : null
}
export async function logout(session: Identity) {
  await db.run('DELETE FROM sessions WHERE token_hash=?',sha(session.token))
}
export async function workspace(session: Identity): Promise<Workspace> {
  const row = await db.one('SELECT document FROM workspaces WHERE id=?', session.workspace)
  if (!row) fail('Workspace unavailable', 404)
  return JSON.parse(row.document)
}
export async function mutate<T>(session: Identity, change: (state: Workspace) => T, options:{
  requireUpload?:string
  releaseUpload?:(state:Workspace)=>string|undefined
}={}): Promise<T> {
  for (let attempt=0; attempt<6; attempt++) {
    const row = await db.one('SELECT serial,document FROM workspaces WHERE id=?', session.workspace)
    if (!row) fail('Workspace unavailable', 404)
    if(options.requireUpload&&!await db.one('SELECT hash FROM uploads WHERE workspace=? AND hash=?',session.workspace,options.requireUpload))fail('Upload not found in this workspace',404)
    const state = JSON.parse(row.document) as Workspace
    const result = change(state)
    const document=JSON.stringify(state), release=options.releaseUpload?.(state)
    const updated=release?await db.releaseUpload(document,session.workspace,row.serial,release):
      await db.run(updateWorkspace,document,session.workspace,row.serial)
    if (updated === 1) return result
  }
  fail('Concurrent change. Refresh and retry.',409)
}
export function audit(state: Workspace, session: Identity, action: string, before: unknown, after: unknown) {
  state.revision++
  state.audit.unshift({id:randomUUID(), at:new Date().toISOString(), actor:session.actor, action, before, after, revision:state.revision})
}
export function permit(session: Identity, ...allowed: Role[]) {
  if (!allowed.includes(session.actor)) fail('Your workspace role cannot perform this action',403)
}


export const ownerKey=(session:Identity)=>session.subject?'account:'+session.subject:session.actor
