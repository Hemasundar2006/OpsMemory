import React from 'react';
import {ChevronRight,LogOut} from 'lucide-react';

export default function Topbar({user,onLogout}){
 return <header className="topbar"><div className="breadcrumbs"><span>Workspace</span><ChevronRight size={14}/><strong>Incident assistant</strong></div><div className="topbar-actions"><span className="live-status"><span/>Live system</span><div className="user-menu"><div className="user-avatar">{user?.slice(0,1).toUpperCase()}</div><span>{user}</span><button className="logout-button" onClick={onLogout} title="Sign out"><LogOut size={15}/></button></div></div></header>;
}
