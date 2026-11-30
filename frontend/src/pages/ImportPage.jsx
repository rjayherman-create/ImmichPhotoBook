import { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'

export default function ImportPage() {
  const navigate=useNavigate()
  const libraryRef=useRef(null), cameraRef=useRef(null), folderRef=useRef(null)
  const [collections,setCollections]=useState([]), [existing,setExisting]=useState('')
  useEffect(()=>{axios.get('/api/albums').then(r=>setCollections(r.data)).catch(()=>{})},[])
  const [files,setFiles]=useState([]), [name,setName]=useState(''), [album,setAlbum]=useState(null)
  const [busy,setBusy]=useState(false), [done,setDone]=useState(0), [failures,setFailures]=useState([]), [message,setMessage]=useState('')
  const select=e=>{
    const chosen=Array.from(e.target.files || [])
    const selected=chosen.filter(f=>/\.(jpe?g|png|webp|tiff?|heic|heif)$/i.test(f.name)||/^image\/(jpeg|png|webp|tiff|heic|heif)$/.test(f.type))
    setFiles(selected); setAlbum(null); setDone(0); setFailures([]); setMessage(chosen.length>selected.length ? `${chosen.length-selected.length} unsupported files were skipped.` : '')
    if(selected.length) setName(selected[0].webkitRelativePath ? selected[0].webkitRelativePath.split('/')[0] : (name || 'Family album'))
  }
  const upload=async(retry=false)=>{
    setBusy(true); setMessage('')
    const pending=retry ? failures : files
    const failed=[]; let count=retry ? done : 0
    try {
      const target=album || (existing ? {id:existing} : (await axios.post('/api/import/albums',{name})).data)
      setAlbum(target)
      for(const file of pending) {
        const body=new FormData(); body.append('photo',file); body.append('relative_path',file.webkitRelativePath || file.name); body.append('modified',new Date(file.lastModified).toISOString())
        try { await axios.post(`/api/import/albums/${target.id}/photos`,body); count++; setDone(count) }
        catch { failed.push(file) }
      }
      setFailures(failed)
      setMessage(failed.length ? `${failed.length} photos could not be uploaded. Retry them below.` : 'Your photos are saved. Continue to choose a print size and create your album.')
    } catch(e) { setMessage(e.response?.data?.detail || 'Could not start the upload. Please try again.') }
    finally { setBusy(false) }
  }
  return <div className="workspace"><p className="eyebrow">FROM YOUR PHONE OR COMPUTER TO YOUR FAMILY COLLECTION</p><h1>Add your photographs.</h1>
    <p className="hero-copy">Choose pictures from your phone, take a photo, or select a folder on your computer. Original files are copied to your private photo bucket and stay on your device.</p>
    <div className="card" style={{maxWidth:720}}>
      <label className="form-label" htmlFor="upload-destination">Save pictures to</label>
      <select id="upload-destination" className="form-select" value={existing} disabled={busy || !!album} onChange={e=>setExisting(e.target.value)}><option value="">Create a new photo collection</option>{collections.map(c=><option key={c.id} value={c.id}>{c.albumName}</option>)}</select>
      {!existing && <div style={{marginTop:16}}><label className="form-label" htmlFor="album-name">Album name</label><input id="album-name" className="form-input" value={name} disabled={busy || !!album} onChange={e=>setName(e.target.value)} placeholder="Sarah & David’s wedding"/></div>}
      <input ref={libraryRef} aria-label="Select pictures from phone or computer" type="file" accept="image/*,.heic,.heif" multiple disabled={busy} onChange={select} hidden/>
      <input ref={cameraRef} aria-label="Take a photo" type="file" accept="image/*" capture="environment" disabled={busy} onChange={select} hidden/>
      <input ref={folderRef} aria-label="Choose computer folder" type="file" webkitdirectory="" directory="" multiple disabled={busy} onChange={select} hidden/>
      <div className="photo-upload-actions">
        <button className="btn btn-primary btn-lg" type="button" disabled={busy} onClick={()=>libraryRef.current.click()}>Choose phone / device pictures</button>
        <button className="btn btn-lg" type="button" disabled={busy} onClick={()=>cameraRef.current.click()}>Take a photo</button>
        <button className="btn btn-lg" type="button" disabled={busy} onClick={()=>folderRef.current.click()}>Choose computer folder</button>
      </div>
      <p className="text-muted">On your phone, select multiple pictures from Photos, Gallery or Files. The camera button may open the camera or a device chooser, depending on your browser.</p>
      <p className="text-muted">JPG, PNG, WebP, TIFF and iPhone HEIC / HEIF · up to 50 MB each. Videos and other formats are skipped.</p>
      {files.length>0 && <p style={{margin:'16px 0'}}>{files.length} pictures selected · {(files.reduce((n,f)=>n+f.size,0)/1048576).toFixed(1)} MB</p>}
      {files.length>0 && <progress aria-label="Upload progress" value={done} max={files.length} style={{width:'100%',marginBottom:12}}/>}
      <p role="status" style={{marginBottom:16}}>{busy ? `Saving picture ${done+1} of ${files.length}… Keep this page open.` : message}</p>
      {!album && <button className="btn btn-primary btn-lg" disabled={busy || !files.length || (!existing && !name.trim())} onClick={()=>upload()}>Upload pictures</button>}
      {album && !busy && done===0 && !failures.length && <button className="btn" onClick={()=>upload()}>Retry upload</button>}
      {failures.length>0 && <button className="btn" disabled={busy} onClick={()=>upload(true)}>Retry {failures.length} failed pictures</button>}
      {done>0 && !busy && <button className="btn btn-primary" onClick={()=>navigate('/wedding')}>Next: design your wedding album →</button>}
    </div>
  </div>
}
