import React from 'react';
import {ArrowUpRight,Sparkles} from 'lucide-react';

export default function EmptyWorkspace({onExample}){
 return <div className="empty-workspace"><div className="empty-icon"><Sparkles size={24}/></div><h2>Start an investigation</h2><p>Describe an operational issue and OpsMemory will search verified fixes from your workspace.</p>
  <div className="prompt-chips"><button onClick={()=>onExample('The payments API returns 503 errors intermittently after a recent deployment.')}><span>Example</span>API errors after deploy <ArrowUpRight size={14}/></button><button onClick={()=>onExample('Users are seeing slow login responses and occasional timeouts.')}><span>Example</span>Login latency spike <ArrowUpRight size={14}/></button></div>
 </div>;
}
