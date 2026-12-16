import React from 'react';
import {Activity} from 'lucide-react';

export default function WorkflowCard(){
 return <section className="side-card workflow-card"><div className="side-card-heading"><div><span className="eyebrow">WORKFLOW</span><h2>How it works</h2></div><Activity size={18}/></div><div className="workflow-step"><span>01</span><div><strong>Describe</strong><p>Capture the incident context.</p></div></div><div className="workflow-step"><span>02</span><div><strong>Recall</strong><p>Search verified team memory.</p></div></div><div className="workflow-step"><span>03</span><div><strong>Verify</strong><p>Save only confirmed outcomes.</p></div></div></section>;
}
