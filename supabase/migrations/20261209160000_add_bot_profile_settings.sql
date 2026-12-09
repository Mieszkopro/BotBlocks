alter table public.bot_projects
  add column if not exists bot_display_name text not null default '',
  add column if not exists bot_description text not null default '',
  add column if not exists bot_activity text not null default '',
  add column if not exists bot_avatar_url text not null default '',
  add column if not exists bot_status_text text not null default '';

alter table public.bot_projects
  add constraint bot_projects_profile_lengths_check check (
    char_length(bot_display_name) <= 80 and
    char_length(bot_description) <= 500 and
    char_length(bot_activity) <= 100 and
    char_length(bot_avatar_url) <= 500 and
    char_length(bot_status_text) <= 120
  );
