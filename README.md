# BotBlocks

Starter aplikacji do budowania botów Discord z bloczków (Next.js + React + Supabase).

## Uruchomienie lokalne
1. Zainstaluj Node.js 20+.
2. Skopiuj `.env.example` do `.env.local`.
3. W Supabase pobierz klucz **Publishable** i wpisz go jako `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. Uruchom `npm install`, a następnie `npm run dev`.

## Wdrożenie
Repozytorium jest przygotowane dla Vercel: zaimportuj `Mieszkopro/BotBlocks`, ustaw zmienne środowiskowe z `.env.example` i wdrażaj z gałęzi `main`.

## Bezpieczeństwo
- Token Discord bota nigdy nie może trafić do przeglądarki ani zmiennej `NEXT_PUBLIC_*`.
- Tokeny przechowuj wyłącznie po stronie serwera, szyfruj i nie zapisuj w logach.
- `SUPABASE_SERVICE_ROLE_KEY` jest wyłącznie serwerowy.
- Każda tabela w schemacie publicznym musi mieć RLS i polityki dostępu właściciela.

## Status
Interaktywny prototyp edytora i generatora szkicu kodu. Zapisywanie, autoryzacja, bezpieczne przechowywanie tokenów i uruchamianie botów 24/7 to kolejne etapy. Token bota nie jest jeszcze obsługiwany.
