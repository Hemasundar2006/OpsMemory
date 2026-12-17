import React from 'react';
import {useRef,useState,useEffect} from 'react';
import {CheckCircle2,RefreshCw} from 'lucide-react';
import {request} from '../lib/api';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import MetricsRow from './MetricsRow';
import ConversationPanel from './ConversationPanel';
import CaseOverview from './CaseOverview';
import GraphSummary from './GraphSummary';
import WorkflowCard from './WorkflowCard';

export default function AppView({user,onLogout,sessionError}){
 const [items,setItems]=useState([]),[ticket,setTicket]=useState(null),[answer,setAnswer]=useState(null),[issue,setIssue]=useState(''),[busy,setBusy]=useState(''),[notice,setNotice]=useState(''),[err,setErr]=useState('');
 const submission=useRef('');
 async function reload(){setItems(await request(''))}
 useEffect(()=>{reload().catch(e=>setErr(e.message));const timer=setInterval(()=>reload().catch(()=>{}),15000);return()=>clearInterval(timer)},[]);
 useEffect(()=>{if(!ticket?.id)return;const timer=setInterval(()=>request('/'+ticket.id).then(setTicket).catch(()=>{}),15000);return()=>clearInterval(timer)},[ticket?.id]);
 useEffect(()=>{let active=true;async function poll(){try{const notices=await request('/notifications');if(!active||!notices.length)return;setNotice(notices[0].content);for(const notice of notices)request('/notifications/'+notice.id+'/read',{}).catch(()=>{})}catch{}}poll();const timer=setInterval(poll,15000);return()=>{active=false;clearInterval(timer)}},[]);
 async function run(label,fn){if(busy)return;setBusy(label);setErr('');setNotice('');try{await fn()}catch(e){setErr(e.message)}finally{setBusy('')}}
 function newInvestigation(){setTicket(null);setAnswer(null);setIssue('');setNotice('');setErr('');submission.current=''}
 async function open(id){return run('Loading ticket…',async()=>{setTicket(await request('/'+id));setAnswer(null)})}
 async function create(e){e.preventDefault();return run('Saving ticket and checking history…',async()=>{
  const id=submission.current||(submission.current=crypto.randomUUID());const result=await request('',{issue,request_id:id});
  setTicket(result.ticket);setAnswer(result.answer);setIssue('');submission.current='';setNotice('Investigation started.');await reload();
 })}
 async function search(){return run('Checking ticket history…',async()=>setAnswer(await request('/'+ticket.id+'/search',{})))}
 async function resolve(e){e.preventDefault();const f=new FormData(e.currentTarget);return run('Saving verified fix…',async()=>{
  const result=await request('/'+ticket.id+'/resolve',{cause:f.get('cause'),fix:f.get('fix'),confirmed:f.has('confirmed')});
  setTicket(result.ticket);setNotice(result.memory_saved?'Resolution verified and added to team memory.':'Resolution saved on this ticket. Memory sync failed; retry when available.');await reload();
 })}
 return <div className="app-shell"><Sidebar items={items} ticket={ticket} busy={busy} onOpen={open} onNew={newInvestigation}/><div className="app-main" id="workspace"><Topbar user={user} onLogout={onLogout}/><main className="content">
  <div className="page-heading"><div><p className="eyebrow">OPERATIONS CONSOLE</p><h1>Incident workspace</h1><p className="page-subtitle">Investigate issues with your team’s verified operational memory.</p></div><div className="heading-actions"><span className="workspace-chip"><span className="chip-dot"/>Production workspace</span></div></div>
  {sessionError&&<p className="error" role="alert">{sessionError}</p>}{busy&&<div className="activity-strip" role="status"><RefreshCw size={14} className="spin"/>{busy}</div>}{notice&&<div className="notice-strip" role="status"><CheckCircle2 size={15}/>{notice}</div>}{err&&<p className="error" role="alert">{err}</p>}
  <MetricsRow items={items}/>
  <div className="workspace-grid"><ConversationPanel ticket={ticket} answer={answer} issue={issue} onIssueChange={value=>{setIssue(value);submission.current=''}} busy={busy} onCreate={create} onSearch={search} onOpen={open} onExample={value=>{setIssue(value);submission.current='' }}/><aside className="insight-column"><CaseOverview ticket={ticket} busy={busy} onResolve={resolve} onRetry={search}/><GraphSummary/><WorkflowCard/></aside></div>
 </main></div></div>;
}
