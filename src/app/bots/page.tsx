'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bot, Blocks, Plus, ArrowLeft, ExternalLink } from 'lucide-react';

type Block = { id: number; kind: 'trigger' | 'reply'; value: string };
type Project = { id: string; name: string; blocks: Block[]; updated_at: string; bot_display_name?: string | null; bot_description?: string | null; bot_activity?: string | null; bot_avatar_url?: string | null };

export default function BotsPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  async function loadBots() {
    setLoading(true); setError('');
    try {
      const response = await fetch('/api/projects', { cache: 'no-store' });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Nie udało się pobrać botów.');
      setProjects(body.projects ?? []);
    } catch (e) { setError(e instanceof Error ? e.message : 'Wystąpił błąd.'); }
    finally { setLoading(false); }
  }
  useEffect(() => { void loadBots(); }, []);

  async function addBot() {
    setCreating(true); setError('');
    try {
      const response = await fetch('/api/projects', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Mój bot ' + (projects.length + 1), blocks: [
          { id: 1, kind: 'trigger', value: '!hello' },
          { id: 2, kind: 'reply', value: 'Cześć! 👋' },
        ] }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Nie udało się dodać bota.');
      router.push('/?project=' + encodeURIComponent(body.project.id));
    } catch (e) { setError(e instanceof Error ? e.message : 'Wystąpił błąd.'); setCreating(false); }
  }

  return <main className="shell bots-shell">
    <header className="topbar">
      <Link href="/" className="brand"><div className="brandmark"><Blocks size={22}/></div><span>Bot<span className="accent">Blocks</span></span></Link>
      <Link className="account-action" href="/"><ArrowLeft size={14}/> Wróć do edytora</Link>
    </header>
    <section className="bots-hero">
      <div><div className="eyebrow"><Bot size={14}/> TWOJE DISCORD BOTY</div><h1>Twoje <span>boty.</span></h1><p>Dodawaj boty i otwieraj ich edytory bloczkowe.</p></div>
      <button className="save" onClick={addBot} disabled={creating}><Plus size={16}/>{creating ? 'Tworzę…' : 'Dodaj bota'}</button>
    </section>
    {error && <p className="bots-error" role="alert">{error}</p>}
    {loading ? <p className="bots-empty">Ładowanie botów…</p> : projects.length === 0 ? <section className="bots-empty-card"><Bot size={38}/><h2>Nie masz jeszcze żadnego bota</h2><p>Kliknij „Dodaj bota”, aby utworzyć pierwszego i przejść do jego bloczków.</p><button className="save" onClick={addBot} disabled={creating}><Plus size={16}/> Dodaj pierwszego bota</button></section> :
      <section className="bots-grid">{projects.map(project => <button key={project.id} className="bot-card" onClick={() => router.push('/?project=' + encodeURIComponent(project.id))}>
        <span className="bot-card-icon">{project.bot_avatar_url ? <img src={project.bot_avatar_url} alt=""/> : <Bot size={26}/>}</span><span className="bot-card-copy"><strong>{project.bot_display_name || project.name}</strong><small>{project.bot_activity || `${project.blocks?.length ?? 0} bloczków`}</small>{project.bot_description && <small>{project.bot_description}</small>}</span><ExternalLink size={16}/>
      </button>)}</section>}
    <footer>BOTBLOCKS <span>•</span> TWOJE BOTY <span className="foot-right">Wybierz bota, aby otworzyć jego edytor.</span></footer>
  </main>;
}
