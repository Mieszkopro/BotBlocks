# BotBlocks Discord Runner

This is a persistent Node.js process. Do not deploy it as a Vercel Function: Discord Gateway connections need a long-lived process.

## Required environment

- `SUPABASE_URL`: Supabase project URL.
- `SUPABASE_SECRET_KEY`: server-only Supabase secret API key (`sb_secret_...`) from Project Settings → API Keys. The legacy `SUPABASE_SERVICE_ROLE_KEY` is also accepted. Never put either key in the web app or GitHub.
- `BOT_TOKEN_ENCRYPTION_KEY`: the exact same 32-byte base64 key configured as a server-only Vercel environment variable for the web app.

The BotBlocks Vercel project already has a server-only `BOT_TOKEN_ENCRYPTION_KEY`. From the linked repository, pull the production environment locally:
```bash
vercel env pull .env.local --yes
```
Copy **only** the value of `BOT_TOKEN_ENCRYPTION_KEY` from `.env.local` into the runner host's secret environment. Do not create a different key for the runner. For a brand-new environment, generate one with `openssl rand -base64 32` and set the exact same value in Vercel and the runner. If you rotate it, re-encrypt every stored bot token first.

## Deploy with Docker

Set the Docker build context (or Railway Root Directory) to `runner/` and use `Dockerfile`. The image copies both `worker.mjs` and `blocks.mjs`.

Run this container as a persistent service with automatic restart enabled. Railway, Render Background Worker, Fly.io Machines, or any Docker host with persistent processes can run it. Do not use a serverless function.

## Discord application setup

1. Create an application and bot in the Discord Developer Portal.
2. Copy the bot token from the Bot page into BotBlocks. Never paste it into GitHub, source code, logs, or this README.
3. Enable the **Message Content Intent** under Bot → Privileged Gateway Intents.
4. Invite the bot to your server with the `bot` scope and at least View Channels, Read Message History, and Send Messages permissions.

## Runtime behavior

- Polls Supabase every 15 seconds for enabled bot credentials.
- Decrypts tokens in memory with AES-256-GCM and opens Discord Gateway clients.
- Supports exact command triggers and commands with arguments (for example `!ban @member`), text replies, conditional checks, channel routing, delays, emoji reactions, role assignment/removal, deleting the command message, direct messages, random replies, and permission-checked moderation actions on mentioned members.
- Reply variables: `{user}`, `{username}`, `{server}`, and `{channel}`.
- Conditions: `contains:text`, `starts:text`, `equals:text`, `has-role:Role name`, and `is-admin`. A failed condition skips the remaining actions for that command.
- Channel and role blocks accept a name or Discord ID. Delays are limited to 60 seconds.
- Ignores messages from bots and does not respond outside guilds.
- Updates each bot's runtime status in `bot_credentials`.
- Synchronizes the Discord bot username, avatar, and Playing/Watching/Listening/Competing presence from each project's profile settings. Profile sync runs after login and when saved settings change.
- Avatar URLs must be public HTTPS image URLs (PNG/JPG/WEBP/GIF, up to 8 MB). Discord may rate-limit username/avatar changes.
- Bot description and motto are stored and shown in BotBlocks; Discord's standard bot API does not expose a general bot bio editor.
- Stops clients when a user disables or removes a bot.

## Safety notes

- The runner requires the Supabase service-role key because it is a trusted backend worker. Keep it only in the worker's secret environment.
- Tokens are encrypted in the database; plaintext is used only in server/worker memory when connecting to Discord.
- Use one runner instance initially. Multiple replicas would need leader election to avoid starting duplicate Discord sessions.
- The runner executes only the supported visual block types; it is not a general-purpose JavaScript sandbox. Some actions depend on the bot's server permissions and role hierarchy.
