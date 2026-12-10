CREATE INDEX IF NOT EXISTS botblocks_bans_banned_by_idx
ON public.botblocks_bans (banned_by)
WHERE banned_by IS NOT NULL;
