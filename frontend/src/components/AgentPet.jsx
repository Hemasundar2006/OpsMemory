import React from 'react';

export default function AgentPet({mode='idle',size='small',label=true}){
 return <div className={'agent-pet '+size+' '+mode} aria-label={mode==='thinking'?'OpsMemory agent is thinking':'OpsMemory agent'}>
  <span className="pet-aura"/><span className="pet-spark spark-one">✦</span><span className="pet-spark spark-two">·</span>
  <img src="/opsmemory-pet.png" alt=""/>
  {label&&<span className="pet-status-dot"/>}
 </div>;
}
