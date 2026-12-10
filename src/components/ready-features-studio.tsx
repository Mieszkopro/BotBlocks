'use client';
import { useEffect, useState } from 'react';
import { BellRing, Clock3, RefreshCw, Save, Youtube, FileText, Zap, UserPlus, UserMinus, Shield, Mail, MessageSquareWarning, Link2, Ban, ScrollText, Users, Hash, Settings2 } from 'lucide-react';

type Guild = { id: string; name: string; channels: { id: string; name: string; type: number }[]; roles?: { id: string; name: string; position: number }[] };
type Feature = Record<string, any>;
const defaults: Record<string, Feature> = {
  "youtube": {
    "enabled": false,
    "guildId": "",
    "channelId": "",
    "youtubeChannelId": "",
    "message": "🎬 Nowy film na YouTube: {title} {url}"
  },
  "slowmode": {
    "enabled": false,
    "guildId": "",
    "channelId": "",
    "seconds": 5
  },
  "topic": {
    "enabled": false,
    "guildId": "",
    "channelId": "",
    "topic": ""
  },
  "welcome": {
    "enabled": false,
    "guildId": "",
    "channelId": "",
    "message": "👋 Witaj {user} na serwerze **{server}**! Jesteś naszym {memberCount} członkiem."
  },
  "goodbye": {
    "enabled": false,
    "guildId": "",
    "channelId": "",
    "message": "👋 {username} opuścił(a) serwer **{server}**."
  },
  "autorole": {
    "enabled": false,
    "guildId": "",
    "roleId": ""
  },
  "welcomeDm": {
    "enabled": false,
    "guildId": "",
    "message": "Cześć {username}! Miło Cię widzieć na {server}."
  },
  "antiSpam": {
    "enabled": false,
    "guildId": "",
    "maxMessages": 6,
    "windowSeconds": 5,
    "timeoutSeconds": 60
  },
  "antiInvite": {
    "enabled": false,
    "guildId": "",
    "timeoutSeconds": 0
  },
  "antiLinks": {
    "enabled": false,
    "guildId": "",
    "allowedDomains": "",
    "timeoutSeconds": 0
  },
  "badWords": {
    "enabled": false,
    "guildId": "",
    "words": "",
    "timeoutSeconds": 0
  },
  "modLog": {
    "enabled": false,
    "guildId": "",
    "channelId": ""
  },
  "memberCounter": {
    "enabled": false,
    "guildId": "",
    "channelId": "",
    "template": "👥 Członkowie: {count}"
  }
};
const meta = [
 {id:'youtube',title:'Nowe filmy na YouTube',desc:'Powiadomienia o nowych filmach co 5 minut.',icon:Youtube,group:'Powiadomienia'},
 {id:'welcome',title:'Powitania na serwerze',desc:'Automatyczna wiadomość na wybranym kanale po dołączeniu osoby.',icon:UserPlus,group:'Społeczność'},
 {id:'goodbye',title:'Pożegnania',desc:'Wiadomość, gdy ktoś opuści serwer.',icon:UserMinus,group:'Społeczność'},
 {id:'autorole',title:'Automatyczna rola',desc:'Nadaj wybraną rolę każdej nowej osobie.',icon:Shield,group:'Społeczność'},
 {id:'welcomeDm',title:'Prywatna wiadomość powitalna',desc:'Wyślij nowej osobie wiadomość DM.',icon:Mail,group:'Społeczność'},
 {id:'memberCounter',title:'Licznik członków',desc:'Aktualizuj nazwę kanału głosowego liczbą osób na serwerze.',icon:Users,group:'Społeczność'},
 {id:'antiSpam',title:'Anti-spam',desc:'Wykrywaj serię wiadomości i automatycznie nakładaj timeout.',icon:MessageSquareWarning,group:'Bezpieczeństwo'},
 {id:'antiInvite',title:'Blokada zaproszeń Discord',desc:'Usuwaj linki zaproszeń do innych serwerów.',icon:Ban,group:'Bezpieczeństwo'},
 {id:'antiLinks',title:'Filtr linków',desc:'Blokuj linki poza listą dozwolonych domen.',icon:Link2,group:'Bezpieczeństwo'},
 {id:'badWords',title:'Filtr zakazanych słów',desc:'Usuwaj wiadomości zawierające określone słowa lub frazy.',icon:Shield,group:'Bezpieczeństwo'},
 {id:'modLog',title:'Dziennik moderacji',desc:'Zapisuj usunięte/edytowane wiadomości i zdarzenia członków.',icon:ScrollText,group:'Administracja'},
 {id:'slowmode',title:'Slowmode kanału',desc:'Ustaw limit czasu między wiadomościami.',icon:Clock3,group:'Administracja'},
 {id:'topic',title:'Opis kanału',desc:'Zmień temat wybranego kanału tekstowego.',icon:FileText,group:'Administracja'}
];
export default function ReadyFeaturesStudio({ projectId, userEmail }: { projectId: string | null; userEmail: string | null }) {
 const [config,setConfig]=useState<Record<string,Feature>>(defaults), [guilds,setGuilds]=useState<Guild[]>([]), [loading,setLoading]=useState(false), [saving,setSaving]=useState(false), [notice,setNotice]=useState('');
 useEffect(()=>{ if(!projectId||!userEmail){setConfig(defaults);return;} let alive=true; setLoading(true);
  fetch('/api/ready-features?projectId='+encodeURIComponent(projectId),{cache:'no-store'}).then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.error||'Nie udało się pobrać ustawień.');if(alive){setConfig({...defaults,...d.config});setGuilds(d.directory?.guilds??[]);}}).catch(e=>{if(alive)setNotice(e.message);}).finally(()=>{if(alive)setLoading(false);});
  return ()=>{alive=false;};
 },[projectId,userEmail]);
 const cfg=(id:string):Feature=>config[id]??defaults[id];
 const patch=(id:string,value:Feature)=>setConfig(old=>({...old,[id]:{...(old[id]??defaults[id]),...value}}));
 const channelOptions=(guildId:string,kind:'text'|'voice'='text')=>guilds.find(g=>g.id===guildId)?.channels.filter(c=>kind==='voice'?(c.type===2||c.type===13):(c.type===0||c.type===5))??[];
 async function refresh(){if(!projectId)return;try{const r=await fetch('/api/ready-features?projectId='+encodeURIComponent(projectId),{cache:'no-store'});const d=await r.json();if(!r.ok)throw new Error(d.error);setGuilds(d.directory?.guilds??[]);setNotice('Lista serwerów, kanałów i ról odświeżona.');}catch(e){setNotice(e instanceof Error?e.message:'Błąd odświeżania.');}}
 async function save(){if(!projectId){setNotice('Najpierw zapisz projekt.');return;}setSaving(true);setNotice('');
  try{const r=await fetch('/api/ready-features',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId,config})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Nie udało się zapisać.');setConfig({...defaults,...d.config});setNotice('Zapisano konfigurację. Runner zastosuje aktywne funkcje.');}
  catch(e){setNotice(e instanceof Error?e.message:'Błąd zapisu.');}finally{setSaving(false);}
 }
 const guildSelect=(id:string)=><select value={cfg(id).guildId||''} onChange={e=>patch(id,{guildId:e.target.value,channelId:'',roleId:''})}><option value="">Wybierz serwer…</option>{guilds.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select>;
 const channelSelect=(id:string,kind:'text'|'voice'='text')=><select value={cfg(id).channelId||''} disabled={!cfg(id).guildId} onChange={e=>patch(id,{channelId:e.target.value})}><option value="">Wybierz kanał…</option>{channelOptions(cfg(id).guildId,kind).map(c=><option key={c.id} value={c.id}>{kind==='voice'?'🔊':'#'} {c.name}</option>)}</select>;
 const roleSelect=(id:string)=><select value={cfg(id).roleId||''} disabled={!cfg(id).guildId} onChange={e=>patch(id,{roleId:e.target.value})}><option value="">Wybierz rolę…</option>{(guilds.find(g=>g.id===cfg(id).guildId)?.roles??[]).map(r=><option key={r.id} value={r.id}>@{r.name}</option>)}</select>;
 const textField=(id:string,key:string,label:string,placeholder='',hint='')=><label>{label}<input value={cfg(id)[key]??''} placeholder={placeholder} onChange={e=>patch(id,{[key]:e.target.value})}/>{hint&&<small>{hint}</small>}</label>;
 const numberField=(id:string,key:string,label:string,min:number,max:number,hint='')=><label>{label}<input type="number" min={min} max={max} value={cfg(id)[key]??0} onChange={e=>patch(id,{[key]:Math.max(min,Math.min(max,Number(e.target.value)||0))})}/>{hint&&<small>{hint}</small>}</label>;
 const areaField=(id:string,key:string,label:string,hint:string,rows=3)=><label className="wide">{label}<textarea rows={rows} value={cfg(id)[key]??''} onChange={e=>patch(id,{[key]:e.target.value})}/><small>{hint}</small></label>;
 const card=(id:string,children:any)=><section className="ready-config-card" key={id}><div className="ready-config-head"><div className="ready-config-icon">{(()=>{const Icon=meta.find(x=>x.id===id)?.icon??Settings2;return <Icon/>})()}</div><div><span>{meta.find(x=>x.id===id)?.group.toUpperCase()}</span><h3>{meta.find(x=>x.id===id)?.title}</h3><p>{meta.find(x=>x.id===id)?.desc}</p></div><label className="ready-toggle"><input type="checkbox" checked={!!cfg(id).enabled} onChange={e=>patch(id,{enabled:e.target.checked})}/><b>{cfg(id).enabled?'Włączona':'Wyłączona'}</b></label></div><div className="ready-config-grid">{children}</div></section>;
 const basic=(id:string,extra:any)=><>{<label>Serwer Discord{guildSelect(id)}</label>}{extra}</>;
 return <div className="ready-studio">
  <div className="ready-studio-hero"><div className="ready-studio-symbol"><Zap size={28}/></div><div><span className="panel-kicker">AUTOMATYZACJE DISCORD</span><h2>Gotowe funkcje</h2><p>13 gotowych modułów. Konfiguruj je niezależnie od edytora bloczków.</p></div><button type="button" onClick={refresh}><RefreshCw size={15}/> Odśwież serwery</button></div>
  {!userEmail?<div className="ready-studio-empty">Zaloguj się, aby konfigurować funkcje.</div>:!projectId?<div className="ready-studio-empty">Najpierw zapisz projekt i połącz z nim bota Discord.</div>:loading?<div className="ready-studio-empty">Wczytuję ustawienia…</div>:<>
   <div className="ready-group-title"><BellRing size={16}/> Powiadomienia i społeczność</div>
   {card('youtube',<>{basic('youtube',<><label>Kanał ogłoszeń{channelSelect('youtube')}</label>{textField('youtube','youtubeChannelId','ID kanału YouTube','UCxxxxxxxxxxxxxxxxxxxxxx','Identyfikator zaczyna się od UC.')}{textField('youtube','message','Treść powiadomienia','','Zmienne: {title}, {url}, {channel}.')}</>)}</>)}
   {card('welcome',<>{basic('welcome',<><label>Kanał powitań{channelSelect('welcome')}</label>{areaField('welcome','message','Wiadomość powitalna','Zmienne: {user}, {username}, {server}, {memberCount}.')}</>)}</>)}
   {card('goodbye',<>{basic('goodbye',<><label>Kanał pożegnań{channelSelect('goodbye')}</label>{areaField('goodbye','message','Wiadomość pożegnalna','Zmienne: {username}, {server}.')}</>)}</>)}
   {card('autorole',<>{basic('autorole',<label>Rola do nadania{roleSelect('autorole')}</label>)}</>)}
   {card('welcomeDm',<>{basic('welcomeDm',areaField('welcomeDm','message','Treść prywatnej wiadomości','Zmienne: {username}, {server}.'))}</>)}
   {card('memberCounter',<>{basic('memberCounter',<><label>Kanał głosowy{channelSelect('memberCounter','voice')}</label>{textField('memberCounter','template','Nazwa kanału','👥 Członkowie: {count}','Zmienna: {count} — liczba członków.')}</>)}</>)}
   <div className="ready-group-title"><Shield size={16}/> Bezpieczeństwo i moderacja</div>
   {card('antiSpam',<>{basic('antiSpam',<>{numberField('antiSpam','maxMessages','Maks. wiadomości',2,30)}{numberField('antiSpam','windowSeconds','Okno czasowe (sek.)',2,60)}{numberField('antiSpam','timeoutSeconds','Timeout (sek.)',0,2419200,'0 = bez timeoutu.')}</>)}</>)}
   {card('antiInvite',<>{basic('antiInvite',numberField('antiInvite','timeoutSeconds','Timeout po zaproszeniu (sek.)',0,2419200,'0 = tylko usuń wiadomość.'))}</>)}
   {card('antiLinks',<>{basic('antiLinks',<>{areaField('antiLinks','allowedDomains','Dozwolone domeny','Jedna domena na linię, np. youtube.com\nexample.com. Puste pole blokuje wszystkie linki.')}{numberField('antiLinks','timeoutSeconds','Timeout (sek.)',0,2419200,'0 = tylko usuń wiadomość.')}</>)}</>)}
   {card('badWords',<>{basic('badWords',<>{areaField('badWords','words','Zakazane słowa i frazy','Jedno słowo lub fraza w każdej linii.')}{numberField('badWords','timeoutSeconds','Timeout (sek.)',0,2419200,'0 = tylko usuń wiadomość.')}</>)}</>)}
   <div className="ready-group-title"><Settings2 size={16}/> Administracja</div>
   {card('modLog',<>{basic('modLog',<label>Kanał dziennika{channelSelect('modLog')}</label>)}</>)}
   {card('slowmode',<>{basic('slowmode',<><label>Kanał{channelSelect('slowmode')}</label>{numberField('slowmode','seconds','Limit (sekundy)',0,21600,'0 wyłącza slowmode.')}</>)}</>)}
   {card('topic',<>{basic('topic',<><label>Kanał{channelSelect('topic')}</label>{areaField('topic','topic','Nowy opis kanału','Maksymalnie 1024 znaki.',2)}</>)}</>)}
   <div className="ready-studio-save"><span>{notice||'Wybierz serwer, skonfiguruj wybrane moduły i zapisz.'}</span><button onClick={save} disabled={saving}><Save size={16}/>{saving?'Zapisuję…':'Zapisz konfigurację'}</button></div>
   <p className="ready-studio-foot">Wymagane: bot online i odpowiednie uprawnienia. Powitania, pożegnania, autorola i DM wymagają włączenia Server Members Intent w Discord Developer Portal. Moderacja wymaga m.in. Manage Messages i Moderate Members.</p>
  </>}
 </div>;
}
