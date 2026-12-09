'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Bot, Blocks, Code2, Play, Plus, Save, Trash2, Zap, LogOut, FolderOpen, Settings } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

type BlockKind = string;
type Block = { id: number; kind: BlockKind; value: string };
const baseBlockOptions: { kind: BlockKind; title: string; hint: string; initial: string; category?: string; baseKind?: string }[] = [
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
const extraBlockOptions: { kind: BlockKind; title: string; hint: string; initial: string; category: string; baseKind: string }[] = [{"kind":"extra_001","category":"Wiadomości","title":"Powitanie","hint":"Wiadomość powitalna","initial":"Cześć {user}! Miło Cię widzieć!","baseKind":"reply"},{"kind":"extra_002","category":"Wiadomości","title":"Pożegnanie tekstowe","hint":"Wiadomość pożegnalna","initial":"Do zobaczenia!","baseKind":"reply"},{"kind":"extra_003","category":"Wiadomości","title":"Prywatne powitanie","hint":"Wyślij powitanie na DM","initial":"Witaj na serwerze {server}!","baseKind":"dm"},{"kind":"extra_004","category":"Wiadomości","title":"Losowy tekst","hint":"Jedna z kilku odpowiedzi","initial":"Hej!\nCześć!\nSiema!","baseKind":"random_reply"},{"kind":"extra_005","category":"Wiadomości","title":"Ogłoszenie","hint":"Wyślij ogłoszenie","initial":"📢 Ważna informacja: ","baseKind":"reply"},{"kind":"extra_006","category":"Wiadomości","title":"Regulamin","hint":"Wyślij przypomnienie regulaminu","initial":"Pamiętaj o przeczytaniu regulaminu.","baseKind":"reply"},{"kind":"extra_007","category":"Wiadomości","title":"Link do pomocy","hint":"Wyślij link lub instrukcję","initial":"Pomoc: https://","baseKind":"reply"},{"kind":"extra_008","category":"Wiadomości","title":"Podziękowanie","hint":"Podziękuj użytkownikowi","initial":"Dziękujemy {user}!","baseKind":"reply"},{"kind":"extra_009","category":"Wiadomości","title":"Odpowiedź na pytanie","hint":"Wyślij gotową odpowiedź","initial":"Odpowiedź: ","baseKind":"reply"},{"kind":"extra_010","category":"Wiadomości","title":"Prywatne przypomnienie","hint":"Wyślij przypomnienie na DM","initial":"Przypominamy: ","baseKind":"dm"},{"kind":"extra_011","category":"Logika","title":"Zawiera słowo","hint":"Kontynuuj, gdy tekst zawiera słowo","initial":"contains:hej","baseKind":"condition"},{"kind":"extra_012","category":"Logika","title":"Zaczyna się od","hint":"Kontynuuj, gdy tekst zaczyna się od","initial":"starts:!","baseKind":"condition"},{"kind":"extra_013","category":"Logika","title":"Dokładna treść","hint":"Kontynuuj przy dokładnej treści","initial":"equals:!test","baseKind":"condition"},{"kind":"extra_014","category":"Logika","title":"Sprawdź administratora","hint":"Tylko administrator","initial":"is-admin","baseKind":"condition"},{"kind":"extra_015","category":"Logika","title":"Sprawdź rolę VIP","hint":"Sprawdź rolę autora","initial":"has-role:VIP","baseKind":"condition"},{"kind":"extra_016","category":"Logika","title":"Krótka pauza","hint":"Odczekaj 1 sekundę","initial":"1","baseKind":"delay"},{"kind":"extra_017","category":"Logika","title":"Pauza 3 sekundy","hint":"Odczekaj 3 sekundy","initial":"3","baseKind":"delay"},{"kind":"extra_018","category":"Logika","title":"Pauza 5 sekund","hint":"Odczekaj 5 sekund","initial":"5","baseKind":"delay"},{"kind":"extra_019","category":"Logika","title":"Pauza 10 sekund","hint":"Odczekaj 10 sekund","initial":"10","baseKind":"delay"},{"kind":"extra_020","category":"Logika","title":"Pauza 30 sekund","hint":"Odczekaj 30 sekund","initial":"30","baseKind":"delay"},{"kind":"extra_021","category":"Kanały","title":"Kanał ogólny","hint":"Ustaw kanał odpowiedzi","initial":"ogólny","baseKind":"channel"},{"kind":"extra_022","category":"Kanały","title":"Kanał powitań","hint":"Ustaw kanał odpowiedzi","initial":"powitania","baseKind":"channel"},{"kind":"extra_023","category":"Kanały","title":"Kanał administracji","hint":"Ustaw kanał odpowiedzi","initial":"administracja","baseKind":"channel"},{"kind":"extra_024","category":"Kanały","title":"Kanał logów","hint":"Ustaw kanał odpowiedzi","initial":"logi","baseKind":"channel"},{"kind":"extra_025","category":"Kanały","title":"Kanał zgłoszeń","hint":"Ustaw kanał odpowiedzi","initial":"ticket","baseKind":"channel"},{"kind":"extra_026","category":"Kanały","title":"Wiadomość na kanale","hint":"Wyślij wiadomość na wybrany kanał","initial":"Wiadomość na kanale","baseKind":"reply"},{"kind":"extra_027","category":"Kanały","title":"Wyczyść 5 wiadomości","hint":"Usuń ostatnie wiadomości","initial":"5","baseKind":"clear_messages"},{"kind":"extra_028","category":"Kanały","title":"Wyczyść 10 wiadomości","hint":"Usuń ostatnie wiadomości","initial":"10","baseKind":"clear_messages"},{"kind":"extra_029","category":"Kanały","title":"Wyczyść 25 wiadomości","hint":"Usuń ostatnie wiadomości","initial":"25","baseKind":"clear_messages"},{"kind":"extra_030","category":"Kanały","title":"Wyczyść 50 wiadomości","hint":"Usuń ostatnie wiadomości","initial":"50","baseKind":"clear_messages"},{"kind":"extra_031","category":"Role","title":"Nadaj rolę VIP","hint":"Nadaj autorowi rolę","initial":"VIP","baseKind":"add_role"},{"kind":"extra_032","category":"Role","title":"Odbierz rolę VIP","hint":"Odbierz autorowi rolę","initial":"VIP","baseKind":"remove_role"},{"kind":"extra_033","category":"Role","title":"Nadaj rolę Member","hint":"Nadaj autorowi rolę","initial":"Member","baseKind":"add_role"},{"kind":"extra_034","category":"Role","title":"Odbierz rolę Member","hint":"Odbierz autorowi rolę","initial":"Member","baseKind":"remove_role"},{"kind":"extra_035","category":"Role","title":"Nadaj rolę Gracz","hint":"Nadaj autorowi rolę","initial":"Gracz","baseKind":"add_role"},{"kind":"extra_036","category":"Role","title":"Odbierz rolę Gracz","hint":"Odbierz autorowi rolę","initial":"Gracz","baseKind":"remove_role"},{"kind":"extra_037","category":"Role","title":"Nadaj rolę Zweryfikowany","hint":"Nadaj autorowi rolę","initial":"Zweryfikowany","baseKind":"add_role"},{"kind":"extra_038","category":"Role","title":"Odbierz rolę Zweryfikowany","hint":"Odbierz autorowi rolę","initial":"Zweryfikowany","baseKind":"remove_role"},{"kind":"extra_039","category":"Role","title":"Nadaj rolę Support","hint":"Nadaj autorowi rolę","initial":"Support","baseKind":"add_role"},{"kind":"extra_040","category":"Role","title":"Odbierz rolę Support","hint":"Odbierz autorowi rolę","initial":"Support","baseKind":"remove_role"},{"kind":"extra_041","category":"Moderacja","title":"Timeout 5 minut","hint":"Wycisz oznaczoną osobę","initial":"5","baseKind":"timeout_member"},{"kind":"extra_042","category":"Moderacja","title":"Timeout 10 minut","hint":"Wycisz oznaczoną osobę","initial":"10","baseKind":"timeout_member"},{"kind":"extra_043","category":"Moderacja","title":"Timeout 30 minut","hint":"Wycisz oznaczoną osobę","initial":"30","baseKind":"timeout_member"},{"kind":"extra_044","category":"Moderacja","title":"Timeout 1 godzina","hint":"Wycisz oznaczoną osobę","initial":"60","baseKind":"timeout_member"},{"kind":"extra_045","category":"Moderacja","title":"Wyrzuć użytkownika","hint":"Wyrzuć oznaczoną osobę","initial":"Naruszenie regulaminu","baseKind":"kick_member"},{"kind":"extra_046","category":"Moderacja","title":"Zbanuj użytkownika","hint":"Zbanuj oznaczoną osobę","initial":"Naruszenie regulaminu","baseKind":"ban_member"},{"kind":"extra_047","category":"Moderacja","title":"Usuń 10 wiadomości","hint":"Wyczyść kanał","initial":"10","baseKind":"clear_messages"},{"kind":"extra_048","category":"Moderacja","title":"Usuń 20 wiadomości","hint":"Wyczyść kanał","initial":"20","baseKind":"clear_messages"},{"kind":"extra_049","category":"Moderacja","title":"Usuń komendę","hint":"Usuń wiadomość wywołującą","initial":"Usuń","baseKind":"delete_message"},{"kind":"extra_050","category":"Moderacja","title":"Ustaw pseudonim","hint":"Zmień nick oznaczonej osoby","initial":"Nowy nick","baseKind":"set_nickname"},{"kind":"extra_051","category":"Reakcje","title":"Kciuk w górę","hint":"Dodaj reakcję 👍","initial":"👍","baseKind":"reaction"},{"kind":"extra_052","category":"Reakcje","title":"Serce","hint":"Dodaj reakcję ❤️","initial":"❤️","baseKind":"reaction"},{"kind":"extra_053","category":"Reakcje","title":"Uśmiech","hint":"Dodaj reakcję 😄","initial":"😄","baseKind":"reaction"},{"kind":"extra_054","category":"Reakcje","title":"Ognień","hint":"Dodaj reakcję 🔥","initial":"🔥","baseKind":"reaction"},{"kind":"extra_055","category":"Reakcje","title":"Gwiazda","hint":"Dodaj reakcję ⭐","initial":"⭐","baseKind":"reaction"},{"kind":"extra_056","category":"Reakcje","title":"Potwierdzenie","hint":"Dodaj reakcję ✅","initial":"✅","baseKind":"reaction"},{"kind":"extra_057","category":"Reakcje","title":"Odrzucenie","hint":"Dodaj reakcję ❌","initial":"❌","baseKind":"reaction"},{"kind":"extra_058","category":"Reakcje","title":"Śmiech","hint":"Dodaj reakcję 😂","initial":"😂","baseKind":"reaction"},{"kind":"extra_059","category":"Reakcje","title":"Przypnij komendę","hint":"Przypnij wiadomość z komendą","initial":"Przypnij","baseKind":"pin_message"},{"kind":"extra_060","category":"Reakcje","title":"Odepnij komendę","hint":"Odepnij wiadomość z komendą","initial":"Odepnij","baseKind":"unpin_message"},{"kind":"extra_061","category":"Użytkownicy","title":"DM powitalny","hint":"Wyślij DM do autora","initial":"Witaj {username}!","baseKind":"dm"},{"kind":"extra_062","category":"Użytkownicy","title":"DM z podziękowaniem","hint":"Wyślij DM do autora","initial":"Dziękujemy za aktywność!","baseKind":"dm"},{"kind":"extra_063","category":"Użytkownicy","title":"DM z zasadami","hint":"Wyślij zasady na DM","initial":"Zapoznaj się z regulaminem.","baseKind":"dm"},{"kind":"extra_064","category":"Użytkownicy","title":"DM z pomocą","hint":"Wyślij pomoc na DM","initial":"W czym możemy pomóc?","baseKind":"dm"},{"kind":"extra_065","category":"Użytkownicy","title":"Zmień pseudonim","hint":"Zmień nick oznaczonej osoby","initial":"Nowy pseudonim","baseKind":"set_nickname"},{"kind":"extra_066","category":"Użytkownicy","title":"Przyznaj rangę","hint":"Nadaj rolę autorowi","initial":"Member","baseKind":"add_role"},{"kind":"extra_067","category":"Użytkownicy","title":"Odbierz rangę","hint":"Odbierz rolę autorowi","initial":"Member","baseKind":"remove_role"},{"kind":"extra_068","category":"Użytkownicy","title":"Oznacz autora","hint":"Odpowiedz z oznaczeniem","initial":"Cześć {user}!","baseKind":"reply"},{"kind":"extra_069","category":"Użytkownicy","title":"Pokaż nazwę autora","hint":"Wyświetl nazwę autora","initial":"Użytkownik: {username}","baseKind":"reply"},{"kind":"extra_070","category":"Użytkownicy","title":"Pokaż ID autora","hint":"Wyświetl ID autora","initial":"ID: {user_id}","baseKind":"reply"},{"kind":"extra_071","category":"Serwer","title":"Nazwa serwera","hint":"Wyświetl nazwę serwera","initial":"Serwer: {server}","baseKind":"reply"},{"kind":"extra_072","category":"Serwer","title":"ID serwera","hint":"Wyświetl ID serwera","initial":"ID serwera: {server_id}","baseKind":"reply"},{"kind":"extra_073","category":"Serwer","title":"Liczba członków","hint":"Wyświetl liczbę członków","initial":"Członkowie: {member_count}","baseKind":"reply"},{"kind":"extra_074","category":"Serwer","title":"Nazwa kanału","hint":"Wyświetl nazwę kanału","initial":"Kanał: {channel}","baseKind":"reply"},{"kind":"extra_075","category":"Serwer","title":"Wiadomość informacyjna","hint":"Wyślij informację serwerową","initial":"Witamy na {server}!","baseKind":"reply"},{"kind":"extra_076","category":"Serwer","title":"Wiadomość społeczności","hint":"Wyślij wiadomość społeczności","initial":"Miło, że jesteście!","baseKind":"reply"},{"kind":"extra_077","category":"Serwer","title":"Losowy komunikat serwera","hint":"Wylosuj komunikat","initial":"Miłego dnia!\nPowodzenia!\nDobrej zabawy!","baseKind":"random_reply"},{"kind":"extra_078","category":"Serwer","title":"Reakcja społeczności","hint":"Dodaj reakcję","initial":"🌍","baseKind":"reaction"},{"kind":"extra_079","category":"Serwer","title":"Kanał społeczności","hint":"Ustaw kanał docelowy","initial":"ogólny","baseKind":"channel"},{"kind":"extra_080","category":"Serwer","title":"Statystyka serwera","hint":"Wyświetl liczbę członków","initial":"Na serwerze jest {member_count} osób.","baseKind":"reply"},{"kind":"extra_081","category":"Losowe","title":"Losowe powitanie","hint":"Wybierz losowe powitanie","initial":"Hej!\nWitaj!\nSiema!","baseKind":"random_reply"},{"kind":"extra_082","category":"Losowe","title":"Losowa pochwała","hint":"Wybierz losową pochwałę","initial":"Świetna robota!\nBrawo!\nTak trzymaj!","baseKind":"random_reply"},{"kind":"extra_083","category":"Losowe","title":"Losowy żart","hint":"Wybierz losową odpowiedź","initial":"Dlaczego bot? Bo lubi bajty!\n404: żartu nie znaleziono.","baseKind":"random_reply"},{"kind":"extra_084","category":"Losowe","title":"Losowa zachęta","hint":"Wybierz losową zachętę","initial":"Dasz radę!\nPowodzenia!\nNie poddawaj się!","baseKind":"random_reply"},{"kind":"extra_085","category":"Losowe","title":"Losowa odpowiedź TAK/NIE","hint":"Wybierz tak lub nie","initial":"Tak\nNie\nMoże","baseKind":"random_reply"},{"kind":"extra_086","category":"Losowe","title":"Losowa reakcja tekstowa","hint":"Wybierz reakcję tekstową","initial":"Super!\nOkej!\nEkstra!","baseKind":"random_reply"},{"kind":"extra_087","category":"Losowe","title":"Losowy komunikat","hint":"Wylosuj komunikat","initial":"Wiadomość A\nWiadomość B\nWiadomość C","baseKind":"random_reply"},{"kind":"extra_088","category":"Losowe","title":"Losowa emotka","hint":"Dodaj emoji (ustaw wybrane)","initial":"🎲","baseKind":"reaction"},{"kind":"extra_089","category":"Losowe","title":"Losowe powitanie VIP","hint":"Wybierz powitanie","initial":"Witaj VIP!\nMiło Cię widzieć, VIP!","baseKind":"random_reply"},{"kind":"extra_090","category":"Losowe","title":"Losowa odpowiedź pomoc","hint":"Wybierz odpowiedź pomocy","initial":"Już pomagam!\nSprawdź !pomoc.","baseKind":"random_reply"},{"kind":"extra_091","category":"Narzędzia","title":"Odczekaj 2 sekundy","hint":"Wstrzymaj wykonywanie","initial":"2","baseKind":"delay"},{"kind":"extra_092","category":"Narzędzia","title":"Odczekaj 4 sekundy","hint":"Wstrzymaj wykonywanie","initial":"4","baseKind":"delay"},{"kind":"extra_093","category":"Narzędzia","title":"Odczekaj 8 sekund","hint":"Wstrzymaj wykonywanie","initial":"8","baseKind":"delay"},{"kind":"extra_094","category":"Narzędzia","title":"Odczekaj 15 sekund","hint":"Wstrzymaj wykonywanie","initial":"15","baseKind":"delay"},{"kind":"extra_095","category":"Narzędzia","title":"Odczekaj 20 sekund","hint":"Wstrzymaj wykonywanie","initial":"20","baseKind":"delay"},{"kind":"extra_096","category":"Narzędzia","title":"Tylko komenda !pomoc","hint":"Sprawdź dokładną treść","initial":"equals:!pomoc","baseKind":"condition"},{"kind":"extra_097","category":"Narzędzia","title":"Wiadomość zawiera !","hint":"Sprawdź tekst","initial":"contains:!","baseKind":"condition"},{"kind":"extra_098","category":"Narzędzia","title":"Komenda zaczyna się od !","hint":"Sprawdź prefiks","initial":"starts:!","baseKind":"condition"},{"kind":"extra_099","category":"Narzędzia","title":"Autor ma rolę Member","hint":"Sprawdź rolę","initial":"has-role:Member","baseKind":"condition"},{"kind":"extra_100","category":"Narzędzia","title":"Tylko administrator","hint":"Sprawdź uprawnienie","initial":"is-admin","baseKind":"condition"}];
const blockOptions = [...baseBlockOptions.map((item) => ({ ...item, category: 'Podstawowe' })), ...extraBlockOptions];
const blockCategories = ['Podstawowe', 'Wiadomości', 'Logika', 'Kanały', 'Role', 'Moderacja', 'Reakcje', 'Użytkownicy', 'Serwer', 'Losowe', 'Narzędzia'];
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
  const [activeCategory, setActiveCategory] = useState('Podstawowe');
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
    const timer = window.setInterval(() => void refresh(), 2000);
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
        const actionKind = blockOptions.find((item) => item.kind === action.kind)?.baseKind ?? action.kind;
        if (action.kind === 'reply') lines.push('    await channel.send(' + value + ');');
        else if (actionKind === 'condition') lines.push('    // Warunek: ' + action.value + ' (fałsz zatrzymuje akcje tej komendy)');
        else if (actionKind === 'channel') lines.push('    // Kanał docelowy: ' + action.value);
        else if (actionKind === 'delay') lines.push('    await wait(' + Math.min(60, Math.max(0, Number(action.value) || 0)) + ' * 1000);');
        else if (actionKind === 'reaction') lines.push('    await message.react(' + value + ');');
        else if (actionKind === 'add_role') lines.push('    await member.roles.add(' + value + ');');
        else if (actionKind === 'remove_role') lines.push('    await member.roles.remove(' + value + ');');
        else if (actionKind === 'delete_message') lines.push('    await message.delete();');
        else if (actionKind === 'dm') lines.push('    await message.author.send(' + value + ');');
        else if (actionKind === 'random_reply') lines.push('    // Losowa odpowiedź z listy: ' + action.value.replaceAll('\n', ' / '));
        else if (['timeout_member','kick_member','ban_member','clear_messages','pin_message','unpin_message','set_nickname'].includes(actionKind)) lines.push('    // Akcja moderacji: ' + blockTitle(action.kind) + ' — tylko administrator; bot musi mieć odpowiednie uprawnienia.');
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
      <aside className="sidebar"><div className="side-title">BIBLIOTEKA BLOCZKÓW</div><div className="category-tabs">{blockCategories.map((category) => <button key={category} className={'category-tab ' + (activeCategory === category ? 'active' : '')} onClick={() => setActiveCategory(category)}}>{category}</button>)}</div>{blockOptions.filter((option) => option.category === activeCategory).map((option) => <button key={option.kind} className={'block-add ' + option.kind} onClick={() => add(option.kind)}><span className="block-symbol">{option.kind === 'trigger' ? '⚡' : option.kind === 'reply' ? '↗' : option.kind === 'condition' ? '◇' : option.kind === 'reaction' ? '😊' : option.kind === 'delay' ? '◷' : option.kind.includes('role') ? '♟' : option.kind === 'channel' ? '#' : option.kind === 'delete_message' ? '⌫' : option.kind === 'dm' ? '✉' : option.kind === 'clear_messages' ? '🧹' : option.kind === 'timeout_member' ? '🔇' : option.kind === 'kick_member' ? '👢' : option.kind === 'ban_member' ? '⛔' : option.kind === 'pin_message' || option.kind === 'unpin_message' ? '📌' : option.kind === 'set_nickname' ? '🏷️' : '🎲'}</span><span><b>{option.title}</b><small>{option.hint}</small></span><Plus size={16}/></button>)}<div className="sidebar-note"><b>Jak zacząć?</b><br/>1. Dodaj „Zdarzenie” — komendę, np. !pomoc.<br/>2. Pod nim dodaj akcje, np. „Wiadomość”.<br/>3. Kliknij bloczek, aby zmienić jego treść. Przeciągaj bloczki, aby zmienić kolejność.<br/><br/><b>Ważne:</b> przed akcjami moderacji dodaj warunek <code>is-admin</code>. Akcje moderacji i tak sprawdzają uprawnienia administratora.</div></aside>
      <section className="editor"><div className="panel-head"><div><span className="panel-kicker">EDYTOR</span><h2>{projectName || 'Nowy projekt'}</h2></div><div className="tabs"><button className={tab==='blocks'?'active':''} onClick={()=>setTab('blocks')}><Blocks size={15}/> Bloczki</button><button className={tab==='code'?'active':''} onClick={()=>setTab('code')}><Code2 size={15}/> Kod</button><button className={tab==='settings'?'active':''} onClick={()=>setTab('settings')}><Settings size={15}/> Ustawienia</button></div></div>
        {tab==='settings' ? <div className="bot-settings"><div className="settings-intro"><div className="settings-avatar">{botAvatarUrl ? <img src={botAvatarUrl} alt="Podgląd zdjęcia bota" onError={e=>{e.currentTarget.style.display='none';}}/> : <Bot size={34}/>}</div><div><h3>Profil tego bota</h3><p>Nazwa, zdjęcie i aktywność będą synchronizowane z Discordem, gdy bot jest uruchomiony. Opis zostaje w BotBlocks.</p></div></div><div className="settings-grid"><label>Nazwa bota na Discordzie<input minLength={2} maxLength={32} pattern="[a-z0-9_.]{2,32}" title="2–32 znaki: małe litery, cyfry, kropka lub podkreślenie" placeholder="botblocks_bot" value={botDisplayName} onChange={e=>setBotDisplayName(e.target.value)}/></label><label>Aktywność bota<input maxLength={100} value={botActivity} onChange={e=>setBotActivity(e.target.value)} placeholder="np. Minecraft, Valorant, GTA V"/></label><label>Typ aktywności<select value={botActivityType} onChange={e=>setBotActivityType(e.target.value)}><option value="Playing">Gra w</option><option value="Watching">Ogląda</option><option value="Listening">Słucha</option><option value="Competing">Rywalizuje w</option></select></label><label className="settings-wide">Opis bota<textarea maxLength={500} rows={4} value={botDescription} onChange={e=>setBotDescription(e.target.value)} placeholder="Napisz, do czego służy bot i co potrafi…"/></label><label className="settings-wide">Zdjęcie profilowe — URL<input type="url" maxLength={500} value={botAvatarUrl} onChange={e=>setBotAvatarUrl(e.target.value)} placeholder="https://…"/></label><label className="settings-wide">Status niestandardowy (motto)<input maxLength={120} value={botStatusText} onChange={e=>setBotStatusText(e.target.value)} placeholder="np. Pomagam na serwerze 24/7"/></label></div><p className="settings-footnote">Zmiany zapisz przyciskiem „Zapisz” u góry. Nazwa (maks. 32 znaki), zdjęcie i aktywność synchronizują się z Discordem w ciągu około 15 sekund, jeśli bot jest online. Discord może ograniczać częste zmiany nazwy lub awatara. Opis jest widoczny w BotBlocks — Discord nie udostępnia edycji opisu bota przez standardowe API.</p></div> : tab==='blocks' ? <div className="canvas">{showGuide && <div className="beginner-guide"><button className="guide-close" onClick={()=>setShowGuide(false)}>Ukryj poradnik ×</button><b>Twoja pierwsza komenda — przykład</b><p>Ułóż bloczki w tej kolejności:</p><div className="guide-steps"><span>⚡ Zdarzenie: <code>!pomoc</code></span><span>↗ Wiadomość: <code>Cześć { '{user}' }! Oto pomoc.</code></span><span>😊 Reakcja: <code>👍</code></span></div><small>Gdy ktoś napisze !pomoc, bot odpowie i doda reakcję. Kliknij bloczek, aby edytować wartość.</small></div>}<div className="canvas-hint">KLIKNIJ BLOCZEK, ABY EDYTOWAĆ</div><div className="stack">{blocks.map((b,i)=><button key={b.id} draggable onDragStart={e=>{setDraggedId(b.id);e.dataTransfer.effectAllowed='move';}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(draggedId!==null)reorderBlocks(draggedId,b.id);setDraggedId(null);}} onDragEnd={()=>setDraggedId(null)} onClick={()=>setSelected(b.id)} className={`logic-block ${b.kind} ${selected===b.id?'chosen':''} ${draggedId===b.id?'dragging':''}`}><span className="block-label">{blockTitle(b.kind).toLocaleUpperCase('pl-PL')}</span><strong>{b.value}</strong>{i===0&&b.kind==='trigger'?<span className="connector"/>:null}</button>)}</div></div> : <pre className="code">{code}</pre>}
        <div className="panel-foot"><span>{blocks.length} bloczków w projekcie</span><button className="run" onClick={()=>setNotice('Podgląd kodu. Aby uruchomić bota, dodaj token i skonfiguruj BotBlocks Runner.') }><Play size={15} fill="currentColor"/> Podgląd</button></div>
      </section>
      <aside className="properties"><div className="side-title">WŁAŚCIWOŚCI</div>{active ? <><label>Typ bloczka</label><div className="property-type">{blockTitle(active.kind)}</div><label>Ustawienie bloczka</label>{active.kind === 'random_reply' ? <textarea className="block-textarea" rows={5} value={active.value} onChange={e=>update(e.target.value)}/> : <input value={active.value} onChange={e=>update(e.target.value)}/>}{active.kind === 'condition' ? <small className="block-help"><b>Warunek — wybierz jeden zapis:</b><br/><code>contains:tekst</code> — wiadomość zawiera tekst<br/><code>starts:!komenda</code> — zaczyna się od tekstu<br/><code>equals:!test</code> — jest dokładnie taka sama<br/><code>has-role:VIP</code> — autor ma rolę VIP<br/><code>is-admin</code> — autor jest administratorem<br/>Jeśli warunek nie pasuje, bot kończy wykonywanie tej komendy.</small> : active.kind === 'channel' ? <small className="block-help">Wpisz nazwę kanału (np. ogólny) lub jego ID. Bot musi mieć tam prawo wysyłania wiadomości.</small> : active.kind === 'delay' ? <small className="block-help">Liczba sekund od 0 do 60.</small> : active.kind === 'add_role' || active.kind === 'remove_role' ? <small className="block-help">Wpisz dokładną nazwę roli lub jej ID. Bot musi mieć Zarządzanie rolami, a jego rola musi być wyżej.</small> : active.kind === 'reaction' ? <small className="block-help">Wpisz emoji, np. 👍. Bot potrzebuje prawa Dodawanie reakcji.</small> : active.kind === 'random_reply' ? <small className="block-help">Wpisz kilka odpowiedzi, każdą w osobnej linii. Bot wybierze jedną losowo. Możesz używać zmiennych {'{user}'}, {'{username}'}, {'{server}'}, {'{channel}'}, {'{user_id}'}, {'{server_id}'}, {'{member_count}'}.</small> : active.kind === 'dm' ? <small className="block-help">Wiadomość prywatna do osoby, która użyła komendy. Użytkownik musi przyjmować DM. Możesz używać zmiennych: {'{user}'}, {'{username}'}, {'{server}'}, {'{channel}'}, {'{user_id}'}, {'{server_id}'}, {'{member_count}'}.</small> : active.kind === 'delete_message' ? <small className="block-help">Usuwa wiadomość, którą użytkownik wysłał jako komendę. Bot potrzebuje prawa „Zarządzanie wiadomościami”.</small> : active.kind === 'timeout_member' ? <small className="block-help">Nakłada timeout na osobę oznaczoną w komendzie. Wpisz czas w minutach (1–40320), np. !timeout @osoba. Uruchomić może administrator; bot potrzebuje „Moderuj członków”.</small> : active.kind === 'kick_member' ? <small className="block-help">Wyrzuca z serwera osobę oznaczoną w komendzie, np. !kick @osoba. Uruchomić może administrator; bot potrzebuje „Wyrzucaj członków”.</small> : active.kind === 'ban_member' ? <small className="block-help">Banuje osobę oznaczoną w komendzie, np. !ban @osoba. Uruchomić może administrator; bot potrzebuje „Banuj członków”.</small> : active.kind === 'clear_messages' ? <small className="block-help">Wpisz liczbę wiadomości do usunięcia (1–100). Bot potrzebuje „Zarządzanie wiadomościami”. Discord nie pozwala masowo usuwać wiadomości starszych niż 14 dni.</small> : active.kind === 'pin_message' || active.kind === 'unpin_message' ? <small className="block-help">Przypina lub odpina wiadomość, którą użytkownik wpisał jako komendę. Bot potrzebuje „Zarządzanie wiadomościami”.</small> : active.kind === 'set_nickname' ? <small className="block-help">Zmienia pseudonim osoby oznaczonej w komendzie, np. !nick @osoba. Bot potrzebuje „Zarządzanie pseudonimami”.</small> : active.kind === 'reply' ? <small className="block-help">Zmienne, które bot automatycznie podmieni: <code>{'{user}'}</code> — oznaczenie osoby, <code>{'{username}'}</code> — jej nazwa, <code>{'{server}'}</code> — nazwa serwera, <code>{'{channel}'}</code> — nazwa kanału, <code>{'{user_id}'}</code> — ID osoby, <code>{'{server_id}'}</code> — ID serwera, <code>{'{member_count}'}</code> — liczba członków.</small> : null}<button className="delete" onClick={remove}><Trash2 size={15}/> Usuń bloczek</button></>:<p className="empty">Wybierz bloczek na planszy, aby zmienić jego ustawienia.</p>}<div className="secure bot-control"><span>🔒</span><b>Bot Discord</b>{!userEmail ? <p>Zaloguj się, aby dodać token bota.</p> : !projectId ? <p>Najpierw zapisz projekt, aby przypisać do niego token Discord.</p> : <><p>{botCredential?.bot_username ? <>Połączony bot: <strong>{botCredential.bot_username}</strong></> : 'Dodaj token bota. Token jest szyfrowany na serwerze i nie jest wyświetlany ponownie.'}</p><input className="token-input" type="password" autoComplete="new-password" spellCheck={false} placeholder="Wklej token bota Discord" value={tokenDraft} onChange={e=>setTokenDraft(e.target.value)}/><button className="token-save" onClick={saveBotToken} disabled={botBusy || !tokenDraft.trim()}>{botBusy ? 'Przetwarzanie…' : 'Sprawdź i zapisz token'}</button>{botCredential && <><div className="runtime-line"><span className={`runtime-dot ${botCredential.runtime_status}`}/><span>Status: <strong>{({stopped:'Zatrzymany',starting:'Uruchamianie',online:'Online',error:'Błąd'})[botCredential.runtime_status]}</strong></span></div>{botCredential.runtime_message && <small className="runtime-message">{botCredential.runtime_message}</small>}<div className="bot-actions"><button onClick={toggleBot} disabled={botBusy}>{botCredential.enabled ? 'Zatrzymaj bota' : 'Uruchom bota'}</button><button onClick={restartBot} disabled={botBusy || !botCredential.enabled || botCredential.runtime_status !== 'online'}>Restartuj bota</button><button className="token-remove" onClick={removeBotToken} disabled={botBusy}>Usuń token</button></div></>}{botNotice && <small className="runtime-message" role="status">{botNotice}</small>}</>}</div></aside>
    </section>
    <footer>BOTBLOCKS <span>•</span> WERSJA ROZWOJOWA <span className="foot-right">Zapis projektów wymaga konta. Bot 24/7 wymaga uruchomionego Runnera.</span></footer>
  </main>;
}
