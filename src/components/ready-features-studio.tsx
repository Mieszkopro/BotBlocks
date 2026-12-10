'use client';
import { useEffect, useState } from 'react';
import { BellRing, CheckCircle2, Clock3, RefreshCw, Save, Youtube, FileText, Zap } from 'lucide-react';

type Guild = { id: string; name: string; channels: { id: string; name: string; type: number }[] };

type ExtraKey = 'welcome'|'goodbye'|'autorole'|'antiLink'|'antiSpam'|'autoReply'|'modLog'|'memberCounter'|'boostMessage'|'scheduled';
type ExtraConfig = Record<ExtraKey, Record<string, any>>;
const extraDefaults: ExtraConfig = {
 welcome:{enabled:false,guildId:'',channelId:'',message:'Witaj {user} na {server}! Jesteś naszym {member_count} członkiem.'},
 goodbye:{enabled:false,guildId:'',channelId:'',message:'{username} opuścił(a) serwer.'},
 autorole:{enabled:false,guildId:'',roleId:''},
 antiLink:{enabled:false,guildId:'',channelId:'',mode:'delete'},
 antiSpam:{enabled:false,guildId:'',channelId:'',maxMessages:5,windowSeconds:5,timeoutMinutes:5},
 autoReply:{enabled:false,guildId:'',channelId:'',trigger:'pomoc',response:'Czego potrzebujesz? Napisz do administracji.'},
 modLog:{enabled:false,guildId:'',channelId:''},
 memberCounter:{enabled:false,guildId:'',channelId:'',template:'👥・Członkowie: {member_count}'},
 boostMessage:{enabled:false,guildId:'',channelId:'',message:'Dziękujemy {user} za boost serwera! 💎'},
 scheduled:{enabled:false,guildId:'',channelId:'',message:'Przypomnienie: sprawdź najnowsze ogłoszenia!',hour:18,minute:0}
};
const extraDefinitions: {key:ExtraKey;number:string;title:string;description:string;fields:{key:string;label:string;kind?:'channel'|'role'|'number'|'select'|'text';min?:number;max?:number;options?:{value:string;label:string}[]}[]}[] = [
 {key:'welcome',number:'04',title:'Powitania nowych osób',description:'Automatyczna wiadomość po dołączeniu użytkownika.',fields:[{key:'guildId',label:'Serwer'},{key:'channelId',label:'Kanał powitań',kind:'channel'},{key:'message',label:'Treść powitania',kind:'text'}]},
 {key:'goodbye',number:'05',title:'Pożegnania członków',description:'Wiadomość, gdy ktoś opuści serwer.',fields:[{key:'guildId',label:'Serwer'},{key:'channelId',label:'Kanał pożegnań',kind:'channel'},{key:'message',label:'Treść pożegnania',kind:'text'}]},
 {key:'autorole',number:'06',title:'Automatyczna rola',description:'Nadaje wybraną rolę każdej nowej osobie.',fields:[{key:'guildId',label:'Serwer'},{key:'roleId',label:'Rola do nadania',kind:'role'}]},
 {key:'antiLink',number:'07',title:'Anti-link',description:'Wykrywa linki wysyłane przez zwykłych użytkowników i usuwa je.',fields:[{key:'guildId',label:'Serwer'},{key:'channelId',label:'Kanał (opcjonalnie)',kind:'channel'},{key:'mode',label:'Działanie',kind:'select',options:[{value:'delete',label:'Usuń link'},{value:'timeout',label:'Usuń i timeout 5 min'}]}]},
 {key:'antiSpam',number:'08',title:'Anti-spam',description:'Wykrywa serię wiadomości i nakłada timeout.',fields:[{key:'guildId',label:'Serwer'},{key:'channelId',label:'Kanał (opcjonalnie)',kind:'channel'},{key:'maxMessages',label:'Maks. wiadomości',kind:'number',min:3,max:15},{key:'windowSeconds',label:'Okno czasu (sekundy)',kind:'number',min:2,max:30},{key:'timeoutMinutes',label:'Timeout (minuty)',kind:'number',min:1,max:1440}]},
 {key:'autoReply',number:'09',title:'Auto-odpowiedzi na słowa',description:'Bot odpowiada, gdy wiadomość zawiera określone słowo lub frazę.',fields:[{key:'guildId',label:'Serwer'},{key:'channelId',label:'Kanał (opcjonalnie)',kind:'channel'},{key:'trigger',label:'Słowo lub fraza'},{key:'response',label:'Odpowiedź',kind:'text'}]},
 {key:'modLog',number:'10',title:'Dziennik moderacji i wiadomości',description:'Zapisuje usunięte i edytowane wiadomości na wybranym kanale.',fields:[{key:'guildId',label:'Serwer'},{key:'channelId',label:'Kanał logów',kind:'channel'}]},
 {key:'memberCounter',number:'11',title:'Licznik członków',description:'Aktualizuje nazwę kanału, pokazując liczbę osób na serwerze.',fields:[{key:'guildId',label:'Serwer'},{key:'channelId',label:'Kanał tekstowy',kind:'channel'},{key:'template',label:'Format nazwy',kind:'text'}]},
 {key:'boostMessage',number:'12',title:'Podziękowania za boost',description:'Wysyła wiadomość, gdy ktoś ulepszy serwer.',fields:[{key:'guildId',label:'Serwer'},{key:'channelId',label:'Kanał podziękowań',kind:'channel'},{key:'message',label:'Treść wiadomości',kind:'text'}]},
 {key:'scheduled',number:'13',title:'Zaplanowana wiadomość',description:'Publikuje codzienne ogłoszenie o wybranej godzinie (czas polski).',fields:[{key:'guildId',label:'Serwer'},{key:'channelId',label:'Kanał ogłoszeń',kind:'channel'},{key:'message',label:'Treść wiadomości',kind:'text'},{key:'hour',label:'Godzina (0–23)',kind:'number',min:0,max:23},{key:'minute',label:'Minuta (0–59)',kind:'number',min:0,max:59}]}
];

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
 const [config,setConfig]=useState<Config>(defaults), [extras,setExtras]=useState<ExtraConfig>(extraDefaults), [guilds,setGuilds]=useState<Guild[]>([]), [selectedGuildId,setSelectedGuildId]=useState(''), [openedFeature,setOpenedFeature]=useState(''), [loading,setLoading]=useState(false), [saving,setSaving]=useState(false), [notice,setNotice]=useState('');
 useEffect(()=>{ if(!projectId||!userEmail){setConfig(defaults);return;} let alive=true; setLoading(true);
  fetch('/api/ready-features?projectId='+encodeURIComponent(projectId),{cache:'no-store'}).then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.error||'Nie udało się pobrać ustawień.');if(alive){setConfig({...defaults,...d.config});setExtras({...extraDefaults,...(d.config?.extras??{})});setGuilds(d.directory?.guilds??[]);setSelectedGuildId(d.config?.youtube?.guildId||d.config?.slowmode?.guildId||d.config?.topic?.guildId||d.config?.extras?.welcome?.guildId||d.directory?.guilds?.[0]?.id||'');}}).catch(e=>{if(alive)setNotice(e.message);}).finally(()=>{if(alive)setLoading(false);});
  return ()=>{alive=false;};
 },[projectId,userEmail]);
 const patch=(key:keyof Config,value:any)=>setConfig(old=>({...old,[key]:{...old[key],...value}}));
 const channelOptions=(guildId:string)=>guilds.find(g=>g.id===guildId)?.channels.filter(c=>c.type===0||c.type===5)??[];
 async function refresh(){if(!projectId)return;try{const r=await fetch('/api/ready-features?projectId='+encodeURIComponent(projectId),{cache:'no-store'});const d=await r.json();if(!r.ok)throw new Error(d.error);setGuilds(d.directory?.guilds??[]);setNotice('Lista serwerów i kanałów odświeżona.');}catch(e){setNotice(e instanceof Error?e.message:'Błąd odświeżania.');}}
 async function save(){if(!projectId){setNotice('Najpierw zapisz projekt.');return;}setSaving(true);setNotice('');
  try{const r=await fetch('/api/ready-features',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId,config:{...config,extras}})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Nie udało się zapisać.');setConfig({...defaults,...d.config});setExtras({...extraDefaults,...(d.config?.extras??{})});setNotice('Zapisano. Runner zastosuje ustawienia na Discordzie, a YouTube sprawdza nowe filmy co 5 minut.');}
  catch(e){setNotice(e instanceof Error?e.message:'Błąd zapisu.');}finally{setSaving(false);}
 }
 const selectServer=(id:string)=>{setSelectedGuildId(id);setOpenedFeature('');setConfig(old=>({youtube:{...old.youtube,guildId:id,channelId:''},slowmode:{...old.slowmode,guildId:id,channelId:''},topic:{...old.topic,guildId:id,channelId:''}}));setExtras(old=>Object.fromEntries(Object.entries(old).map(([key,value])=>[key,{...value,guildId:id,channelId:'',roleId:''}])) as ExtraConfig);};
 const channelSelect=(key:keyof Config,item:{guildId:string;channelId:string})=><select value={item.channelId} disabled={!item.guildId} onChange={e=>patch(key,{channelId:e.target.value} as any)}><option value="">Wybierz kanał…</option>{channelOptions(item.guildId).map(c=><option key={c.id} value={c.id}># {c.name}</option>)}</select>;
 return <div className="ready-studio">
  <div className="ready-studio-hero"><div className="ready-studio-symbol"><Zap size={28}/></div><div><span className="panel-kicker">AUTOMATYZACJE DISCORD</span><h2>Gotowe funkcje</h2><p>Najpierw wybierz serwer, a następnie kliknij funkcję, aby otworzyć jej ustawienia.</p></div><button type="button" onClick={refresh}><RefreshCw size={15}/> Odśwież serwery</button></div>
  {!userEmail?<div className="ready-studio-empty">Zaloguj się, aby konfigurować funkcje.</div>:!projectId?<div className="ready-studio-empty">Najpierw zapisz projekt i połącz z nim bota Discord.</div>:loading?<div className="ready-studio-empty">Wczytuję ustawienia…</div>:<>
   <section className="ready-server-picker"><label>WYBRANY SERWER DISCORD<select value={selectedGuildId} onChange={e=>selectServer(e.target.value)}><option value="">Wybierz jeden serwer…</option>{guilds.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label><p>Wszystkie funkcje poniżej będą konfigurowane dla tego serwera.</p></section>
   {!selectedGuildId?<div className="ready-studio-empty">Wybierz serwer Discord, aby zobaczyć i konfigurować funkcje.</div>:<>
   <section className="ready-config-card"><div className="ready-config-head"><div className="ready-config-icon"><Youtube/></div><div><span>01 / POWIADOMIENIA</span><h3>Nowe filmy na YouTube</h3><p>Bot sprawdza kanał YouTube co 5 minut i publikuje ogłoszenie na Discordzie.</p></div><label className="ready-toggle"><input type="checkbox" checked={config.youtube.enabled} onChange={e=>patch('youtube',{enabled:e.target.checked})}/><b>{config.youtube.enabled?'Włączona':'Wyłączona'}</b></label></div>
    <button type="button" className="ready-feature-open" onClick={()=>setOpenedFeature(openedFeature==='youtube'?'':'youtube')}>{openedFeature==='youtube'?'Zamknij ustawienia':'Otwórz ustawienia'}</button>{openedFeature==='youtube'&&<div className="ready-config-grid"><label>Kanał ogłoszeń{channelSelect('youtube',config.youtube)}</label><label className="wide">ID kanału YouTube<input value={config.youtube.youtubeChannelId} onChange={e=>patch('youtube',{youtubeChannelId:e.target.value})} placeholder="UCxxxxxxxxxxxxxxxxxxxxxx"/><small>Wklej identyfikator kanału zaczynający się od UC.</small></label><label className="wide">Wiadomość ogłoszenia<input maxLength={1000} value={config.youtube.message} onChange={e=>patch('youtube',{message:e.target.value})}/><small>Zmienne: {'{title}'}, {'{url}'}, {'{channel}'}.</small></label></div>}
   </section>
   <section className="ready-config-card"><div className="ready-config-head"><div className="ready-config-icon"><Clock3/></div><div><span>02 / MODERACJA</span><h3>Slowmode kanału</h3><p>Ustawia limit czasu między wiadomościami na wskazanym kanale.</p></div><label className="ready-toggle"><input type="checkbox" checked={config.slowmode.enabled} onChange={e=>patch('slowmode',{enabled:e.target.checked})}/><b>{config.slowmode.enabled?'Włączona':'Wyłączona'}</b></label></div>
    <button type="button" className="ready-feature-open" onClick={()=>setOpenedFeature(openedFeature==='slowmode'?'':'slowmode')}>{openedFeature==='slowmode'?'Zamknij ustawienia':'Otwórz ustawienia'}</button>{openedFeature==='slowmode'&&<div className="ready-config-grid"><label>Kanał{channelSelect('slowmode',config.slowmode)}</label><label>Czas w sekundach<input type="number" min="0" max="21600" value={config.slowmode.seconds} onChange={e=>patch('slowmode',{seconds:Number(e.target.value)})}/><small>0 wyłącza slowmode. Maksymalnie 6 godzin.</small></label></div>}
   </section>
   <section className="ready-config-card"><div className="ready-config-head"><div className="ready-config-icon"><FileText/></div><div><span>03 / KANAŁY</span><h3>Opis kanału</h3><p>Ustawia temat kanału tekstowego na Discordzie.</p></div><label className="ready-toggle"><input type="checkbox" checked={config.topic.enabled} onChange={e=>patch('topic',{enabled:e.target.checked})}/><b>{config.topic.enabled?'Włączona':'Wyłączona'}</b></label></div>
    <button type="button" className="ready-feature-open" onClick={()=>setOpenedFeature(openedFeature==='topic'?'':'topic')}>{openedFeature==='topic'?'Zamknij ustawienia':'Otwórz ustawienia'}</button>{openedFeature==='topic'&&<div className="ready-config-grid"><label>Kanał{channelSelect('topic',config.topic)}</label><label className="wide">Nowy opis kanału<textarea rows={3} maxLength={1024} value={config.topic.topic} onChange={e=>patch('topic',{topic:e.target.value})}/><small>Maksymalnie 1024 znaki.</small></label></div>}
   </section>

   <div className="ready-extra-intro"><span className="panel-kicker">AUTOMATYZACJE PRO</span><h3>10 nowych funkcji serwera</h3><p>Włącz wybrane moduły, uzupełnij ustawienia i zapisz. Zmiany są synchronizowane przez Runner.</p><p className="ready-intent-note">Wymagane w Discord Developer Portal → Bot → Privileged Gateway Intents: Message Content Intent. Dla powitań, pożegnań, auto-roli i boostów włącz dodatkowo Server Members Intent.</p></div>
   {extraDefinitions.map((feature)=>{const item=extras[feature.key];return <section className="ready-config-card ready-feature-card" key={feature.key}><button type="button" className="ready-feature-title" onClick={()=>setOpenedFeature(openedFeature===feature.key?'':feature.key)}><div className="ready-config-icon"><Zap/></div><div><span>{feature.number} / AUTOMATYZACJA PRO</span><h3>{feature.title}</h3><p>{feature.description}</p></div><b>{openedFeature===feature.key?'Zamknij ▲':'Ustawienia →'}</b></button>{openedFeature===feature.key&&<><label className="ready-toggle"><input type="checkbox" checked={!!item.enabled} onChange={e=>setExtras(old=>({...old,[feature.key]:{...old[feature.key],enabled:e.target.checked}}))}/><b>{item.enabled?'Włączona':'Wyłączona'}</b></label><div className="ready-config-grid">{feature.fields.filter(field=>field.key!=='guildId').map(field=>{const value=item[field.key]??'';const change=(next:any)=>setExtras(old=>({...old,[feature.key]:{...old[feature.key],[field.key]:next}}));if(field.kind==='channel')return <label key={field.key}>{field.label}<select value={value} disabled={!item.guildId} onChange={e=>change(e.target.value)}><option value="">Wybierz kanał…</option>{channelOptions(item.guildId).map(c=><option key={c.id} value={c.id}># {c.name}</option>)}</select></label>;if(field.kind==='role')return <label key={field.key}>{field.label}<select value={value} disabled={!item.guildId} onChange={e=>change(e.target.value)}><option value="">Wybierz rolę…</option>{(guilds.find(g=>g.id===item.guildId) as any)?.roles?.map((r:any)=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>;if(field.kind==='select')return <label key={field.key}>{field.label}<select value={value} onChange={e=>change(e.target.value)}>{field.options?.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>;return <label key={field.key} className={field.kind==='text'?'wide':''}>{field.label}{field.kind==='text'?<textarea rows={2} maxLength={1000} value={value} onChange={e=>change(e.target.value)}/>:<input type={field.kind==='number'?'number':'text'} min={field.min} max={field.max} value={value} onChange={e=>change(field.kind==='number'?Number(e.target.value):e.target.value)}/>}</label>})}</div></>}</section>})}

   </>}
   <div className="ready-studio-save"><span>{notice||'Wybierz serwer, otwórz wybraną funkcję, skonfiguruj ją i zapisz.'}</span><button onClick={save} disabled={saving}><Save size={16}/>{saving?'Zapisuję…':'Zapisz konfiguracje'}</button></div>
   <p className="ready-studio-foot">Bot musi być online na wybranym serwerze. Do zmiany slowmode i opisu kanału potrzebuje uprawnienia „Zarządzanie kanałami”.</p>
  </>}
 </div>;
}
