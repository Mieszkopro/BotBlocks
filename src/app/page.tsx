'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Bot, Blocks, Code2, Play, Plus, Save, Trash2, Zap, LogOut, FolderOpen, Settings, Ticket } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import TicketStudio from '@/components/ticket-studio';
import ReadyFeaturesStudio from '@/components/ready-features-studio';
import AdminStudio from '@/components/admin-studio';

type BlockKind = 'trigger' | 'reply' | 'condition' | 'channel' | 'delay' | 'reaction' | 'add_role' | 'remove_role' | 'delete_message' | 'dm' | 'random_reply' | 'timeout_member' | 'kick_member' | 'ban_member' | 'clear_messages' | 'pin_message' | 'unpin_message' | 'set_nickname' | 'mention_user' | 'create_thread' | 'lock_channel' | 'unlock_channel' | 'send_embed' | 'server_info';
type Block = { id: number; kind: BlockKind; value: string; x?: number; y?: number; nextId?: number | null; nextTrueId?: number | null; nextFalseId?: number | null };
const blockOptions: { kind: BlockKind; title: string; hint: string; initial: string; category: string }[] = [{"kind":"trigger","title":"Zdarzenie: komenda","hint":"Uruchamia układ, gdy ktoś wpisze komendę","initial":"!pomoc","category":"Start"},{"kind":"reply","title":"Wyślij wiadomość","hint":"Wysyła wiadomość na kanale","initial":"Cześć {user}!","category":"Wiadomości"},{"kind":"random_reply","title":"Losowa odpowiedź","hint":"Wybiera losową odpowiedź z osobnych linii","initial":"Hej!\nCześć!\nSiema!","category":"Wiadomości"},{"kind":"dm","title":"Wyślij DM","hint":"Wysyła prywatną wiadomość autorowi komendy","initial":"Witaj {username}!","category":"Wiadomości"},{"kind":"condition","title":"Warunek","hint":"Kontynuuje tylko wtedy, gdy warunek jest spełniony","initial":"contains:hej","category":"Logika"},{"kind":"delay","title":"Odczekaj","hint":"Wstrzymuje działanie na określoną liczbę sekund","initial":"2","category":"Logika"},{"kind":"channel","title":"Ustaw kanał","hint":"Ustawia kanał dla kolejnych wiadomości","initial":"ogólny","category":"Kanały"},{"kind":"reaction","title":"Dodaj reakcję","hint":"Dodaje emoji do wiadomości z komendą","initial":"👍","category":"Wiadomości"},{"kind":"add_role","title":"Nadaj rolę","hint":"Nadaje rolę osobie, która użyła komendy","initial":"VIP","category":"Role"},{"kind":"remove_role","title":"Odbierz rolę","hint":"Odbiera rolę osobie, która użyła komendy","initial":"VIP","category":"Role"},{"kind":"delete_message","title":"Usuń komendę","hint":"Usuwa wiadomość, którą wpisano jako komendę","initial":"Usuń","category":"Moderacja"},{"kind":"clear_messages","title":"Wyczyść kanał","hint":"Usuwa określoną liczbę ostatnich wiadomości","initial":"10","category":"Moderacja"},{"kind":"timeout_member","title":"Nałóż timeout","hint":"Wycisza oznaczoną osobę (czas w minutach)","initial":"10","category":"Moderacja"},{"kind":"kick_member","title":"Wyrzuć użytkownika","hint":"Wyrzuca oznaczoną osobę z serwera","initial":"Naruszenie regulaminu","category":"Moderacja"},{"kind":"ban_member","title":"Zbanuj użytkownika","hint":"Banuje oznaczoną osobę","initial":"Naruszenie regulaminu","category":"Moderacja"},{"kind":"set_nickname","title":"Zmień pseudonim","hint":"Zmienia pseudonim oznaczonej osoby","initial":"Nowy pseudonim","category":"Użytkownicy"},{"kind":"pin_message","title":"Przypnij komendę","hint":"Przypina wiadomość, w której użyto komendy","initial":"Przypnij","category":"Moderacja"},{"kind":"unpin_message","title":"Odepnij komendę","hint":"Odpina wiadomość, w której użyto komendy","initial":"Odepnij","category":"Moderacja"},{"kind":"mention_user","title":"Oznacz autora","hint":"Wysyła wzmiankę o osobie, która użyła komendy","initial":"Cześć {user}!","category":"Wiadomości"},{"kind":"send_embed","title":"Wyślij estetyczną kartę","hint":"Wysyła tytuł i opis w formie karty","initial":"Witaj! | To jest opis wiadomości.","category":"Wiadomości"},{"kind":"create_thread","title":"Utwórz wątek","hint":"Tworzy wątek przy wiadomości z komendą","initial":"Dyskusja","category":"Kanały"},{"kind":"lock_channel","title":"Zablokuj kanał","hint":"Odbiera @everyone możliwość pisania","initial":"","category":"Moderacja"},{"kind":"unlock_channel","title":"Odblokuj kanał","hint":"Przywraca możliwość pisania","initial":"","category":"Moderacja"},{"kind":"server_info","title":"Informacje o serwerze","hint":"Wysyła nazwę serwera i liczbę członków","initial":"📊 Informacje o serwerze","category":"Wiadomości"}];
const blockCategories = ['Start', 'Wiadomości', 'Logika', 'Kanały', 'Role', 'Moderacja', 'Użytkownicy'];
const blockTitle = (kind: BlockKind) => blockOptions.find((item) => item.kind === kind)?.title ?? kind;
type Project = { id: string; name: string; blocks: Block[]; updated_at: string; ticket_config?: Record<string, any>; ticket_discord_cache?: any; bot_credential?: { project_id: string; bot_username: string | null; enabled: boolean; runtime_status: 'stopped'|'starting'|'online'|'error'; runtime_message: string | null } | null; bot_display_name?: string | null; bot_description?: string | null; bot_activity?: string | null; bot_avatar_url?: string | null; bot_status_text?: string | null; bot_activity_type?: string | null };
type BotCredential = { project_id: string; bot_username: string | null; enabled: boolean; runtime_status: 'stopped'|'starting'|'online'|'error'; runtime_message: string | null; last_seen_at: string | null };
const initial: Block[] = [
  { id: 1, kind: 'trigger', value: '!hello', x: 90, y: 90, nextId: 2 },
  { id: 2, kind: 'reply', value: 'Cześć! 👋', x: 430, y: 90, nextId: null },
];

export default function Home() {
  const [blocks, setBlocks] = useState<Block[]>(initial);
  const [selected, setSelected] = useState<number | null>(1);
  const [movingBlock, setMovingBlock] = useState<{ id: number; offsetX: number; offsetY: number; pointerId: number } | null>(null);
  const [connectFrom, setConnectFrom] = useState<number | null>(null);
  const [connectPort, setConnectPort] = useState<'next'|'true'|'false'>('next');
  const [tab, setTab] = useState<'blocks'|'code'|'settings'|'tickets'|'features'|'admin'>('blocks');
  const [activeCategory, setActiveCategory] = useState('Start');
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminPreviewUser, setAdminPreviewUser] = useState<{id:string;email:string|null}|null>(null);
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
    if (!userEmail) { setIsAdmin(false); return; }
    // Read the initial admin tab deep-link only when the authenticated user changes.
    // Do not depend on `tab`: otherwise the persistent ?tab=admin query forces
    // every later tab click back to Administration.
    if (new URLSearchParams(window.location.search).get('tab') === 'admin') setTab('admin');
    let alive = true;
    fetch('/api/admin', { cache: 'no-store' }).then(response => {
      if (alive) setIsAdmin(response.ok);
    }).catch(() => { if (alive) setIsAdmin(false); });
    return () => { alive = false; };
  }, [userEmail]);

  useEffect(() => {
    if (!userEmail) { setProjects([]); setProjectId(null); return; }
    let alive = true;
    const params = new URLSearchParams(window.location.search);
    const previewUserId = params.get('adminViewUser');
    const loadRequest = previewUserId
      ? fetch('/api/admin/preview?userId=' + encodeURIComponent(previewUserId), { cache: 'no-store' }).then(async response => {
          const body = await response.json();
          if (!response.ok) throw new Error(body.error || 'Nie udało się otworzyć podglądu użytkownika.');
          return { projects: body.projects ?? [], previewUser: body.user };
        })
      : fetch('/api/projects').then(async response => {
          const body = await response.json();
          if (!response.ok) throw new Error(body.error || 'Nie udało się pobrać projektów.');
          return { projects: body.projects ?? [], previewUser: null };
        });
    loadRequest.then(body => {
      if (!alive) return;
      const loaded: Project[] = body.projects ?? [];
      setProjects(loaded);
      setAdminPreviewUser(body.previewUser ? {id:body.previewUser.id,email:body.previewUser.email} : null);
      const wantedId = params.get('project');
      const wanted = loaded.find((item) => item.id === wantedId);
      const connectedBotProject = loaded.find((item) => item.bot_credential);
      const selectedProject = wanted ?? connectedBotProject ?? loaded[0];
      if (selectedProject) openProject(selectedProject);
      else { setProjectId(null); setProjectName('Brak projektów'); setBlocks([]); }
    }).catch(error => { if (alive) setNotice(error.message); });
    return () => { alive = false; };
  }, [userEmail]);

  useEffect(() => {
    if (adminPreviewUser) { const previewProject=projects.find(item=>item.id===projectId); setBotCredential(previewProject?.bot_credential ? {project_id:previewProject.id,bot_username:previewProject.bot_credential.bot_username,enabled:previewProject.bot_credential.enabled,runtime_status:previewProject.bot_credential.runtime_status,runtime_message:previewProject.bot_credential.runtime_message,last_seen_at:null} : null); return; }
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
    const timer = window.setInterval(() => void refresh(), 2000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [userEmail, projectId, adminPreviewUser, projects]);

  const code = useMemo(() => {
    const lines = ["// Kod wykonywany przez BotBlocks Runner", "client.on('messageCreate', async (message) => {", "  if (message.author.bot) return;"];
    const byId = new Map(blocks.map((block) => [block.id, block]));
    for (const trigger of blocks.filter((block) => block.kind === 'trigger')) {
      lines.push('  if (message.content === ' + JSON.stringify(trigger.value) + ') {');
      let actions: Block[] = [];
      if (Object.prototype.hasOwnProperty.call(trigger, 'nextId')) {
        let next = trigger.nextId ?? null;
        const seen = new Set<number>([trigger.id]);
        while (next !== null && !seen.has(next)) {
          seen.add(next);
          const node = byId.get(next);
          if (!node) break;
          actions.push(node);
          next = node.nextId ?? null;
        }
      } else {
        const from = blocks.indexOf(trigger) + 1;
        const nextTrigger = blocks.findIndex((block, index) => index >= from && block.kind === 'trigger');
        actions = blocks.slice(from, nextTrigger < 0 ? undefined : nextTrigger);
      }
      for (const action of actions) {
        const value = JSON.stringify(action.value);
        if (action.kind === 'reply') lines.push('    await channel.send(' + value + ');');
        else if (action.kind === 'condition') lines.push('    // Warunek: ' + action.value + ' (fałsz zatrzymuje akcje tej ścieżki)');
        else if (action.kind === 'channel') lines.push('    // Kanał docelowy: ' + action.value);
        else if (action.kind === 'delay') lines.push('    await wait(' + Math.min(60, Math.max(0, Number(action.value) || 0)) + ' * 1000);');
        else if (action.kind === 'reaction') lines.push('    await message.react(' + value + ');');
        else if (action.kind === 'add_role') lines.push('    await member.roles.add(' + value + ');');
        else if (action.kind === 'remove_role') lines.push('    await member.roles.remove(' + value + ');');
        else if (action.kind === 'delete_message') lines.push('    await message.delete();');
        else if (action.kind === 'dm') lines.push('    await message.author.send(' + value + ');');
        else if (action.kind === 'random_reply') lines.push('    // Losowa odpowiedź z listy: ' + action.value.replaceAll('\n', ' / '));
        else if (['timeout_member','kick_member','ban_member','clear_messages','pin_message','unpin_message','set_nickname'].includes(action.kind)) lines.push('    // Akcja: ' + blockTitle(action.kind) + ' — sprawdzane są uprawnienia.');
      }
      lines.push('  }');
    }
    lines.push('});');
    return lines.join('\n');
  }, [blocks]);

  function add(kind: BlockKind) {
    if (adminPreviewUser) return;
    const id = Math.max(0, ...blocks.map(b => b.id)) + 1;
    const option = blockOptions.find((item) => item.kind === kind);
    const x = 90 + (blocks.length % 3) * 300;
    const y = 90 + Math.floor(blocks.length / 3) * 150;
    setBlocks([...blocks, { id, kind, value: option?.initial ?? '', x, y, nextId: null }]);
    setSelected(id);
    setConnectFrom(null);
  }
  function update(value: string) { if (adminPreviewUser) return; setBlocks(blocks.map(b => b.id === selected ? { ...b, value } : b)); }
  function remove() {
    if (adminPreviewUser) return;
    if (selected === null) return;
    setBlocks(blocks.filter(b => b.id !== selected).map(b => ({ ...b, ...(b.nextId === selected ? { nextId: null } : {}), ...(b.nextTrueId === selected ? { nextTrueId: null } : {}), ...(b.nextFalseId === selected ? { nextFalseId: null } : {}) })));
    if (connectFrom === selected) setConnectFrom(null);
    setSelected(null);
  }
  function connectBlocks(fromId: number, toId: number) {
    if (adminPreviewUser) return;
    if (blocks.find((b) => b.id === toId)?.kind === 'trigger') { setNotice('Zdarzenie rozpoczyna osobną ścieżkę — połącz bloczek z akcją.'); setConnectFrom(null); return; }
    if (fromId === toId) { setNotice('Nie można połączyć bloczka z samym sobą.'); setConnectFrom(null); return; }
    const source = blocks.find((b) => b.id === fromId);
    if ((connectPort === 'true' || connectPort === 'false') && source?.kind !== 'condition') { setNotice('Wyjścia TAK/NIE są dostępne tylko w bloczku Warunek.'); setConnectFrom(null); return; }
    const outgoing = new Map(blocks.map((b) => [b.id, [b.nextId, b.nextTrueId, b.nextFalseId].filter((id): id is number => typeof id === 'number')]));
    const reachesSource = (start: number, visited = new Set<number>()): boolean => {
      if (start === fromId) return true;
      if (visited.has(start)) return false;
      visited.add(start);
      return (outgoing.get(start) ?? []).some((id) => reachesSource(id, visited));
    };
    if (reachesSource(toId)) { setNotice('To połączenie utworzyłoby pętlę.'); setConnectFrom(null); setConnectPort('next'); return; }
    setBlocks(blocks.map((b) => {
      if (b.id !== fromId) return b;
      if (connectPort === 'true') return { ...b, nextId: null, nextTrueId: toId };
      if (connectPort === 'false') return { ...b, nextId: null, nextFalseId: toId };
      return { ...b, nextId: toId, ...(b.kind === 'condition' ? { nextTrueId: null, nextFalseId: null } : {}) };
    }));
    setNotice(connectPort === 'true' ? 'Połączono wyjście TAK.' : connectPort === 'false' ? 'Połączono wyjście NIE.' : 'Połączono bloczki.');
    setConnectFrom(null); setConnectPort('next');
  }
  function disconnectBlock(id: number) {
    if (adminPreviewUser) return;
    setBlocks(blocks.map((b) => b.id === id ? { ...b, nextId: null, nextTrueId: null, nextFalseId: null } : b));
  }
  function moveNode(id: number, x: number, y: number) {
    if (adminPreviewUser) return;
    setBlocks((current) => current.map((b) => b.id === id ? { ...b, x: Math.max(0, Math.min(1340, x)), y: Math.max(0, Math.min(940, y)) } : b));
  }
  function openProject(project: Project) {
    setProjectId(project.id); setProjectName(project.name); setBlocks(project.blocks.map((block, index) => {
      const following = project.blocks[index + 1];
      const legacyNext = following && following.kind !== 'trigger' ? following.id : null;
      return { ...block, x: Number.isFinite(block.x) ? block.x : 80 + (index % 3) * 300, y: Number.isFinite(block.y) ? block.y : 80 + Math.floor(index / 3) * 150, nextId: Object.prototype.hasOwnProperty.call(block, 'nextId') ? block.nextId : legacyNext, nextTrueId: block.nextTrueId ?? null, nextFalseId: block.nextFalseId ?? null };
    })); setSelected(project.blocks[0]?.id ?? null); setConnectFrom(null); setBotDisplayName(project.bot_display_name ?? ''); setBotDescription(project.bot_description ?? ''); setBotActivity(project.bot_activity ?? ''); setBotAvatarUrl(project.bot_avatar_url ?? ''); setBotStatusText(project.bot_status_text ?? ''); setBotActivityType(project.bot_activity_type ?? 'Playing'); setNotice(project.bot_credential ? `Wczytano projekt połączony z botem ${project.bot_credential.bot_username ?? ''}.` : 'Wczytano projekt.');
  }
  async function saveProject() {
    if (adminPreviewUser) return;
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
    if (adminPreviewUser) return;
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
    if (adminPreviewUser) return;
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
    if (adminPreviewUser) return;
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
      // Runner sprawdza polecenia co 2 sekundy; krótka przerwa pozwala
      // mu odebrać polecenie zatrzymania przed ponownym startem.
      await new Promise(resolve => window.setTimeout(resolve, 2500));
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
    if (adminPreviewUser) return;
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
    <header className="topbar"><div className="brand"><div className="brandmark"><Blocks size={22}/></div><span>Bot<span className="accent">Blocks</span></span></div><div className="topmeta"><span className="status-dot"/>{adminPreviewUser ? <><span>Podgląd konta: {adminPreviewUser.email || adminPreviewUser.id}</span></> : userEmail ? <><Link className="account-action" href="/bots"><Bot size={14}/> Boty</Link><span>{userEmail}</span><button className="account-action" onClick={signOut}><LogOut size={14}/> Wyloguj</button></> : <Link className="account-action" href="/auth">Zaloguj / Załóż konto</Link>}<button className="save" onClick={saveProject} disabled={busy || !!adminPreviewUser}><Save size={16}/> {busy ? 'Zapisuję…' : 'Zapisz'}</button></div></header>
    <section className="hero"><div><div className="eyebrow"><Zap size={14}/> DISCORD BOT BUILDER</div><h1>Twój bot. Twoje zasady.<br/><span>Bez pisania kodu.</span></h1><p>Układaj bloczki, łącz logikę i twórz własnego bota Discord.</p></div><div className="hero-icon"><Bot size={58}/><span>EDYTOR BLOCZKOWY</span></div></section>
    {adminPreviewUser && <div className="admin-full-preview-bar"><div><strong>Podgląd całego konta: {adminPreviewUser.email || adminPreviewUser.id}</strong><span>Pełny widok BotBlocks użytkownika · tylko do odczytu</span></div><button onClick={()=>{setAdminPreviewUser(null);window.location.replace('/?tab=admin&exitAdminPreview=1');}}>Wyjdź z tej perspektywy</button></div>}<section className={"project-bar" + (adminPreviewUser ? " admin-readonly-preview" : "")}><label htmlFor="project-name">NAZWA PROJEKTU</label><input id="project-name" value={projectName} maxLength={80} onChange={e=>setProjectName(e.target.value)} disabled={!!adminPreviewUser}/>{userEmail && <><label htmlFor="saved-projects"><FolderOpen size={13}/> ZAPISANE</label><select id="saved-projects" value={projectId ?? ''} onChange={e=>{const p=projects.find(item=>item.id===e.target.value);if(p)openProject(p);else{setProjectId(null);setProjectName('Nowy projekt');setBlocks(initial);setSelected(1);setBotDisplayName('');setBotDescription('');setBotActivity('');setBotAvatarUrl('');setBotStatusText('');setBotActivityType('Playing');}}}><option value="">Nowy projekt</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></>}{notice && <span className="notice" role="status">{notice}</span>}</section>
    <section onBeforeInputCapture={(e)=>{if(adminPreviewUser && (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || (e.target instanceof HTMLElement && e.target.isContentEditable))) e.preventDefault();}} onPasteCapture={(e)=>{if(adminPreviewUser && (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || (e.target instanceof HTMLElement && e.target.isContentEditable))) e.preventDefault();}} onDropCapture={(e)=>{if(adminPreviewUser && (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || (e.target instanceof HTMLElement && e.target.isContentEditable))) e.preventDefault();}} className={'workspace ' + (tab==='features' ? 'features-mode' : '') + (adminPreviewUser ? ' admin-readonly-preview' : '')}>
      <aside className="sidebar"><div className="side-title">BIBLIOTEKA BLOCZKÓW</div><div className="category-tabs">{blockCategories.map((category) => <button key={category} className={'category-tab ' + (activeCategory === category ? 'active' : '')} onClick={() => setActiveCategory(category)}>{category}</button>)}</div>{blockOptions.filter((option) => option.category === activeCategory).map((option) => <button key={option.kind} className={'block-add ' + option.kind} onClick={() => add(option.kind)} disabled={!!adminPreviewUser}><span className="block-symbol">{option.kind === 'trigger' ? '⚡' : option.kind === 'reply' ? '↗' : option.kind === 'condition' ? '◇' : option.kind === 'reaction' ? '😊' : option.kind === 'delay' ? '◷' : option.kind.includes('role') ? '♟' : option.kind === 'channel' ? '#' : option.kind === 'delete_message' ? '⌫' : option.kind === 'dm' ? '✉' : option.kind === 'clear_messages' ? '🧹' : option.kind === 'timeout_member' ? '🔇' : option.kind === 'kick_member' ? '👢' : option.kind === 'ban_member' ? '⛔' : option.kind === 'pin_message' || option.kind === 'unpin_message' ? '📌' : option.kind === 'set_nickname' ? '🏷️' : '🎲'}</span><span><b>{option.title}</b><small>{option.hint}</small></span><Plus size={16}/></button>)}<div className="sidebar-note"><b>Jak zacząć?</b><br/>1. Dodaj „Zdarzenie” — komendę, np. !pomoc.<br/>2. Pod nim dodaj akcje, np. „Wiadomość”.<br/>3. Przeciągaj bloczki po planszy i użyj „Połącz”, aby wskazać następny bloczek.<br/><br/><b>Ważne:</b> akcje moderacji wymagają administratora i odpowiednich uprawnień bota.</div></aside>
      <section className="editor"><div className="panel-head"><div><span className="panel-kicker">EDYTOR</span><h2>{projectName || 'Nowy projekt'}</h2></div><div className="tabs"><button className={tab==='blocks'?'active':''} onClick={()=>setTab('blocks')}><Blocks size={15}/> Bloczki</button><button className={tab==='code'?'active':''} onClick={()=>setTab('code')}><Code2 size={15}/> Kod</button><button className={tab==='settings'?'active':''} onClick={()=>setTab('settings')}><Settings size={15}/> Ustawienia</button><button className={tab==='tickets'?'active':''} onClick={()=>setTab('tickets')}><Ticket size={15}/> Tickety</button><button className={tab==='features'?'active':''} onClick={()=>setTab('features')}><Zap size={15}/> Gotowe funkcje</button>{isAdmin && !adminPreviewUser && <button className={tab==='admin'?'active':''} onClick={()=>setTab('admin')}><Settings size={15}/> Administracja</button>}</div></div>
        {tab==='admin' && !adminPreviewUser ? <AdminStudio/> : tab==='tickets' ? <TicketStudio projectId={projectId} userEmail={userEmail} previewData={projects.find(p=>p.id===projectId)?.ticket_config ?? null} previewDirectory={projects.find(p=>p.id===projectId)?.ticket_discord_cache ?? null} readOnly={!!adminPreviewUser}/> : tab==='settings' ? <div className="bot-settings"><div className="settings-intro"><div className="settings-avatar">{botAvatarUrl ? <img src={botAvatarUrl} alt="Podgląd zdjęcia bota" onError={e=>{e.currentTarget.style.display='none';}}/> : <Bot size={34}/>}</div><div><h3>Profil tego bota</h3><p>Nazwa, zdjęcie i aktywność będą synchronizowane z Discordem, gdy bot jest uruchomiony. Opis zostaje w BotBlocks.</p></div></div><div className="settings-grid"><label>Nazwa bota na Discordzie<input minLength={2} maxLength={32} pattern="[a-z0-9_.]{2,32}" title="2–32 znaki: małe litery, cyfry, kropka lub podkreślenie" placeholder="botblocks_bot" value={botDisplayName} disabled={!!adminPreviewUser} onChange={e=>setBotDisplayName(e.target.value)}/></label><label>Aktywność bota<input maxLength={100} value={botActivity} disabled={!!adminPreviewUser} onChange={e=>setBotActivity(e.target.value)} placeholder="np. Minecraft, Valorant, GTA V"/></label><label>Typ aktywności<select value={botActivityType} disabled={!!adminPreviewUser} onChange={e=>setBotActivityType(e.target.value)}><option value="Playing">Gra w</option><option value="Watching">Ogląda</option><option value="Listening">Słucha</option><option value="Competing">Rywalizuje w</option></select></label><label className="settings-wide">Opis bota<textarea maxLength={500} rows={4} value={botDescription} disabled={!!adminPreviewUser} onChange={e=>setBotDescription(e.target.value)} placeholder="Napisz, do czego służy bot i co potrafi…"/></label><label className="settings-wide">Zdjęcie profilowe — URL<input type="url" maxLength={500} value={botAvatarUrl} disabled={!!adminPreviewUser} onChange={e=>setBotAvatarUrl(e.target.value)} placeholder="https://…"/></label><label className="settings-wide">Status niestandardowy (motto)<input maxLength={120} value={botStatusText} disabled={!!adminPreviewUser} onChange={e=>setBotStatusText(e.target.value)} placeholder="np. Pomagam na serwerze 24/7"/></label></div><p className="settings-footnote">Zmiany zapisz przyciskiem „Zapisz” u góry. Nazwa (maks. 32 znaki), zdjęcie i aktywność synchronizują się z Discordem w ciągu około 15 sekund, jeśli bot jest online. Discord może ograniczać częste zmiany nazwy lub awatara. Opis jest widoczny w BotBlocks — Discord nie udostępnia edycji opisu bota przez standardowe API.</p></div> : tab==='features' ? <ReadyFeaturesStudio projectId={projectId} userEmail={userEmail} previewTicketConfig={projects.find(p=>p.id===projectId)?.ticket_config ?? null} previewDirectory={projects.find(p=>p.id===projectId)?.ticket_discord_cache ?? null} readOnly={!!adminPreviewUser}/>  : tab==='blocks' ? <div className="canvas">
          {showGuide && <div className="beginner-guide"><button className="guide-close" onClick={()=>setShowGuide(false)}>Ukryj poradnik ×</button><b>Buduj własny układ</b><p>Dodaj bloczki z lewej strony, przeciągnij je w dowolne miejsce i połącz przyciskiem „Połącz”.</p><div className="guide-steps"><span>⚡ Zdarzenie</span><span>↗ Akcja</span><span>Połącz → kliknij następny bloczek</span></div><small>Zwykłe bloczki mają jedno wyjście. Warunek ma dwa wyjścia: TAK i NIE — połącz je z osobnymi akcjami.</small></div>}
          <div className="canvas-toolbar"><span className="canvas-hint">{connectFrom === null ? 'PRZECIĄGAJ BLOCZKI I UŁÓŻ JE NA PLANSZY' : 'WYBIERZ BLOCZEK DO POŁĄCZENIA'}</span><button type="button" className="canvas-tool" disabled={!!adminPreviewUser} onClick={()=>{setConnectFrom(null);setConnectPort('next');setNotice('Anulowano łączenie.');}}>Anuluj łączenie</button></div>
          <div className="board-scroll"><div className="node-board" onPointerMove={(e) => {
            if (!movingBlock || e.pointerId !== movingBlock.pointerId) return;
            const rect = e.currentTarget.getBoundingClientRect();
            moveNode(movingBlock.id, e.clientX - rect.left - movingBlock.offsetX, e.clientY - rect.top - movingBlock.offsetY);
          }} onPointerUp={(e) => { if (movingBlock?.pointerId === e.pointerId) setMovingBlock(null); }} onPointerCancel={() => setMovingBlock(null)}>
            <svg className="node-wires" width="1600" height="1100" viewBox="0 0 1600 1100" aria-hidden="true">
              <defs><marker id="node-arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L7,3 z" fill="#70d9ce"/></marker></defs>
              {blocks.filter((b) => b.nextId !== null && b.nextId !== undefined).map((b) => {
                const target = blocks.find((candidate) => candidate.id === b.nextId);
                if (!target) return null;
                const x1=(b.x ?? 80)+125, y1=(b.y ?? 80)+100, x2=(target.x ?? 80)+125, y2=(target.y ?? 80);
                const bend=Math.max(55,Math.abs(y2-y1)*0.45);
                return <path key={b.id} d={`M ${x1} ${y1} C ${x1} ${y1+bend}, ${x2} ${y2-bend}, ${x2} ${y2}`} fill="none" stroke="#70d9ce" strokeWidth="3" markerEnd="url(#node-arrow)"/>;
              })}
              {blocks.filter((b) => b.kind === 'condition').flatMap((b) => [
                { source: b, targetId: b.nextTrueId, port: 'TAK', color: '#70d9ce' },
                { source: b, targetId: b.nextFalseId, port: 'NIE', color: '#f0b36e' },
              ]).map(({source,targetId,port,color}) => {
                const target = blocks.find((candidate) => candidate.id === targetId);
                if (!target) return null;
                const x1=(source.x ?? 80)+125, y1=(source.y ?? 80)+100, x2=(target.x ?? 80)+125, y2=(target.y ?? 80);
                return <path key={source.id + '-' + port} d={`M ${x1} ${y1} C ${x1} ${y1+55}, ${x2} ${y2-55}, ${x2} ${y2}`} fill="none" stroke={color} strokeWidth="3" strokeDasharray="7 4" markerEnd="url(#node-arrow)"/>;
              })}
            </svg>
            {blocks.map((b) => <div key={b.id} role="group" tabIndex={-1} onKeyDown={(e)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();if(adminPreviewUser){setSelected(b.id);return;}if(connectFrom!==null)connectBlocks(connectFrom,b.id);else setSelected(b.id);}}} onPointerDown={(e) => {
              if (adminPreviewUser) { setSelected(b.id); return; }
              if ((e.target as HTMLElement).closest('button')) return;
              const rect=e.currentTarget.parentElement?.getBoundingClientRect();
              if (!rect) return;
              const x=e.clientX-rect.left, y=e.clientY-rect.top;
              setMovingBlock({id:b.id,offsetX:x-(b.x??80),offsetY:y-(b.y??80),pointerId:e.pointerId});
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              setSelected(b.id);
              e.preventDefault();
            }} onClick={() => {if(adminPreviewUser){setSelected(b.id);return;}if(connectFrom!==null) connectBlocks(connectFrom,b.id);else setSelected(b.id);}} className={`logic-block node-block ${b.kind} ${selected===b.id?'chosen':''} ${connectFrom===b.id?'connect-source':''}`} style={{left:b.x??80,top:b.y??80}}>
              <span className="block-label">{blockTitle(b.kind).toLocaleUpperCase('pl-PL')}</span><strong>{b.value.length>70 ? b.value.slice(0,67)+'…' : b.value}</strong>
              <div className="node-actions"><button type="button" onPointerDown={(e)=>e.stopPropagation()} onClick={(e)=>{e.stopPropagation();setConnectPort('next');setConnectFrom(connectFrom===b.id?null:b.id);setSelected(b.id);setNotice(connectFrom===b.id?'Anulowano łączenie.':'Teraz kliknij bloczek docelowy.');}}>{connectFrom===b.id&&connectPort==='next'?'Wybierz cel':'Połącz'}</button>{b.kind==='condition' ? <><button type="button" onPointerDown={(e)=>e.stopPropagation()} onClick={(e)=>{e.stopPropagation();setConnectFrom(b.id);setConnectPort('true');setSelected(b.id);setNotice('Kliknij cel ścieżki TAK.');}}>TAK →</button><button type="button" onPointerDown={(e)=>e.stopPropagation()} onClick={(e)=>{e.stopPropagation();setConnectFrom(b.id);setConnectPort('false');setSelected(b.id);setNotice('Kliknij cel ścieżki NIE.');}}>NIE →</button></> : null}{(b.nextId!=null||b.nextTrueId!=null||b.nextFalseId!=null)?<button type="button" onPointerDown={(e)=>e.stopPropagation()} onClick={(e)=>{e.stopPropagation();disconnectBlock(b.id);}}>Rozłącz</button>:null}</div>
            </div>)}
          </div></div>
        </div> : <pre className="code">{code}</pre>}
        <div className="panel-foot"><span>{blocks.length} bloczków w projekcie</span><button className="run" disabled={!!adminPreviewUser} onClick={()=>setNotice('Podgląd kodu. Aby uruchomić bota, dodaj token i skonfiguruj BotBlocks Runner.') }><Play size={15} fill="currentColor"/> Podgląd</button></div>
      </section>
      <aside className="properties"><div className="side-title">WŁAŚCIWOŚCI</div>{active ? <><label>Typ bloczka</label><div className="property-type">{blockTitle(active.kind)}</div><label>Ustawienie bloczka</label>{active.kind === 'random_reply' ? <textarea className="block-textarea" rows={5} value={active.value} onChange={e=>update(e.target.value)} disabled={!!adminPreviewUser}/> : <input value={active.value} onChange={e=>update(e.target.value)} disabled={!!adminPreviewUser}/>}{active.kind === 'condition' ? <small className="block-help"><b>Warunek — wybierz jeden zapis:</b><br/><code>contains:tekst</code> — wiadomość zawiera tekst<br/><code>starts:!komenda</code> — zaczyna się od tekstu<br/><code>equals:!test</code> — jest dokładnie taka sama<br/><code>has-role:VIP</code> — autor ma rolę VIP<br/><code>is-admin</code> — autor jest administratorem<br/>Jeśli warunek nie pasuje, bot kończy wykonywanie tej komendy.</small> : active.kind === 'channel' ? <small className="block-help">Wpisz nazwę kanału (np. ogólny) lub jego ID. Bot musi mieć tam prawo wysyłania wiadomości.</small> : active.kind === 'delay' ? <small className="block-help">Liczba sekund od 0 do 60.</small> : active.kind === 'add_role' || active.kind === 'remove_role' ? <small className="block-help">Wpisz dokładną nazwę roli lub jej ID. Bot musi mieć Zarządzanie rolami, a jego rola musi być wyżej.</small> : active.kind === 'reaction' ? <small className="block-help">Wpisz emoji, np. 👍. Bot potrzebuje prawa Dodawanie reakcji.</small> : active.kind === 'random_reply' ? <small className="block-help">Wpisz kilka odpowiedzi, każdą w osobnej linii. Bot wybierze jedną losowo. Możesz używać zmiennych {'{user}'}, {'{username}'}, {'{server}'}, {'{channel}'}, {'{user_id}'}, {'{server_id}'}, {'{member_count}'}.</small> : active.kind === 'dm' ? <small className="block-help">Wiadomość prywatna do osoby, która użyła komendy. Użytkownik musi przyjmować DM. Możesz używać zmiennych: {'{user}'}, {'{username}'}, {'{server}'}, {'{channel}'}, {'{user_id}'}, {'{server_id}'}, {'{member_count}'}.</small> : active.kind === 'delete_message' ? <small className="block-help">Usuwa wiadomość, którą użytkownik wysłał jako komendę. Bot potrzebuje prawa „Zarządzanie wiadomościami”.</small> : active.kind === 'timeout_member' ? <small className="block-help">Nakłada timeout na osobę oznaczoną w komendzie. Wpisz czas w minutach (1–40320), np. !timeout @osoba. Uruchomić może administrator; bot potrzebuje „Moderuj członków”.</small> : active.kind === 'kick_member' ? <small className="block-help">Wyrzuca z serwera osobę oznaczoną w komendzie, np. !kick @osoba. Uruchomić może administrator; bot potrzebuje „Wyrzucaj członków”.</small> : active.kind === 'ban_member' ? <small className="block-help">Banuje osobę oznaczoną w komendzie, np. !ban @osoba. Uruchomić może administrator; bot potrzebuje „Banuj członków”.</small> : active.kind === 'clear_messages' ? <small className="block-help">Wpisz liczbę wiadomości do usunięcia (1–100). Bot potrzebuje „Zarządzanie wiadomościami”. Discord nie pozwala masowo usuwać wiadomości starszych niż 14 dni.</small> : active.kind === 'pin_message' || active.kind === 'unpin_message' ? <small className="block-help">Przypina lub odpina wiadomość, którą użytkownik wpisał jako komendę. Bot potrzebuje „Zarządzanie wiadomościami”.</small> : active.kind === 'set_nickname' ? <small className="block-help">Zmienia pseudonim osoby oznaczonej w komendzie, np. !nick @osoba. Bot potrzebuje „Zarządzanie pseudonimami”.</small> : active.kind === 'reply' ? <small className="block-help">Zmienne, które bot automatycznie podmieni: <code>{'{user}'}</code> — oznaczenie osoby, <code>{'{username}'}</code> — jej nazwa, <code>{'{server}'}</code> — nazwa serwera, <code>{'{channel}'}</code> — nazwa kanału, <code>{'{user_id}'}</code> — ID osoby, <code>{'{server_id}'}</code> — ID serwera, <code>{'{member_count}'}</code> — liczba członków.</small> : null}<button className="delete" onClick={remove} disabled={!!adminPreviewUser}><Trash2 size={15}/> Usuń bloczek</button></>:<p className="empty">Wybierz bloczek na planszy, aby zmienić jego ustawienia.</p>}<div className="secure bot-control"><span>🔒</span><b>Bot Discord</b>{!userEmail ? <p>Zaloguj się, aby dodać token bota.</p> : !projectId ? <p>Najpierw zapisz projekt, aby przypisać do niego token Discord.</p> : <><p>{botCredential?.bot_username ? <>Połączony bot: <strong>{botCredential.bot_username}</strong></> : 'Dodaj token bota. Token jest szyfrowany na serwerze i nie jest wyświetlany ponownie.'}</p><input className="token-input" type="password" autoComplete="new-password" spellCheck={false} placeholder="Wklej token bota Discord" value={tokenDraft} disabled={!!adminPreviewUser} onChange={e=>setTokenDraft(e.target.value)}/><button className="token-save" onClick={saveBotToken} disabled={!!adminPreviewUser || botBusy || !tokenDraft.trim()}>{botBusy ? 'Przetwarzanie…' : 'Sprawdź i zapisz token'}</button>{botCredential && <><div className="runtime-line"><span className={`runtime-dot ${botCredential.runtime_status}`}/><span>Status: <strong>{({stopped:'Zatrzymany',starting:'Uruchamianie',online:'Online',error:'Błąd'})[botCredential.runtime_status]}</strong></span></div>{botCredential.runtime_message && <small className="runtime-message">{botCredential.runtime_message}</small>}<div className="bot-actions"><button onClick={toggleBot} disabled={!!adminPreviewUser || botBusy}>{botCredential.enabled ? 'Zatrzymaj bota' : 'Uruchom bota'}</button><button onClick={restartBot} disabled={!!adminPreviewUser || botBusy || !botCredential.enabled || botCredential.runtime_status !== 'online'}>Restartuj bota</button><button className="token-remove" onClick={removeBotToken} disabled={!!adminPreviewUser || botBusy}>Usuń token</button></div></>}{botNotice && <small className="runtime-message" role="status">{botNotice}</small>}</>}</div></aside>
    </section>
    <footer>BOTBLOCKS <span>•</span> WERSJA ROZWOJOWA <span className="foot-right">Zapis projektów wymaga konta. Bot 24/7 wymaga uruchomionego Runnera.</span></footer>
  </main>;
}
