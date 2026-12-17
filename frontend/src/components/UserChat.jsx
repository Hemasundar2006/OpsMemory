import React from 'react';
import {useEffect,useState} from 'react';
import {Activity,Bell,CheckCircle2,ChevronRight,Plus,Send,ShieldCheck,X} from 'lucide-react';
import {assistantRequest,request} from '../lib/api';
import AgentPet from './AgentPet';

const initialQuestion='Which service or area is affected?';
const initialConversation=[{role:'assistant',content:initialQuestion}];

function answerText(answer){
 if(answer?.state==='match')return `I found a similar resolved problem. Follow these troubleshooting steps:\n${(answer.steps||[]).map((step,index)=>`${index+1}. ${step}`).join('\n')}`;
 if(answer?.state==='unavailable')return `I could not check team memory right now. Try these safe checks:\n${(answer.steps||[]).map((step,index)=>`${index+1}. ${step}`).join('\n')}`;
 if(answer?.state==='ambiguous')return `I found similar incidents with different fixes. Try these checks and let us know whether the problem is resolved:\n${(answer.steps||[]).map((step,index)=>`${index+1}. ${step}`).join('\n')}`;
 return `I could not find a verified previous fix. Try these troubleshooting steps:\n${(answer?.steps||[]).map((step,index)=>`${index+1}. ${step}`).join('\n')}`;
}

export default function UserChat({user,onLogout}){
 const [open,setOpen]=useState(false),[notificationOpen,setNotificationOpen]=useState(false),[notifications,setNotifications]=useState([]),[question,setQuestion]=useState(initialQuestion),[draft,setDraft]=useState(''),[conversation,setConversation]=useState(initialConversation),[messages,setMessages]=useState([{from:'assistant',text:'Hi! Tell me what is happening. I’ll ask only for the context needed to understand the incident.'}]),[analysis,setAnalysis]=useState(null),[outcome,setOutcome]=useState(null),[followup,setFollowup]=useState(null),[result,setResult]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');

 useEffect(()=>{
  let active=true;
  async function poll(){
   try{
    const notices=await request('/notifications');
    if(!active)return;
    setNotifications(current=>{const merged=[...notices,...current];return merged.filter((notice,index,array)=>array.findIndex(item=>item.id===notice.id)===index).slice(0,20)});
   }catch{}
  }
  poll();const timer=setInterval(poll,15000);return()=>{active=false;clearInterval(timer)};
 },[]);

 function openNotification(notice){
  setNotificationOpen(false);setOpen(true);setFollowup({ticketId:notice.incident_id,notificationId:notice.id,status:'pending'});
  setMessages(current=>[...current,{from:'assistant',text:`${notice.content}\n\nPlease review the updated solution and choose Resolved or Not resolved.`}]);
  setNotifications(current=>current.filter(item=>item.id!==notice.id));
  request(`/notifications/${notice.id}/read`,{}).catch(()=>{});
 }
 function reset(){setQuestion(initialQuestion);setDraft('');setConversation(initialConversation);setAnalysis(null);setOutcome(null);setFollowup(null);setResult(null);setError('');setMessages([{from:'assistant',text:'Let’s start a new report. Which service or area is affected?'}])}
 function close(){setOpen(false)}

 async function submit(e){
  e.preventDefault();if(!draft.trim()||busy)return;
  const value=draft.trim();setDraft('');setError('');setBusy(true);
  if(followup&&followup.status==='not-resolved'){
   setMessages(current=>[...current,{from:'user',text:value}]);
   try{await request(`/${followup.ticketId}/feedback`,{verdict:'not_resolved',message:value});setFollowup(current=>({...current,status:'submitted'}));setMessages(current=>[...current,{from:'assistant',text:'I added your follow-up to the existing ticket and notified the investigator. The conversation will continue there.'}])}
   catch(e){setError(e.message);setMessages(current=>[...current,{from:'assistant',text:'I could not update the ticket. Please try again.'}])}finally{setBusy(false)}
   return
  }
  if(analysis&&outcome==='not-resolved'){
   setMessages(current=>[...current,{from:'user',text:value}]);
   try{await createTicket(value)}catch(e){setError(e.message);setMessages(current=>[...current,{from:'assistant',text:'I could not create the ticket. Please try again.'}])}finally{setBusy(false)}
   return
  }
  const nextConversation=[...conversation,{role:'user',content:value}];setConversation(nextConversation);setMessages(current=>[...current,{from:'user',text:value}]);
  try{
   const agent=await assistantRequest('/turn',{messages:nextConversation});
   if(!agent.done){setQuestion(agent.question);setConversation(current=>[...current,{role:'assistant',content:agent.question}]);setMessages(current=>[...current,{from:'assistant',text:agent.question}]);return}
   const response=await request('/preview',{issue:agent.issue_text});setAnalysis({intake:agent,answer:response.answer});setOutcome('pending');
   setMessages(current=>[...current,{from:'assistant',text:[agent.assistant_message||'I have enough context to understand the incident.',answerText(response.answer),'Did these steps resolve the problem?'].join('\n\n')}]);
  }catch(e){setError(e.message);setMessages(current=>[...current,{from:'assistant',text:'I could not analyze that answer. Please try again.'}])}finally{setBusy(false)}
 }

 async function createTicket(extra=''){
  const steps=(analysis.answer.steps||[]).map((step,index)=>`${index+1}. ${step}`).join('\n');
  const issue=analysis.intake.issue_text+`\n\nTroubleshooting steps already provided:\n${steps}\n\nOutcome: Not resolved.`+(extra?`\nAdditional details from requester: ${extra}`:'');
  const chatMessages=[...conversation,{role:'assistant',content:answerText(analysis.answer)},{role:'user',content:`Not resolved.${extra?` ${extra}`:''}`}];
  const response=await request('',{request_id:crypto.randomUUID(),issue,messages:chatMessages});setResult({ticket:response.ticket});setOutcome('created');setMessages(current=>[...current,{from:'assistant',text:`I created ticket ${response.ticket.id} with the troubleshooting steps and your additional details. An investigator will continue from here.`}]);
 }
 function markResolved(){setOutcome('resolved');setMessages(current=>[...current,{from:'assistant',text:'Great — I’m glad the problem is resolved. No ticket was created.'}])}
 function markNotResolved(){setOutcome('not-resolved');setMessages(current=>[...current,{from:'assistant',text:'Tell me what did not work or add any new error details. I’ll include them with the troubleshooting steps when I raise the ticket.'}])}
 async function markFollowupResolved(){if(!followup||busy)return;setBusy(true);setError('');try{await request(`/${followup.ticketId}/feedback`,{verdict:'resolved',message:''});setFollowup(current=>({...current,status:'resolved'}));setMessages(current=>[...current,{from:'assistant',text:'Thanks for confirming. I marked the investigator’s solution as resolved.'}])}catch(e){setError(e.message)}finally{setBusy(false)}}
 function markFollowupNotResolved(){setFollowup(current=>({...current,status:'not-resolved'}));setMessages(current=>[...current,{from:'assistant',text:'Tell me what did not work or add any new error details. I’ll send it back to the investigator in this same ticket.'}])}

 const awaitingInitial=analysis&&outcome==='pending';const awaitingFollowup=followup&&followup.status==='pending';const waitingForDetails=(analysis&&outcome==='not-resolved')||(followup&&followup.status==='not-resolved');const finished=result||outcome==='resolved'||followup?.status==='resolved'||followup?.status==='submitted';
 return <div className="user-portal"><header className="user-portal-header"><div className="user-portal-brand"><div className="brand-mark"><Activity size={18}/></div><div><strong>OpsMemory</strong><span>Operations support</span></div></div><div className="user-portal-actions"><div className="user-notification-wrap"><button className="user-notification-button" onClick={()=>setNotificationOpen(current=>!current)} aria-label="Open notifications" title="Notifications"><Bell size={17}/>{notifications.length>0&&<span className="user-notification-count">{notifications.length>9?'9+':notifications.length}</span>}</button>{notificationOpen&&<div className="user-notification-popover"><strong>Notifications</strong>{notifications.length===0?<p>No new updates.</p>:notifications.map(notice=><button key={notice.id} onClick={()=>openNotification(notice)}><span>{notice.content}</span><small>Open ticket {notice.incident_id}</small></button>)}</div>}</div><span className="user-role-pill">Requester</span><span className="user-portal-name">{user}</span><button className="user-logout" onClick={onLogout}>Sign out</button></div></header><main className="user-portal-main"><div className="user-welcome"><AgentPet size="hero" label={false}/><span className="eyebrow">INTERNAL SUPPORT</span><h1>How can we help?</h1><p>Report an operational issue and our agent will understand the context before creating a ticket.</p><div className="user-trust"><ShieldCheck size={16}/> Private workspace · Do not include passwords, tokens, or customer data</div></div><div className="user-help-cards"><div><strong>Report an issue</strong><span>The agent asks only relevant follow-up questions.</span></div><div><strong>Get a verified path</strong><span>Previous fixes and troubleshooting steps are recalled.</span></div></div></main>{!open&&<button className="user-chat-launch" aria-label="Open OpsMemory agent" title="Open OpsMemory agent" onClick={()=>setOpen(true)}><AgentPet size="button" label={false}/></button>}{open&&<section className="user-chat-panel" aria-label="Report an issue chat"><header className="user-chat-header"><div><AgentPet size="small" mode={busy?'thinking':'idle'} label={false}/><div><strong>OpsMemory support</strong><span>{busy?'Working on your report':'Incident support'}</span></div></div><button onClick={close} aria-label="Close chat"><X size={17}/></button></header><div className="user-chat-progress"><span className="assistant-presence"><span className="presence-dot"/>{busy?'Working':'Agent online'}</span></div><div className="user-chat-messages">{messages.map((message,index)=><div className={'user-chat-message '+message.from} key={index}>{message.from==='assistant'&&<AgentPet size="message" label={false}/>}<div className="user-chat-bubble">{message.text}</div></div>)}{busy&&<div className="user-chat-message assistant typing-message"><AgentPet size="message" mode="thinking" label={false}/><div className="user-chat-bubble"><span className="typing-dots"><i/><i/><i/></span></div></div>}{(awaitingInitial||awaitingFollowup)&&<div className="user-outcome"><strong>Was the problem resolved?</strong><div><button onClick={awaitingFollowup?markFollowupResolved:markResolved} disabled={busy}>Resolved</button><button onClick={awaitingFollowup?markFollowupNotResolved:markNotResolved} disabled={busy}>Not resolved</button></div></div>}{waitingForDetails&&<div className="user-outcome-note">Your next message will be added to the ticket.</div>}{result&&<div className="user-ticket-created"><CheckCircle2 size={15}/><span>Ticket created <strong>{result.ticket.id}</strong></span></div>}{error&&<p className="error" role="alert">{error}</p>}</div>{finished?<div className="user-chat-footer"><button className="user-new-report" onClick={reset}><Plus size={15}/> Report another issue</button></div>:<form className="user-chat-input" onSubmit={submit}><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder={waitingForDetails?'Add what failed or any new details…':question||'Type your answer…'} disabled={busy} autoFocus required/><button disabled={busy||!draft.trim()} aria-label={waitingForDetails?'Send follow-up':'Send answer'}>{busy?<ChevronRight className="spin" size={17}/>:<Send size={16}/>}</button></form>}</section>}</div>;
}
