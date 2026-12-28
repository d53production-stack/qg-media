import json,sys,copy
R='/tmp/claude-tool-results/12022207-bc27-5a6b-9c28-b7e96467d6c6/'
files={'tasks':'mcp-claude-artifacts-blob-1798431932686-ijugql-70b76113.txt','status':'mcp-claude-artifacts-blob-1798432078578-vd9f79-062ac43c.txt','studio':'mcp-claude-artifacts-blob-1798432079737-j7aciz-cd5ecd4d.txt','weather':'mcp-claude-artifacts-blob-1798432081053-yknssl-627bb13b.txt','briefs':'mcp-claude-artifacts-blob-1798432082709-8to53h-22ef191e.txt','days':'mcp-claude-artifacts-blob-1798432084368-llh229-2a3fc846.txt','projects':'mcp-claude-artifacts-blob-1798432085580-nb9ahd-688e7f61.txt','clips':'mcp-claude-artifacts-blob-1798432122560-oq9bao-f7ef43cb.txt'}
db={}
for c,f in files.items():
    db[c]={}
    for line in open(R+f):
        i=line.find('{')
        if i<0: continue
        try:o=json.loads(line[i:])
        except: continue
        if 'id' in o and 'data' in o: db[c][o['id']]=o['data']
db['settings']={'home':{"label":"Cupertino","lat":37.323,"lon":-122.0322,"tz":"America/Los_Angeles","zip":"95014"}}
db['reminders']={}
before=copy.deepcopy(db['tasks'])
plan=json.load(open('/tmp/cc/fx/plan.json'))
T=db['tasks']
for tid in plan['remove']: T.pop(tid,None)
for tid in plan['deactivate']: T[tid]={**T[tid],'active':False}
for tid,patch in plan['patch'].items(): T[tid]={**T[tid],**patch}
for t in plan['add']: T[t['id']]={k:v for k,v in t.items() if k!='id'}
# buffer: scheduled + sent posts (typed from the Dec 28 04:28Z Buffer read)
IG,YT,TT='6ad46b14778b240e2f457f5a','6ad46aef778b240e2f457ea6','6ad81f8e778b240e2f73e7a8'
svc={IG:'instagram',YT:'youtube',TT:'tiktok'}
posts=json.load(open('/tmp/cc/fx/buffer.json'))
edges=[{'cursor':str(i),'node':{'id':'p%d'%i,'status':st,'dueAt':due,'sentAt':due if st=='sent' else None,'channelId':ch,'channelService':svc[ch],'text':txt,'error':None,'assets':[]}} for i,(st,due,ch,txt) in enumerate([(a,b,{'IG':IG,'YT':YT,'TT':TT}[c],d) for a,b,c,d in posts])]
F={'readAt':'2026-12-28T04:30:00Z','db':db,'buffer':[{'edges':edges,'pageInfo':{'hasNextPage':False,'endCursor':'end'}}],'triggers':{}}
json.dump(F,open(sys.argv[1],'w'))
print(len(before),'->',len(T),'tasks')
