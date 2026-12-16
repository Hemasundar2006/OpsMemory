import React from 'react';
import {useState} from 'react';
import {Activity,ArrowUpRight,CheckCircle2,ChevronRight,MessageCircle,Plus,Send,ShieldCheck,X} from 'lucide-react';
import {request} from '../lib/api';

const questions=[
 {key:'service',prompt:'Which service or area is affected?',placeholder:'For example: Payments API'},
 {key:'symptoms',prompt:'What is happening?',placeholder:'Describe the problem in your own words'},
 {key:'context',prompt:'When did it start, and do you see an error code?',placeholder:'For example: Started after the 10:00 deploy, returning 503'}
];

function answerText(answer){
 if(!answer)return 'Your report has been submitted to the operations team.';
 if(answer.state==='match')return `I found a verified memory match. Previous cause: ${answer.cause}. Previous fix: ${answer.fix}`;
 if(answer.state==='unavailable')return 'Your ticket was saved, but team memory is temporarily unavailable. An investigator can continue from the ticket.';
 if(answer.state==='ambiguous')return 'I found similar incidents with different fixes. An investigator should review the case before taking action.';
 return 'Your ticket was saved. No verified fix matched yet. An investigator will review the suggested checks.';
}

export default function UserChat({user,onLogout}){
 const [open,setOpen]=useState(false),[step,setStep]=useState(0),[draft,setDraft]=useState(''),[answers,setAnswers]=useState({}),[messages,setMessages]=useState([{from:'assistant',text:'Hi! I can help report an operational issue. I’ll ask three quick questions, one at a time.'}]),[result,setResult]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const question=questions[step];
 function reset(){setStep(0);setDraft('');setAnswers({});setResult(null);setError('');setMessages([{from:'assistant',text:'Let’s start a new report. Which service or area is affected?'}])}
 function close(){setOpen(false)}
 async function submit(e){
  e.preventDefault();if(!draft.trim()||busy)return;
  const value=draft.trim();const next={...answers,[question.key]:value};
  setAnswers(next);setDraft('');setMessages(current=>[...current,{from:'user',text:value}]);setError('');
  if(step<questions.length-1){const nextStep=step+1;setStep(nextStep);setMessages(current=>[...current,{from:'assistant',text:questions[nextStep].prompt}]);return}
  setBusy(true);
  try{const response=await request('',{request_id:crypto.randomUUID(),issue:`Affected service: ${next.service}\nProblem: ${next.symptoms}\nTiming and error context: ${next.context}`});setResult(response);setMessages(current=>[...current,{from:'assistant',text:answerText(response.answer)}])}catch(e){setError(e.message);setMessages(current=>[...current,{from:'assistant',text:'I could not submit that report. Please try again.'}])}finally{setBusy(false)}
 }
 return <div className="user-portal"><header className="user-portal-header"><div className="user-portal-brand"><div className="brand-mark"><Activity size={18}/></div><div><strong>OpsMemory</strong><span>Operations support</span></div></div><div className="user-portal-actions"><span className="user-role-pill">Requester</span><span className="user-portal-name">{user}</span><button className="user-logout" onClick={onLogout}>Sign out</button></div></header><main className="user-portal-main"><div className="user-welcome"><span className="eyebrow">INTERNAL SUPPORT</span><h1>How can we help?</h1><p>Report an operational issue and our investigation team will use verified history to guide the next step.</p><div className="user-trust"><ShieldCheck size={16}/> Private workspace · Do not include passwords, tokens, or customer data</div></div><div className="user-help-cards"><div><strong>Report an issue</strong><span>Answer a few questions in chat.</span></div><div><strong>Get a verified path</strong><span>Investigators review the evidence.</span></div></div></main>{!open&&<button className="user-chat-launch" onClick={()=>{setOpen(true);if(!messages.length)reset()}}><MessageCircle size={19}/><span>Report an issue</span></button>}{open&&<section className="user-chat-panel" aria-label="Report an issue chat"><header className="user-chat-header"><div><div className="chat-agent-icon"><Activity size={16}/></div><div><strong>OpsMemory support</strong><span>Guided incident report</span></div></div><button onClick={close} aria-label="Close chat"><X size={17}/></button></header><div className="user-chat-progress"><span className="eyebrow">STEP {result?'COMPLETE':step+1} OF {questions.length}</span>{!result&&<div className="progress-dots">{questions.map((_,index)=><i key={index} className={index<=step?'done':''}/>)}</div>}</div><div className="user-chat-messages">{messages.map((message,index)=><div className={'user-chat-message '+message.from} key={index}><div className="user-chat-bubble">{message.text}</div></div>)}{result&&<div className="user-ticket-created"><CheckCircle2 size={15}/><span>Ticket created <strong>{result.ticket.id}</strong></span></div>}{error&&<p className="error" role="alert">{error}</p>}</div>{result?<div className="user-chat-footer"><button className="user-new-report" onClick={reset}><Plus size={15}/> Report another issue</button></div>:<form className="user-chat-input" onSubmit={submit}><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder={question.placeholder} disabled={busy} autoFocus required/><button disabled={busy||!draft.trim()} aria-label="Send answer">{busy?<ChevronRight className="spin" size={17}/>:<Send size={16}/>}</button></form>}</section>}</div>;
}
