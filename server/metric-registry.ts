export type Definition = {
  label: string
  formula: string
  source: string
  fields: string[]
  grain: string
  unit: 'count' | 'ratio' | 'currency' | 'hours' | 'days' | 'count/day' | 'currency/day' | 'count/day²'
  direction: 'higher' | 'lower' | 'contextual'
  filters: string[]
  pair?: readonly [string, string]
  requirement?: string
}

function metric(label:string, formula:string, source:string, fields:string, grain:string, unit:Definition['unit']='count', direction:Definition['direction']='contextual', pair?:Definition['pair'], filters=['from','asOf','campaign'], requirement?:string):Definition {
  return {label,formula,source,fields:fields.split(', '),grain,unit,direction,filters,pair,requirement}
}

const daily='Daily Marketing'
const people='People'
const history='Registration History; Registrations'
const engaged='Interest and Engagement; People'
const attendance='Check-ins; People'
const plan='Simulation workspace'
const quality='Import validation'
const report='Registrations; People'
const target='Targets; Daily Marketing'
const r='ratio', c='currency', n='count'
const allFilters=['from','asOf','campaign']

export const metricRegistry:Record<string,Definition> = {
  impressions:metric('Impressions','Sum of reported impressions',daily,'activity_id, activity_date, impressions','campaign-day'),
  clicks:metric('Clicks','Sum of reported clicks',daily,'activity_id, activity_date, clicks','campaign-day'),
  reported_reach:metric('Reported reach','Sum of platform-day reach, which can overlap',daily,'activity_id, activity_date, reported_reach','campaign-day'),
  sessions:metric('Landing-page sessions','Sum of reported landing-page sessions',daily,'activity_id, landing_page_sessions','campaign-day'),
  form_starts:metric('Registration form starts','Sum of reported registration starts',daily,'activity_id, registration_starts','campaign-day'),
  external_people:metric('Identified external people','Distinct external people by first-seen date',people,'person_id, person_type, first_seen_at, first_campaign_id','person',n,'higher'),
  engaged_people:metric('Engaged people','Distinct people in the first-seen cohort with an eligible qualifying interaction',engaged,'person_id, interaction_id, event_type, occurred_at, first_seen_at','person',n,'higher'),
  registered_people:metric('Registered people','Distinct external people by earliest registration',report,'person_id, person_type, registration_id, registered_at, campaign_id','person',n,'higher'),
  confirmed_people:metric('Confirmed people','Registered people with any latest confirmed registration',history,'person_id, registration_id, status, effective_at','person',n,'higher'),
  verified_visitors:metric('Verified visitors','Distinct external people by first eligible verified admission',attendance,'event_id, person_id, person_type, occurred_at, result, verification, campaign_id, event window','person',n,'higher'),
  registered_visitors:metric('Registered visitors','Selected first-registration cohort intersected with external visitors through cutoff','Registrations; Check-ins','registration_id, person_id, registered_at, event_id, occurred_at, result, verification','registration cohort',n,'higher'),
  walk_ins:metric('Walk-ins','Verified visitors without any eligible registration at cutoff','Registrations; Check-ins','person_id, registered_at, occurred_at, result, verification','person'),
  eligible_admission_events:metric('Eligible admissions','Distinct verified external admission events in the event window',attendance,'event_id, person_id, person_type, occurred_at, result, verification','admission event'),
  strict_showup_rate:metric('Registered show-up','Registered visitors / registered people','Registrations; Check-ins','person_id, registered_at, occurred_at, result, verification','registration cohort',r,'higher',['registered_visitors','registered_people']),
  gross_visitor_yield:metric('Gross visitor yield','All verified visitors / registered people','Registrations; Check-ins','person_id, registered_at, occurred_at, result, verification','reporting interval',r,'contextual',['verified_visitors','registered_people']),
  walk_in_share:metric('Walk-in share','Walk-ins / verified visitors','Registrations; Check-ins','person_id, registered_at, occurred_at, result, verification','reporting interval',r,'contextual',['walk_ins','verified_visitors']),
  net_spend_inr:metric('Net marketing spend','Sum of posted debits and signed credits',daily,'activity_id, activity_date, marketing_spend_inr','campaign-day',c),
  cpa:metric('Cost per visitor','Net spend / visitors attributed by first eligible admission',daily+'; Check-ins','marketing_spend_inr, event_id, person_id, campaign_id, verification','reporting interval',c,'lower',['net_spend_inr','verified_visitors']),
  cpr:metric('Cost per registration','Net spend / registered people',daily+'; Registrations','marketing_spend_inr, person_id, registered_at, campaign_id','reporting interval',c,'lower',['net_spend_inr','registered_people']),
  cpm:metric('Cost per thousand impressions','1,000 × spend / impressions',daily,'marketing_spend_inr, impressions','reporting interval',c,'lower'),
  cpc:metric('Cost per click','Spend / clicks',daily,'marketing_spend_inr, clicks','reporting interval',c,'lower',['net_spend_inr','clicks']),
  ctr:metric('Click-through rate','Clicks / impressions',daily,'clicks, impressions','reporting interval',r,'higher',['clicks','impressions']),
  cost_per_session:metric('Cost per session','Spend / landing-page sessions',daily,'marketing_spend_inr, landing_page_sessions','reporting interval',c,'lower',['net_spend_inr','sessions']),
  cost_per_form_start:metric('Cost per form start','Spend / registration form starts',daily,'marketing_spend_inr, registration_starts','reporting interval',c,'lower',['net_spend_inr','form_starts']),
  cost_per_identified:metric('Cost per identified person','Spend / distinct first-seen external people',daily+'; People','marketing_spend_inr, person_id, person_type, first_seen_at, first_campaign_id','reporting interval',c,'lower',['net_spend_inr','external_people']),
  spend_share:metric('Net spend share','Scoped net spend / all-campaign net spend',daily,'marketing_spend_inr, campaign_id','campaign',r),
  registration_share:metric('Registration share','Scoped registrations / all-campaign registrations',report,'person_id, registered_at, campaign_id','campaign',r),
  acquisition_efficiency:metric('Relative acquisition efficiency','Registration share / positive net spend share. Above one indicates more registration share than spend share.',daily+'; '+report,'marketing_spend_inr, person_id, registered_at, campaign_id','campaign',r,'higher',['registration_share','spend_share']),
  identified_conversion:metric('Identified to registered','Registered members of the identified cohort / identified people',people+'; Registrations','person_id, first_seen_at, registered_at, campaign_id','first-seen cohort',r,'higher'),
  signup_dropoff:metric('Identified without registration','Identified cohort size minus registered members',people+'; Registrations','person_id, first_seen_at, registered_at, campaign_id','first-seen cohort',n,'lower'),
  attendance_dropoff:metric('Registered cohort absent','Registered people minus registered visitors once final show-up is available','Registrations; Check-ins','person_id, registered_at, occurred_at, verification','registration cohort',n,'lower'),
  confirmation_rate:metric('Confirmation rate','Confirmed people / registered people',history,'person_id, status, effective_at, registered_at','registration cohort',r,'higher',['confirmed_people','registered_people']),
  cancelled_people:metric('Cancelled people','Registered people classified cancelled after confirmed, waitlisted and interested precedence',history,'person_id, registration_id, status, effective_at','registration cohort',n,'lower'),
  waitlisted_people:metric('Waitlisted people','Registered people classified waitlisted after confirmed precedence',history,'person_id, registration_id, status, effective_at','registration cohort'),
  recovered_confirmations:metric('Recovered confirmations','Registered people with a latest confirmed registration preceded by waitlist or cancellation on that registration',history,'person_id, registration_id, status, effective_at','registration cohort',n,'higher'),
  registration_hours:metric('Time to registration','Mean elapsed hours from eligible first-seen to first registration among registered people',report,'person_id, first_seen_at, registered_at','registration cohort','hours','lower'),
  confirmation_hours:metric('Time to confirmation','Mean hours from first registration to first eligible confirmation across that person’s registrations',history,'person_id, registration_id, registered_at, status, effective_at','registration cohort','hours','lower'),
  engagement_events:metric('Qualifying interactions','Count of page visits, brochure downloads, registration starts, event questions and nurture email clicks from the scoped cohort',engaged,'person_id, interaction_id, event_type, occurred_at, campaign_id, first_seen_at','interaction'),
  repeat_engaged_people:metric('Repeat engaged people','People in the scoped cohort with at least two qualifying interactions',engaged,'person_id, interaction_id, event_type, occurred_at, campaign_id, first_seen_at','person',n,'higher'),
  interaction_intensity:metric('Interactions per engaged person','Qualifying interactions / engaged people',engaged,'person_id, interaction_id, event_type, occurred_at, campaign_id','person',n,'higher',['engagement_events','engaged_people']),
  email_sent:metric('Nurture emails sent','Count of nurture email sent records in the scoped cohort',engaged,'person_id, interaction_id, event_type, occurred_at, campaign_id','interaction'),
  email_opens:metric('Nurture email opens','Count of recorded nurture open events in the scoped cohort',engaged,'person_id, interaction_id, event_type, occurred_at, campaign_id','interaction'),
  email_clicks:metric('Nurture email clicks','Count of recorded nurture click events in the scoped cohort',engaged,'person_id, interaction_id, event_type, occurred_at, campaign_id','interaction'),
  opted_out_people:metric('People with opt-outs','Distinct people with an opt-out event in the scoped cohort',engaged,'person_id, interaction_id, event_type, occurred_at, campaign_id','person',n,'lower'),
  unconverted_engaged_people:metric('Engaged without registration','Engaged people without an eligible registration through cutoff',engaged+'; Registrations','person_id, event_type, occurred_at, registered_at','person',n,'lower'),
  lead_recency_days:metric('Mean lead recency','Mean days since the last qualifying interaction for engaged unregistered people at the end-of-day cutoff',engaged+'; Registrations','person_id, event_type, occurred_at, registered_at','person','days','lower'),
  attendance_contribution:metric('Attendance contribution','Scoped visitors / all-campaign visitors',attendance,'person_id, campaign_id, occurred_at, verification','campaign',r,'higher'),
  relative_cpa:metric('Relative cost per visitor','Scoped CPA / positive all-campaign CPA',daily+'; Check-ins','marketing_spend_inr, person_id, event_id, campaign_id, occurred_at, verification','campaign',r,'lower'),
  registration_momentum:metric('Registration momentum','Change in first registrations versus the preceding seven complete days / preceding seven days',report,'person_id, registered_at, campaign_id','matched weeks',r,'higher'),
  campaign_target_variance:metric('Campaign visitor variance','Reported campaign visitors minus the explicit cumulative reported visitor target','Simulation workspace','campaign_id, visitorTarget, dated reported visitors','campaign',n,'higher',undefined,['campaign']),
  repeat_admissions:metric('Repeat admission events','Scoped verified external admission events after the first eligible visit per person',attendance,'person_id, event_id, occurred_at, result, verification','admission event'),
  returning_visitors:metric('Visitors returning another day','Distinct external people with a scoped verified admission after their first eligible IST day',attendance,'person_id, event_id, occurred_at, result, verification','person'),
  external_attempts:metric('External admission attempts','External check-in events within the event window',attendance,'person_id, event_id, person_type, occurred_at','admission event'),
  admission_exceptions:metric('Admission exceptions','External attempts excluded from verified admissions',attendance,'person_id, event_id, person_type, occurred_at, result, verification','admission event',n,'lower'),
  verification_rate:metric('Verification rate','Verified external admission events / external attempts',attendance,'person_id, event_id, person_type, occurred_at, result, verification','admission event',r,'higher',['eligible_admission_events','external_attempts']),
  people_goal:metric('Identified people goal','Latest effective whole-event target','Targets','effective_at, identified_external_people_goal','event',n,'contextual',undefined,['asOf']),
  registration_goal:metric('Registration goal','Latest effective whole-event target','Targets','effective_at, registration_goal','event',n,'contextual',undefined,['asOf']),
  visitor_goal:metric('Visitor goal','Latest effective whole-event target','Targets','effective_at, unique_external_visitors_goal','event',n,'contextual',undefined,['asOf']),
  budget_inr:metric('Marketing budget','Latest effective whole-event budget','Targets','effective_at, marketing_budget_inr','event',c,'contextual',undefined,['asOf']),
  budget_remaining:metric('Budget remaining','Effective budget minus net spend in the current scope',target,'effective_at, marketing_budget_inr, marketing_spend_inr, activity_date','reporting interval',c),
  budget_utilization:metric('Budget utilization','Scoped net spend / effective whole-event budget',target,'effective_at, marketing_budget_inr, marketing_spend_inr','reporting interval',r,'contextual',['net_spend_inr','budget_inr']),
  visitor_attainment:metric('Visitor goal attainment','Scoped visitors / effective whole-event goal','Targets; Check-ins','effective_at, unique_external_visitors_goal, person_id, verification','reporting interval',r,'higher',['verified_visitors','visitor_goal']),
  people_attainment:metric('Identified goal attainment','Scoped identified people / effective whole-event goal','Targets; People','effective_at, identified_external_people_goal, person_id, first_seen_at','reporting interval',r,'higher',['external_people','people_goal']),
  registration_attainment:metric('Registration goal attainment','Scoped registrations / effective whole-event goal','Targets; Registrations','effective_at, registration_goal, person_id, registered_at','reporting interval',r,'higher',['registered_people','registration_goal']),
  visitor_target_variance:metric('Visitor target variance','Verified visitors minus effective visitor goal for the unfiltered cumulative event','Targets; Check-ins','effective_at, unique_external_visitors_goal, person_id, verification','event',n,'higher',undefined,['asOf']),
  visitor_gap:metric('Visitor target gap','Positive difference between effective goal and observed unique visitors','Targets; Check-ins','effective_at, unique_external_visitors_goal, person_id, verification','event',n,'lower',undefined,['asOf']),
  posted_credits:metric('Posted credits','Absolute value of negative posted spend rows',daily,'activity_id, activity_date, marketing_spend_inr','reporting interval',c),
  posted_debits:metric('Posted debits','Sum of positive posted spend rows',daily,'activity_id, activity_date, marketing_spend_inr','reporting interval',c),
  burn_rate:metric('Daily net burn','Net spend / covered calendar days',daily,'activity_date, marketing_spend_inr, reporting coverage','reporting interval','currency/day'),
  budget_runway:metric('Budget runway','Nonnegative budget remaining / positive daily net burn for the cumulative event',target,'activity_date, marketing_spend_inr, effective_at, marketing_budget_inr','event','days','higher',undefined,['asOf']),
  projected_spend:metric('Projected spend through event close','Net spend to date plus daily net burn times days remaining. Constant pace scenario.',target+'; Event','activity_date, marketing_spend_inr, coverage start, event close','event',c,'contextual',undefined,['asOf']),
  committed_spend:metric('Committed expenditure','Sum of outstanding recorded commitments on active campaigns',plan,'campaign_id, committed','campaign',c,'contextual',undefined,['campaign']),
  marginal_cpa:metric('Measured marginal acquisition cost','Arm costs and verified visitor lift normalized to the treatment sample. Requires a positive lower confidence bound.',plan,'controlCost, treatmentCost, verified-visitor conversions, assignment, independent, mature','experiment',c,'lower',undefined,allFilters,'A mature independent randomized comparison needs verified visitor lift and observed costs for both arms.'),
  registration_pace:metric('Daily registration pace','First registrations / covered calendar days',report,'person_id, registered_at, coverage, campaign_id','reporting interval','count/day','higher'),
  registration_ma7:metric('Seven-day registration average','First registrations on the latest seven complete covered days / seven',report,'person_id, registered_at, coverage, campaign_id','matched week','count/day','higher'),
  registration_acceleration:metric('Change in daily registration pace','Latest seven-day average minus preceding seven-day average, divided by seven days',report,'person_id, registered_at, coverage, campaign_id','matched weeks','count/day²','higher'),
  required_showup:metric('Required registered show-up','Effective visitor goal less observed walk-ins / registrations. Assumes no additional registrations or walk-ins.',report+'; Targets; Check-ins','person_id, registered_at, effective_at, unique_external_visitors_goal, verification','event',r,'contextual',undefined,['asOf']),
  projected_attendance:metric('Saved attendance projection','Capacity-constrained estimate from the latest saved plan scenario',plan,'scenario inputs, method, capacity, saved result','scenario',n,'contextual',undefined,[]),
  forecast_error:metric('Forecast absolute error','Absolute visitor difference for the latest issued scenario with a comparable finalized outcome',plan,'scenario.issuedAt, scenario.eventClose, scenario.result.constrained, scenario.outcome.actual','scenario',n,'lower',undefined,[],'A dated forecast and comparable finalized actual are required.'),
  experiment_control:metric('Control conversion','Converted / eligible in the selected control arm',plan,'campaign_id, control.eligible, control.converted','experiment arm',r),
  experiment_treatment:metric('Treatment conversion','Converted / eligible in the selected treatment arm',plan,'campaign_id, treatment.eligible, treatment.converted','experiment arm',r),
  experiment_lift:metric('Absolute lift','Treatment conversion minus control conversion',plan,'control.eligible, control.converted, treatment.eligible, treatment.converted','experiment',r,'higher'),
  experiment_relative_lift:metric('Relative lift','Absolute lift / control conversion',plan,'control.eligible, control.converted, treatment.eligible, treatment.converted','experiment',r,'higher'),
  experiment_control_sample:metric('Control sample','Eligible control arm participants',plan,'control.eligible','experiment arm'),
  experiment_treatment_sample:metric('Treatment sample','Eligible treatment arm participants',plan,'treatment.eligible','experiment arm'),
  experiment_ci_low:metric('Lift interval lower bound','Lower bound of the 95% Newcombe score interval for independent binomial arms',plan,'assignment, mature, independent participant assignment, control, treatment','experiment',r),
  experiment_ci_high:metric('Lift interval upper bound','Upper bound of the 95% Newcombe score interval for independent binomial arms',plan,'assignment, mature, independent participant assignment, control, treatment','experiment',r),
  experiment_ready:metric('Decision-ready experiments','Recorded experiments with a conclusive rule-based decision gate',plan,'campaign_id, experiment observations, thresholds','campaign'),
  active_tasks:metric('Non-archived tasks','Current non-archived tasks in scope',plan,'task_id, archived, campaign','task',n,'contextual',undefined,['campaign']),
  completed_tasks:metric('Completed tasks','Non-archived tasks with done status',plan,'task_id, archived, status, campaign','task',n,'higher',undefined,['campaign']),
  completion_rate:metric('Task completion rate','Completed / non-archived tasks',plan,'task_id, archived, status, campaign','task',r,'higher',['completed_tasks','active_tasks'],['campaign']),
  overdue_tasks:metric('Overdue tasks','Open tasks due before the current IST day',plan,'task_id, archived, status, due, campaign','task',n,'lower',undefined,['campaign']),
  overdue_rate:metric('Task overdue rate','Overdue / open tasks',plan,'task_id, archived, status, due, campaign','task',r,'lower',undefined,['campaign']),
  blocked_tasks:metric('Blocked tasks','Open tasks with an unresolved dependency',plan,'task_id, depends, status, campaign','task',n,'lower',undefined,['campaign']),
  approved_actions:metric('Approved actions','Approved proposals owned by the current profile',plan,'proposal_id, actor, status','proposal',n,'contextual',undefined,[]),
  decision_hours:metric('Decision turnaround','Mean hours between proposal creation and terminal approval or cancellation',plan,'proposal_id, actor, createdAt, decision time','proposal','hours','lower',undefined,[]),
  duplicate_rate:metric('Exact duplicate rate','Exact stable-ID copies / imported rows on keyed tables',quality,'stable keys, raw row counts, exact copies','dataset version',r,'lower',undefined,[]),
  missing_value_rate:metric('Missing cell rate','Empty cells / inspected source cells, including optional blanks',quality,'column registry, rows','dataset version',r,'lower',undefined,[]),
  mapping_coverage:metric('Mapping coverage','Confirmed semantic fields / supported semantic role slots, or verified required attendee fields / attendee slots',quality,'semantic mapping registry, field guide','dataset version',r,'higher',undefined,[]),
  relationship_errors:metric('Relationship errors','Quarantined unresolved reference rows or unmatched approved relationship keys',quality,'foreign keys, quarantine report, approved relationships','dataset version',n,'lower',undefined,[]),
  data_freshness_days:metric('Observation lag','Calendar days from most recent observed record to current cutoff',quality,'dated observation, cutoff','reporting interval','days','lower'),
  supported_metrics:metric('Available analytical metrics','Count of registered metrics with a numeric result in scope, excluding this counter',quality,'metric registry, dataset capabilities, scope','reporting interval'),
  reported_registrations:metric('Reported registrations','Sum of confirmed additive registration counts','Mapped reporting table','registrations','reported group',n,'higher'),
  reported_visitors:metric('Reported visitors','Sum of confirmed additive visitor counts','Mapped reporting table','visitors','reported group',n,'higher'),
  plan_allocated:metric('Allocated budget','Sum of budgets for scoped active plan campaigns',plan,'campaign_id, budget','campaign',c,'contextual',undefined,['campaign']),
  capacity:metric('Capacity assumption','Effective planned capacity bound',plan,'capacity, effective','event',n,'contextual',undefined,['asOf']),
  track_visitors:metric('Reported track visitors','Additive visitor counts explicitly mapped to event tracks','Mapped reporting table','event track, additive visitors','track',n,'higher'),
  track_registrations:metric('Reported track registrations','Additive registration counts explicitly mapped to event tracks','Mapped reporting table','event track, additive registrations','track',n,'higher'),
}

