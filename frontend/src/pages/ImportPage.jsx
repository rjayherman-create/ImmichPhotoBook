import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'

export default function ImportPage() {
  const navigate=useNavigate()
  const [files,setFiles]=useState([]), [name,setName]=useState(''), [album,setAlbum]=useState(null)
  const [busy,setBusy]=useState(false), [done,setDone]=useState(0), [failures,setFailures]=useState([]), [message,setMessage]=useState('')
  const select=e=>{
    const selected=Array.from(e.target.files || []).filter(f=>/\.(jpe?g|png|webp|tiff?)$/i.test(f.name))
    setFiles(selected); setAlbum(null); setDone(0); setFailures([]); setMessage('')
    if(selected.length) setName((selected[0].webkitRelativePath || '').split('/')[0] || 'Family album')
  }
  const upload=async(retry=false)=>{
    setBusy(true); setMessage('')
    const pending=retry ? failures : files
    const failed=[]; let count=retry ? done : 0
    try {
      const target=album || (await axios.post('/api/import/albums',{name})).data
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
  return <div className="workspace"><p className="eyebrow">FROM YOUR COMPUTER TO YOUR FAMILY COLLECTION</p><h1>Add your photographs.</h1>
    <p className="hero-copy">Choose a folder on your local drive. The original pictures are copied to your private photo bucket; the files on your computer stay unchanged.</p>
    <div className="card" style={{maxWidth:720}}>
      <label className="form-label" htmlFor="album-name">Album name</label><input id="album-name" className="form-input" value={name} disabled={busy || !!album} onChange={e=>setName(e.target.value)} placeholder="Sarah & David’s wedding"/>
      <div style={{display:'flex',gap:20,flexWrap:'wrap',margin:'24px 0'}}>
        <label>Choose a folder<input aria-label="Choose photo folder" type="file" webkitdirectory="" directory="" multiple disabled={busy} onChange={select} style={{display:'block',marginTop:10,maxWidth:'100%'}}/></label>
        <label>Or select pictures<input aria-label="Choose pictures" type="file" accept="image/jpeg,image/png,image/webp,image/tiff" multiple disabled={busy} onChange={select} style={{display:'block',marginTop:10,maxWidth:'100%'}}/></label>
      </div>
      <p className="text-muted">JPG, PNG, WebP and TIFF · up to 50 MB each. HEIC and other files are skipped; convert them to JPG first.</p>
      {files.length>0 && <p style={{margin:'16px 0'}}>{files.length} pictures selected · {(files.reduce((n,f)=>n+f.size,0)/1048576).toFixed(1)} MB</p>}
      {files.length>0 && <progress aria-label="Upload progress" value={done} max={files.length} style={{width:'100%',marginBottom:12}}/>}
      <p role="status" style={{marginBottom:16}}>{busy ? `Saving picture ${done+1} of ${files.length}… Keep this page open.` : message}</p>
      {!album && <button className="btn btn-primary btn-lg" disabled={busy || !files.length || !name.trim()} onClick={()=>upload()}>Upload pictures</button>}
      {album && !busy && done===0 && !failures.length && <button className="btn" onClick={()=>upload()}>Retry upload</button>}
      {failures.length>0 && <button className="btn" disabled={busy} onClick={()=>upload(true)}>Retry {failures.length} failed pictures</button>}
      {done>0 && !busy && <button className="btn btn-primary" onClick={()=>navigate('/wedding')}>Next: design your wedding album →</button>}
    </div>
  </div>
}
