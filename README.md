# BotBlocks

Aplikacja do tworzenia botów Discord z bloczków (Next.js 15 + React 19 + Supabase).

## Funkcje dostępne
- Rejestracja i logowanie e-mail/hasło przez Supabase Auth.
- Sesja Supabase odświeżana w middleware.
- Zapisywanie, odczyt i aktualizacja projektów w bazie Supabase.
- Izolacja danych użytkowników przez PostgreSQL Row Level Security (RLS).
- Edytor bloczkowy i podgląd wygenerowanego szkicu discord.js.

## Konfiguracja
W Vercel ustaw:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

Obie zmienne są publicznymi danymi klienta Supabase; bezpieczeństwo dostępu do danych zapewnia RLS. Nie dodawaj kluczy `service_role` ani `sb_secret_*` do zmiennych `NEXT_PUBLIC_*`.

## Rozwój lokalny
1. Skopiuj `.env.example` do `.env.local`.
2. Wpisz URL projektu i publishable key z Supabase.
3. Uruchom `npm install` oraz `npm run dev`.

## Bezpieczeństwo
- Każdy projekt należy do `auth.users.id`.
- Polityki RLS ograniczają SELECT/INSERT/UPDATE/DELETE do właściciela.
- API weryfikuje użytkownika po stronie serwera.
- Token Discord nie jest jeszcze obsługiwany ani przechowywany.
- Uruchamianie botów 24/7 wymaga osobnego, trwałego worker runtime i nie jest częścią obecnego wdrożenia.

## Status
Logowanie i zapis projektów są zaimplementowane. Uruchamianie botów i bezpieczna obsługa tokenów Discord to osobny etap.
