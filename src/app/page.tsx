'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Bot, Blocks, Code2, Play, Plus, Save, Trash2, Zap, LogOut, FolderOpen } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

type Block = { id: number; kind: 'trigger' | 'reply'; value: string };
type Project = { id: string; name: string; blocks: Block[]; updated_at: string };
const initial: Block[] = [
  { id: 1, kind: 'trigger', value: '!hello' },
  { id: 2, kind: 'reply', value: 'Cześć! 👋' },
];

export default function Home() {
  const [blocks, setBlocks] = useState<Block[]>(initial);
  const [selected, setSelected] = useState<number | null>(1);
  const [tab, setTab] = useState<'blocks'|'code'>('blocks');
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [projectName, setProjectName] = useState('Moja pierwsza komenda');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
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
      if (alive) setProjects(body.projects ?? []);
    }).catch(error => { if (alive) setNotice(error.message); });
    return () => { alive = false; };
  }, [userEmail]);

  const code = useMemo(() => {
    const trigger = blocks.find(b => b.kind === 'trigger')?.value || '!hello';
    const reply = blocks.find(b => b.kind === 'reply')?.value || 'Cześć!';
    const safeTrigger = trigger.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const safeReply = reply.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    return `// Szkic dla discord.js v14
client.on('messageCreate', async (message) => {
  if (message.author.bot) return;
  if (message.content === '${safeTrigger}') {
    await message.reply('${safeReply}');
  }
});`;
  }, [blocks]);

  function add(kind: Block['kind']) {
    const id = Math.max(0, ...blocks.map(b => b.id)) + 1;
    setBlocks([...blocks, { id, kind, value: kind === 'trigger' ? '!nowa-komenda' : 'Nowa wiadomość' }]);
    setSelected(id);
  }
  function update(value: string) { setBlocks(blocks.map(b => b.id === selected ? { ...b, value } : b)); }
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
  async function signOut() { await supabase.auth.signOut(); setNotice('Wylogowano.'); }

  const active = blocks.find(b => b.id === selected);
  return <main className="shell">
    <header className="topbar"><div className="brand"><div className="brandmark"><Blocks size={22}/></div><span>Bot<span className="accent">Blocks</span></span></div><div className="topmeta"><span className="status-dot"/>{userEmail ? <><span>{userEmail}</span><button className="account-action" onClick={signOut}><LogOut size={14}/> Wyloguj</button></> : <Link className="account-action" href="/auth">Zaloguj / Załóż konto</Link>}<button className="save" onClick={saveProject} disabled={busy}><Save size={16}/> {busy ? 'Zapisuję…' : 'Zapisz'}</button></div></header>
    <section className="hero"><div><div className="eyebrow"><Zap size={14}/> DISCORD BOT BUILDER</div><h1>Twój bot. Twoje zasady.<br/><span>Bez pisania kodu.</span></h1><p>Układaj bloczki, łącz logikę i twórz własnego bota Discord.</p></div><div className="hero-icon"><Bot size={58}/><span>EDYTOR BLOCZKOWY</span></div></section>
    <section className="project-bar"><label htmlFor="project-name">NAZWA PROJEKTU</label><input id="project-name" value={projectName} maxLength={80} onChange={e=>setProjectName(e.target.value)}/>{userEmail && <><label htmlFor="saved-projects"><FolderOpen size={13}/> ZAPISANE</label><select id="saved-projects" value={projectId ?? ''} onChange={e=>{const p=projects.find(item=>item.id===e.target.value);if(p)openProject(p);else{setProjectId(null);setProjectName('Nowy projekt');setBlocks(initial);setSelected(1);}}}><option value="">Nowy projekt</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></>}{notice && <span className="notice" role="status">{notice}</span>}</section>
    <section className="workspace">
      <aside className="sidebar"><div className="side-title">BIBLIOTEKA BLOCZKÓW</div><button className="block-add trigger" onClick={() => add('trigger')}><span className="block-symbol">⚡</span><span><b>Zdarzenia</b><small>Kiedy użyto komendy</small></span><Plus size={16}/></button><button className="block-add reply" onClick={() => add('reply')}><span className="block-symbol">↗</span><span><b>Wiadomości</b><small>Wyślij odpowiedź</small></span><Plus size={16}/></button><div className="sidebar-note">Dodaj bloczek, a następnie wybierz go, aby edytować treść.</div></aside>
      <section className="editor"><div className="panel-head"><div><span className="panel-kicker">EDYTOR</span><h2>{projectName || 'Nowy projekt'}</h2></div><div className="tabs"><button className={tab==='blocks'?'active':''} onClick={()=>setTab('blocks')}><Blocks size={15}/> Bloczki</button><button className={tab==='code'?'active':''} onClick={()=>setTab('code')}><Code2 size={15}/> Kod</button></div></div>
        {tab==='blocks' ? <div className="canvas"><div className="canvas-hint">KLIKNIJ BLOCZEK, ABY EDYTOWAĆ</div><div className="stack">{blocks.map((b,i)=><button key={b.id} onClick={()=>setSelected(b.id)} className={`logic-block ${b.kind} ${selected===b.id?'chosen':''}`}><span className="block-label">{b.kind==='trigger'?'KIEDY UŻYTO KOMENDY':'WYŚLIJ WIADOMOŚĆ'}</span><strong>{b.value}</strong>{i===0&&b.kind==='trigger'?<span className="connector"/>:null}</button>)}</div></div> : <pre className="code">{code}</pre>}
        <div className="panel-foot"><span>{blocks.length} bloczków w projekcie</span><button className="run" onClick={()=>setNotice('To jest podgląd kodu. Uruchomienie bota wymaga osobnego procesu wykonawczego i tokenu Discord.') }><Play size={15} fill="currentColor"/> Podgląd</button></div>
      </section>
      <aside className="properties"><div className="side-title">WŁAŚCIWOŚCI</div>{active ? <><label>Typ bloczka</label><div className="property-type">{active.kind==='trigger'?'⚡ Zdarzenie':'↗ Wiadomość'}</div><label>Treść</label><input value={active.value} onChange={e=>update(e.target.value)}/><button className="delete" onClick={remove}><Trash2 size={15}/> Usuń bloczek</button></>:<p className="empty">Wybierz bloczek na planszy, aby zmienić jego ustawienia.</p>}<div className="secure"><span>🔒</span><b>Bezpieczne tokeny</b><p>Token bota nie jest jeszcze obsługiwany. Gdy dodamy tę funkcję, sekret pozostanie wyłącznie po stronie serwera.</p></div></aside>
    </section>
    <footer>BOTBLOCKS <span>•</span> WERSJA ROZWOJOWA <span className="foot-right">Zapis projektów wymaga konta. Uruchamianie botów nie jest jeszcze dostępne.</span></footer>
  </main>;
}
