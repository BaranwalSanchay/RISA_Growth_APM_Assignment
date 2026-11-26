from pathlib import Path
from datetime import datetime,timedelta
import random, collections, json, zipfile, xml.etree.ElementTree as ET, sys, math, re
from artifact_tool import Workbook, SpreadsheetFile
ROOT=Path(__file__).resolve().parent
SOURCE=Path(sys.argv[1]) if len(sys.argv)>1 else ROOT.parent/'Attendee Dataset(1).xlsx'
NS='{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
BASE=datetime(1899,12,30)
def serial(d): return (d-BASE).total_seconds()/86400

def original():
    with zipfile.ZipFile(SOURCE) as z:
        names=[x.attrib['name'] for x in ET.fromstring(z.read('xl/workbook.xml')).find(NS+'sheets')]
        shared=[''.join(t.text or '' for t in x.iter(NS+'t')) for x in ET.fromstring(z.read('xl/sharedStrings.xml'))] if 'xl/sharedStrings.xml' in z.namelist() else []
        result={}; widths={}
        for i,name in enumerate(names,1):
            root=ET.fromstring(z.read(f'xl/worksheets/sheet{i}.xml')); rows=[]; width={}
            for c in root.findall(NS+'cols/'+NS+'col'):
                for j in range(int(c.get('min')),int(c.get('max'))+1):width[j]=float(c.get('width'))
            for row in root.find(NS+'sheetData'):
                vals=[]
                for c in row:
                    v=c.find(NS+'v'); v=v.text if v is not None else None
                    if c.get('t')=='s': v=shared[int(v)]
                    elif c.get('t')=='inlineStr':v=''.join(t.text or '' for t in c.iter(NS+'t'))
                    elif c.get('t')=='b':v=bool(int(v))
                    elif v is not None:v=float(v)
                    vals.append(v)
                if vals:rows.append(vals)
            result[name]=rows; widths[name]=width
        return result,widths
orig,widths=original(); names=list(orig); H={k:v[0] for k,v in orig.items()}
START=datetime(2025,1,15); END=datetime(2025,4,20); OPEN=datetime(2025,4,12,10); CLOSE=datetime(2025,4,13,20)
# Fixed per-channel acquired lead counts, registration probability, show probability among registrations,
# total net channel spend, target version (people, registrations, attendees, budget), walk-ins.
SCENARIOS=[
 ('01_balanced_growth','CampusFest Balanced Growth',[330,370,230,310,250,180,180],[.78,.70,.65,.82,.83,.72,.74],[.78,.66,.62,.85,.86,.75,.73],[35000,58000,34000,30000,17000,11000,12000],(1800,1400,1000,190000),(1900,1450,1100,205000),45,False,False),
 ('02_paid_acquisition_bottleneck','CampusFest Paid Acquisition Bottleneck',[290,650,330,240,180,140,150],[.77,.34,.48,.83,.84,.72,.70],[.78,.58,.65,.86,.85,.76,.71],[32000,132000,59000,26000,14000,8000,10000],(1900,1300,900,220000),(2050,1400,1000,250000),35,False,False),
 ('03_registration_to_attendance_drop','CampusFest Attendance Conversion',[300,390,250,300,250,160,160],[.84,.88,.78,.89,.90,.78,.82],[.45,.32,.40,.52,.58,.49,.44],[34000,65000,35000,28000,18000,10000,12000],(1750,1400,1100,190000),(1850,1500,1200,210000),30,False,False),
 ('04_referral_and_college_outperformance','CampusFest Community Growth',[360,220,140,540,520,190,180],[.85,.53,.54,.91,.92,.79,.80],[.86,.62,.60,.94,.92,.78,.77],[36000,48000,28000,38000,22000,10000,12000],(1750,1300,900,180000),(2100,1600,1350,200000),70,False,False),
 ('05_late_surge_and_target_revision','CampusFest Late Surge',[300,400,200,390,300,170,160],[.80,.71,.65,.86,.88,.75,.72],[.77,.65,.62,.88,.89,.77,.70],[35000,73000,34000,33000,20000,11000,13000],(1500,1000,750,175000),(2100,1650,1300,225000),65,True,False),
 ('06_walkins_credits_and_repeat_admissions','CampusFest Walk-ins and Credits',[250,260,180,250,220,150,150],[.75,.68,.62,.82,.84,.71,.70],[.76,.62,.60,.85,.86,.74,.70],[28000,52000,31000,23000,16000,8000,9000],(1400,1000,800,180000),(1700,1200,1050,180000),280,False,True),
]

def generate(cfg,seed):
    key,event,counts,regp,showp,budgets,t0,t1,walkins,late,edge=cfg; rng=random.Random(seed)
    data={k:[list(h)] for k,h in H.items()}; data['Read me']=[list(r) for r in orig['Read me']]; data['Read me'][2][1]=f'{event} is a fictional two-day event on 12–13 April 2025. Records cover 15 January–20 April 2025. All people and campaign activity are synthetic.'
    data['Read me'][-1][1]='This Excel workbook contains typed dates and materialized source values. It follows the original attendee workbook schema and contains no formulas or reviewer answers.'
    data['Field guide']=[list(r) for r in orig['Field guide']]; data['Event'].append([event,serial(START),serial(END),serial(OPEN),serial(CLOSE),'Asia/Kolkata','INR',True])
    revision=datetime(2025,3,15,9); data['Targets'] += [[serial(START+timedelta(hours=9)),*t0,'Attendee launch plan'],[serial(revision),*t1,'Attendee revised plan']]
    camps=[list(r) for r in orig['Campaigns'][1:]]; data['Campaigns']+=camps
    firsts=['Aarav','Ananya','Vihaan','Diya','Ishita','Kabir','Riya','Arjun','Meera','Aditi','Dev','Nisha','Sana','Aditya','Kavya','Rohan','Neha','Pranav','Ira','Sahil','Leena','Manav','Tanvi','Yash','Reyansh','Tara']; lasts=['Sharma','Iyer','Verma','Rao','Mehta','Malhotra','Kapoor','Gupta','Chandra','Agarwal','Das','Bose','Singh','Patel','Joshi','Dewan']
    def personname():return rng.choice(firsts)+' '+rng.choice(lasts)
    ids=collections.Counter(); starts=collections.Counter(); leadcounts=collections.Counter();
    def nextid(prefix):ids[prefix]+=1;return f'{prefix}{ids[prefix]:06d}'
    def ts(day,h=9):return day.replace(hour=h,minute=rng.randrange(60),second=rng.randrange(60))
    def namefields(c):return (c[0],c[4],c[8],c[9]) if c else ('','','','')
    def interaction(p,c,dt,typ,detail):
        cn,on,ci,oi=namefields(c); data['Interest and Engagement'].append([p[0],cn,on,serial(dt),typ,detail,nextid('LI'),p[6],ci,oi]);
        if typ=='registration_start':starts[(ci,dt.date())]+=1
    def history(p,c,rid,dt,status):
        cn,on,ci,oi=namefields(c);data['Registration History'].append([p[0],cn,on,serial(dt),status,nextid('RH'),rid,p[6],ci,oi])
    def checkin(p,c,rid,dt,result,verification,source=None):
        cn,on,ci,oi=namefields(c); data['Check-ins'].append([p[0],cn,on,serial(dt),result,verification,source or rng.choice(['scanner','scanner','manual']),nextid('CHK'),p[6],rid,ci,oi])
    def admission_day():return OPEN+timedelta(days=rng.randrange(2),minutes=rng.randint(0,540),seconds=rng.randint(0,59))
    def make_person(c,seen,typ='external',touch='campaign',prefix='E'):
        cn,on,ci,oi=namefields(c);p=[personname(),typ,serial(seen),touch,cn,on,nextid(prefix),ci,oi];data['People'].append(p);return p
    for ix,c in enumerate(camps):
        cstart=BASE+timedelta(days=c[6]); cstart=cstart.replace(hour=0,minute=0,second=0,microsecond=0)
        lastlead=datetime(2025,4,8); span=(lastlead-cstart).days
        for j in range(counts[ix]):
            offset=round(span*(rng.random()**(.35 if late else 1.0))); day=cstart+timedelta(days=offset); seen=ts(day,10);p=make_person(c,seen);leadcounts[(c[8],day.date())]+=1
            interaction(p,c,seen,'page_visit','Viewed the festival information page after identifying themselves.')
            if rng.random()<.62:interaction(p,c,seen+timedelta(minutes=12),'brochure_download','Downloaded the festival programme brochure.')
            if rng.random()<.30:interaction(p,c,seen+timedelta(hours=1),'event_question_submitted','Submitted a question about festival participation.')
            registers=rng.random()<regp[ix]; attempted=registers or rng.random()<.55
            start=seen+timedelta(days=rng.randint(0,min(3,(datetime(2025,4,10)-day).days)),hours=1)
            if attempted:interaction(p,c,start,'registration_start','Started the festival registration form.')
            email=seen+timedelta(hours=2)
            if rng.random()<.78:
                interaction(p,c,email,'nurture_email_sent','Sent a festival programme reminder.')
                if rng.random()<.52:
                    interaction(p,c,email+timedelta(minutes=30),'nurture_email_opened','Opened the nurture email.')
                    if rng.random()<.47:interaction(p,c,email+timedelta(minutes=40),'nurture_email_clicked','Clicked the programme link in the nurture email.')
                if rng.random()<.06:interaction(p,c,email+timedelta(hours=1),'opted_out','Unsubscribed from campaign nurture messages. Registration status is a separate record.')
            if not registers:continue
            rd=start+timedelta(minutes=20);rid=nextid('R');cn,on,ci,oi=namefields(c);data['Registrations'].append([p[0],cn,on,serial(rd),rid,p[6],ci,oi]);history(p,c,rid,rd,'interested')
            willshow=rng.random()<showp[ix]; final='confirmed' if willshow or rng.random()<.70 else rng.choice(['cancelled','waitlisted','interested']); hd=min(rd+timedelta(hours=rng.randint(2,28)),OPEN-timedelta(hours=2));
            if final=='confirmed':history(p,c,rid,hd,'confirmed')
            elif final!='interested':
                if final=='cancelled' and rng.random()<.5:history(p,c,rid,rd+timedelta(minutes=45),'confirmed')
                history(p,c,rid,hd,final)
            if willshow:
                adm=admission_day();
                if rng.random()<.035:checkin(p,c,rid,adm-timedelta(minutes=5),'pending','unverified') if adm- timedelta(minutes=5)>=OPEN else None
                checkin(p,c,rid,adm,'admitted','verified')
                if rng.random()<(.75 if edge else .30):checkin(p,c,rid,adm+timedelta(minutes=20),'admitted','verified')
                if adm.date()==OPEN.date() and rng.random()<(.40 if edge else .16):checkin(p,c,rid,adm+timedelta(days=1),'admitted','verified')
            elif rng.random()<.09:checkin(p,c,rid,admission_day(),rng.choice(['pending','denied','admitted']),'unverified')
    for j in range(walkins):
        adm=admission_day();p=make_person(None,adm,touch='walk_in',prefix='W');checkin(p,None,'',adm,'admitted','verified');
        if rng.random()<(.55 if edge else .16):checkin(p,None,'',adm+timedelta(minutes=15),'admitted','verified')
    for typ,n in [('internal',24),('staff',12),('test',4)]:
        for _ in range(n):
            dt=admission_day();p=make_person(None,dt,typ,'event_access',prefix={'internal':'N','staff':'S','test':'T'}[typ]);checkin(p,None,'',dt,'admitted','verified')
    # Daily anonymous campaign reporting; counts are not globally unique identities.
    for ix,c in enumerate(camps):
        cstart=(BASE+timedelta(days=c[6])).date(); days=[cstart+timedelta(days=i) for i in range((datetime(2025,4,11).date()-cstart).days+1)]; paydays=days[::7]; credit= (3500 if ix==1 else 1500 if ix==4 else 0) if edge else (1000 if ix==2 else 0); gross=budgets[ix]+credit; q,rem=divmod(gross,len(paydays)); pay={d:q+(i<rem) for i,d in enumerate(paydays)}
        for day in days:
            leads=leadcounts[(c[8],day)]; forms=starts[(c[8],day)]; impressions=max(100, int((leads+3)*rng.uniform(120,220)*(2.1 if ix==1 else 1.0))); reach=int(impressions*rng.uniform(.58,.85)); clicks=max(forms+leads, int(impressions*rng.uniform(.018,.045))); sessions=max(forms, int(clicks*rng.uniform(.65,.9))); form_events=max(forms,int(sessions*rng.uniform(.08,.28))); sessions=max(sessions,form_events);clicks=max(clicks,sessions)
            data['Daily Marketing'].append([c[0],c[4],serial(datetime.combine(day,datetime.min.time())),impressions,clicks,reach,sessions,form_events,pay.get(day,0),'paid platform' if ix==1 else 'campaign link analytics',f'AD-{c[8]}-{day:%m%d}',c[8],c[9]])
        if credit:data['Daily Marketing'].append([c[0],c[4],serial(datetime(2025,4,17)),0,0,0,0,0,-credit,'paid platform' if ix==1 else 'campaign link analytics',f'AD-{c[8]}-0417',c[8],c[9]])
    # Exact import retry duplicates deliberately included, preserving all values.
    for sheet,n in [('Daily Marketing',3 if edge else 2),('Registration History',10 if edge else 4),('Check-ins',35 if edge else 20)]:
        data[sheet]+= [list(r) for r in rng.sample(data[sheet][1:],n)]
    for sheet,col in [('Daily Marketing',2),('Interest and Engagement',3),('Check-ins',3)]:
        if sheet=='Interest and Engagement': data[sheet][1:]=sorted(data[sheet][1:],key=lambda r:r[col])
        else: # preserve import retries appended to sorted normal rows
            n={'Daily Marketing':3 if edge else 2,'Check-ins':35 if edge else 20}[sheet];data[sheet][1:-n]=sorted(data[sheet][1:-n],key=lambda r:r[col])
    return data

def verify(data):
    records={s:[dict(zip(H[s],r)) for r in rows[1:]] for s,rows in data.items()};
    def dedup(s,k):
        out={}
        for row in records[s]:
            if row[k] in out:assert row==out[row[k]],(s,row[k])
            out[row[k]]=row
        return list(out.values())
    daily=dedup('Daily Marketing','activity_id');people=dedup('People','person_id');regs=dedup('Registrations','registration_id');hist=dedup('Registration History','history_id');checks=dedup('Check-ins','event_id');ints=dedup('Interest and Engagement','interaction_id');ps={p['person_id']:p for p in people};rs={r['registration_id']:r for r in regs}; cs={r['campaign_id']:r for r in records['Campaigns']}
    for rows in [regs,hist,checks,ints]:
        for r in rows:
            p=ps[r['person_id']]; assert r['person_name']==p['person_name']; t=r.get('registered_at',r.get('effective_at',r.get('occurred_at'))); assert t>=p['first_seen_at'];
            if r.get('campaign_id'):assert r['campaign_name']==cs[r['campaign_id']]['campaign_name'] and r['owner_id']==cs[r['campaign_id']]['owner_id']
            if r.get('registration_id') and rows is not regs:assert rs[r['registration_id']]['person_id']==r['person_id'] and t>=rs[r['registration_id']]['registered_at']
    for r in checks:assert serial(OPEN)<=r['occurred_at']<=serial(CLOSE)
    form_counts=collections.Counter((r['campaign_id'],math.floor(r['occurred_at'])) for r in ints if r['event_type']=='registration_start');daily_starts=collections.Counter()
    for r in daily:
        assert r['impressions']>=r['reported_reach'] and r['impressions']>=r['clicks']>=r['landing_page_sessions']>=r['registration_starts']>=0; daily_starts[(r['campaign_id'],r['activity_date'])]+=r['registration_starts']
    assert all(daily_starts[k]>=v for k,v in form_counts.items())
    def snapshot(date):
        day=serial(datetime.fromisoformat(date)); cutoff=day+1; p={r['person_id'] for r in people if r['person_type']=='external' and r['first_seen_at']<cutoff}; rg=[r for r in regs if r['person_id'] in p and r['registered_at']<cutoff]; regp={r['person_id'] for r in rg}; regids={r['registration_id'] for r in rg}; latest={r['registration_id']:r for r in sorted(hist,key=lambda r:(r['effective_at'],r['history_id'])) if r['registration_id'] in regids and r['effective_at']<cutoff}; valid=[r for r in checks if r['person_id'] in p and r['occurred_at']<cutoff and r['result']=='admitted' and r['verification']=='verified']; first={r['person_id']:r for r in sorted(valid,key=lambda r:(r['occurred_at'],r['event_id']),reverse=True)}; d=[r for r in daily if r['activity_date']<=day]; target=max([r for r in records['Targets'] if r['effective_at']<cutoff],key=lambda r:r['effective_at']); channels=[]
        for ci,c in cs.items():
            visitors=sum(x['campaign_id']==ci for x in first.values()); registered=len({x['person_id'] for x in rg if x['campaign_id']==ci}); spend=sum(x['marketing_spend_inr'] for x in d if x['campaign_id']==ci); leads=sum(x['person_id'] in p and x['first_campaign_id']==ci for x in people); channels.append(dict(campaign_id=ci,campaign=c['campaign_name'],identified=leads,registrations=registered,verified_visitors=visitors,spend=spend,cpa=round(spend/visitors,4) if visitors else None,show_rate=round(visitors/registered,6) if registered and date>='2025-04-13' else None))
        n=len(first); rv=len(set(first)&regp); spend=sum(x['marketing_spend_inr'] for x in d);return dict(date=date,identified_external=len(p),registered_external=len(regp),confirmed_external=len({x['person_id'] for x in latest.values() if x['status']=='confirmed'}),verified_external=n,registered_visitors=rv,walkins=n-rv,verified_external_admission_events=len(valid),net_spend=spend,reported_reach=sum(x['reported_reach'] for x in d),strict_show_rate=round(rv/len(regp),6) if regp and date>='2025-04-13' else None,cpa=round(spend/n,4) if n else None,target={k:target[k] for k in ['target_version','identified_external_people_goal','registration_goal','unique_external_visitors_goal','marketing_budget_inr']},channels=channels)
    return dict(row_counts={s:len(r)-1 for s,r in data.items()},deduplicated_counts={'Daily Marketing':len(daily),'Registration History':len(hist),'Check-ins':len(checks)},snapshots=[snapshot(d) for d in ['2025-03-14','2025-03-15','2025-04-11','2025-04-12','2025-04-13','2025-04-20']])

DATE_FIELDS={'history_start','history_end','activity_date'}; DT_FIELDS={'event_starts_at','event_ends_at','effective_at','created_at','planned_start_at','planned_end_at','first_seen_at','occurred_at','registered_at'}
def export(data,path):
    wb=Workbook.create()
    for name,rows in data.items():
        s=wb.worksheets.add(name); nr,nc=len(rows),len(rows[0]); s.get_range_by_indexes(0,0,nr,nc).values=rows
        s.get_range_by_indexes(0,0,1,nc).format={'fill':'#173B55','font':{'bold':True,'color':'#FFFFFF'},'row_height':22,'vertical_alignment':'center'}
        for j,h in enumerate(rows[0]):
            s.get_range_by_indexes(0,j,1,1).format.column_width=min(106,widths[name].get(j+1,20))
            if nr>1 and h in DATE_FIELDS|DT_FIELDS:s.get_range_by_indexes(1,j,nr-1,1).set_number_format('yyyy-mm-dd' if h in DATE_FIELDS else 'yyyy-mm-dd hh:mm:ss')
        s.freeze_panes.freeze_rows(1)
        if name in ('Read me','Field guide'):
            s.get_range_by_indexes(1,0,nr-1,nc).format.wrap_text=True
            s.get_range_by_indexes(1,0,nr-1,nc).format.row_height=54 if name=='Read me' else 30
    if path.name.startswith('01_'):
        print(wb.inspect({'kind':'table','range':'Targets!A1:F3','include':'values,formulas','table_max_rows':3,'table_max_cols':6}).ndjson[:2000],flush=True)
        try:wb.render({'sheet_name':'Targets','range':'A1:F3','scale':1}).save(str(ROOT/'evaluation'/'preview_targets.png'))
        except Exception as e: print('Render unavailable:',e,flush=True)
    SpreadsheetFile.export_xlsx(wb).save(str(path))

def run(indices=None):
    for i,cfg in enumerate(SCENARIOS):
        if indices is not None and i not in indices:continue
        data=generate(cfg,4420+i); oracle=verify(data); dest=ROOT/'datasets'/(cfg[0]+'.xlsx');export(data,dest); (ROOT/'evaluation'/(cfg[0]+'.json')).write_text(json.dumps(oracle,indent=2),encoding='utf-8'); print(dest.name, dest.stat().st_size, {k:oracle['snapshots'][-1][k] for k in ('identified_external','registered_external','verified_external','walkins','net_spend','strict_show_rate')},flush=True)
if __name__=='__main__':run()
