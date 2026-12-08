# BotBlocks

Aplikacja do tworzenia botów Discord z bloczków (Next.js 15 + React 19 + Supabase).

## Funkcje dostępne
- Rejestracja i logowanie e-mail/hasło przez Supabase Auth.
- Sesja Supabase odświeżana w middleware.
- Zapisywanie, odczyt i aktualizacja projektów w bazie Supabase.
- Izolacja danych użytkowników przez PostgreSQL Row Level Security (RLS).
- Edytor bloczkowy z przeciąganiem bloczków, wieloma parami komenda/odpowiedź i podglądem kodu discord.js.

## Konfiguracja
W Vercel ustaw:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `BOT_TOKEN_ENCRYPTION_KEY` (server-only, ten sam klucz w runnerze; 32 bajty base64)

Obie zmienne są publicznymi danymi klienta Supabase; bezpieczeństwo dostępu do danych zapewnia RLS. Nie dodawaj kluczy `service_role` ani `sb_secret_*` do zmiennych `NEXT_PUBLIC_*`.

## Rozwój lokalny
1. Skopiuj `.env.example` do `.env.local`.
2. Wpisz URL projektu i publishable key z Supabase.
3. Uruchom `npm install` oraz `npm run dev`.

## Bezpieczeństwo
- Każdy projekt należy do `auth.users.id`.
- Polityki RLS ograniczają SELECT/INSERT/UPDATE/DELETE do właściciela.
- API weryfikuje użytkownika po stronie serwera.
- Token Discord jest weryfikowany przez API Discord i szyfrowany AES-256-GCM po stronie serwera.
- Zaszyfrowane poświadczenia mają osobną tabelę z RLS; klucz szyfrujący nie trafia do przeglądarki.
- Panel pozwala zapisać token, uruchomić/zatrzymać bota i odczytywać status runtime.
- Trwały worker Discord.js znajduje się w `runner/` i wymaga hostingu Docker z długim procesem.

## Status
Logowanie, zapis projektów, szyfrowanie tokenów i panel sterowania botem są zaimplementowane. Runner Discord.js jest przygotowany w `runner/`; musi zostać wdrożony jako trwały proces i otrzymać sekrety Supabase oraz ten sam klucz szyfrujący co aplikacja webowa.
