"""Private S3 photo source. Originals stay in S3; metadata and previews in /data."""
import asyncio
import hashlib
import io
import json
import os
import uuid
import threading
from datetime import datetime
from pathlib import Path
from PIL import Image, ImageOps
from pillow_heif import register_heif_opener
register_heif_opener(thumbnails=False)
import boto3
from botocore.config import Config
from fastapi import APIRouter, UploadFile, File, Form, HTTPException
import local_source

ROOT = Path('/data/bucket_photos')
ROOT.mkdir(parents=True, exist_ok=True)
router = APIRouter(prefix='/api/import')
metadata_lock=threading.RLock()

def client():
    return boto3.client('s3', endpoint_url=os.environ['S3_ENDPOINT'],
        aws_access_key_id=os.environ['S3_ACCESS_KEY_ID'], aws_secret_access_key=os.environ['S3_SECRET_ACCESS_KEY'],
        region_name=os.getenv('S3_REGION', 'auto'), config=Config(signature_version='s3v4', retries={'max_attempts':3}))

def manifest(aid):
    try: aid = str(uuid.UUID(aid))
    except ValueError: raise HTTPException(400, 'Invalid album ID')
    return ROOT / (aid + '.json')

def read(aid):
    path = manifest(aid)
    if not path.exists(): raise HTTPException(404, 'Album not found')
    return json.loads(path.read_text())

def write(data):
    path = manifest(data['id'])
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(data))
    tmp.replace(path)

def asset(aid):
    aid=aid.split("~")[0]
    for path in ROOT.glob('*.json'):
        for photo in json.loads(path.read_text()).get('assets', []):
            if photo['id'] == aid: return photo
    raise HTTPException(404, 'Photo not found')

@router.post('/albums')
def create_album(body: dict):
    name = str(body.get('name', '')).strip()[:160]
    if not name: raise HTTPException(400, 'Enter an album name')
    data = {'id':str(uuid.uuid4()), 'albumName':name, 'assets':[], 'description':''}
    write(data)
    return data

@router.post('/albums/{album_id}/photos')
def upload_photo(album_id: str, photo: UploadFile = File(...), relative_path: str = Form(''), modified: str = Form('')):
    data = read(album_id)
    raw = photo.file.read(50 * 1024 * 1024 + 1)
    if len(raw) > 50 * 1024 * 1024: raise HTTPException(413, 'Photo exceeds 50 MB')
    digest = hashlib.sha256(raw).hexdigest()
    for existing in data['assets']:
        if existing['checksum'] == digest: return {'id':existing['id'], 'duplicate':True}
    aid = str(uuid.uuid4())
    name = (relative_path or photo.filename or 'photo').replace('\\', '/').split('/')[-1][:200]
    try:
        with Image.open(io.BytesIO(raw)) as image:
            fmt = image.format
            if fmt not in ('JPEG','PNG','WEBP','TIFF','HEIF'): raise ValueError('Unsupported format')
            image.verify()
        with Image.open(io.BytesIO(raw)) as image:
            exif = image.getexif()
            captured = str(exif.get(36867) or exif.get(306) or '')
            image = ImageOps.exif_transpose(image)
            width, height = image.size
            image = image.convert('RGB'); image.thumbnail((1200,1200))
            preview = io.BytesIO(); image.save(preview, 'JPEG', quality=88)
    except Exception: raise HTTPException(400, 'Use a valid JPG, PNG, WebP, TIFF or HEIC photo.')
    try:
        dt = datetime.strptime(captured, '%Y:%m:%d %H:%M:%S').isoformat()
    except ValueError:
        try: dt = datetime.fromisoformat(modified.replace('Z', '+00:00')).isoformat()
        except ValueError: dt = '1970-01-01T00:00:00'
    key = f'albums/{album_id}/{aid}'
    ct = {'JPEG':'image/jpeg','PNG':'image/png','WEBP':'image/webp','TIFF':'image/tiff','HEIF':'image/heic'}[fmt]
    try: client().put_object(Bucket=os.environ['S3_BUCKET'], Key=key, Body=raw, ContentType=ct)
    except Exception: raise HTTPException(502, 'Photo storage is unavailable. Retry this photo.')
    with metadata_lock:
        (ROOT / (aid + '.jpg')).write_bytes(preview.getvalue())
        data=read(album_id)
        for existing in data['assets']:
            if existing['checksum']==digest: return {'id':existing['id'],'duplicate':True}
        data['assets'].append({'id':aid, 'type':'IMAGE','originalFileName':name,'localDateTime':dt,
            'fileCreatedAt':dt,'isFavorite':False,'people':[], 'checksum':digest, 'file_size':len(raw), '_bucket_key':key,
            'exifInfo':{'exifImageWidth':width,'exifImageHeight':height,'dateTimeOriginal':dt, 'latitude':None,'longitude':None,'description':''}})
        write(data)
    return {'id':aid,'duplicate':False}

async def test_connection(): return bool(os.getenv('S3_BUCKET'))
async def get_albums():
    result=[]
    for path in ROOT.glob('*.json'):
        data=json.loads(path.read_text()); photos=data['assets']
        result.append({**data,'assets':[], 'assetCount':len(photos), 'albumThumbnailAssetId':photos[0]['id'] if photos else None})
    return result
async def get_album_detail(aid):
    data=read(aid); data['assets'].sort(key=lambda a:(a['localDateTime'],a['originalFileName']))
    return {**data,'assetCount':len(data['assets'])}
async def get_asset_thumbnail(aid, size='thumbnail'):
    asset(aid)
    original, _, effect=aid.partition('~')
    return apply_effect((ROOT / (original + '.jpg')).read_bytes(),effect)
async def get_asset_original(aid, client=None):
    photo=asset(aid)
    def fetch():
        obj=globals()['client']().get_object(Bucket=os.environ['S3_BUCKET'],Key=photo['_bucket_key'])
        raw=obj['Body'].read()
        effect=aid.partition('~')[2]
        return (apply_effect(raw,effect),'image/jpeg') if effect else (raw,obj.get('ContentType','image/jpeg'))
    return await asyncio.to_thread(fetch)
async def get_asset_detail(aid): return asset(aid)
async def update_asset_description(aid, description): return False
async def enrich_assets(assets, fields=None): return assets
async def fetch_assets_bulk(asset_ids, hires=False, on_progress=None, max_concurrent=4):
    results={}; sem=asyncio.Semaphore(max_concurrent)
    async def one(aid):
        async with sem:
            if hires: results[aid]=(await get_asset_original(aid))[0]
            else: results[aid]=await get_asset_thumbnail(aid)
            if on_progress: on_progress(len(results),len(asset_ids))
    await asyncio.gather(*(one(aid) for aid in asset_ids))
    return results

def get_base_url(): return ''
def get_headers(): return {}


def apply_effect(raw,effect):
    if not effect: return raw
    if effect not in ('mono','sepia'): raise HTTPException(400,'Unknown photo effect')
    with Image.open(io.BytesIO(raw)) as im:
        im=ImageOps.exif_transpose(im)
        gray=ImageOps.grayscale(im)
        if effect=='sepia': gray=ImageOps.colorize(gray,'#30251c','#f3e6cb')
        out=io.BytesIO();gray.save(out,'JPEG',quality=96);return out.getvalue()
