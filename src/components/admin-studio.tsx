'use client';
import { useCallback, useEffect, useState } from 'react';
import { Shield, ShieldOff, Ban, RefreshCw, Bot, FolderOpen, ChevronDown, Eye, LogOut } from 'lucide-react';

type AdminProject = { id:string; name:string; updated_at:string; blocks_count:number; features?:string[]; tickets_enabled?:boolean; bot?:{username:string|null;enabled:boolean;status:string}|null };
type AdminUser = { id:string; email:string|null; created_at:string; is_admin:boolean; is_banned:boolean; ban_reason:string|null; projects:AdminProject[] };

export default function AdminStudio() {
  const [users,setUsers]=useState<AdminUser[]>([]);
  const [busy,setBusy]=useState<string|null>(null);
  const [notice,setNotice]=useState('');
  const [reason,setReason]=useState<Record<string,string>>({});
  const [expandedUser,setExpandedUser]=useState<string|null>(null);
  const [viewingUser,setViewingUser]=useState<AdminUser|null>(null);
  const load=useCallback(async()=>{setBusy('load');try{const r=await fetch('/api/admin',{cache:'no-store'});const d=await r.json();if(!r.ok)throw new Error(d.error||'Błąd panelu');setUsers(d.users||[]);setViewingUser(current=>current ? (d.users||[]).find((u:AdminUser)=>u.id===current.id)||null : null);}catch(e){setNotice(e instanceof Error?e.message:'Nie udało się pobrać danych.');}finally{setBusy(null);}},[]);
  useEffect(()=>{void load();},[load]);
  async function act(userId:string,action:'role'|'ban',enabled:boolean){
    setBusy(userId);setNotice('');
    try{const r=await fetch('/api/admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({userId,action,enabled,reason:reason[userId]||''})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Nie udało się wykonać akcji.');await load();setNotice('Zmiany zapisane.');}
    catch(e){setNotice(e instanceof Error?e.message:'Wystąpił błąd.');setBusy(null);}
  }
  return <div className="admin-studio">
    <div className="admin-heading"><div><span className="panel-kicker">STREFA CHRONIONA</span><h2><Shield size={22}/> Panel administratora</h2><p>Użytkownicy, projekty, boty i uprawnienia. Tokeny botów nie są tutaj ujawniane.</p></div><button className="admin-refresh" onClick={()=>void load()} disabled={busy!==null}><RefreshCw size={15}/> Odśwież</button></div>
    {notice&&<p className="admin-notice" role="status">{notice}</p>}
    {viewingUser&&<section className="admin-view-mode">
      <div className="admin-view-banner"><div><span className="admin-view-eyebrow"><Eye size={14}/> PODGLĄD PROFILU UŻYTKOWNIKA</span><h3>{viewingUser.email||'Konto bez e-maila'}</h3><p>Oglądasz dane i zasoby tego konta w trybie tylko do odczytu. Nie jesteś zalogowany jako ten użytkownik.</p></div><button onClick={()=>setViewingUser(null)}><LogOut size={15}/> Wyjdź z tej perspektywy</button></div>
      <div className="admin-view-stats"><div><strong>{viewingUser.projects?.length||0}</strong><span>projektów</span></div><div><strong>{viewingUser.projects?.reduce((n,p)=>n+(p.blocks_count||0),0)||0}</strong><span>bloczków łącznie</span></div><div><strong>{viewingUser.projects?.filter(p=>p.bot?.enabled).length||0}</strong><span>aktywnych botów</span></div></div>
      <div className="admin-view-details"><b>Profil konta</b><span>ID: {viewingUser.id}</span><span>Utworzono: {new Date(viewingUser.created_at).toLocaleString('pl-PL')}</span><span>Rola: {viewingUser.is_admin?'Administrator':'Użytkownik'}</span><span>Status: {viewingUser.is_banned?'Zbanowany':'Aktywny'}</span>{viewingUser.is_banned&&<span>Powód bana: {viewingUser.ban_reason||'Nie podano'}</span>}</div>
      <div className="admin-view-projects"><b><FolderOpen size={15}/> Co ma użytkownik — projekty i boty</b>
        {(viewingUser.projects||[]).length===0?<p>To konto nie ma jeszcze żadnych projektów.</p>:(viewingUser.projects||[]).map(p=><article className="admin-view-project" key={p.id}><div className="admin-view-project-head"><strong>{p.name}</strong><span>{p.blocks_count} bloczków</span></div><div className="admin-view-project-meta"><span>Tickety: {p.tickets_enabled?'włączone':'wyłączone'}</span><span>Aktywne funkcje: {(p.features||[]).length?(p.features||[]).join(', '):'brak'}</span><span>Ostatnia zmiana: {p.updated_at?new Date(p.updated_at).toLocaleString('pl-PL'):'—'}</span><span>ID projektu: {p.id}</span></div><div className="admin-view-bot"><Bot size={15}/><span>{p.bot?.username||'Brak podłączonego bota'}</span><span className={p.bot?.enabled?'admin-online':'admin-offline'}>{p.bot?.enabled?'Włączony':'Wyłączony'} · {p.bot?.status||'brak statusu'}</span></div></article>)}
      </div>
    </section>}
    <div className="admin-summary"><strong>{users.length}</strong><span>użytkowników</span><strong>{users.filter(u=>u.is_admin).length}</strong><span>administratorów</span><strong>{users.filter(u=>u.is_banned).length}</strong><span>zbanowanych</span></div>
    {users.map(u=><article className="admin-user" key={u.id}>
      <div className="admin-user-top"><div><h3>{u.email||'Konto bez e-maila'}</h3><small>Utworzono: {new Date(u.created_at).toLocaleString('pl-PL')}</small><div className="admin-tags">{u.is_admin&&<span>Administrator</span>}{u.is_banned&&<span className="banned-tag">Zbanowany</span>}</div></div><div className="admin-actions">
        <button className="admin-profile-toggle" onClick={()=>setExpandedUser(expandedUser===u.id?null:u.id)}><ChevronDown size={14}/> {expandedUser===u.id?'Ukryj profil':'Rozwiń profil'}</button>
        <button className="admin-view-button" onClick={()=>{window.location.href='/?adminViewUser='+encodeURIComponent(u.id);}}><Eye size={14}/> Wyświetl z perspektywy użytkownika</button>
        <button onClick={()=>void act(u.id,'role',!u.is_admin)} disabled={busy!==null||u.id===''}>{u.is_admin?<><ShieldOff size={14}/> Odbierz admina</>:<><Shield size={14}/> Nadaj admina</>}</button>
        <button className={u.is_banned?'unban-action':'ban-action'} onClick={()=>void act(u.id,'ban',!u.is_banned)} disabled={busy!==null}><Ban size={14}/>{u.is_banned?'Odbanuj':'Zbanuj'}</button>
      </div></div>
      {expandedUser===u.id&&<div className="admin-expanded-profile"><div><b>Profil użytkownika</b><span>Identyfikator: {u.id}</span><span>Projekty: {u.projects?.length||0}</span><span>Bloczki: {u.projects?.reduce((n,p)=>n+(p.blocks_count||0),0)||0}</span><span>Boty: {(u.projects||[]).filter(p=>p.bot?.enabled).length} włączonych</span></div><div className="admin-projects"><b><FolderOpen size={14}/> Projekty ({u.projects?.length||0})</b>
      {(u.projects||[]).length===0?<small>Brak projektów.</small>:(u.projects||[]).map(p=><div className="admin-project" key={p.id}><div><strong>{p.name}</strong><small>{p.blocks_count} bloczków · Tickety: {p.tickets_enabled?'włączone':'wyłączone'} · Funkcje: {(p.features||[]).length ? (p.features||[]).join(', ') : 'brak aktywnych'} · ID: {p.id}</small></div><span className={p.bot?.enabled?'admin-online':'admin-offline'}><Bot size={13}/>{p.bot?.username||'Brak bota'} · {p.bot?.status||'—'}</span></div>)}
      </div></div>}
      {u.is_banned&&<p className="admin-ban-reason">Powód: {u.ban_reason||'Nie podano'}</p>}
      {!u.is_banned&&<input className="admin-reason" value={reason[u.id]||''} onChange={e=>setReason(s=>({...s,[u.id]:e.target.value}))} placeholder="Powód bana (opcjonalnie)"/>}
    </article>)}
    {busy==='load'&&<p>Ładowanie danych…</p>}
  </div>;
}
