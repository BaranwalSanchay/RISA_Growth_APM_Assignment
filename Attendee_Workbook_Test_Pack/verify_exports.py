from pathlib import Path
import json,zipfile,xml.etree.ElementTree as ET, sys
from collections import Counter
ROOT=Path(__file__).resolve().parent
NS='{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
def read(path):
 with zipfile.ZipFile(path) as z:
  assert z.testzip() is None
  names=[x.attrib['name'] for x in ET.fromstring(z.read('xl/workbook.xml')).find(NS+'sheets')]; ss=[''.join(t.text or '' for t in x.iter(NS+'t')) for x in ET.fromstring(z.read('xl/sharedStrings.xml'))] if 'xl/sharedStrings.xml' in z.namelist() else []
  sheets={}
  for i,name in enumerate(names,1):
   root=ET.fromstring(z.read(f'xl/worksheets/sheet{i}.xml')); rows=[]
   for row in root.find(NS+'sheetData'):
    vs=[]
    for c in row:
     col=0
     for char in c.get('r',''):
      if not char.isalpha():break
      col=col*26+ord(char.upper())-64
     if col<1:continue
     while len(vs)<col-1:vs.append(None)
     v=c.find(NS+'v'); v=v.text if v is not None else None
     if c.get('t')=='s': v=ss[int(v)]
     elif c.get('t')=='inlineStr': v=''.join(t.text or '' for t in c.iter(NS+'t'))
     elif c.get('t')=='b':v=bool(int(v))
     elif c.get('t')=='str':pass
     elif v is not None:v=float(v)
     assert c.find(NS+'f') is None
     vs.append(v)
    if any(x is not None for x in vs):rows.append(vs)
   sheets[name]=rows
  return sheets
source=read(Path(sys.argv[1]) if len(sys.argv)>1 else ROOT.parent/'Attendee Dataset(1).xlsx');report=[]
for p in sorted((ROOT/'datasets').glob('*.xlsx')):
 oracle=json.loads((ROOT/'evaluation'/(p.stem+'.json')).read_text()); raw=read(p); assert list(raw)==list(source); assert all(raw[s][0]==source[s][0] for s in source);assert all(len(raw[s])-1==oracle['row_counts'][s] for s in raw)
 d={s:[dict(zip(r[0],x)) for x in r[1:]] for s,r in raw.items()}
 def unique(s,k):
  v={}
  for r in d[s]:
   if r[k] in v:assert r==v[r[k]]
   v[r[k]]=r
  return v
 pe=unique('People','person_id'); rg=unique('Registrations','registration_id'); ck=unique('Check-ins','event_id'); hi=unique('Registration History','history_id'); dm=unique('Daily Marketing','activity_id'); le=unique('Interest and Engagement','interaction_id'); camps=unique('Campaigns','campaign_id')
 ext={k for k,v in pe.items() if v['person_type']=='external'}; reg={r['person_id'] for r in rg.values()}&ext; visitors={r['person_id'] for r in ck.values() if r['person_id'] in ext and r['result']=='admitted' and r['verification']=='verified'}
 for group in (rg,ck,hi,le):
  for r in group.values():
   assert r['person_id'] in pe
   assert r['person_name']==pe[r['person_id']]['person_name']
   if r.get('campaign_id'):assert r['campaign_id'] in camps
   if r.get('registration_id'):assert r['registration_id'] in rg and rg[r['registration_id']]['person_id']==r['person_id']
 final=oracle['snapshots'][-1]; actual={'identified_external':len(ext),'registered_external':len(reg),'verified_external':len(visitors),'registered_visitors':len(visitors&reg),'walkins':len(visitors-reg),'net_spend':sum(x['marketing_spend_inr'] for x in dm.values()),'reported_reach':sum(x['reported_reach'] for x in dm.values())};assert all(final[k]==v for k,v in actual.items()),(p,actual,final)
 report.append({'file':p.name,'sheets':len(raw),'data_rows':sum(len(x)-1 for x in raw.values()),'schema_match':True,'referential_integrity':True,'final_totals_match':True,**actual})
 print(p.name,'PASS',actual)
(ROOT/'evaluation'/'verification_report.json').write_text(json.dumps(report,indent=2))
