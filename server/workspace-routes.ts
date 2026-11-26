
import {randomUUID} from 'node:crypto'
import {workspace,mutate,permit,audit,ownerKey,type Dataset,type Identity,type Workspace} from './db.ts'
import {upload,readUpload,commitUpload,findDataset,forkDataset,archiveDataset,deleteDataset,attendeeProfile} from './datasets.ts'
import {snapshot,uploadTable,scopedUploadTable,source,type Scope} from './analytics.ts'
import {parseUpload,profileTables,validateMapping,privateField,numeric,fail,sha,type Row,type Scalar,type Table} from './ingestion.ts'
import {queryTable,type Query} from './query.ts'
import {whole,text,type Input} from './execution.ts'

type Relationship={id:string,leftTable:string,leftKey:string,rightTable:string,rightKey:string,cardinality:'one-to-one'|'many-to-one',matched:number,unmatched:number}
const relationKey=(value:unknown)=>typeof value==='string'&&/(?:^|[_ -])(?:id|key)$|Id$/.test(value)&&!/name/i.test(value)
function inspectRelationship(tables:Record<string,Table>,input:Input):Omit<Relationship,'id'>{
  const left=tables[input.leftTable],right=tables[input.rightTable]
  if(input.leftTable===input.rightTable||!Object.hasOwn(tables,input.leftTable)||!Object.hasOwn(tables,input.rightTable)||!relationKey(input.leftKey)||!relationKey(input.rightKey)||!left.columns.includes(input.leftKey)||!right.columns.includes(input.rightKey))fail('Choose stable keys from two distinct tables')
  const leftKeys=new Set<Scalar>(),rightKeys=new Set<Scalar>()
  let duplicateLeft=false
  for(const row of right.rows){
    const key=row[input.rightKey]
    if(key==null||key==='')continue
    if(rightKeys.has(key))fail('Destination key repeats. Joining these tables would fan out observations.')
    rightKeys.add(key)
  }
  let matched=0
  for(const row of left.rows){
    const key=row[input.leftKey]
    if(key==null||key==='')continue
    if(leftKeys.has(key))duplicateLeft=true
    leftKeys.add(key)
    if(rightKeys.has(key))matched++
  }
  if(!matched)fail('The selected keys have no exact overlap')
  return {leftTable:input.leftTable,leftKey:input.leftKey,rightTable:input.rightTable,rightKey:input.rightKey,cardinality:duplicateLeft?'many-to-one':'one-to-one',matched,unmatched:left.rows.length-matched}
}
export async function aggregateQuery(session:Identity,state:Workspace,input:Input){
  const dataset=findDataset(state,input.dataset??state.active)
  if(dataset.hash==='historical')fail('Use attendee cohort and campaign views for the historical dataset')
  const {tables}=await readUpload(session,dataset.hash)
  const dsl=input.dsl as Query
  if(!dsl||typeof dsl.tableId!=='string'||!Object.hasOwn(tables,dsl.tableId))fail('Choose a known table')
  let table=await uploadTable(session,dataset,dsl.tableId)
  const scope=(input.scope??{}) as Scope
  if(dsl.tableId===dataset.mapping.table)table=scopedUploadTable(table,dataset,scope)
  if(input.relationship){
    const relation=dataset.relationships?.find(row=>row.id===input.relationship)
    if(!relation||relation.leftTable!==dsl.tableId)fail('Relationship has not been approved for this table version')
    const right=await uploadTable(session,dataset,relation.rightTable)
    inspectRelationship({...tables,[dsl.tableId]:table,[relation.rightTable]:right},relation)
    const index=new Map(right.rows.filter(row=>row[relation.rightKey]!=null&&row[relation.rightKey]!=='').map(row=>[row[relation.rightKey],row]))
    const joinColumns=right.columns.filter(field=>field!==relation.rightKey&&!privateField(field)&&!table.columns.includes('related_'+field))
    const joined:Table={...table,columns:[...table.columns,...joinColumns.map(field=>'related_'+field)],rows:table.rows.map(row=>{
      const other=index.get(row[relation.leftKey])
      return {...row,...Object.fromEntries(joinColumns.map(field=>['related_'+field,other?.[field]??null]))}
    })}
    table=joined
  }
  const result=queryTable(table,dsl)
  return {...result,datasetId:dataset.id,version:dataset.version,mappingVersion:dataset.mappingVersion,scope,revision:state.revision,
    evidenceId:sha(JSON.stringify([session.workspace,dataset.id,state.revision,dsl,scope,input.relationship])).slice(0,14)}
}
export async function compareDatasets(session:Identity,state:Workspace,leftId:string,rightId:string,scope:Scope={}){
  const left=await snapshot(session,state,leftId,scope,false),right=await snapshot(session,state,rightId,scope,false)
  const first=state.datasets.find(row=>row.id===leftId),second=state.datasets.find(row=>row.id===rightId)
  const issues=[]
  if(left.kind!==right.kind)issues.push('Distinct identified-person and reported aggregate definitions are incompatible.')
  if(left.currency!==right.currency)issues.push('Currency definitions differ.')
  if(first&&second&&(first.mapping.grain!==second.mapping.grain||first.mapping.timezone!==second.mapping.timezone))issues.push('Confirmed grain or reporting timezone differs.')
  if(left.scope.from!==right.scope.from||left.scope.asOf!==right.scope.asOf||
    (!scope.from&&left.coverage.start!==right.coverage.start))issues.push('Align date coverage and scope before comparing changes.')
  if((scope.from&&(left.coverage.start&&scope.from<left.coverage.start||right.coverage.start&&scope.from<right.coverage.start))||
     (scope.asOf&&(left.coverage.end&&scope.asOf>left.coverage.end||right.coverage.end&&scope.asOf>right.coverage.end)))issues.push('The selected comparison period falls outside one dataset’s coverage.')
  if(left.kind==='upload'&&((first?.mapping.grain==='generic')||(second?.mapping.grain==='generic')))issues.push('Generic tables do not share a confirmed growth metric definition.')
  if(left.kind==='upload'&&(first?.mapping.grain==='aggregate'||second?.mapping.grain==='aggregate')&&(!left.coverage.start||!right.coverage.start)&&first?.family!==second?.family&&first?.parent!==second?.id&&second?.parent!==first?.id)issues.push('Undated aggregate coverage is only comparable across versions of the same data.')
  const compatible=issues.length===0
  const keys=left.kind==='historical'?['registered_people','verified_visitors','net_spend_inr','cpa','cpr']:['reported_registrations','reported_visitors','net_spend_inr','cpa','cpr']
  const compareKeys=compatible?keys:[...new Set([...keys,'registered_people','verified_visitors','reported_registrations','reported_visitors'])]
  return {compatible,issues,left:{id:left.datasetId,name:left.name,scope:left.scope,version:left.version,coverage:left.coverage,currency:left.currency},
    right:{id:right.datasetId,name:right.name,scope:right.scope,version:right.version,coverage:right.coverage,currency:right.currency},
    rows:compareKeys.map(key=>{
      const a=left.values[key]??null,b=right.values[key]??null
      return {key,left:a,right:b,delta:compatible&&a!==null&&b!==null?b-a:null,leftEvidence:left.evidence.find(item=>item.key===key),rightEvidence:right.evidence.find(item=>item.key===key)}
    })}
}
async function editFork(session:Identity,input:Input){
  permit(session,'growth_lead','data_analyst','finance_manager')
  const current=await workspace(session),dataset=findDataset(current,input.id)
  if(current.active!==dataset.id||!dataset.fork)fail('Activate an editable dataset fork',409)
  if(dataset.hash==='historical'||dataset.mapping.grain==='attendee'){
    const campaign=text(input.campaign,'Campaign',30)
    if(campaign==='unattributed'||!(await snapshot(session,current,dataset.id)).campaignOptions.some(row=>row.id===campaign))fail('Unknown attendee campaign')
    const amount=whole(input.amount,'Sandbox spend adjustment',-100_000_000,100_000_000)
    return mutate(session,state=>{
      if(input.revision!==state.revision||state.active!==dataset.id)fail('Dataset changed. Reload before editing.',409)
      const target=findDataset(state,dataset.id),prior=target.spend?.[campaign]??0
      target.spend={...target.spend,[campaign]:amount}
      audit(state,session,'sandbox.spend',prior,{campaign,amount,dataset:dataset.id})
      return {revision:state.revision}
    })
  }
  permit(session,'growth_lead','data_analyst')
  const rowNumber=whole(input.row,'Source row number',1,1_000_001)
  const {tables}=await readUpload(session,dataset.hash)
  const field=text(input.field,'Mapped field',160), role=Object.keys(dataset.mapping.fields).find(key=>dataset.mapping.fields[key]===field)
  if(!role||['date','group'].includes(role)||field===dataset.mapping.key||privateField(field))fail('Choose a mapped numeric observation field')
  const value=numeric(input.value)
  if(value===null)fail('Enter a numeric observation')
  const table=tables[dataset.mapping.table],index=table.rowNumbers.indexOf(rowNumber)
  if(index<0)fail('Source row does not exist')
  const original=table.rows[index][field]
  validateMapping({[dataset.mapping.table]:{columns:table.columns,rowNumbers:[rowNumber],rows:[{...table.rows[index],[field]:value}]}},dataset.mapping)
  return mutate(session,state=>{
    if(input.revision!==state.revision||state.active!==dataset.id)fail('Dataset changed. Reload before editing.',409)
    const target=findDataset(state,dataset.id),patch=target.edits?.[rowNumber]??{}
    const prior=patch[field]??original
    target.edits={...target.edits,[rowNumber]:{...patch,[field]:value}}
    audit(state,session,'sandbox.observation',prior,{rowNumber,field,value,dataset:dataset.id})
    return {revision:state.revision}
  })
}
function alertsFor(state:Workspace,session:Identity,data:Awaited<ReturnType<typeof snapshot>>){
  const read=state.alerts[ownerKey(session)]??[]
  const alerts:Input[]=[]
  const add=(key:string,label:string,detail:string,threshold:string)=>{
    const id=sha(JSON.stringify([data.datasetId,key,threshold])).slice(0,16)
    alerts.push({id,label,detail,threshold,acknowledged:read.includes(id),scope:data.scope,revision:data.revision})
  }
  const spend=data.values.net_spend_inr,cap=data.values.budget_inr
  if(spend!=null&&cap!=null&&cap>0&&spend/cap>=.9)add('budget','Budget '+(spend>cap?'overrun':'watch'),'Posted spend: '+spend+' INR. Approved cap: '+cap+' INR.',spend>cap?'over approved cap':'at least 90% of cap')
  if(data.kind==='plan'){
    const today=new Date(Date.now()+19800000).toISOString().slice(0,10)
    for(const task of state.plan.tasks.filter(row=>!row.archived&&row.status!=='done'&&row.due<today).slice(0,25))add('deadline:'+task.id,'Overdue task',task.title+' · '+task.due,'open after IST due date')
  }
  return alerts
}


export function workspaceRoutes({route,json,body,maxUpload}:Input){
  route('POST','/api/upload',async({session,req,res}:any)=>{
    const encoded=req.headers['x-file-name']
    if(typeof encoded!=='string'||encoded.length>600)fail('Provide a filename')
    let name:string
    try{name=decodeURIComponent(encoded)}catch{fail('Invalid filename')}
    const cancellation=new AbortController()
    if(res)res.once('close',()=>{if(!res.writableEnded)cancellation.abort()})
    return upload(session,name,await body(req,maxUpload),cancellation.signal)
  })
  route('POST','/api/upload/commit',async({session,req}:any)=>{
    const input=await json(req)
    if(input.confirm!==true)fail('Confirm grain, semantics, additive totals and units before committing')
    return commitUpload(session,input.hash,input.mapping,input.activate!==false,input.remapId)
  })
  route('POST','/api/fork',async({session,req}:any)=>forkDataset(session,(await json(req)).id))
  route('POST','/api/dataset/archive',async({session,req}:any)=>{
    const input=await json(req)
    if(input.confirm!==true||typeof input.archived!=='boolean')fail('Confirm the dataset archive or restore action')
    return archiveDataset(session,input.id,input.archived,input.revision)
  })
  route('POST','/api/dataset/delete',async({session,req}:any)=>{
    const input=await json(req)
    if(input.confirm!==true||typeof input.id!=='string'||!Number.isSafeInteger(input.revision))fail('Confirm the exact dataset version before deleting it')
    return deleteDataset(session,input.id,input.revision)
  })
  route('POST','/api/fork/edit',async({session,req}:any)=>editFork(session,await json(req)))
  route('GET','/api/profile-data',async({session,url}:any)=>{
    const state=await workspace(session),id=url.searchParams.get('dataset')||state.active
    if(id==='historical'||state.datasets.find(row=>row.id===id)?.hash==='historical')return {name:'Attendee Dataset.xlsx',hash:source.hash,report:source.report,profile:Object.entries(source.tables).map(([name,table])=>({name,rowCount:table.rows.length,fields:table.columns.map(field=>({field}))})),mapping:null}
    const dataset=findDataset(state,id),raw=await readUpload(session,dataset.hash)
    if(dataset.mapping.grain==='attendee'){
      const attendee=attendeeProfile(raw.tables)
      return {name:dataset.name,hash:dataset.hash,profile:profileTables(raw.tables),mapping:dataset.mapping,attendee,report:attendee?.report,fork:dataset.fork}
    }
    const tables={...raw.tables,[dataset.mapping.table]:await uploadTable(session,dataset)}
    return {name:dataset.name,hash:dataset.hash,profile:profileTables(tables),mapping:dataset.mapping,relationships:dataset.relationships??[],fork:dataset.fork,
      report:{tables:Object.keys(tables).length,retainedRows:Object.values(tables).reduce((sum,table)=>sum+table.rows.length,0)},
      preview:tables[dataset.mapping.table].rows.slice(0,100).map((row,index)=>({row:tables[dataset.mapping.table].rowNumbers[index],...Object.fromEntries(Object.entries(row).filter(([field])=>!privateField(field)))}))}
  })
  route('POST','/api/relationship/preview',async({session,req}:any)=>{
    permit(session,'growth_lead','data_analyst')
    const input=await json(req),state=await workspace(session),dataset=findDataset(state,input.dataset??state.active)
    return inspectRelationship((await readUpload(session,dataset.hash)).tables,input)
  })
  route('POST','/api/relationship/confirm',async({session,req}:any)=>{
    permit(session,'growth_lead','data_analyst')
    const input=await json(req),state=await workspace(session),dataset=findDataset(state,input.dataset??state.active)
    if(input.confirm!==true||dataset.fork)fail('Confirm a relationship on an imported dataset version')
    const proposed=inspectRelationship((await readUpload(session,dataset.hash)).tables,input)
    return mutate(session,current=>{
      if(input.revision!==current.revision)fail('Dataset changed. Preview again.',409)
      const prior=findDataset(current,dataset.id)
      const relationship={...proposed,id:randomUUID()}
      const id=randomUUID()
      const updated={...prior,id,parent:prior.id,mappingVersion:Math.max(...current.datasets.filter(row=>row.family===prior.family&&row.version===prior.version).map(row=>row.mappingVersion))+1,
        relationships:[...(prior.relationships??[]).filter(row=>row.leftTable!==proposed.leftTable||row.rightTable!==proposed.rightTable),relationship]}
      current.datasets.unshift(updated)
      current.active=id
      audit(current,session,'relationship.confirm',prior.id,{id,relationship})
      return updated
    })
  })
  route('POST','/api/query',async({session,req}:any)=>aggregateQuery(session,await workspace(session),await json(req)))
  route('POST','/api/compare',async({session,req}:any)=>{
    const input=await json(req)
    return compareDatasets(session,await workspace(session),input.left,input.right,input.scope??{})
  })
  route('GET','/api/alerts',async({session,url}:any)=>{
    const state=await workspace(session)
    const data=await snapshot(session,state,state.active,Object.fromEntries(url.searchParams),false)
    return alertsFor(state,session,data)
  })
  route('POST','/api/alerts',async({session,req}:any)=>{
    const input=await json(req),state=await workspace(session)
    const current=await snapshot(session,state,state.active,input.scope??{},false)
    if(!alertsFor(state,session,current).some(item=>item.id===input.id))fail('Alert is outside the current scope',404)
    return mutate(session,updated=>{
      if(updated.revision!==state.revision)fail('Alert scope changed. Reload the current signals.',409)
      const key=ownerKey(session)
      updated.alerts[key]=[...new Set([...(updated.alerts[key]??[]),input.id])].slice(-300)
      return {acknowledged:true}
    })
  })
}
