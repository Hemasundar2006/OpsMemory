import React from 'react';
import {useState} from 'react';
import {Activity,ArrowUpRight,CheckCircle2,ChevronRight,MessageCircle,Plus,Send,ShieldCheck,X} from 'lucide-react';
import {assistantRequest,request} from '../lib/api';
import AgentPet from './AgentPet';

const initialQuestion='Which service or area is affected?';
const initialConversation=[{role:'assistant',content:initialQuestion}];

function answerText(answer){
 if(!answer)return 'Your report has been submitted to the operations team.';
 if(answer.state==='match')return `You faced a similar problem before. I found your previous verified fix.\nCause: ${answer.cause}\nRecommended steps:\n${(answer.steps||[answer.fix]).map((step,index)=>`${index+1}. ${step}`).join('\n')}`;
 if(answer.state==='unavailable')return 'Your ticket was saved, but team memory is temporarily unavailable. An investigator can continue from the ticket.';
 if(answer.state==='ambiguous')return `I found similar incidents with different fixes. An investigator should review the case before taking action.\nSuggested checks:\n${(answer.steps||[]).map((step,index)=>`${index+1}. ${step}`).join('\n')}`;
 return `Your ticket was saved. I could not find a verified previous fix yet.\nSuggested troubleshooting steps:\n${(answer.steps||[]).map((step,index)=>`${index+1}. ${step}`).join('\n')}`;
}

export default function UserChat({user,onLogout}){
 const [open,setOpen]=useState(false),[question,setQuestion]=useState(initialQuestion),[draft,setDraft]=useState(''),[conversation,setConversation]=useState(initialConversation),[messages,setMessages]=useState([{from:'assistant',text:'Hi! Tell me what is happening. I’ll ask only for the context needed to understand the incident.'}]),[result,setResult]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 function reset(){setQuestion(initialQuestion);setDraft('');setConversation(initialConversation);setResult(null);setError('');setMessages([{from:'assistant',text:'Let’s start a new report. Which service or area is affected?'}])}
 function close(){setOpen(false)}
 async function submit(e){
  e.preventDefault();if(!draft.trim()||busy)return;
  const value=draft.trim();const nextConversation=[...conversation,{role:'user',content:value}];
  setDraft('');setConversation(nextConversation);setMessages(current=>[...current,{from:'user',text:value}]);setError('');setBusy(true);
  try{
   const agent=await assistantRequest('/turn',{messages:nextConversation});
   if(!agent.done){setQuestion(agent.question);setConversation(current=>[...current,{role:'assistant',content:agent.question}]);setMessages(current=>[...current,{from:'assistant',text:agent.question}]);return}
   const response=await request('',{request_id:crypto.randomUUID(),issue:agent.issue_text});
   setResult({ticket:response.ticket,answer:response.answer,analysis:agent});
   const explanation=[agent.assistant_message||'I have enough context to analyze this incident.',answerText(response.answer)].filter(Boolean).join('\n\n');
   setMessages(current=>[...current,{from:'assistant',text:explanation}]);
  }catch(e){setError(e.message);setMessages(current=>[...current,{from:'assistant',text:'I could not analyze that answer. Please try again.'}])}finally{setBusy(false)}
 }
 return <div className="user-portal"><header className="user-portal-header"><div className="user-portal-brand"><div className="brand-mark"><Activity size={18}/></div><div><strong>OpsMemory</strong><span>Operations support</span></div></div><div className="user-portal-actions"><span className="user-role-pill">Requester</span><span className="user-portal-name">{user}</span><button className="user-logout" onClick={onLogout}>Sign out</button></div></header><main className="user-portal-main"><div className="user-welcome"><AgentPet size="hero" label={false}/><span className="eyebrow">INTERNAL SUPPORT</span><h1>How can we help?</h1><p>Report an operational issue and our agent will understand the context before creating a ticket.</p><div className="user-trust"><ShieldCheck size={16}/> Private workspace · Do not include passwords, tokens, or customer data</div></div><div className="user-help-cards"><div><strong>Report an issue</strong><span>The agent asks only relevant follow-up questions.</span></div><div><strong>Get a verified path</strong><span>Previous fixes and troubleshooting steps are recalled.</span></div></div></main>{!open&&<button className="user-chat-launch" aria-label="Open OpsMemory agent" title="Open OpsMemory agent" onClick={()=>setOpen(true)}><AgentPet size="button" label={false}/></button>}{open&&<section className="user-chat-panel" aria-label="Report an issue chat"><header className="user-chat-header"><div><AgentPet size="small" mode={busy?'thinking':'idle'} label={false}/><div><strong>OpsMemory support</strong><span>{busy?'Analyzing your answer':'Adaptive incident agent'}</span></div></div><button onClick={close} aria-label="Close chat"><X size={17}/></button></header><div className="user-chat-progress"><span className="assistant-presence"><span className="presence-dot"/>{busy?'Analyzing issue':'Agent online'}</span></div><div className="user-chat-messages">{messages.map((message,index)=><div className={'user-chat-message '+message.from} key={index}>{message.from==='assistant'&&<AgentPet size="message" label={false}/>}<div className="user-chat-bubble">{message.text}</div></div>)}{busy&&<div className="user-chat-message assistant typing-message"><AgentPet size="message" mode="thinking" label={false}/><div className="user-chat-bubble"><span className="typing-dots"><i/><i/><i/></span></div></div>}{result&&<div className="user-ticket-created"><CheckCircle2 size={15}/><span>Ticket created <strong>{result.ticket.id}</strong></span></div>}{error&&<p className="error" role="alert">{error}</p>}</div>{result?<div className="user-chat-footer"><button className="user-new-report" onClick={reset}><Plus size={15}/> Report another issue</button></div>:<form className="user-chat-input" onSubmit={submit}><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder={question||'Type your answer…'} disabled={busy} autoFocus required/><button disabled={busy||!draft.trim()} aria-label="Send answer">{busy?<ChevronRight className="spin" size={17}/>:<Send size={16}/>}</button></form>}</section>}</div>;
}
