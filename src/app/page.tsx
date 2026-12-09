'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Bot, Blocks, Code2, Play, Plus, Save, Trash2, Zap, LogOut, FolderOpen, Settings } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

type BlockKind = 'trigger' | 'reply' | 'condition' | 'channel' | 'delay' | 'reaction' | 'add_role' | 'remove_role' | 'delete_message' | 'dm' | 'random_reply' | 'timeout_member' | 'kick_member' | 'ban_member' | 'clear_messages' | 'pin_message' | 'unpin_message' | 'set_nickname';
type Block = { id: number; kind: BlockKind; value: string };
const blockOptions: { kind: BlockKind; title: string; hint: string; initial: string }[] = [
  { kind: 'trigger', title: 'Zdarzenie', hint: 'Kiedy użyto komendy', initial: '!komenda' },
  { kind: 'reply', title: 'Wiadomość', hint: 'Wyślij odpowiedź', initial: 'Cześć! {user}' },
  { kind: 'condition', title: 'Warunek', hint: 'Sprawdź treść lub rolę', initial: 'contains:hej' },
  { kind: 'channel', title: 'Kanał', hint: 'Wybierz kanał docelowy', initial: '#ogólny' },
  { kind: 'delay', title: 'Opóźnienie', hint: 'Poczekaj (sekundy)', initial: '2' },
  { kind: 'reaction', title: 'Reakcja emoji', hint: 'Dodaj reakcję', initial: '👍' },
  { kind: 'add_role', title: 'Nadaj rolę', hint: 'Przyznaj rolę osobie, która użyła komendy', initial: 'Nazwa roli' },
  { kind: 'remove_role', title: 'Odbierz rolę', hint: 'Odbierz rolę osobie, która użyła komendy', initial: 'Nazwa roli' },
  { kind: 'delete_message', title: 'Usuń wiadomość', hint: 'Usuń komendę użytkownika', initial: 'Usuń' },
  { kind: 'dm', title: 'Wyślij prywatną wiadomość', hint: 'Wyślij wiadomość do osoby, która użyła komendy', initial: 'Wiadomość prywatna' },
  { kind: 'random_reply', title: 'Losowa odpowiedź', hint: 'Wybierz losową linijkę', initial: 'Pierwsza odpowiedź\nDruga odpowiedź' },
  { kind: 'set_nickname', title: 'Zmień pseudonim', hint: 'Zmień pseudonim osoby oznaczonej w komendzie', initial: 'Nowy pseudonim' },
  { kind: 'timeout_member', title: 'Nałóż timeout', hint: 'Wycisz osobę oznaczoną w komendzie na określoną liczbę minut', initial: '10' },
  { kind: 'kick_member', title: 'Wyrzuć użytkownika', hint: 'Wyrzuć z serwera osobę oznaczoną w komendzie', initial: 'Wyrzucono za użycie komendy' },
  { kind: 'ban_member', title: 'Zbanuj użytkownika', hint: 'Zbanuj osobę oznaczoną w komendzie', initial: 'Zbanowano za użycie komendy' },
  { kind: 'clear_messages', title: 'Usuń ostatnie wiadomości', hint: 'Usuń podaną liczbę ostatnich wiadomości z wybranego kanału', initial: '10' },
  { kind: 'pin_message', title: 'Przypnij komendę', hint: 'Przypnij wiadomość, w której użyto komendy', initial: 'Przypnij' },
  { kind: 'unpin_message', title: 'Odepnij komendę', hint: 'Odepnij wiadomość, w której użyto komendy', initial: 'Odepnij' },
];
const blockTitle = (kind: BlockKind) => blockOptions.find((item) => item.kind === kind)?.title ?? kind;
type Project = { id: string; name: string; blocks: Block[]; updated_at: string; bot_credential?: { project_id: string; bot_username: string | null; enabled: boolean; runtime_status: string; runtime_message: string | null } | null; bot_display_name?: string | null; bot_description?: string | null; bot_activity?: string | null; bot_avatar_url?: string | null; bot_status_text?: string | null; bot_activity_type?: string | null };
type BotCredential = { project_id: string; bot_username: string | null; enabled: boolean; runtime_status: 'stopped'|'starting'|'online'|'error'; runtime_message: string | null; last_seen_at: string | null };
const initial: Block[] = [
  { id: 1, kind: 'trigger', value: '!hello' },
  { id: 2, kind: 'reply', value: 'Cześć! 👋' },
];

export default function Home() {
  const [blocks, setBlocks] = useState<Block[]>(initial);
  const [selected, setSelected] = useState<number | null>(1);
  const [draggedId, setDraggedId] = useState<number | null>(null);
  const [tab, setTab] = useState<'blocks'|'code'|'settings'>('blocks');
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [projectName, setProjectName] = useState('Moja pierwsza komenda');
  const [botDisplayName, setBotDisplayName] = useState('');
  const [botDescription, setBotDescription] = useState('');
  const [botActivity, setBotActivity] = useState('');
  const [botAvatarUrl, setBotAvatarUrl] = useState('');
  const [botStatusText, setBotStatusText] = useState('');
  const [botActivityType, setBotActivityType] = useState('Playing');
  const [notice, setNotice] = useState('');
  const [showGuide, setShowGuide] = useState(true);
  const [busy, setBusy] = useState(false);
  const [botCredential, setBotCredential] = useState<BotCredential | null>(null);
  const [tokenDraft, setTokenDraft] = useState('');
  const [botBusy, setBotBusy] = useState(false);
  const [botNotice, setBotNotice] = useState('');
  const supabase = useMemo(() => createClient(), []);

  useEffect(() => {
    let alive = true;
    supabase.auth.getUser().then(({ data }) => { if (alive) setUserEmail(data.user?.email ?? null); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (alive) setUserEmail(session?.user?.email ?? null);
    });
    return () => { alive = false; subscription.unsubscribe(); };
  }, [supabase]);

  useEffect(() => {
    if (!userEmail) { setProjects([]); setProjectId(null); return; }
    let alive = true;
    fetch('/api/projects').then(async response => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Nie udało się pobrać projektów.');
      if (alive) {
        const loaded: Project[] = body.projects ?? [];
        setProjects(loaded);
        const wantedId = new URLSearchParams(window.location.search).get('project');
        const wanted = loaded.find((item) => item.id === wantedId);
        const connectedBotProject = loaded.find((item) => item.bot_credential);
        const selectedProject = wanted ?? connectedBotProject ?? loaded[0];
        if (selectedProject) openProject(selectedProject);
      }
    }).catch(error => { if (alive) setNotice(error.message); });
    return () => { alive = false; };
  }, [userEmail]);

  useEffect(() => {
    if (!userEmail || !projectId) { setBotCredential(null); return; }
    let alive = true;
    const refresh = async () => {
      try {
        const response = await fetch(`/api/bot-credentials?projectId=${encodeURIComponent(projectId)}`, { cache: 'no-store' });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || 'Nie udało się pobrać statusu bota.');
        if (alive) setBotCredential(body.credential ?? null);
      } catch (error) {
        if (alive) setBotNotice(error instanceof Error ? error.message : 'Błąd statusu bota.');
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 10000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [userEmail, projectId]);

  const code = useMemo(() => {
    const lines = ["// Kod wykonywany przez BotBlocks Runner", "client.on('messageCreate', async (message) => {", "  if (message.author.bot) return;"];
    const triggers = blocks.filter((block) => block.kind === 'trigger');
    for (const trigger of triggers) {
      lines.push('  if (message.content === ' + JSON.stringify(trigger.value) + ') {');
      const from = blocks.indexOf(trigger) + 1;
      const nextTrigger = blocks.findIndex((block, index) => index >= from && block.kind === 'trigger');
      const actions = blocks.slice(from, nextTrigger < 0 ? undefined : nextTrigger);
      for (const action of actions) {
        const value = JSON.stringify(action.value);
        if (action.kind === 'reply') lines.push('    await channel.send(' + value + ');');
        else if (action.kind === 'condition') lines.push('    // Warunek: ' + action.value + ' (fałsz zatrzymuje akcje tej komendy)');
        else if (action.kind === 'channel') lines.push('    // Kanał docelowy: ' + action.value);
        else if (action.kind === 'delay') lines.push('    await wait(' + Math.min(60, Math.max(0, Number(action.value) || 0)) + ' * 1000);');
        else if (action.kind === 'reaction') lines.push('    await message.react(' + value + ');');
        else if (action.kind === 'add_role') lines.push('    await member.roles.add(' + value + ');');
        else if (action.kind === 'remove_role') lines.push('    await member.roles.remove(' + value + ');');
        else if (action.kind === 'delete_message') lines.push('    await message.delete();');
        else if (action.kind === 'dm') lines.push('    await message.author.send(' + value + ');');
        else if (action.kind === 'random_reply') lines.push('    // Losowa odpowiedź z listy: ' + action.value.replaceAll('\n', ' / '));
        else if (['timeout_member','kick_member','ban_member','clear_messages','pin_message','unpin_message','set_nickname'].includes(action.kind)) lines.push('    // Akcja moderacji: ' + blockTitle(action.kind) + ' — tylko administrator; bot musi mieć odpowiednie uprawnienia.');
      }
      lines.push('  }');
    }
    lines.push('});');
    return lines.join('\n');
  }, [blocks]);

  function add(kind: BlockKind) {
    const id = Math.max(0, ...blocks.map(b => b.id)) + 1;
    const option = blockOptions.find((item) => item.kind === kind);
    setBlocks([...blocks, { id, kind, value: option?.initial ?? '' }]);
    setSelected(id);
  }
  function update(value: string) { setBlocks(blocks.map(b => b.id === selected ? { ...b, value } : b)); }
  function reorderBlocks(fromId: number, toId: number) { const next = [...blocks]; const from = next.findIndex(b => b.id === fromId); const to = next.findIndex(b => b.id === toId); if (from < 0 || to < 0 || from === to) return; const [moved] = next.splice(from, 1); next.splice(to, 0, moved); setBlocks(next); }
  function remove() { setBlocks(blocks.filter(b => b.id !== selected)); setSelected(null); }
  function openProject(project: Project) {
    setProjectId(project.id); setProjectName(project.name); setBlocks(project.blocks); setSelected(project.blocks[0]?.id ?? null); setBotDisplayName(project.bot_display_name ?? ''); setBotDescription(project.bot_description ?? ''); setBotActivity(project.bot_activity ?? ''); setBotAvatarUrl(project.bot_avatar_url ?? ''); setBotStatusText(project.bot_status_text ?? ''); setBotActivityType(project.bot_activity_type ?? 'Playing'); setNotice(project.bot_credential ? `Wczytano projekt połączony z botem ${project.bot_credential.bot_username ?? ''}.` : 'Wczytano projekt.');
  }
  async function saveProject() {
    if (!userEmail) { window.location.href = '/auth'; return; }
    setBusy(true); setNotice('');
    try {
      const response = await fetch('/api/projects', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: projectId, name: projectName, blocks, bot_display_name: botDisplayName, bot_description: botDescription, bot_activity: botActivity, bot_avatar_url: botAvatarUrl, bot_status_text: botStatusText, bot_activity_type: botActivityType }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Nie udało się zapisać.');
      const saved = body.project as Project;
      const profileResponse = await fetch('/api/projects/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: saved.id,
          bot_display_name: botDisplayName,
          bot_description: botDescription,
          bot_activity: botActivity,
          bot_avatar_url: botAvatarUrl,
          bot_status_text: botStatusText,
          bot_activity_type: botActivityType,
        }),
      });
      const profileBody = await profileResponse.json();
      if (!profileResponse.ok) throw new Error(profileBody.error || 'Projekt zapisano, ale nie udało się zapisać ustawień profilu.');
      const savedProject = { ...saved, ...profileBody.profile } as Project;
      setProjectId(savedProject.id);
      setBotDisplayName(savedProject.bot_display_name ?? '');
      setBotDescription(savedProject.bot_description ?? '');
      setBotActivity(savedProject.bot_activity ?? '');
      setBotAvatarUrl(savedProject.bot_avatar_url ?? '');
      setBotStatusText(savedProject.bot_status_text ?? '');
      setBotActivityType(savedProject.bot_activity_type ?? 'Playing');
      setProjects(current => [savedProject, ...current.filter(item => item.id !== savedProject.id)]);
      setNotice('Projekt i ustawienia zapisane. Profil bota zsynchronizuje się, gdy worker będzie online.');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Błąd zapisu.'); }
    finally { setBusy(false); }
  }
  async function saveBotToken() {
    if (!projectId) { setBotNotice('Najpierw zapisz projekt.'); return; }
    if (!tokenDraft.trim()) { setBotNotice('Wklej token bota Discord.'); return; }
    setBotBusy(true); setBotNotice('');
    try {
      const response = await fetch('/api/bot-credentials', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, token: tokenDraft.trim() }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Nie udało się zapisać tokenu.');
      setTokenDraft('');
      setBotNotice(`Token sprawdzony i zapisany dla ${body.bot.username}.`);
      const status = await fetch(`/api/bot-credentials?projectId=${encodeURIComponent(projectId)}`, { cache: 'no-store' });
      const statusBody = await status.json();
      setBotCredential(statusBody.credential ?? null);
    } catch (error) { setBotNotice(error instanceof Error ? error.message : 'Błąd zapisu tokenu.'); }
    finally { setBotBusy(false); }
  }
  async function toggleBot() {
    if (!projectId || !botCredential) return;
    setBotBusy(true); setBotNotice('');
    try {
      const action = botCredential.enabled ? 'stop' : 'start';
      const response = await fetch('/api/bot-credentials', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, action }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Nie udało się zmienić stanu bota.');
      setBotCredential(current => current ? { ...current, ...body.credential } : current);
      setBotNotice(action === 'start' ? 'Wysłano polecenie uruchomienia. Status zmieni się, gdy worker połączy się z Discord.' : 'Wysłano polecenie zatrzymania.');
    } catch (error) { setBotNotice(error instanceof Error ? error.message : 'Błąd sterowania botem.'); }
    finally { setBotBusy(false); }
  }
  async function restartBot() {
    if (!projectId || !botCredential || botBusy) return;
    setBotBusy(true); setBotNotice('Restartuję bota: zatrzymuję połączenie…');
    try {
      const stopResponse = await fetch('/api/bot-credentials', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, action: 'stop' }),
      });
      const stopBody = await stopResponse.json();
      if (!stopResponse.ok) throw new Error(stopBody.error || 'Nie udało się zatrzymać bota przed restartem.');
      setBotCredential(current => current ? { ...current, ...stopBody.credential } : current);
      setBotNotice('Bot jest zatrzymywany. Czekam na worker, aby zamknął połączenie…');
      // Runner sprawdza polecenia co 15 sekund. Odczekanie 17 sekund
      // pozwala mu odebrać polecenie zatrzymania przed ponownym startem.
      await new Promise(resolve => window.setTimeout(resolve, 17000));
      const startResponse = await fetch('/api/bot-credentials', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, action: 'start' }),
      });
      const startBody = await startResponse.json();
      if (!startResponse.ok) throw new Error(startBody.error || 'Bot zatrzymany, ale nie udało się go ponownie uruchomić.');
      setBotCredential(current => current ? { ...current, ...startBody.credential } : current);
      setBotNotice('Wysłano polecenie ponownego uruchomienia. Poczekaj, aż status zmieni się na Online.');
    } catch (error) {
      setBotNotice(error instanceof Error ? error.message : 'Nie udało się zrestartować bota.');
    } finally { setBotBusy(false); }
  }
  async function removeBotToken() {
    if (!projectId || !window.confirm('Usunąć zapisany token Discord? Bot zostanie odłączony.')) return;
    setBotBusy(true); setBotNotice('');
    try {
      const response = await fetch(`/api/bot-credentials?projectId=${encodeURIComponent(projectId)}`, { method: 'DELETE' });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Nie udało się usunąć tokenu.');
      setBotCredential(null); setTokenDraft(''); setBotNotice('Token został usunięty.');
    } catch (error) { setBotNotice(error instanceof Error ? error.message : 'Błąd usuwania tokenu.'); }
    finally { setBotBusy(false); }
  }
  async function signOut() { await supabase.auth.signOut(); setNotice('Wylogowano.'); }

  const active = blocks.find(b => b.id === selected);
  return <main className="shell">
    <header className="topbar"><div className="brand"><div className="brandmark"><Blocks size={22}/></div><span>Bot<span className="accent">Blocks</span></span></div><div className="topmeta"><span className="status-dot"/>{userEmail ? <><Link className="account-action" href="/bots"><Bot size={14}/> Boty</Link><span>{userEmail}</span><button className="account-action" onClick={signOut}><LogOut size={14}/> Wyloguj</button></> : <Link className="account-action" href="/auth">Zaloguj / Załóż konto</Link>}<button className="save" onClick={saveProject} disabled={busy}><Save size={16}/> {busy ? 'Zapisuję…' : 'Zapisz'}</button></div></header>
    <section className="hero"><div><div className="eyebrow"><Zap size={14}/> DISCORD BOT BUILDER</div><h1>Twój bot. Twoje zasady.<br/><span>Bez pisania kodu.</span></h1><p>Układaj bloczki, łącz logikę i twórz własnego bota Discord.</p></div><div className="hero-icon"><Bot size={58}/><span>EDYTOR BLOCZKOWY</span></div></section>
    <section className="project-bar"><label htmlFor="project-name">NAZWA PROJEKTU</label><input id="project-name" value={projectName} maxLength={80} onChange={e=>setProjectName(e.target.value)}/>{userEmail && <><label htmlFor="saved-projects"><FolderOpen size={13}/> ZAPISANE</label><select id="saved-projects" value={projectId ?? ''} onChange={e=>{const p=projects.find(item=>item.id===e.target.value);if(p)openProject(p);else{setProjectId(null);setProjectName('Nowy projekt');setBlocks(initial);setSelected(1);setBotDisplayName('');setBotDescription('');setBotActivity('');setBotAvatarUrl('');setBotStatusText('');setBotActivityType('Playing');}}}><option value="">Nowy projekt</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></>}{notice && <span className="notice" role="status">{notice}</span>}</section>
    <section className="workspace">
      <aside className="sidebar"><div className="side-title">BIBLIOTEKA BLOCZKÓW</div>{blockOptions.map((option) => <button key={option.kind} className={'block-add ' + option.kind} onClick={() => add(option.kind)}><span className="block-symbol">{option.kind === 'trigger' ? '⚡' : option.kind === 'reply' ? '↗' : option.kind === 'condition' ? '◇' : option.kind === 'reaction' ? '😊' : option.kind === 'delay' ? '◷' : option.kind.includes('role') ? '♟' : option.kind === 'channel' ? '#' : option.kind === 'delete_message' ? '⌫' : option.kind === 'dm' ? '✉' : option.kind === 'clear_messages' ? '🧹' : option.kind === 'timeout_member' ? '🔇' : option.kind === 'kick_member' ? '👢' : option.kind === 'ban_member' ? '⛔' : option.kind === 'pin_message' || option.kind === 'unpin_message' ? '📌' : option.kind === 'set_nickname' ? '🏷️' : '🎲'}</span><span><b>{option.title}</b><small>{option.hint}</small></span><Plus size={16}/></button>)}<div className="sidebar-note"><b>Jak zacząć?</b><br/>1. Dodaj „Zdarzenie” — komendę, np. !pomoc.<br/>2. Pod nim dodaj akcje, np. „Wiadomość”.<br/>3. Kliknij bloczek, aby zmienić jego treść. Przeciągaj bloczki, aby zmienić kolejność.<br/><br/><b>Ważne:</b> przed akcjami moderacji dodaj warunek <code>is-admin</code>. Akcje moderacji i tak sprawdzają uprawnienia administratora.</div></aside>
      <section className="editor"><div className="panel-head"><div><span className="panel-kicker">EDYTOR</span><h2>{projectName || 'Nowy projekt'}</h2></div><div className="tabs"><button className={tab==='blocks'?'active':''} onClick={()=>setTab('blocks')}><Blocks size={15}/> Bloczki</button><button className={tab==='code'?'active':''} onClick={()=>setTab('code')}><Code2 size={15}/> Kod</button><button className={tab==='settings'?'active':''} onClick={()=>setTab('settings')}><Settings size={15}/> Ustawienia</button></div></div>
        {tab==='settings' ? <div className="bot-settings"><div className="settings-intro"><div className="settings-avatar">{botAvatarUrl ? <img src={botAvatarUrl} alt="Podgląd zdjęcia bota" onError={e=>{e.currentTarget.style.display='none';}}/> : <Bot size={34}/>}</div><div><h3>Profil tego bota</h3><p>Nazwa, zdjęcie i aktywność będą synchronizowane z Discordem, gdy bot jest uruchomiony. Opis zostaje w BotBlocks.</p></div></div><div className="settings-grid"><label>Nazwa bota na Discordzie<input minLength={2} maxLength={32} pattern="[a-z0-9_.]{2,32}" title="2–32 znaki: małe litery, cyfry, kropka lub podkreślenie" placeholder="botblocks_bot" value={botDisplayName} onChange={e=>setBotDisplayName(e.target.value)}/></label><label>Aktywność bota<input maxLength={100} value={botActivity} onChange={e=>setBotActivity(e.target.value)} placeholder="np. Minecraft, Valorant, GTA V"/></label><label>Typ aktywności<select value={botActivityType} onChange={e=>setBotActivityType(e.target.value)}><option value="Playing">Gra w</option><option value="Watching">Ogląda</option><option value="Listening">Słucha</option><option value="Competing">Rywalizuje w</option></select></label><label className="settings-wide">Opis bota<textarea maxLength={500} rows={4} value={botDescription} onChange={e=>setBotDescription(e.target.value)} placeholder="Napisz, do czego służy bot i co potrafi…"/></label><label className="settings-wide">Zdjęcie profilowe — URL<input type="url" maxLength={500} value={botAvatarUrl} onChange={e=>setBotAvatarUrl(e.target.value)} placeholder="https://…"/></label><label className="settings-wide">Status niestandardowy (motto)<input maxLength={120} value={botStatusText} onChange={e=>setBotStatusText(e.target.value)} placeholder="np. Pomagam na serwerze 24/7"/></label></div><p className="settings-footnote">Zmiany zapisz przyciskiem „Zapisz” u góry. Nazwa (maks. 32 znaki), zdjęcie i aktywność synchronizują się z Discordem w ciągu około 15 sekund, jeśli bot jest online. Discord może ograniczać częste zmiany nazwy lub awatara. Opis jest widoczny w BotBlocks — Discord nie udostępnia edycji opisu bota przez standardowe API.</p></div> : tab==='blocks' ? <div className="canvas">{showGuide && <div className="beginner-guide"><button className="guide-close" onClick={()=>setShowGuide(false)}>Ukryj poradnik ×</button><b>Twoja pierwsza komenda — przykład</b><p>Ułóż bloczki w tej kolejności:</p><div className="guide-steps"><span>⚡ Zdarzenie: <code>!pomoc</code></span><span>↗ Wiadomość: <code>Cześć { '{user}' }! Oto pomoc.</code></span><span>😊 Reakcja: <code>👍</code></span></div><small>Gdy ktoś napisze !pomoc, bot odpowie i doda reakcję. Kliknij bloczek, aby edytować wartość.</small></div>}<div className="canvas-hint">KLIKNIJ BLOCZEK, ABY EDYTOWAĆ</div><div className="stack">{blocks.map((b,i)=><button key={b.id} draggable onDragStart={e=>{setDraggedId(b.id);e.dataTransfer.effectAllowed='move';}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(draggedId!==null)reorderBlocks(draggedId,b.id);setDraggedId(null);}} onDragEnd={()=>setDraggedId(null)} onClick={()=>setSelected(b.id)} className={`logic-block ${b.kind} ${selected===b.id?'chosen':''} ${draggedId===b.id?'dragging':''}`}><span className="block-label">{blockTitle(b.kind).toLocaleUpperCase('pl-PL')}</span><strong>{b.value}</strong>{i===0&&b.kind==='trigger'?<span className="connector"/>:null}</button>)}</div></div> : <pre className="code">{code}</pre>}
        <div className="panel-foot"><span>{blocks.length} bloczków w projekcie</span><button className="run" onClick={()=>setNotice('Podgląd kodu. Aby uruchomić bota, dodaj token i skonfiguruj BotBlocks Runner.') }><Play size={15} fill="currentColor"/> Podgląd</button></div>
      </section>
      <aside className="properties"><div className="side-title">WŁAŚCIWOŚCI</div>{active ? <><label>Typ bloczka</label><div className="property-type">{blockTitle(active.kind)}</div><label>Ustawienie bloczka</label>{active.kind === 'random_reply' ? <textarea className="block-textarea" rows={5} value={active.value} onChange={e=>update(e.target.value)}/> : <input value={active.value} onChange={e=>update(e.target.value)}/>}{active.kind === 'condition' ? <small className="block-help"><b>Warunek — wybierz jeden zapis:</b><br/><code>contains:tekst</code> — wiadomość zawiera tekst<br/><code>starts:!komenda</code> — zaczyna się od tekstu<br/><code>equals:!test</code> — jest dokładnie taka sama<br/><code>has-role:VIP</code> — autor ma rolę VIP<br/><code>is-admin</code> — autor jest administratorem<br/>Jeśli warunek nie pasuje, bot kończy wykonywanie tej komendy.</small> : active.kind === 'channel' ? <small className="block-help">Wpisz nazwę kanału (np. ogólny) lub jego ID. Bot musi mieć tam prawo wysyłania wiadomości.</small> : active.kind === 'delay' ? <small className="block-help">Liczba sekund od 0 do 60.</small> : active.kind === 'add_role' || active.kind === 'remove_role' ? <small className="block-help">Wpisz dokładną nazwę roli lub jej ID. Bot musi mieć Zarządzanie rolami, a jego rola musi być wyżej.</small> : active.kind === 'reaction' ? <small className="block-help">Wpisz emoji, np. 👍. Bot potrzebuje prawa Dodawanie reakcji.</small> : active.kind === 'random_reply' ? <small className="block-help">Wpisz kilka odpowiedzi, każdą w osobnej linii. Bot wybierze jedną losowo. Możesz używać zmiennych {'{user}'}, {'{username}'}, {'{server}'}, {'{channel}'}, {'{user_id}'}, {'{server_id}'}, {'{member_count}'}.</small> : active.kind === 'dm' ? <small className="block-help">Wiadomość prywatna do osoby, która użyła komendy. Użytkownik musi przyjmować DM. Możesz używać zmiennych: {'{user}'}, {'{username}'}, {'{server}'}, {'{channel}'}, {'{user_id}'}, {'{server_id}'}, {'{member_count}'}.</small> : active.kind === 'delete_message' ? <small className="block-help">Usuwa wiadomość, którą użytkownik wysłał jako komendę. Bot potrzebuje prawa „Zarządzanie wiadomościami”.</small> : active.kind === 'timeout_member' ? <small className="block-help">Nakłada timeout na osobę oznaczoną w komendzie. Wpisz czas w minutach (1–40320), np. !timeout @osoba. Uruchomić może administrator; bot potrzebuje „Moderuj członków”.</small> : active.kind === 'kick_member' ? <small className="block-help">Wyrzuca z serwera osobę oznaczoną w komendzie, np. !kick @osoba. Uruchomić może administrator; bot potrzebuje „Wyrzucaj członków”.</small> : active.kind === 'ban_member' ? <small className="block-help">Banuje osobę oznaczoną w komendzie, np. !ban @osoba. Uruchomić może administrator; bot potrzebuje „Banuj członków”.</small> : active.kind === 'clear_messages' ? <small className="block-help">Wpisz liczbę wiadomości do usunięcia (1–100). Bot potrzebuje „Zarządzanie wiadomościami”. Discord nie pozwala masowo usuwać wiadomości starszych niż 14 dni.</small> : active.kind === 'pin_message' || active.kind === 'unpin_message' ? <small className="block-help">Przypina lub odpina wiadomość, którą użytkownik wpisał jako komendę. Bot potrzebuje „Zarządzanie wiadomościami”.</small> : active.kind === 'set_nickname' ? <small className="block-help">Zmienia pseudonim osoby oznaczonej w komendzie, np. !nick @osoba. Bot potrzebuje „Zarządzanie pseudonimami”.</small> : active.kind === 'reply' ? <small className="block-help">Zmienne, które bot automatycznie podmieni: <code>{'{user}'}</code> — oznaczenie osoby, <code>{'{username}'}</code> — jej nazwa, <code>{'{server}'}</code> — nazwa serwera, <code>{'{channel}'}</code> — nazwa kanału, <code>{'{user_id}'}</code> — ID osoby, <code>{'{server_id}'}</code> — ID serwera, <code>{'{member_count}'}</code> — liczba członków.</small> : null}<button className="delete" onClick={remove}><Trash2 size={15}/> Usuń bloczek</button></>:<p className="empty">Wybierz bloczek na planszy, aby zmienić jego ustawienia.</p>}<div className="secure bot-control"><span>🔒</span><b>Bot Discord</b>{!userEmail ? <p>Zaloguj się, aby dodać token bota.</p> : !projectId ? <p>Najpierw zapisz projekt, aby przypisać do niego token Discord.</p> : <><p>{botCredential?.bot_username ? <>Połączony bot: <strong>{botCredential.bot_username}</strong></> : 'Dodaj token bota. Token jest szyfrowany na serwerze i nie jest wyświetlany ponownie.'}</p><input className="token-input" type="password" autoComplete="new-password" spellCheck={false} placeholder="Wklej token bota Discord" value={tokenDraft} onChange={e=>setTokenDraft(e.target.value)}/><button className="token-save" onClick={saveBotToken} disabled={botBusy || !tokenDraft.trim()}>{botBusy ? 'Przetwarzanie…' : 'Sprawdź i zapisz token'}</button>{botCredential && <><div className="runtime-line"><span className={`runtime-dot ${botCredential.runtime_status}`}/><span>Status: <strong>{({stopped:'Zatrzymany',starting:'Uruchamianie',online:'Online',error:'Błąd'})[botCredential.runtime_status]}</strong></span></div>{botCredential.runtime_message && <small className="runtime-message">{botCredential.runtime_message}</small>}<div className="bot-actions"><button onClick={toggleBot} disabled={botBusy}>{botCredential.enabled ? 'Zatrzymaj bota' : 'Uruchom bota'}</button><button onClick={restartBot} disabled={botBusy || !botCredential.enabled || botCredential.runtime_status !== 'online'}>Restartuj bota</button><button className="token-remove" onClick={removeBotToken} disabled={botBusy}>Usuń token</button></div></>}{botNotice && <small className="runtime-message" role="status">{botNotice}</small>}<p className="runtime-help">Do pracy 24/7 potrzebny jest uruchomiony BotBlocks Runner. Instrukcja znajduje się w repozytorium: runner/README.md.</p></>}</div></aside>
    </section>
    <footer>BOTBLOCKS <span>•</span> WERSJA ROZWOJOWA <span className="foot-right">Zapis projektów wymaga konta. Bot 24/7 wymaga uruchomionego Runnera.</span></footer>
  </main>;
}
