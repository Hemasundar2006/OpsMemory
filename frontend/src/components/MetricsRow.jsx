import React from 'react';
import {BrainCircuit,CheckCircle2,Clock3,MessageSquare} from 'lucide-react';

export default function MetricsRow({items}){
 const openCount=items.filter(x=>x.status!=='resolved').length;
 const resolvedCount=items.filter(x=>x.status==='resolved').length;
 const metrics=[
  ['blue',MessageSquare,'All investigations',items.length,'Workspace total'],
  ['amber',Clock3,'Needs attention',openCount,'Open or investigating'],
  ['green',CheckCircle2,'Resolved',resolvedCount,'Verified outcomes'],
  ['purple',BrainCircuit,'Memory mode','Semantic','Hindsight connected']
 ];
 return <section className="metric-row">{metrics.map(([tone,Icon,label,value,caption])=><div className={'metric-card '+(tone==='purple'?'metric-highlight':'')} key={label}><div className={'metric-icon '+tone}><Icon size={17}/></div><div><span>{label}</span><strong>{value}</strong></div><small>{caption}</small></div>)}</section>;
}
