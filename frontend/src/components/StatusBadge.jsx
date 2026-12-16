import React from 'react';
export default function StatusBadge({status}){
 const label=status==='resolved'?'Resolved':status==='investigating'?'Investigating':'Open';
 return <span className={'status-badge '+(status||'open')}><span className="status-dot"/>{label}</span>;
}
