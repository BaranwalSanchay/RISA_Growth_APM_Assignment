import { db, workspace, mutate, permit, audit, type Dataset, type Identity, type Workspace } from './db.ts'
import { randomUUID } from 'node:crypto'
import { fail, parseUploadBackground, sha, profileTables, suggestMappings, validateMapping, mappedRows, inspectAttendee, type Mapping, type Tables } from './ingestion.ts'

export function attendeeProfile(tables:Tables) {
  const detected=inspectAttendee(tables)
  if(!detected)return null
  const {report,issues,keys,relationships}=detected
  return {report,issues,keys,relationships}
}

export const MAX_UPLOAD = 25 * 1024 * 1024
export async function upload(session: Identity, incomingName: string, bytes: Buffer,signal?:AbortSignal) {
  permit(session,'growth_lead','data_analyst')
  const name = incomingName.replace(/[^\p{L}\p{N} ._()-]/gu,'_').slice(0,150)
  if (!name || !bytes.length || bytes.length > MAX_UPLOAD) fail('Upload must be 1 byte to 25 MB', 413)
  const hash = sha(bytes)
  const existing = await db.one('SELECT name,parsed FROM uploads WHERE workspace=? AND hash=?',session.workspace,hash)
  if(!existing){
    const count=await db.one('SELECT COUNT(*) AS total FROM uploads WHERE workspace=?',session.workspace)
    if(Number(count?.total)>=20)fail('This workspace has reached its twenty-file upload limit',409)
  }
  const tables = existing ? JSON.parse(existing.parsed) as Tables : await parseUploadBackground(bytes,name.split('.').pop()?.toLowerCase() ?? '',signal)
  if(signal?.aborted)fail('Upload cancelled',422)
  if (!existing) await db.run('INSERT INTO uploads(workspace,hash,name,bytes,parsed,created) VALUES (?,?,?,?,?,?) ON CONFLICT(workspace,hash) DO NOTHING',
    session.workspace,hash,name,bytes,JSON.stringify(tables),Date.now())
  const profile=profileTables(tables),suggestions=suggestMappings(profile)
  return {hash,name:existing?.name ?? name,profile,suggestions,attendee:attendeeProfile(tables)}
}
export async function readUpload(session: Identity, hash: string) {
  const record = await db.one('SELECT name,bytes,parsed FROM uploads WHERE workspace=? AND hash=?',session.workspace,hash)
  if (!record) fail('Upload not found in this workspace',404)
  return {name:record.name as string, bytes:record.bytes as Uint8Array, tables:JSON.parse(record.parsed) as Tables}
}
export async function commitUpload(session: Identity, hash: string, mapping: Mapping, activate: boolean, remapId?: string) {
  permit(session,'growth_lead','data_analyst')
  const raw = await readUpload(session,hash)
  const attendee=mapping?.grain==='attendee'?attendeeProfile(raw.tables):null
  if(mapping?.grain==='attendee'){
    if(!attendee||attendee.issues.length)fail('Attendee workbook does not meet the validated source schema. Review the import profile.',422)
    mapping={table:'Event',grain:'attendee',fields:{},currency:'INR',timezone:'Asia/Kolkata'}
  }else validateMapping(raw.tables,mapping)
  const importReport = attendee?{
    copies:Object.values(attendee.report).reduce((sum,table)=>sum+table.copies,0),
    conflicts:Object.values(attendee.report).flatMap(table=>table.quarantined)
  }:mappedRows(raw.tables[mapping.table],mapping.key)
  return mutate(session,state => {
    const existing = state.datasets.find(item => !item.fork && item.hash === hash && !remapId &&
      (item.mapping.grain==='attendee')===(mapping.grain==='attendee'))
    if (existing) {
      if(activate&&existing.archived){
        existing.archived=false
        audit(state,session,'dataset.restore',true,{id:existing.id})
      }
      if (activate && state.active !== existing.id) {
        const old = state.active
        state.active = existing.id
        audit(state,session,'dataset.activate',old,existing.id)
      }
      return {dataset:existing, reused:true, report:{copies:importReport.copies, quarantined:importReport.conflicts}}
    }
    const previous = remapId ? findDataset(state,remapId) : state.datasets.find(item => !item.fork && item.name === raw.name)
    if (previous?.fork || (remapId && previous?.hash !== hash)) fail('Only imported mappings can be versioned')
    const family = previous?.family ?? randomUUID()
    const familyMembers = state.datasets.filter(item => item.family === family)
    const dataset: Dataset = {
      id:randomUUID(),family,version:remapId ? previous!.version : Math.max(0,...familyMembers.map(item=>item.version))+1,
      mappingVersion:remapId ? Math.max(...familyMembers.filter(item=>item.version===previous!.version).map(item=>item.mappingVersion))+1 : 1,
      name:raw.name,hash,mapping,parent:previous?.id
    }
    state.datasets.unshift(dataset)
    if (activate) state.active = dataset.id
    audit(state,session,'dataset.commit',null,{id:dataset.id,hash,version:dataset.version,mappingVersion:dataset.mappingVersion})
    return {dataset, reused:false, report:{copies:importReport.copies,quarantined:importReport.conflicts}}
  },{requireUpload:hash})
}
export function findDataset(state: Workspace, id: string) {
  const dataset = state.datasets.find(item => item.id === id)
  if (!dataset) fail('Dataset not found in this workspace',404)
  return dataset
}
export function activateDataset(session: Identity,id:string) {
  return mutate(session,state => {
    if (!['historical','plan'].includes(id)&&findDataset(state,id).archived)fail('Restore this archived version before activating it',409)
    if (state.active !== id) {
      const before = state.active
      state.active = id
      audit(state,session,'dataset.activate',before,id)
    }
    return {active:state.active,revision:state.revision}
  })
}
export function archiveDataset(session:Identity,id:string,archived:boolean,revision:number){
  permit(session,'growth_lead','data_analyst')
  return mutate(session,state=>{
    if(revision!==state.revision)fail('Workspace changed. Reload before updating the dataset.',409)
    const dataset=findDataset(state,id)
    const before=Boolean(dataset.archived)
    if(before===archived)return {dataset,active:state.active,revision:state.revision}
    dataset.archived=archived
    if(archived&&state.active===id)state.active='historical'
    audit(state,session,archived?'dataset.archive':'dataset.restore',before,{id,archived})
    return {dataset,active:state.active,revision:state.revision}
  })
}
export async function deleteDataset(session:Identity,id:string,revision:number){
  permit(session,'growth_lead','data_analyst')
  if(['historical','plan'].includes(id))fail('Only uploaded dataset versions and their forks can be deleted',403)
  const {hash}=findDataset(await workspace(session),id)
  if(hash==='historical')fail('Only uploaded dataset versions and their forks can be deleted',403)
  return mutate(session,state=>{
    if(revision!==state.revision)fail('Workspace changed. Reload before deleting the dataset.',409)
    const dataset=findDataset(state,id)
    if(state.datasets.some(row=>row.parent===id))fail('Delete the versions or forks derived from this dataset first, or archive it.',409)
    state.datasets=state.datasets.filter(row=>row.id!==id)
    if(state.active===id)state.active='historical'
    for(const preference of Object.values(state.preferences)){
      const views=Array.isArray(preference.views)?preference.views.filter(row=>row.dataset!==id):[]
      const comparisons=Array.isArray(preference.comparisons)?preference.comparisons.filter(row=>row.left!==id&&row.right!==id):[]
      const hasChartViews=preference.chartViews&&Object.hasOwn(preference.chartViews,id)
      if(views.length!==(preference.views?.length??0)||comparisons.length!==(preference.comparisons?.length??0)||hasChartViews){
        preference.views=views
        preference.comparisons=comparisons
        if(hasChartViews)delete preference.chartViews[id]
        preference.revision++
      }
    }
    for(const [owner,rows] of Object.entries(state.chats))state.chats[owner]=rows.filter(row=>row.datasetId!==id)
    for(const [owner,rows] of Object.entries(state.pins))state.pins[owner]=rows.filter(row=>row.datasetId!==id)
    for(const titles of Object.values(state.chatTitles??{}))for(const key of Object.keys(titles)){
      if(key.startsWith(id+':'))delete titles[key]
    }
    audit(state,session,'dataset.delete',{id,hash,family:dataset.family,version:dataset.version,mappingVersion:dataset.mappingVersion},null)
    return {active:state.active,revision:state.revision}
  },{releaseUpload:state=>state.datasets.some(row=>row.hash===hash)?undefined:hash})
}
export function forkDataset(session: Identity,id:string) {
  permit(session,'growth_lead','data_analyst')
  return mutate(session,state => {
    let fork: Dataset
    if (id === 'historical') {
      fork={id:randomUUID(),family:randomUUID(),version:1,mappingVersion:1,name:'CampusFest 2025 sandbox', hash:'historical',mapping:{table:'',grain:'generic',fields:{}},fork:true,parent:id,spend:{}}
    } else {
      const base = findDataset(state,id)
      if(base.archived)fail('Restore this archived version before forking it',409)
      fork={...structuredClone(base),id:randomUUID(),family:randomUUID(),name:base.name+' · sandbox',fork:true,parent:id,edits:base.edits ?? {}}
    }
    state.datasets.unshift(fork)
    state.active = fork.id
    audit(state,session,'dataset.fork',id,fork.id)
    return fork
  })
}
