'use client';

import { useEffect, useState } from 'react';
import { BadgeCheck, Bot, Check, CircleHelp, FileText, Plus, Save, ShieldCheck, Ticket, Trash2, Users, X } from 'lucide-react';

type TicketCategory = { id: string; name: string; emoji: string; description: string };
type TicketGuild = { id: string; name: string; channels: { id: string; name: string; type: number }[]; roles: { id: string; name: string; position: number }[] };
type TicketConfig = {
  enabled: boolean; guildId: string; panelChannelId: string; categoryChannelId: string; supportRoleId: string; logChannelId: string;
  panelTitle: string; panelDescription: string; buttonLabel: string; welcomeMessage: string;
  transcriptEnabled: boolean; claimEnabled: boolean; categories: TicketCategory[];
};
const defaults: TicketConfig = {
  enabled: false, guildId: '', panelChannelId: '', categoryChannelId: '', supportRoleId: '', logChannelId: '',
  panelTitle: 'Centrum pomocy', panelDescription: 'Wybierz kategorię, aby otworzyć prywatny ticket.',
  buttonLabel: 'Utwórz ticket', welcomeMessage: 'Witaj {user}! Opisz dokładnie, w czym możemy pomóc. Zespół wsparcia wkrótce odpowie.',
  transcriptEnabled: true, claimEnabled: true,
  categories: [
    { id: 'support', name: 'Pomoc ogólna', emoji: '🎫', description: 'Pytania i pomoc' },
    { id: 'report', name: 'Zgłoszenie', emoji: '🚩', description: 'Zgłoś problem lub użytkownika' },
    { id: 'partnership', name: 'Współpraca', emoji: '🤝', description: 'Propozycje współpracy' },
  ],
};

export default function TicketStudio({ projectId, userEmail, previewData, previewDirectory, readOnly=false }: { projectId: string | null; userEmail: string | null; previewData?: any; previewDirectory?: any; readOnly?: boolean }) {
  const [config, setConfig] = useState<TicketConfig>(defaults);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [guilds, setGuilds] = useState<TicketGuild[]>([]);
  const [directoryUpdatedAt, setDirectoryUpdatedAt] = useState<string | null>(null);
  const [refreshingDirectory, setRefreshingDirectory] = useState(false);
  useEffect(() => {
    if (readOnly) { setConfig({ ...defaults, ...(previewData ?? {}) }); setGuilds(previewDirectory?.guilds ?? []); setDirectoryUpdatedAt(previewDirectory?.updatedAt ?? null); setLoading(false); return; }
    if (!projectId || !userEmail) { setConfig(defaults); return; }
    let alive = true;
    setLoading(true);
    fetch('/api/tickets/config?projectId=' + encodeURIComponent(projectId), { cache: 'no-store' })
      .then(async r => { const data = await r.json(); if (!r.ok) throw new Error(data.error || 'Nie udało się pobrać konfiguracji.'); if (alive) { setConfig({ ...defaults, ...data.config }); setGuilds(data.directory?.guilds ?? []); setDirectoryUpdatedAt(data.directory?.updatedAt ?? null); } })
      .catch(e => { if (alive) setNotice(e.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [projectId, userEmail, previewData, previewDirectory, readOnly]);
  const patch = (value: Partial<TicketConfig>) => setConfig(current => ({ ...current, ...value }));
  const selectedGuild = guilds.find(guild => guild.id === config.guildId);
  const textChannels = selectedGuild?.channels.filter(channel => channel.type === 0 || channel.type === 5) ?? [];
  const categoryChannels = selectedGuild?.channels.filter(channel => channel.type === 4) ?? [];
  async function refreshDirectory() {
    if (readOnly) { setNotice('Podgląd jest tylko do odczytu.'); return; }
    if (!projectId) return; setRefreshingDirectory(true);
    try { const response = await fetch('/api/tickets/config?projectId=' + encodeURIComponent(projectId), { cache: 'no-store' }); const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Nie udało się odświeżyć listy.'); setGuilds(data.directory?.guilds ?? []); setDirectoryUpdatedAt(data.directory?.updatedAt ?? null); setNotice('Lista serwerów, kanałów i ról została odświeżona.'); }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Błąd odświeżania.'); } finally { setRefreshingDirectory(false); }
  }
  const updateCategory = (index: number, value: Partial<TicketCategory>) => patch({ categories: config.categories.map((item, i) => i === index ? { ...item, ...value } : item) });
  async function save() {
    if (readOnly) { setNotice('Podgląd jest tylko do odczytu.'); return; }
    if (!projectId) { setNotice('Najpierw zapisz projekt.'); return; }
    setSaving(true); setNotice('');
    try {
      const response = await fetch('/api/tickets/config', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ projectId, config }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Nie udało się zapisać ustawień.');
      setConfig({ ...defaults, ...body.config });
      setNotice('Konfiguracja zapisana. Runner zsynchronizuje panel Discord po chwili.');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Błąd zapisu.'); }
    finally { setSaving(false); }
  }
  return <div className="ticket-studio">
    <div className="ticket-hero">
      <div className="ticket-hero-icon"><Ticket size={30}/></div>
      <div className="ticket-hero-copy"><span className="panel-kicker">MODUŁ OBSŁUGI SPOŁECZNOŚCI</span><h2>Ticket System</h2><p>Profesjonalne centrum zgłoszeń. Prywatne kanały, obsługa zespołu, przejmowanie spraw i archiwizacja rozmów.</p></div>
      <div className={'ticket-state ' + (config.enabled ? 'is-on' : '')}><span/>{config.enabled ? 'System aktywny' : 'System wyłączony'}</div>
    </div>
    {readOnly && <div className="ticket-preview-readonly-note">Podgląd administratora — konfiguracja ticketów użytkownika, tylko do odczytu.</div>}{!userEmail ? <div className="ticket-empty"><CircleHelp/><b>Zaloguj się, aby skonfigurować tickety.</b></div> : !projectId ? <div className="ticket-empty"><Save/><b>Najpierw zapisz projekt, aby przypisać do niego system ticketów.</b></div> : loading ? <div className="ticket-empty">Wczytuję konfigurację…</div> : <>
      <section className="ticket-section">
        <div className="ticket-section-head"><div><span className="ticket-step">01 / PODSTAWY</span><h3>Uruchom system</h3><p>Bot automatycznie opublikuje lub zaktualizuje panel w wybranym kanale.</p></div><label className="ticket-switch"><input type="checkbox" checked={config.enabled} disabled={readOnly} onChange={e=>patch({enabled:e.target.checked})}/><span/><b>{config.enabled ? 'Włączony' : 'Wyłączony'}</b></label></div>
        <div className="ticket-directory-toolbar">
          <div><b>Połączone serwery Discord</b><small>{directoryUpdatedAt ? 'Lista odświeżona: ' + new Date(directoryUpdatedAt).toLocaleString('pl-PL') : 'Czekam na synchronizację bota z Discordem.'}</small></div>
          <button type="button" className="ticket-add-category" onClick={refreshDirectory} disabled={readOnly||refreshingDirectory}><Check size={14}/>{refreshingDirectory ? 'Odświeżam…' : 'Odśwież listę'}</button>
        </div>
        <div className="ticket-grid">
          <label className="ticket-wide">Serwer Discord <small>Wybierz serwer, na którym bot ma obsługiwać tickety.</small><select value={config.guildId} disabled={readOnly} onChange={e=>patch({guildId:e.target.value,panelChannelId:'',categoryChannelId:'',supportRoleId:'',logChannelId:''})}><option value="">Wybierz serwer…</option>{guilds.map(guild=><option key={guild.id} value={guild.id}>{guild.name}</option>)}</select></label>
          <label>Kanał panelu <small>Wybierz kanał, w którym pojawi się panel zgłoszeń.</small><select value={config.panelChannelId} disabled={readOnly||!selectedGuild} onChange={e=>patch({panelChannelId:e.target.value})}><option value="">Wybierz kanał…</option>{textChannels.map(channel=><option key={channel.id} value={channel.id}># {channel.name}</option>)}</select></label>
          <label>Kategoria ticketów <small>Gdzie tworzyć prywatne kanały zgłoszeń.</small><select value={config.categoryChannelId} disabled={readOnly||!selectedGuild} onChange={e=>patch({categoryChannelId:e.target.value})}><option value="">Bez kategorii / wybierz…</option>{categoryChannels.map(channel=><option key={channel.id} value={channel.id}>▰ {channel.name}</option>)}</select></label>
          <label>Rola supportu <small>Rola z dostępem do wszystkich zgłoszeń.</small><select value={config.supportRoleId} disabled={readOnly||!selectedGuild} onChange={e=>patch({supportRoleId:e.target.value})}><option value="">Wybierz rolę…</option>{selectedGuild?.roles.map(role=><option key={role.id} value={role.id}>@{role.name}</option>)}</select></label>
          <label>Kanał logów <small>Tu trafi transkrypcja po zamknięciu ticketu.</small><select value={config.logChannelId} disabled={readOnly||!selectedGuild} onChange={e=>patch({logChannelId:e.target.value})}><option value="">Wyłącz logi / wybierz kanał…</option>{textChannels.map(channel=><option key={channel.id} value={channel.id}># {channel.name}</option>)}</select></label>
        </div>
        {guilds.length===0 && <div className="ticket-tip"><ShieldCheck size={17}/><span>Nie widzę jeszcze serwerów. Upewnij się, że bot jest dodany na serwer, działa w BotBlocks, a następnie kliknij „Odśwież listę”.</span></div>}
        <div className="ticket-tip"><ShieldCheck size={17}/><span>Włącz tryb deweloperski Discord, skopiuj ID kanałów i ról. Bot potrzebuje uprawnień: Zarządzanie kanałami, Wyświetlanie kanałów, Wysyłanie wiadomości i Czytanie historii wiadomości.</span></div>
      </section>
      <section className="ticket-section">
        <div className="ticket-section-head"><div><span className="ticket-step">02 / PANEL</span><h3>Wygląd centrum pomocy</h3><p>Treść panelu, który zobaczą użytkownicy na Discordzie.</p></div><div className="ticket-preview-tag"><Bot size={14}/> PODGLĄD</div></div>
        <div className="ticket-grid">
          <label>Tytuł panelu<input maxLength={256} value={config.panelTitle} disabled={readOnly} onChange={e=>patch({panelTitle:e.target.value})}/></label>
          <label>Tekst selektora<input maxLength={80} value={config.buttonLabel} disabled={readOnly} onChange={e=>patch({buttonLabel:e.target.value})}/></label>
          <label className="ticket-wide">Opis panelu<textarea rows={3} maxLength={1000} value={config.panelDescription} disabled={readOnly} onChange={e=>patch({panelDescription:e.target.value})}/></label>
          <label className="ticket-wide">Wiadomość powitalna w nowym tickecie<textarea rows={3} maxLength={1000} value={config.welcomeMessage} disabled={readOnly} onChange={e=>patch({welcomeMessage:e.target.value})}/><small>Możesz użyć zmiennych {'{user}'} oraz {'{username}'}.</small></label>
        </div>
        <div className="ticket-discord-preview"><div className="ticket-preview-avatar"><Bot size={18}/></div><div className="ticket-preview-message"><b>BotBlocks <small>BOT</small></b><div className="ticket-embed-preview"><strong>{config.panelTitle || 'Centrum pomocy'}</strong><p>{config.panelDescription || 'Opis panelu będzie widoczny tutaj.'}</p><div className="ticket-preview-button"><Ticket size={14}/>{config.buttonLabel || 'Utwórz ticket'}</div></div></div></div>
      </section>
      <section className="ticket-section">
        <div className="ticket-section-head"><div><span className="ticket-step">03 / KATEGORIE</span><h3>Rodzaje zgłoszeń</h3><p>Użytkownik wybiera temat, a bot tworzy kanał z odpowiednimi danymi.</p></div><button className="ticket-add-category" disabled={readOnly||config.categories.length>=10} onClick={()=>patch({categories:[...config.categories,{id:'kategoria-'+(config.categories.length+1),name:'Nowa kategoria',emoji:'🎫',description:'Opis zgłoszenia'}]})}><Plus size={15}/> Dodaj kategorię</button></div>
        <div className="ticket-category-list">{config.categories.map((item,index)=><div className="ticket-category-row" key={item.id}><div className="ticket-category-emoji">{item.emoji || '🎫'}</div><label>Emoji<input maxLength={16} value={item.emoji} disabled={readOnly} onChange={e=>updateCategory(index,{emoji:e.target.value})}/></label><label>Nazwa<input maxLength={80} value={item.name} disabled={readOnly} onChange={e=>updateCategory(index,{name:e.target.value})}/></label><label>Opis<input maxLength={100} value={item.description} disabled={readOnly} onChange={e=>updateCategory(index,{description:e.target.value})}/></label><button aria-label="Usuń kategorię" disabled={readOnly||config.categories.length<=1} onClick={()=>patch({categories:config.categories.filter((_,i)=>i!==index)})}><Trash2 size={16}/></button></div>)}</div>
      </section>
      <section className="ticket-section">
        <div className="ticket-section-head"><div><span className="ticket-step">04 / AUTOMATYZACJE</span><h3>Obsługa zgłoszeń</h3><p>Kontroluj sposób pracy moderatorów i historię rozmów.</p></div></div>
        <div className="ticket-options">
          <label><span className="ticket-option-icon"><Users size={18}/></span><span><b>Przejmowanie ticketów</b><small>Support może przypisać zgłoszenie do siebie przyciskiem „Przejmij”.</small></span><input type="checkbox" checked={config.claimEnabled} disabled={readOnly} onChange={e=>patch({claimEnabled:e.target.checked})}/></label>
          <label><span className="ticket-option-icon"><FileText size={18}/></span><span><b>Transkrypcja po zamknięciu</b><small>Wyślij historię rozmowy do kanału logów jako plik tekstowy.</small></span><input type="checkbox" checked={config.transcriptEnabled} disabled={readOnly} onChange={e=>patch({transcriptEnabled:e.target.checked})}/></label>
        </div>
      </section>
      <div className="ticket-savebar"><div><BadgeCheck size={17}/><span>{notice || 'Zapisz konfigurację, aby zsynchronizować ją z botem.'}</span></div><button onClick={save} disabled={readOnly||saving}><Save size={16}/>{saving ? 'Zapisuję…' : 'Zapisz system ticketów'}</button></div>
    </>}
  </div>;
}
