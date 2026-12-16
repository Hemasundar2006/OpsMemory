import React from 'react';
import {Activity,LayoutDashboard,Network,Plus,ShieldCheck,Ticket} from 'lucide-react';
import StatusBadge from './StatusBadge';

export default function Sidebar({items,ticket,busy,onOpen,onNew}){
 return <aside className="sidebar">
  <div className="brand"><div className="brand-mark"><Activity size={18}/></div><div><strong>OpsMemory</strong><span>Operations workspace</span></div></div>
  <button className="new-investigation" onClick={onNew}><Plus size={17}/> New investigation</button>
  <nav className="main-nav" aria-label="Main navigation"><a className="active" href="#workspace"><LayoutDashboard size={16}/>Workspace</a><a href="#tickets"><Ticket size={16}/>Investigations<span className="nav-count">{items.length}</span></a><a href="#knowledge"><Network size={16}/>Knowledge graph</a></nav>
  <div className="sidebar-section" id="tickets"><div className="sidebar-label">Recent investigations</div>{items.length===0?<p className="sidebar-empty">No investigations yet</p>:<div className="recent-list">{items.slice(0,7).map(t=><button type="button" key={t.id} className={'recent-ticket '+(ticket?.id===t.id?'selected':'')} onClick={()=>onOpen(t.id)} disabled={!!busy}><span className="recent-ticket-title">{t.title}</span><span className="recent-ticket-meta"><StatusBadge status={t.status}/><small>{t.id}</small></span></button>)}</div>}</div>
  <div className="sidebar-footer"><div className="secure-note"><ShieldCheck size={15}/><span>Private workspace<br/><small>Verified history only</small></span></div></div>
 </aside>;
}
