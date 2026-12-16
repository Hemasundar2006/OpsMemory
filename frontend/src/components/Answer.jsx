import React from 'react';
import {ArrowUpRight,BrainCircuit,RefreshCw} from 'lucide-react';

export default function Answer({answer,onRetry,busy,onOpen}){
 if(!answer)return null;
 if(answer.state==='match')return <div className="chat-message assistant-message success-message">
  <div className="message-avatar assistant-avatar"><BrainCircuit size={16}/></div>
  <div className="message-content"><div className="message-meta"><strong>OpsMemory</strong><span>Verified memory match</span></div>
   <h3>Here’s what worked before</h3><p><strong>Cause</strong><br/>{answer.cause}</p><p><strong>Fix</strong><br/>{answer.fix}</p>
   <button className="text-button" disabled={busy} onClick={()=>onOpen(answer.source)}>View source ticket <ArrowUpRight size={14}/></button>
   <p className="message-note">Validate that the conditions match before applying this fix.</p>
  </div>
 </div>;
 const title={no_match:'No verified fix found',unavailable:'Memory service unavailable',ambiguous:'Conflicting memories found'}[answer.state]||'Investigation update';
 return <div className="chat-message assistant-message">
  <div className="message-avatar assistant-avatar"><BrainCircuit size={16}/></div>
  <div className="message-content"><div className="message-meta"><strong>OpsMemory</strong><span>Investigation guidance</span></div>
   <h3>{title}</h3><p>These are suggested checks, not a confirmed diagnosis.</p>
   <ol className="check-list">{answer.steps.map(x=><li key={x}>{x}</li>)}</ol>
   {answer.state==='unavailable'&&<button disabled={busy} className="secondary-button compact-button" onClick={onRetry}><RefreshCw size={14}/> Retry search</button>}
  </div>
 </div>;
}
