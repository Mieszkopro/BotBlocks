alter table public.bot_projects
  add column if not exists bot_activity_type text not null default 'Playing';

alter table public.bot_projects
  drop constraint if exists bot_projects_activity_type_check;

alter table public.bot_projects
  add constraint bot_projects_activity_type_check
  check (bot_activity_type in ('Playing','Watching','Listening','Competing'));
