const slots=8
function hash(id){
  let value=2166136261
  for(const symbol of String(id))value=Math.imul(value^symbol.codePointAt(0),16777619)
  return value>>>0
}
export function categoryStyle(id,catalog=[]){
  const position=catalog.findIndex(item=>item.id===id)
  const index=position<0?hash(id)%slots:position
  const slot=index%slots+1
  return {slot,color:'var(--gc-chart-'+slot+')',pattern:index>=slots}
}
export function seriesStyle(kind,key){
  if(kind==='target')return {color:'var(--gc-target)',dash:'2 5'}
  if(kind==='forecast')return {color:'var(--gc-forecast)',dash:'9 5'}
  return {color:['registrations','registered_people','reported_registrations'].includes(key)?'var(--gc-accent)':'var(--gc-actual)',dash:''}
}
