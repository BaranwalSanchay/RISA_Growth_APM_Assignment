
import {fail,instant,numeric,privateField,type Table,type Scalar,type Row} from './ingestion.ts'
import {ratio,total} from './analytics.ts'
type Aggregate={op:string,fieldId?:string,denominator?:string,alias:string}
type Filter={fieldId:string,op:string,value?:Scalar|Scalar[]}
export type Query={tableId:string,filters?:Filter[],groupBy?:string[],aggregates:Aggregate[],limit?:number,timeBin?:{fieldId:string,unit:string},sort?:{alias:string,direction:string}}
const allowed=['count','countDistinct','sum','avg','min','max','ratio']
const filterOps=['eq','neq','in','gte','lt','between','isNull']
const scalar=(value:unknown):value is Scalar=>value===null||typeof value==='boolean'||typeof value==='string'||(typeof value==='number'&&Number.isFinite(value))
export function queryTable(table:Table,query:Query,redact=false) {
  if(!query||!Array.isArray(query.aggregates)||!query.aggregates.length||query.aggregates.length>10) fail('Choose one to ten supported aggregates')
  const columns=new Set(table.columns.filter(field=>!privateField(field)))
  const field=(name?:string)=>{if(!name||!columns.has(name)) fail('Unknown or private field');return name}
  const groupBy=query.groupBy??[],filters=query.filters??[],time=query.timeBin
  if(!Array.isArray(groupBy)||groupBy.length>3||!Array.isArray(filters)||filters.length>12) fail('Query complexity limit exceeded')
  groupBy.forEach(field)
  if(time){field(time.fieldId);if(!['day','week','month'].includes(time.unit))fail('Unsupported time bin')}
  const aliases=new Set([...groupBy,time?'period':''])
  for(const agg of query.aggregates){
    if(!agg||!allowed.includes(agg.op)||typeof agg.alias!=='string'||!/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(agg.alias)||aliases.has(agg.alias)||['constructor','prototype'].includes(agg.alias)) fail('Invalid aggregate or alias')
    aliases.add(agg.alias)
    if(agg.op!=='count'||agg.fieldId) field(agg.fieldId)
    if(agg.op==='ratio') field(agg.denominator)
  }
  for(const item of filters){
    if(!item||!filterOps.includes(item.op))fail('Unsupported filter')
    field(item.fieldId)
    if(item.op==='between'||item.op==='in'){
      if(!Array.isArray(item.value)||item.value.length>100||!item.value.every(scalar)||(item.op==='between'&&item.value.length!==2))fail('Invalid filter list')
    } else if(item.op!=='isNull'&&!scalar(item.value))fail('Invalid filter value')
  }
  const rows=table.rows.filter(row=>filters.every(({fieldId,op,value})=>{
    const raw=row[fieldId]??null
    const a=numeric(raw)??raw
    const normalized=(b:Scalar)=>numeric(b)??b
    const equals=(b:Scalar)=>a===normalized(b)
    const bound=(b:Scalar,less:boolean)=>{const x=normalized(b);return a!==null&&x!==null&&typeof a===typeof x&&(less?a<x:a>=x)}
    if(op==='isNull')return raw===null||raw===''
    if(op==='eq')return equals(value as Scalar)
    if(op==='neq')return raw!==null&&!equals(value as Scalar)
    if(op==='in')return (value as Scalar[]).some(equals)
    if(op==='between')return bound((value as Scalar[])[0],false)&&bound((value as Scalar[])[1],true)
    return bound(value as Scalar,op==='lt')
  }))
  const grouped=new Map<string,{values:Scalar[],rows:Row[]}>()
  for(const row of rows){
    const values=groupBy.map(key=>row[key]??null)
    if(time){
      const timestamp=instant(row[time.fieldId])
      const date=Number.isFinite(timestamp)?new Date(timestamp+19800000):null
      if(date&&time.unit==='week')date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7)
      values.push(date?.toISOString().slice(0,time.unit==='month'?7:10)??null)
    }
    const key=JSON.stringify(values),group=grouped.get(key)??{values,rows:[]}
    group.rows.push(row)
    grouped.set(key,group)
    if(grouped.size>2000)fail('Too many groups. Add filters.')
  }
  if(!groupBy.length&&!time&&!grouped.size)grouped.set('[]',{values:[],rows:[]})
  const codes=groupBy.map(()=>new Map<Scalar,string>())
  const result=[...grouped.values()].map(group=>{
    const row:Row=Object.create(null)
    groupBy.forEach((field,i)=>{
      const value=group.values[i]
      if(redact&&value!==null&&!codes[i].has(value))codes[i].set(value,'Group '+(codes[i].size+1))
      row[field]=redact&&value!==null?codes[i].get(value)!:value
    })
    if(time)row.period=group.values.at(-1)??null
    for(const {op,fieldId,denominator,alias} of query.aggregates){
      const raw=fieldId?group.rows.map(item=>item[fieldId]).filter(value=>value!=null&&value!==''):[]
      const numbers=raw.map(numeric)
      let value:number|null=null
      if(op==='count')value=fieldId?raw.length:group.rows.length
      else if(op==='countDistinct')value=new Set(raw).size
      else if(numbers.length&&!numbers.includes(null)){
        const actual=numbers as number[]
        if(op==='sum')value=total(actual)
        if(op==='avg')value=total(actual)/actual.length
        if(op==='min')value=actual.reduce((a,b)=>Math.min(a,b))
        if(op==='max')value=actual.reduce((a,b)=>Math.max(a,b))
        if(op==='ratio'){
          const den=group.rows.map(item=>numeric(item[denominator!]))
          if(actual.length===group.rows.length&&!den.includes(null))value=ratio(total(actual),total(den as number[]))
        }
      }
      row[alias]=value
    }
    return row
  })
  if(query.sort){
    const {alias,direction}=query.sort
    if(!aliases.has(alias)||!['asc','desc'].includes(direction))fail('Invalid sort')
    result.sort((a,b)=>a[alias]===b[alias]?0:a[alias]===null?1:b[alias]===null?-1:(typeof a[alias]==='number'&&typeof b[alias]==='number'?Number(a[alias])-Number(b[alias]):String(a[alias]).localeCompare(String(b[alias])))*(direction==='desc'?-1:1))
  }
  const limit=query.limit??100
  if(!Number.isInteger(limit)||limit<1||limit>200)fail('Result limit must be between 1 and 200')
  return {rows:result.slice(0,limit),matched:rows.length,totalRows:table.rows.length,groups:result.length,truncated:result.length>limit,formula:query.aggregates,source:query.tableId}
}
