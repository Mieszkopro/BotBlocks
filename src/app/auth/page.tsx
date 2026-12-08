'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';

export default function AuthPage() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setMessage(''); setError('');
    try {
      const supabase = createClient();
      const result = mode === 'login'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/auth/callback` } });
      if (result.error) throw result.error;
      if (mode === 'signup' && !result.data.session) {
        setMessage('Konto utworzone. Sprawdź pocztę i potwierdź adres e-mail, aby się zalogować.');
      } else {
        window.location.href = '/';
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Wystąpił błąd logowania.');
    } finally { setBusy(false); }
  }

  return <main className="auth-shell">
    <div className="auth-card">
      <Link href="/" className="auth-brand">Bot<span>Blocks</span></Link>
      <p className="auth-eyebrow">TWOJE CENTRUM BOTÓW DISCORD</p>
      <h1>{mode === 'login' ? 'Witaj ponownie' : 'Utwórz konto'}</h1>
      <p className="auth-subtitle">Zaloguj się, aby zapisywać i rozwijać swoje projekty.</p>
      <form onSubmit={submit} className="auth-form">
        <label htmlFor="email">Adres e-mail</label>
        <input id="email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} />
        <label htmlFor="password">Hasło</label>
        <input id="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={8} required value={password} onChange={e => setPassword(e.target.value)} />
        {error && <p className="auth-error">{error}</p>}
        {message && <p className="auth-message">{message}</p>}
        <button className="auth-submit" disabled={busy}>{busy ? 'Chwila…' : mode === 'login' ? 'Zaloguj się' : 'Utwórz konto'}</button>
      </form>
      <p className="auth-switch">{mode === 'login' ? 'Nie masz konta?' : 'Masz już konto?'} <button onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(''); setMessage(''); }}>{mode === 'login' ? 'Zarejestruj się' : 'Zaloguj się'}</button></p>
      <Link href="/" className="auth-back">← Wróć do edytora</Link>
    </div>
  </main>;
}
