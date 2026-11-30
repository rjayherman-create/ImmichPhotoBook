import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'

export default function HomePage() {
  const navigate = useNavigate()
  const [status, setStatus] = useState(null)
  const [profiles, setProfiles] = useState([])
  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [opening, setOpening] = useState(null)
  const [search, setSearch] = useState('')
  const refresh = async () => {
    setLoading(true); setError('')
    try {
      const [connection, sizes, saved] = await Promise.all([
        axios.get('/api/config/test'), axios.get('/api/profiles'), axios.get('/api/projects'),
      ])
      setStatus(connection.data); setProfiles(sizes.data); setProjects(saved.data)
    } catch { setError('We could not load your workspace. Your saved albums have not been changed.') }
    finally { setLoading(false) }
  }
  useEffect(() => { refresh() }, [])
  const openProject = async id => {
    setOpening(id); setError('')
    try {
      const { data } = await axios.get(`/api/projects/${id}`)
      sessionStorage.setItem('photobook_layout', JSON.stringify({
        album: data.album, profile: data.profile, pages: data.pages,
        locations: data.locations || [], page_logs: data.page_logs || [],
      }))
      if (data.photo_transforms && Object.keys(data.photo_transforms).length)
        sessionStorage.setItem('photobook_transforms', JSON.stringify(data.photo_transforms))
      else sessionStorage.removeItem('photobook_transforms')
      sessionStorage.setItem('photobook_project_id', id)
      sessionStorage.setItem('photobook_project_name', data.name || 'Family album')
      navigate('/preview')
    } catch { setError('This album could not be opened. Please try again.') }
    finally { setOpening(null) }
  }
  const ready = status?.connected && profiles.length > 0
  const nextPath = status?.connected ? '/wedding' : '/import'
  const steps = [
    { number: '01', title: 'Add your photos', text: 'Choose a folder on your computer. Save originals to your photo bucket.', path: '/import', done: status?.connected },
    { number: '02', title: 'Review wedding stages', text: 'Confirm the ceremony stages and family sides.', path: '/wedding', done: profiles.length > 0 },
    { number: '03', title: 'Choose a design', text: 'Pick one of ten designs and your interior page count.', path: '/wedding', done: projects.length > 0 },
    { number: '04', title: 'Review & export', text: 'Adjust spreads, save your project and download a print PDF.', path: '/preview', done: false },
  ]
  const visible = projects.filter(p => `${p.name} ${p.album_name || ''}`.toLowerCase().includes(search.toLowerCase()))
  return <div className="workspace">
    <header className="workspace-hero">
      <div><p className="eyebrow">YOUR FAMILY, PAGE BY PAGE</p><h1>Make room for your memories.</h1>
        <p className="hero-copy">Turn a collection of photographs into an album you can hold. Create, refine and return to each family story at your own pace.</p>
        <button className="btn btn-primary btn-lg" disabled={loading || !!error} onClick={() => navigate(nextPath)}>{ready ? 'Create an album' : 'Set up your first album'} <span aria-hidden="true">→</span></button>
        {projects.length > 0 && <button className="btn btn-lg" disabled={!!opening} onClick={() => openProject(projects[0].id)} style={{marginLeft: 10}}>Continue latest album</button>}
      </div>
      <div className="book-art" aria-hidden="true"><div className="book-left"><span>FAMILY</span><i>Our stories,<br/>together.</i></div><div className="book-right"><div className="art-frame">A lifetime<br/>of moments</div><small>THE FAMILY COLLECTION</small></div></div>
    </header>
    {error && <div className="workspace-error" role="alert">{error} <button className="btn btn-sm" onClick={refresh}>Try again</button></div>}
    <section aria-label="Album workflow" className="workflow-grid">{steps.map(step => <button key={step.number} className="workflow-card" onClick={() => navigate(step.path)}>
      <span className="step-number">{step.done ? '✓' : step.number}</span><strong>{step.title}</strong><p>{step.text}</p><span className="step-link">{step.done ? 'Manage' : 'Open'} →</span>
    </button>)}</section>
    <section className="workspace-projects"><div className="section-heading"><div><p className="eyebrow">PICK UP WHERE YOU LEFT OFF</p><h2>My saved albums <span className="album-count">{projects.length}</span></h2></div>
      <input className="form-input project-search" aria-label="Search saved albums" placeholder="Search your albums…" value={search} onChange={e => setSearch(e.target.value)}/></div>
      {loading ? <div className="workspace-empty" role="status">Loading your albums…</div> : visible.length ? <div className="project-grid">{visible.map(p => <button className="project-tile" key={p.id} disabled={!!opening} onClick={() => openProject(p.id)}>
        <div className="project-cover" aria-hidden="true"><span>{(p.name || 'Family album').slice(0,1).toUpperCase()}</span></div>
        <div className="project-details"><h3>{p.name || 'Untitled album'}</h3><p>{p.page_count || 0} pages · {p.profile_name || 'Custom size'}</p><span className="step-link">{opening === p.id ? 'Opening…' : 'Open album →'}</span></div>
      </button>)}</div> : <div className="workspace-empty"><h3>{search ? 'No matching albums' : 'Your family collection starts here'}</h3><p>{search ? 'Try another name or clear your search.' : 'After generating a layout, use Save in the editor to keep a named album here.'}</p><button className="btn" onClick={() => search ? setSearch('') : navigate(nextPath)}>{search ? 'Clear search' : 'Get started →'}</button></div>}
    </section>
    <footer className="workspace-note">For a wedding album, arrange sections in the order of your celebration. Review important family photographs and cropping before printing.</footer>
  </div>
}
