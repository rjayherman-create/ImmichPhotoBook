"""Persistent album revisions. Restoring creates a new revision, never erases history."""
import json, uuid, hashlib, threading
from pathlib import Path
from datetime import datetime, timezone
from fastapi import HTTPException
ROOT=Path('/data')
LOCK=threading.RLock()
def now():return datetime.now(timezone.utc).isoformat(timespec='microseconds')
def valid(value):
    try:return str(uuid.UUID(value))
    except (ValueError,TypeError,AttributeError):raise HTTPException(400,'Invalid album or version ID')
def current(pid):return ROOT/'projects'/(valid(pid)+'.json')
def folder(pid):
    path=ROOT/'project_history'/valid(pid);path.mkdir(parents=True,exist_ok=True);return path
def read(pid):
    path=current(pid)
    if not path.exists():raise HTTPException(404,'Saved album not found')
    return json.loads(path.read_text())
def atomic(path,data):
    path.parent.mkdir(parents=True,exist_ok=True)
    temp=path.with_name(path.name+'.'+str(uuid.uuid4())+'.tmp');temp.write_text(json.dumps(data));temp.replace(path)
def digest(data):
    return hashlib.sha256(json.dumps({k:v for k,v in data.items() if k not in ('saved_at','updated_at','current_page','id')},sort_keys=True).encode()).hexdigest()
def versions(pid):
    path=folder(pid)/'versions';path.mkdir(exist_ok=True)
    index=folder(pid)/'version_index.json'
    if index.exists(): return json.loads(index.read_text())
    entries=[]
    for p in path.glob('*.json'):
        v=json.loads(p.read_text());data=v['data']
        entries.append({k:v[k] for k in ('id','created_at','event','digest')}|{'name':data.get('name','Untitled album'),'page_count':len(data.get('pages',[]))})
    entries.sort(key=lambda v:v['created_at'],reverse=True)
    atomic(index,entries)
    return entries
def snapshot(pid,data,event):
    previous=versions(pid)
    if previous and previous[0]['digest']==digest(data):return previous[0]['id']
    vid=str(uuid.uuid4());stamp=now()
    atomic(folder(pid)/'versions'/(vid+'.json'),{'id':vid,'created_at':stamp,'event':event,'digest':digest(data),'data':data})
    atomic(folder(pid)/'version_index.json',[{'id':vid,'created_at':stamp,'event':event,'digest':digest(data),'name':data.get('name','Untitled album'),'page_count':len(data.get('pages',[]))}]+previous)
    return vid
def ensure_initial(pid):
    with LOCK:
        data=read(pid)
        if not versions(pid):snapshot(pid,data,'Existing saved album')
def save_data(pid,data,event='Saved changes'):
    with LOCK:
        path=current(pid)
        if path.exists() and not versions(pid):snapshot(pid,read(pid),'Previous saved version')
        atomic(path,data)
        snapshot(pid,data,event)
def opened(pid):
    with LOCK:
        ensure_initial(pid);atomic(folder(pid)/'activity.json',{'last_opened_at':now()})
def summaries():
    result=[]
    for path in (ROOT/'projects').glob('*.json'):
        try:
            pid=valid(path.stem);ensure_initial(pid);data=read(pid);history=versions(pid)
            activity_path=folder(pid)/'activity.json';activity=json.loads(activity_path.read_text()) if activity_path.exists() else {}
            thumbnail=next((x['item']['asset_id'] for page in data.get('pages',[]) for x in page.get('items',[]) if x.get('item',{} ) and x['item'].get('type')=='photo'),None)
            result.append({'id':pid,'name':data.get('name','Untitled album'),'album_name':data.get('album',{}).get('albumName',''),'profile_name':data.get('profile',{}).get('name',''),'saved_at':data.get('saved_at',''),'updated_at':data.get('updated_at') or data.get('saved_at',''),'last_opened_at':activity.get('last_opened_at'),'page_count':len(data.get('pages',[])),'version_count':len(history),'thumbnail_asset_id':thumbnail})
        except (ValueError,OSError,json.JSONDecodeError):continue
    return sorted(result,key=lambda p:p['updated_at'],reverse=True)
def restore(pid,vid):
    with LOCK:
        existing=read(pid);path=folder(pid)/'versions'/(valid(vid)+'.json')
        if not path.exists():raise HTTPException(404,'Album version not found')
        entry=json.loads(path.read_text());data=entry['data']
        # Give the restored print configuration its own ID so other albums are untouched.
        profile=dict(data.get('profile',{}));profile_id=str(uuid.uuid4());profile['id']=profile_id
        atomic(ROOT/'profiles'/(profile_id+'.json'),profile)
        restored={**data,'profile':profile,'saved_at':existing.get('saved_at',now()),'updated_at':now()}
        snapshot(pid,existing,'Before restoring an earlier version')
        save_data(pid,restored,'Restored version from '+entry['created_at'])
        return {'id':pid,'updated_at':restored['updated_at']}
