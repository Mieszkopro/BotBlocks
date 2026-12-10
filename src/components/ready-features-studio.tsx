'use client';
import { useEffect, useState } from 'react';
import { BellRing, CheckCircle2, Clock3, RefreshCw, Save, Youtube, FileText, Zap } from 'lucide-react';

type Guild = { id: string; name: string; channels: { id: string; name: string; type: number }[] };
type Config = {
 youtube: { enabled: boolean; guildId: string; channelId: string; youtubeChannelId: string; message: string };
 slowmode: { enabled: boolean; guildId: string; channelId: string; seconds: number };
 topic: { enabled: boolean; guildId: string; channelId: string; topic: string };
};
const defaults: Config = {
 youtube: { enabled: false, guildId: '', channelId: '', youtubeChannelId: '', message: '🎬 Nowy film na YouTube: {title} {url}' },
 slowmode: { enabled: false, guildId: '', channelId: '', seconds: 5 },
 topic: { enabled: false, guildId: '', channelId: '', topic: '' },
};
export default function ReadyFeaturesStudio({ projectId, userEmail }: { projectId: string | null; userEmail: string | null }) {
 const [config,setConfig]=useState<Config>(defaults), [guilds,setGuilds]=useState<Guild[]>([]), [loading,setLoading]=useState(false), [saving,setSaving]=useState(false), [notice,setNotice]=useState('');
 useEffect(()=>{ if(!projectId||!userEmail){setConfig(defaults);return;} let alive=true; setLoading(true);
  fetch('/api/ready-features?projectId='+encodeURIComponent(projectId),{cache:'no-store'}).then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.error||'Nie udało się pobrać ustawień.');if(alive){setConfig({...defaults,...d.config});setGuilds(d.directory?.guilds??[]);}}).catch(e=>{if(alive)setNotice(e.message);}).finally(()=>{if(alive)setLoading(false);});
  return ()=>{alive=false;};
 },[projectId,userEmail]);
 const patch=(key:keyof Config,value:Partial<Config[keyof Config]>)=>setConfig(old=>({...old,[key]:{...old[key],...value}}));
 const channelOptions=(guildId:string)=>guilds.find(g=>g.id===guildId)?.channels.filter(c=>c.type===0||c.type===5)??[];
 async function refresh(){if(!projectId)return;try{const r=await fetch('/api/ready-features?projectId='+encodeURIComponent(projectId),{cache:'no-store'});const d=await r.json();if(!r.ok)throw new Error(d.error);setGuilds(d.directory?.guilds??[]);setNotice('Lista serwerów i kanałów odświeżona.');}catch(e){setNotice(e instanceof Error?e.message:'Błąd odświeżania.');}}
 async function save(){if(!projectId){setNotice('Najpierw zapisz projekt.');return;}setSaving(true);setNotice('');
  try{const r=await fetch('/api/ready-features',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId,config})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Nie udało się zapisać.');setConfig({...defaults,...d.config});setNotice('Zapisano. Runner zastosuje ustawienia na Discordzie, a YouTube sprawdza nowe filmy co 5 minut.');}
  catch(e){setNotice(e instanceof Error?e.message:'Błąd zapisu.');}finally{setSaving(false);}
 }
 const guildSelect=(key:keyof Config,value:string,field:'guildId'='guildId')=><select value={value} onChange={e=>patch(key,{guildId:e.target.value,channelId:''} as any)}><option value="">Wybierz serwer…</option>{guilds.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select>;
 const channelSelect=(key:keyof Config,item:{guildId:string;channelId:string})=><select value={item.channelId} disabled={!item.guildId} onChange={e=>patch(key,{channelId:e.target.value} as any)}><option value="">Wybierz kanał…</option>{channelOptions(item.guildId).map(c=><option key={c.id} value={c.id}># {c.name}</option>)}</select>;
 return <div className="ready-studio">
  <div className="ready-studio-hero"><div className="ready-studio-symbol"><Zap size={28}/></div><div><span className="panel-kicker">AUTOMATYZACJE DISCORD</span><h2>Gotowe funkcje</h2><p>Skonfiguruj funkcję bez tworzenia bloczków. Każda działa niezależnie po zapisaniu ustawień.</p></div><button type="button" onClick={refresh}><RefreshCw size={15}/> Odśwież serwery</button></div>
  {!userEmail?<div className="ready-studio-empty">Zaloguj się, aby konfigurować funkcje.</div>:!projectId?<div className="ready-studio-empty">Najpierw zapisz projekt i połącz z nim bota Discord.</div>:loading?<div className="ready-studio-empty">Wczytuję ustawienia…</div>:<>
   <section className="ready-config-card"><div className="ready-config-head"><div className="ready-config-icon"><Youtube/></div><div><span>01 / POWIADOMIENIA</span><h3>Nowe filmy na YouTube</h3><p>Bot sprawdza kanał YouTube co 5 minut i publikuje ogłoszenie na Discordzie.</p></div><label className="ready-toggle"><input type="checkbox" checked={config.youtube.enabled} onChange={e=>patch('youtube',{enabled:e.target.checked})}/><b>{config.youtube.enabled?'Włączona':'Wyłączona'}</b></label></div>
    <div className="ready-config-grid"><label>Serwer Discord{guildSelect('youtube',config.youtube.guildId)}</label><label>Kanał ogłoszeń{channelSelect('youtube',config.youtube)}</label><label className="wide">ID kanału YouTube<input value={config.youtube.youtubeChannelId} onChange={e=>patch('youtube',{youtubeChannelId:e.target.value})} placeholder="UCxxxxxxxxxxxxxxxxxxxxxx"/><small>Wklej identyfikator kanału zaczynający się od UC.</small></label><label className="wide">Wiadomość ogłoszenia<input maxLength={1000} value={config.youtube.message} onChange={e=>patch('youtube',{message:e.target.value})}/><small>Zmienne: {'{title}'}, {'{url}'}, {'{channel}'}.</small></label></div>
   </section>
   <section className="ready-config-card"><div className="ready-config-head"><div className="ready-config-icon"><Clock3/></div><div><span>02 / MODERACJA</span><h3>Slowmode kanału</h3><p>Ustawia limit czasu między wiadomościami na wskazanym kanale.</p></div><label className="ready-toggle"><input type="checkbox" checked={config.slowmode.enabled} onChange={e=>patch('slowmode',{enabled:e.target.checked})}/><b>{config.slowmode.enabled?'Włączona':'Wyłączona'}</b></label></div>
    <div className="ready-config-grid"><label>Serwer Discord{guildSelect('slowmode',config.slowmode.guildId)}</label><label>Kanał{channelSelect('slowmode',config.slowmode)}</label><label>Czas w sekundach<input type="number" min="0" max="21600" value={config.slowmode.seconds} onChange={e=>patch('slowmode',{seconds:Number(e.target.value)})}/><small>0 wyłącza slowmode. Maksymalnie 6 godzin.</small></label></div>
   </section>
   <section className="ready-config-card"><div className="ready-config-head"><div className="ready-config-icon"><FileText/></div><div><span>03 / KANAŁY</span><h3>Opis kanału</h3><p>Ustawia temat kanału tekstowego na Discordzie.</p></div><label className="ready-toggle"><input type="checkbox" checked={config.topic.enabled} onChange={e=>patch('topic',{enabled:e.target.checked})}/><b>{config.topic.enabled?'Włączona':'Wyłączona'}</b></label></div>
    <div className="ready-config-grid"><label>Serwer Discord{guildSelect('topic',config.topic.guildId)}</label><label>Kanał{channelSelect('topic',config.topic)}</label><label className="wide">Nowy opis kanału<textarea rows={3} maxLength={1024} value={config.topic.topic} onChange={e=>patch('topic',{topic:e.target.value})}/><small>Maksymalnie 1024 znaki.</small></label></div>
   </section>
   <div className="ready-studio-save"><span>{notice||'Wybierz serwer i kanał, skonfiguruj funkcję, a następnie zapisz.'}</span><button onClick={save} disabled={saving}><Save size={16}/>{saving?'Zapisuję…':'Zapisz konfiguracje'}</button></div>
   <p className="ready-studio-foot">Bot musi być online na wybranym serwerze. Do zmiany slowmode i opisu kanału potrzebuje uprawnienia „Zarządzanie kanałami”.</p>
  </>}
 </div>;
}
