import React from 'react';
import {ArrowUpRight,BrainCircuit,Lightbulb,Search,ShieldCheck,Sparkles,Ticket} from 'lucide-react';
import Answer from './Answer';
import EmptyWorkspace from './EmptyWorkspace';
import StatusBadge from './StatusBadge';

function ThreadMessage({message}){
 const requester=message.sender_role==='requester';
 const label=requester?'Requester':message.sender_role==='investigator'?'Investigator':'OpsMemory';
 return <div className={'chat-message '+(requester?'user-message':'assistant-message')}><div className={'message-avatar '+(requester?'user-message-avatar':'assistant-avatar')}>{requester?<Ticket size={16}/>:<BrainCircuit size={16}/>}</div><div className="message-content"><div className="message-meta"><strong>{label}</strong><span>{message.created_at?new Date(message.created_at).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'Incident update'}</span></div><p>{message.content}</p></div></div>
}

export default function ConversationPanel({ticket,answer,issue,onIssueChange,busy,onCreate,onSearch,onOpen,onExample}){
 const thread=ticket?.messages||[];
 return <section className="conversation-panel panel-surface"><div className="panel-header"><div><div className="panel-kicker"><span className="online-dot"/>INVESTIGATION THREAD</div><h2>Incident conversation</h2></div>{ticket?<StatusBadge status={ticket.status}/>:<span className="ready-badge"><Sparkles size={13}/>Ready</span>}</div>
  <div className="chat-feed">{!ticket?<EmptyWorkspace onExample={onExample}/>:thread.length?<>{thread.map(message=><ThreadMessage key={message.id} message={message}/>)}</>:<>
   <div className="chat-message user-message"><div className="message-avatar user-message-avatar"><Ticket size={16}/></div><div className="message-content"><div className="message-meta"><strong>Requester</strong><span>New incident report</span></div><p>{ticket.symptoms}</p><div className="ticket-ref"><Ticket size={13}/>{ticket.id}<span>•</span><StatusBadge status={ticket.status}/></div></div></div>
   {answer?<Answer answer={answer} onRetry={onSearch} busy={!!busy} onOpen={onOpen}/>:<div className="assistant-placeholder"><div className="message-avatar assistant-avatar"><BrainCircuit size={16}/></div><div><strong>Ready to investigate</strong><p>Search verified memory for similar incidents.</p><button className="secondary-button compact-button" onClick={onSearch} disabled={!!busy}><Search size={14}/> Check history</button></div></div>}
  </>}{ticket&&ticket.status!=='resolved'&&<div className="chat-hint"><Lightbulb size={15}/><span>Record a verified fix after confirming the requester’s problem is resolved.</span></div>}</div>
  <form className="chat-composer" onSubmit={onCreate}><div className="composer-label"><span>NEW MESSAGE</span><small>Describe a fresh incident</small></div><textarea value={issue} onChange={e=>onIssueChange(e.target.value)} disabled={!!busy} placeholder="What happened? Include the error, affected service, and when it started…" minLength={10} maxLength={1600} required/><div className="composer-footer"><span><ShieldCheck size={14}/> Sensitive data is automatically filtered</span><button disabled={!!busy}><span>{busy?'Working…':'Start investigation'}</span><ArrowUpRight size={15}/></button></div></form>
 </section>;
}
