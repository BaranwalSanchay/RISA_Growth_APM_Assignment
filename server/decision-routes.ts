
import {workspace} from './db.ts'
import {findDataset} from './datasets.ts'
import {snapshot} from './analytics.ts'
import {fail} from './ingestion.ts'
import {forecast,forecastBaseline,transferProjection,optimize,experiment,saveExperiment,saveScenario} from './decisions.ts'
export function decisionRoutes({route,json}:Record<string,any>) {
  route('POST','/api/forecast',async({session,req}:any)=>{
    const {inputs,scope={}}=await json(req),state=await workspace(session)
    if(!['historical','plan'].includes(state.active))findDataset(state,state.active)
    const data=await snapshot(session,state,state.active,scope,false)
    const baseline=forecastBaseline(state,state.active,scope)
    return {...forecast(inputs,baseline,state),context:{datasetId:state.active,revision:state.revision,scope:data.scope},evidence:data.evidence.filter(row=>row.key==='strict_showup_rate')}
  })
  route('POST','/api/scenario',async({session,req}:any)=>{
    const input=await json(req)
    return saveScenario(session,input,input.scope??{})
  })
  route('POST','/api/optimize',async({session,req}:any)=>{
    const input=await json(req),state=await workspace(session)
    const dataset=state.datasets.find(row=>row.id===state.active)
    if(!input.channels&&dataset&&dataset.hash!=='historical')fail('Choose a compatible historical data source or enter explicit channel response assumptions.')
    return input.channels?optimize(input):transferProjection(input,state,state.active==='plan'?{}:input.scope??{},dataset?.spend)
  })
  route('GET','/api/experiments',async({session}:any)=>{
    const state=await workspace(session)
    return state.plan.campaigns.filter(row=>!row.archived).map(row=>({id:row.id,name:row.title,record:state.plan.experiments[row.id]??null,decision:experiment(row.id,state.plan.experiments[row.id]),score:row.budget>0&&row.confidence!=null?row.base*row.confidence/(row.budget/1000):null,base:row.base,stretch:row.stretch,budget:row.budget}))
  })
  route('POST','/api/experiments',async({session,req}:any)=>saveExperiment(session,await json(req)))
}
