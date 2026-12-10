ALTER TABLE public.bot_projects
  ADD COLUMN IF NOT EXISTS bot_display_name text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS bot_description text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS bot_activity text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS bot_avatar_url text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS bot_status_text text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS bot_activity_type text NOT NULL DEFAULT 'Playing';

ALTER TABLE public.bot_projects
  DROP CONSTRAINT IF EXISTS bot_projects_activity_type_check;

ALTER TABLE public.bot_projects
  ADD CONSTRAINT bot_projects_activity_type_check
  CHECK (bot_activity_type IN ('Playing','Watching','Listening','Competing'));

ALTER TABLE public.bot_projects
  ADD CONSTRAINT bot_projects_profile_lengths_check CHECK (
    char_length(bot_display_name) <= 80 AND
    char_length(bot_description) <= 500 AND
    char_length(bot_activity) <= 100 AND
    char_length(bot_avatar_url) <= 500 AND
    char_length(bot_status_text) <= 120
  );
