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
  const [collections,setCollections]=useState([]),[designs,setDesigns]=useState([])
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
  useEffect(() => { refresh();axios.get('/api/albums').then(r=>setCollections(r.data)).catch(()=>{});axios.get('/api/wedding/options').then(r=>setDesigns(r.data.templates)).catch(()=>{}) }, [])
  const openProject = async id => {
    setOpening(id); setError('')
    try {
      const { data } = await axios.get(`/api/projects/${id}`)
      sessionStorage.setItem('photobook_layout', JSON.stringify({
        album: data.album, profile: data.profile, pages: data.pages,
        current_page: data.current_page ?? 0, locations: data.locations || [], page_logs: data.page_logs || [],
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
  const featured=collections.find(a=>a.albumThumbnailAssetId&&!/verification|test/i.test(a.albumName))
  const heroPhoto=featured ? `/api/thumb/${featured.albumThumbnailAssetId}` : '/studio-garden.svg'
  const visible=projects.filter(p=>`${p.name} ${p.album_name||''}`.toLowerCase().includes(search.toLowerCase()))
  const steps=[['01','Bring every moment','Upload from your phone, camera or computer.','/import','↥'],['02','Find your favorites','Rate quality and review the wedding stages.','/wedding','✧'],['03','Make it yours','Choose a design, page count and finishing touches.','/wedding','▦'],['04','Hold on to the story','Refine your spreads and export for printing.','/preview','▤']]
  return <div className="studio-home">
    <div className="studio-masthead"><span className="masthead-wordmark">THE WEDDING COLLECTION</span><button className="studio-text-link" onClick={()=>navigate('/import')}>Add photographs ↗</button></div>
    <header className="studio-hero">
      <div className="studio-hero-copy"><div className="studio-pill"><span/> A LITTLE MAGIC. A LIFETIME OF MEMORIES.</div><h1>A thousand moments.<br/><em>One beautiful story.</em></h1><p>From the quiet anticipation to the last dance. Give your wedding photographs a home as extraordinary as the day itself.</p>
        <div className="studio-hero-actions"><button className="studio-primary" disabled={loading} onClick={()=>navigate('/import')}>Start your album <span>→</span></button><button className="studio-secondary" onClick={()=>document.getElementById('design-collections')?.scrollIntoView({behavior:'smooth'})}>Explore the designs ↓</button></div>
        <div className="studio-hero-note"><span>✦</span> Your originals stay yours. Every page stays editable.</div>
      </div>
      <div className="studio-showcase"><div className="studio-orbit"/><div className="showcase-caption">MADE FOR YOUR MOST MEANINGFUL DAY</div><div className="showcase-book"><div className="showcase-page left"><img src={heroPhoto} alt={featured?'Photograph from your collection':'Botanical chuppah illustration for design inspiration'}/><div className="book-caption">THE BEGINNING OF EVERYTHING</div></div><div className="showcase-page right"><div className="book-heading">A day.<br/><i>A lifetime.</i></div><img src={heroPhoto} alt=""/><div className="book-rule"/><span>TO HAVE. TO HOLD. TO REMEMBER.</span></div></div><div className="showcase-label"><span>✧</span><div><strong>Your story, beautifully bound.</strong><small>{featured?'Featuring your photographs':'Illustrated design inspiration'}</small></div></div></div>
    </header>
    <div className="studio-proof"><div><strong>1,500</strong><span>photos in your wedding collection</span></div><div><strong>10</strong><span>distinct design collections</span></div><div><strong>Your choice</strong><span>pages, pictures & personal touches</span></div></div>
    {error&&<div className="workspace-error" role="alert">{error}<button className="btn" onClick={refresh}>Try again</button></div>}
    <section className="studio-steps"><div className="studio-section-heading"><div><p className="eyebrow">LESS FUSS. MORE FEELING.</p><h2>Beautiful albums.<br/><em>A wonderfully simple process.</em></h2></div><p>One clear path from a folder of pictures<br/>to a story you’ll return to for years.</p></div><div className="studio-step-grid">{steps.map(([n,title,text,path,icon])=><button key={n} className="studio-step" onClick={()=>navigate(path)}><div className="studio-step-top"><span>{icon}</span><small>{n}</small></div><h3>{title}</h3><p>{text}</p><span className="studio-step-arrow">→</span></button>)}</div></section>
    <section id="design-collections" className="studio-design-section"><div className="studio-section-heading"><div><p className="eyebrow">A STYLE THAT FEELS LIKE YOU</p><h2>The design collections.</h2></div><button className="studio-text-link" onClick={()=>navigate('/wedding')}>View all ten collections →</button></div><div className="studio-design-rail">{designs.slice(0,5).map((d,index)=><button className="studio-design-card" key={d.id} onClick={()=>{sessionStorage.setItem('wedding_design',d.id);navigate('/wedding')}}><div className="studio-design-cover" style={{background:d.bg}}>{d.sample_slots.map((r,i)=><div key={i} style={{position:'absolute',left:r.x+'%',top:r.y+'%',width:r.w+'%',height:r.h+'%',overflow:'hidden'}}><img src={heroPhoto} alt="" style={{width:'100%',height:'100%',objectFit:'cover',filter:index===2?'grayscale(1)':'none'}}/></div>)}</div><small>COLLECTION {String(index+1).padStart(2,'0')}</small><h3>{d.name}</h3><p>{d.description}</p></button>)}</div></section>
    <section className="studio-library"><div className="studio-section-heading"><div><p className="eyebrow">YOUR STORIES LIVE HERE</p><h2>Back to your albums.</h2><button className="studio-text-link" onClick={()=>navigate('/history')}>View album history →</button></div><input className="form-input project-search" aria-label="Search saved albums" placeholder="Find an album…" value={search} onChange={e=>setSearch(e.target.value)}/></div>
      {loading?<p role="status">Loading your collection…</p>:visible.length?<div className="studio-album-grid">{visible.map(p=><button className="studio-album" disabled={!!opening} key={p.id} onClick={()=>openProject(p.id)}><div className="studio-album-initial">{(p.name||'A').slice(0,1)}</div><div><h3>{p.name||'Untitled album'}</h3><p>{p.page_count||0} pages · {p.profile_name||'Custom design'}</p></div><span>{opening===p.id?'…':'↗'}</span></button>)}</div>:<div className="studio-library-empty"><span>▤</span><h3>{search?'No matching albums':'Your next family heirloom begins here.'}</h3><p>{search?'Try a different name.':'Upload your photographs and let your story take shape.'}</p><button className="studio-primary" onClick={()=>search?setSearch(''):navigate('/import')}>{search?'Clear search':'Create your first album'} →</button></div>}
    </section>
    <section className="studio-closing"><p className="eyebrow">FROM THE BADEKEN TO THE LAST DANCE</p><h2>Every chapter.<br/><em>Every person. Every feeling.</em></h2><button className="studio-primary" onClick={()=>navigate('/import')}>Let’s tell your story →</button></section>
    <footer className="studio-footer"><strong>PhotoBook <i>Wedding Studio</i></strong><span>Thoughtfully made for your family’s memories.</span></footer>
  </div>
}
