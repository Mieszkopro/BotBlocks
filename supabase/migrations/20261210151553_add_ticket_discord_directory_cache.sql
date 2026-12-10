ALTER TABLE public.bot_projects
ADD COLUMN IF NOT EXISTS ticket_discord_cache jsonb NOT NULL DEFAULT '{"guilds":[],"updatedAt":null}'::jsonb;
