'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Bot, Blocks, Code2, Play, Plus, Save, Trash2, Zap, LogOut, FolderOpen } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

type Block = { id: number; kind: 'trigger' | 'reply'; value: string };
type Project = { id: string; name: string; blocks: Block[]; updated_at: string };
type BotCredential = { project_id: string; bot_username: string | null; enabled: boolean; runtime_status: 'stopped'|'starting'|'online'|'error'; runtime_message: string | null; last_seen_at: string | null };
const initial: Block[] = [
  { id: 1, kind: 'trigger', value: '!hello' },
  { id: 2, kind: 'reply', value: 'Cześć! 👋' },
];

export default function Home() {
  const [blocks, setBlocks] = useState<Block[]>(initial);
  const [selected, setSelected] = useState<number | null>(1);
  const [draggedId, setDraggedId] = useState<number | null>(null);
  const [tab, setTab] = useState<'blocks'|'code'>('blocks');
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [projectName, setProjectName] = useState('Moja pierwsza komenda');
  const [notice, setNotice] = useState('');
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
      if (alive) { const loaded = body.projects ?? []; setProjects(loaded); const wantedId = new URLSearchParams(window.location.search).get('project'); const wanted = loaded.find((item: Project) => item.id === wantedId); if (wanted) openProject(wanted); }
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
    const triggers = blocks.filter(b => b.kind === 'trigger');
    const pairs = triggers.map(trigger => {
      const index = blocks.indexOf(trigger);
      const reply = blocks.slice(index + 1).find(b => b.kind === 'reply') ?? blocks.find(b => b.kind === 'reply');
      return reply ? { trigger: trigger.value, reply: reply.value } : null;
    }).filter((pair): pair is { trigger: string; reply: string } => Boolean(pair));
    const branches = pairs.map((pair, index) =>
      `${index === 0 ? 'if' : 'else if'} (message.content === ${JSON.stringify(pair.trigger)}) {
    await message.reply(${JSON.stringify(pair.reply)});
  }`
    ).join(' ');
    return `// Szkic dla discord.js v14
client.on('messageCreate', async (message) => {
  if (message.author.bot) return;
  ${branches || '// Dodaj bloczek zdarzenia i wiadomości.'}
});`;
  }, [blocks]);

  function add(kind: Block['kind']) {
    const id = Math.max(0, ...blocks.map(b => b.id)) + 1;
    setBlocks([...blocks, { id, kind, value: kind === 'trigger' ? '!nowa-komenda' : 'Nowa wiadomość' }]);
    setSelected(id);
  }
  function update(value: string) { setBlocks(blocks.map(b => b.id === selected ? { ...b, value } : b)); }
  function reorderBlocks(fromId: number, toId: number) { const next = [...blocks]; const from = next.findIndex(b => b.id === fromId); const to = next.findIndex(b => b.id === toId); if (from < 0 || to < 0 || from === to) return; const [moved] = next.splice(from, 1); next.splice(to, 0, moved); setBlocks(next); }
  function remove() { setBlocks(blocks.filter(b => b.id !== selected)); setSelected(null); }
  function openProject(project: Project) {
    setProjectId(project.id); setProjectName(project.name); setBlocks(project.blocks); setSelected(project.blocks[0]?.id ?? null); setNotice('Wczytano projekt.');
  }
  async function saveProject() {
    if (!userEmail) { window.location.href = '/auth'; return; }
    setBusy(true); setNotice('');
    try {
      const response = await fetch('/api/projects', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: projectId, name: projectName, blocks }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Nie udało się zapisać.');
      const saved = body.project as Project;
      setProjectId(saved.id);
      setProjects(current => [saved, ...current.filter(item => item.id !== saved.id)]);
      setNotice('Projekt zapisany w chmurze.');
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
    <section className="project-bar"><label htmlFor="project-name">NAZWA PROJEKTU</label><input id="project-name" value={projectName} maxLength={80} onChange={e=>setProjectName(e.target.value)}/>{userEmail && <><label htmlFor="saved-projects"><FolderOpen size={13}/> ZAPISANE</label><select id="saved-projects" value={projectId ?? ''} onChange={e=>{const p=projects.find(item=>item.id===e.target.value);if(p)openProject(p);else{setProjectId(null);setProjectName('Nowy projekt');setBlocks(initial);setSelected(1);}}}><option value="">Nowy projekt</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></>}{notice && <span className="notice" role="status">{notice}</span>}</section>
    <section className="workspace">
      <aside className="sidebar"><div className="side-title">BIBLIOTEKA BLOCZKÓW</div><button className="block-add trigger" onClick={() => add('trigger')}><span className="block-symbol">⚡</span><span><b>Zdarzenia</b><small>Kiedy użyto komendy</small></span><Plus size={16}/></button><button className="block-add reply" onClick={() => add('reply')}><span className="block-symbol">↗</span><span><b>Wiadomości</b><small>Wyślij odpowiedź</small></span><Plus size={16}/></button><div className="sidebar-note">Dodaj bloczek, a następnie wybierz go, aby edytować treść.</div></aside>
      <section className="editor"><div className="panel-head"><div><span className="panel-kicker">EDYTOR</span><h2>{projectName || 'Nowy projekt'}</h2></div><div className="tabs"><button className={tab==='blocks'?'active':''} onClick={()=>setTab('blocks')}><Blocks size={15}/> Bloczki</button><button className={tab==='code'?'active':''} onClick={()=>setTab('code')}><Code2 size={15}/> Kod</button></div></div>
        {tab==='blocks' ? <div className="canvas"><div className="canvas-hint">KLIKNIJ BLOCZEK, ABY EDYTOWAĆ</div><div className="stack">{blocks.map((b,i)=><button key={b.id} draggable onDragStart={e=>{setDraggedId(b.id);e.dataTransfer.effectAllowed='move';}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(draggedId!==null)reorderBlocks(draggedId,b.id);setDraggedId(null);}} onDragEnd={()=>setDraggedId(null)} onClick={()=>setSelected(b.id)} className={`logic-block ${b.kind} ${selected===b.id?'chosen':''} ${draggedId===b.id?'dragging':''}`}><span className="block-label">{b.kind==='trigger'?'KIEDY UŻYTO KOMENDY':'WYŚLIJ WIADOMOŚĆ'}</span><strong>{b.value}</strong>{i===0&&b.kind==='trigger'?<span className="connector"/>:null}</button>)}</div></div> : <pre className="code">{code}</pre>}
        <div className="panel-foot"><span>{blocks.length} bloczków w projekcie</span><button className="run" onClick={()=>setNotice('Podgląd kodu. Aby uruchomić bota, dodaj token i skonfiguruj BotBlocks Runner.') }><Play size={15} fill="currentColor"/> Podgląd</button></div>
      </section>
      <aside className="properties"><div className="side-title">WŁAŚCIWOŚCI</div>{active ? <><label>Typ bloczka</label><div className="property-type">{active.kind==='trigger'?'⚡ Zdarzenie':'↗ Wiadomość'}</div><label>Treść</label><input value={active.value} onChange={e=>update(e.target.value)}/><button className="delete" onClick={remove}><Trash2 size={15}/> Usuń bloczek</button></>:<p className="empty">Wybierz bloczek na planszy, aby zmienić jego ustawienia.</p>}<div className="secure bot-control"><span>🔒</span><b>Bot Discord</b>{!userEmail ? <p>Zaloguj się, aby dodać token bota.</p> : !projectId ? <p>Najpierw zapisz projekt, aby przypisać do niego token Discord.</p> : <><p>{botCredential?.bot_username ? <>Połączony bot: <strong>{botCredential.bot_username}</strong></> : 'Dodaj token bota. Token jest szyfrowany na serwerze i nie jest wyświetlany ponownie.'}</p><input className="token-input" type="password" autoComplete="new-password" spellCheck={false} placeholder="Wklej token bota Discord" value={tokenDraft} onChange={e=>setTokenDraft(e.target.value)}/><button className="token-save" onClick={saveBotToken} disabled={botBusy || !tokenDraft.trim()}>{botBusy ? 'Przetwarzanie…' : 'Sprawdź i zapisz token'}</button>{botCredential && <><div className="runtime-line"><span className={`runtime-dot ${botCredential.runtime_status}`}/><span>Status: <strong>{({stopped:'Zatrzymany',starting:'Uruchamianie',online:'Online',error:'Błąd'})[botCredential.runtime_status]}</strong></span></div>{botCredential.runtime_message && <small className="runtime-message">{botCredential.runtime_message}</small>}<div className="bot-actions"><button onClick={toggleBot} disabled={botBusy || botCredential.runtime_status==='starting'}>{botCredential.enabled ? 'Zatrzymaj bota' : 'Uruchom bota'}</button><button className="token-remove" onClick={removeBotToken} disabled={botBusy}>Usuń token</button></div></>}{botNotice && <small className="runtime-message" role="status">{botNotice}</small>}<p className="runtime-help">Do pracy 24/7 potrzebny jest uruchomiony BotBlocks Runner. Instrukcja znajduje się w repozytorium: runner/README.md.</p></>}</div></aside>
    </section>
    <footer>BOTBLOCKS <span>•</span> WERSJA ROZWOJOWA <span className="foot-right">Zapis projektów wymaga konta. Bot 24/7 wymaga uruchomionego Runnera.</span></footer>
  </main>;
}
