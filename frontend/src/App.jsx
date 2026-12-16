import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import './app.css';
async function request(path,body){
 const response=await fetch('/api/tickets'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
 let data;try{data=await response.json()}catch{throw Error('OpsMemory couldn’t reach the server.')}
 if(!response.ok)throw Error(typeof data.detail==='string'?data.detail:'Check your input and retry.');
 return data;
}
function Answer({answer,onRetry,busy,onOpen}){
 if(!answer)return null;
 if(answer.state==='match')return <div className="answer"><h3>Fix that worked before</h3><p><strong>Cause:</strong> {answer.cause}</p><p><strong>Fix:</strong> {answer.fix}</p><button className="link" disabled={busy} onClick={()=>onOpen(answer.source)}>View source ticket</button><p className="muted">Check that the conditions match before applying this fix.</p></div>;
 const title={no_match:'No verified fix found',unavailable:'Could not reach ticket memory',ambiguous:'Similar tickets had different fixes'}[answer.state];
 return <div className="answer"><h3>{title}</h3><p>Suggested checks, not a confirmed diagnosis:</p><ol>{answer.steps.map(x=><li key={x}>{x}</li>)}</ol>{answer.state==='unavailable'&&<button disabled={busy} className="secondary" onClick={onRetry}>Retry search</button>}</div>;
}
function GraphSummary(){
 const [data,setData]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function load(){setBusy(true);setError('');try{const r=await fetch('/api/graph-summary');const d=await r.json();if(!r.ok)throw Error(d.detail||'Graph unavailable.');setData(d)}catch(e){setError(e.message)}finally{setBusy(false)}}
 return <details className="card graph-summary"><summary>Memory graph summary</summary><p className="muted">Connections come from verified fixes in this workspace. Links show relationships, not proof of cause.</p><button type="button" className="secondary" disabled={busy} onClick={load}>{busy?'Loading graph…':data?'Refresh summary':'Get graph summary'}</button>{error&&<p className="error" role="alert">{error}</p>}{data&&<div role="status">{data.memory_count===0?<p>No verified-fix memories yet. Resolve and save a ticket to start building the graph.</p>:<><p><strong>{data.memory_count} memory facts</strong> and <strong>{data.connection_count} connections</strong>{data.is_sample?' in the latest graph sample':''}.</p>{!!data.link_types.length&&<p>Connection types: {data.link_types.map(x=>x.label+' ('+x.count+')').join(', ')}.</p>}{!!data.shared_entities.length&&<p>Shared topics: {data.shared_entities.map(x=>x.label+' ('+x.count+' links)').join(', ')}.</p>}{!data.connection_count&&<p>Not enough connected history to summarize a pattern yet.</p>}</>}</div>}</details>
}

function App(){
 const [items,setItems]=useState([]),[ticket,setTicket]=useState(null),[answer,setAnswer]=useState(null),[issue,setIssue]=useState(''),[busy,setBusy]=useState(''),[notice,setNotice]=useState(''),[err,setErr]=useState('');
 const submission=useRef('');
 async function reload(){setItems(await request(''))}
 useEffect(()=>{reload().catch(e=>setErr(e.message))},[]);
 async function run(label,fn){if(busy)return;setBusy(label);setErr('');setNotice('');try{await fn()}catch(e){setErr(e.message)}finally{setBusy('')}}
 async function open(id){return run('Loading ticket…',async()=>{setTicket(await request('/'+id));setAnswer(null)})}
 async function create(e){e.preventDefault();return run('Saving ticket and checking history…',async()=>{
  const id=submission.current||(submission.current=crypto.randomUUID());const result=await request('',{issue,request_id:id});
  setTicket(result.ticket);setAnswer(result.answer);setIssue('');submission.current='';setNotice('Ticket saved.');await reload();
 })}
 async function search(){return run('Checking ticket history…',async()=>setAnswer(await request('/'+ticket.id+'/search',{})))}
 async function resolve(e){e.preventDefault();const f=new FormData(e.currentTarget);return run('Saving verified fix…',async()=>{
  const result=await request('/'+ticket.id+'/resolve',{cause:f.get('cause'),fix:f.get('fix'),confirmed:f.has('confirmed')});
  setTicket(result.ticket);setNotice(result.memory_saved?'Ticket resolved. The fix was saved to memory.':'Resolution saved on this ticket. Memory sync failed; use Retry memory sync.');await reload();
 })}
 return <main><header><strong>OpsMemory</strong><span>Incident support</span></header><section className="hero"><h1>Report an issue. Find what worked before.</h1><p>One submission saves a ticket and checks for a verified fix.</p></section>
 <p role="status">{busy||notice}</p>{err&&<p className="error" role="alert">{err}</p>}
 <div className="grid"><section className="card"><h2>Report an issue</h2><form onSubmit={create}><label htmlFor="issue">What went wrong?</label><textarea id="issue" value={issue} onChange={e=>{setIssue(e.target.value);submission.current=''}} disabled={!!busy} placeholder="Describe the error and when it happens" minLength={10} maxLength={1600} required/><p className="muted">Don’t include customer details, passwords, tokens, or raw logs. A filtered summary is used to search Hindsight.</p><button disabled={!!busy}>Save ticket and find a fix</button></form><h2>Recent tickets</h2>{items.length===0?<p className="muted">No tickets yet.</p>:<ul className="tickets">{items.map(t=><li key={t.id}><button type="button" className="secondary" aria-current={ticket?.id===t.id?'true':undefined} onClick={()=>open(t.id)} disabled={!!busy}><span>{t.title}</span><small>{t.status}</small></button></li>)}</ul>}</section>
 <section className="card"><h2>Ticket details</h2>{!ticket?<p className="muted">Report an issue or select a ticket to get started.</p>:<><h3>{ticket.title}</h3><p className="muted">{ticket.status} · {ticket.id}</p><p>{ticket.symptoms}</p><Answer answer={answer} onRetry={search} busy={!!busy} onOpen={open}/>{!answer&&ticket.status!=='resolved'&&<button className="secondary" onClick={search} disabled={!!busy}>Check history</button>}
 {ticket.memory_saved?<div className="answer"><h3>Verified fix saved</h3><p><strong>Cause:</strong> {ticket.root_cause}</p><p><strong>Fix:</strong> {ticket.resolution}</p></div>:<form key={ticket.id} onSubmit={resolve}><h3>{ticket.status==='resolved'?'Retry memory sync':'Resolve this ticket'}</h3><label htmlFor="cause">Confirmed cause</label><input id="cause" name="cause" minLength={3} maxLength={1000} defaultValue={ticket.root_cause||''} required/><label htmlFor="fix">What actually fixed it?</label><textarea id="fix" name="fix" minLength={5} maxLength={1600} defaultValue={ticket.resolution||''} required/><label className="confirm"><input type="checkbox" name="confirmed" required/> I verified the fix. Save this summary to ticket history.</label><button disabled={!!busy}>{ticket.status==='resolved'?'Retry memory sync':'Resolve and remember fix'}</button></form>}</>}</section></div><GraphSummary/></main>;
}
function SessionGate(){
 const [user,setUser]=useState(undefined),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function auth(path='',body){
  const r=await fetch('/api/session'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
  const d=await r.json();if(!r.ok)throw Error(d.detail||'Sign-in unavailable.');return d;
 }
 useEffect(()=>{let active=true;auth().then(d=>{if(active)setUser(d.username)}).catch(()=>{if(active){setUser(null);setError('Could not reach OpsMemory. Try again.')}});return()=>{active=false}},[]);
 async function login(e){e.preventDefault();const values=Object.fromEntries(new FormData(e.currentTarget));setBusy(true);setError('');
  try{setUser((await auth('/login',values)).username)}catch(e){setError(e.message)}finally{setBusy(false)}}
 async function logout(){try{await auth('/logout',{});setUser(null);setError('')}catch(e){setError(e.message)}}
 if(user===undefined)return <main><p role="status">Opening OpsMemory…</p></main>;
 if(user)return <><div className="session-bar">{error&&<span role="alert">{error}</span>}<span>{user}</span><button className="secondary" onClick={logout}>Sign out</button></div><App/></>;
 return <main className="signin"><section className="card"><h1>Sign in to OpsMemory</h1><p>Use your workspace account.</p>
 <form onSubmit={login}><label htmlFor="username">Username</label><input id="username" name="username" autoComplete="username" required maxLength={40}/>
 <label htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required maxLength={128}/>
 {error&&<p className="error" role="alert">{error}</p>}<button disabled={busy}>{busy?'Signing in…':'Sign in'}</button></form></section></main>;
}

createRoot(document.getElementById('root')).render(<SessionGate/>);
