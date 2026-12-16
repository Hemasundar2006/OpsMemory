import React from 'react';
import {Network} from 'lucide-react';
import {useState} from 'react';

export default function GraphSummary(){
 const [data,setData]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function load(){setBusy(true);setError('');try{const r=await fetch('/api/graph-summary');const d=await r.json();if(!r.ok)throw Error(d.detail||'Graph unavailable.');setData(d)}catch(e){setError(e.message)}finally{setBusy(false)}}
 return <section className="side-card graph-card"><div className="side-card-heading"><div><span className="eyebrow">KNOWLEDGE</span><h2>Memory graph</h2></div><Network size={18}/></div>
  <p className="side-copy">Verified fixes become reusable operational knowledge for the team.</p>
  <button type="button" className="secondary-button full-button" disabled={busy} onClick={load}><Network size={14}/>{busy?'Loading graph…':data?'Refresh graph':'View graph summary'}</button>
  {error&&<p className="error" role="alert">{error}</p>}
  {data&&<div className="graph-stats" role="status"><div><strong>{data.memory_count}</strong><span>memory facts</span></div><div><strong>{data.connection_count}</strong><span>connections</span></div></div>}
 </section>;
}
