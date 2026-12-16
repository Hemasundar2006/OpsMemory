import React from 'react';
import {Activity,ArrowUpRight,ShieldCheck} from 'lucide-react';
import {useEffect,useState} from 'react';
import {sessionRequest} from '../lib/api';
import AppView from './AppView';
import UserChat from './UserChat';

export default function SessionGate(){
 const [user,setUser]=useState(undefined),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{let active=true;sessionRequest().then(d=>{if(active)setUser(d.username?d:null)}).catch(()=>{if(active){setUser(null);setError('Could not reach OpsMemory. Try again.')}});return()=>{active=false}},[]);
 async function login(e){e.preventDefault();const values=Object.fromEntries(new FormData(e.currentTarget));setBusy(true);setError('');try{setUser(await sessionRequest('/login',values))}catch(e){setError(e.message)}finally{setBusy(false)}}
 async function logout(){try{await sessionRequest('/logout',{});setUser(null);setError('')}catch(e){setError(e.message)}}
 if(user===undefined)return <main className="loading-screen"><div className="loading-mark"><Activity size={20}/></div><p role="status">Opening OpsMemory…</p></main>;
 if(user)return user.role==='investigator'?<AppView user={user.username} onLogout={logout} sessionError={error}/>:<UserChat user={user.username} onLogout={logout}/>;
 return <main className="signin"><section className="signin-card"><div className="signin-brand"><div className="brand-mark"><Activity size={18}/></div><strong>OpsMemory</strong></div><span className="eyebrow">PRIVATE OPERATIONS WORKSPACE</span><h1>Sign in to your incident console</h1><p>Access your team’s verified operational memory.</p><form onSubmit={login}><label htmlFor="username">Username</label><input id="username" name="username" autoComplete="username" required maxLength={40} placeholder="your.username"/><label htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required maxLength={128} placeholder="Enter your password"/>{error&&<p className="error" role="alert">{error}</p>}<button disabled={busy}>{busy?'Signing in…':'Sign in'} <ArrowUpRight size={15}/></button></form><div className="signin-footer"><ShieldCheck size={14}/> Your workspace is private and access-controlled.</div></section></main>;
}
