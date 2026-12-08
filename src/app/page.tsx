'use client';
import { useMemo, useState } from 'react';
import { Bot, Blocks, Code2, Play, Plus, Save, Trash2, Zap } from 'lucide-react';

type Block = { id: number; kind: 'trigger' | 'reply'; value: string };
const initial: Block[] = [
  { id: 1, kind: 'trigger', value: '!hello' },
  { id: 2, kind: 'reply', value: 'Cześć! 👋' },
];
export default function Home() {
  const [blocks, setBlocks] = useState(initial);
  const [selected, setSelected] = useState<number | null>(1);
  const [tab, setTab] = useState<'blocks'|'code'>('blocks');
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
  const active = blocks.find(b => b.id === selected);
  return <main className="shell">
    <header className="topbar"><div className="brand"><div className="brandmark"><Blocks size={22}/></div><span>Bot<span className="accent">Blocks</span></span></div><div className="topmeta"><span className="status-dot"/> Projekt demonstracyjny <button className="save" onClick={() => alert('Zapisywanie do Supabase skonfigurujemy w kolejnym etapie.')}><Save size={16}/> Zapisz</button></div></header>
    <section className="hero"><div><div className="eyebrow"><Zap size={14}/> DISCORD BOT BUILDER</div><h1>Twój bot. Twoje zasady.<br/><span>Bez pisania kodu.</span></h1><p>Układaj bloczki, łącz logikę i twórz własnego bota Discord.</p></div><div className="hero-icon"><Bot size={58}/><span>TRYB DEMO</span></div></section>
    <section className="workspace">
      <aside className="sidebar"><div className="side-title">BIBLIOTEKA BLOCZKÓW</div><button className="block-add trigger" onClick={() => add('trigger')}><span className="block-symbol">⚡</span><span><b>Zdarzenia</b><small>Kiedy użyto komendy</small></span><Plus size={16}/></button><button className="block-add reply" onClick={() => add('reply')}><span className="block-symbol">↗</span><span><b>Wiadomości</b><small>Wyślij odpowiedź</small></span><Plus size={16}/></button><div className="sidebar-note">Dodaj bloczek, a następnie wybierz go, aby edytować treść.</div></aside>
      <section className="editor"><div className="panel-head"><div><span className="panel-kicker">EDYTOR</span><h2>Moja pierwsza komenda</h2></div><div className="tabs"><button className={tab==='blocks'?'active':''} onClick={()=>setTab('blocks')}><Blocks size={15}/> Bloczki</button><button className={tab==='code'?'active':''} onClick={()=>setTab('code')}><Code2 size={15}/> Kod</button></div></div>
        {tab==='blocks' ? <div className="canvas"><div className="canvas-hint">KLIKNIJ BLOCZEK, ABY EDYTOWAĆ</div><div className="stack">{blocks.map((b,i)=><button key={b.id} onClick={()=>setSelected(b.id)} className={`logic-block ${b.kind} ${selected===b.id?'chosen':''}`}><span className="block-label">{b.kind==='trigger'?'KIEDY UŻYTO KOMENDY':'WYŚLIJ WIADOMOŚĆ'}</span><strong>{b.value}</strong>{i===0&&b.kind==='trigger'?<span className="connector"/>:null}</button>)}</div></div> : <pre className="code">{code}</pre>}
        <div className="panel-foot"><span>{blocks.length} bloczków w projekcie</span><button className="run" onClick={()=>alert('Podgląd kodu jest gotowy. Uruchamianie bota wymaga backendu i bezpiecznej konfiguracji tokenu.')}><Play size={15} fill="currentColor"/> Testuj</button></div>
      </section>
      <aside className="properties"><div className="side-title">WŁAŚCIWOŚCI</div>{active ? <><label>Typ bloczka</label><div className="property-type">{active.kind==='trigger'?'⚡ Zdarzenie':'↗ Wiadomość'}</div><label>Treść</label><input value={active.value} onChange={e=>update(e.target.value)}/><button className="delete" onClick={remove}><Trash2 size={15}/> Usuń bloczek</button></>:<p className="empty">Wybierz bloczek na planszy, aby zmienić jego ustawienia.</p>}<div className="secure"><span>🔒</span><b>Bezpieczne tokeny</b><p>Token bota będzie przechowywany wyłącznie po stronie serwera. Nigdy nie umieszczaj go w kodzie przeglądarki.</p></div></aside>
    </section>
    <footer>BOTBLOCKS <span>•</span> WERSJA STARTOWA <span className="foot-right">* Edytor demonstracyjny — bot nie jest jeszcze uruchomiony.</span></footer>
  </main>;
}
