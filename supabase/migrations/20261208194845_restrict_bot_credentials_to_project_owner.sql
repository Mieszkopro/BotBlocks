drop policy if exists "Users can view their own bot credentials" on public.bot_credentials;
create policy "Users can view their own bot credentials"
  on public.bot_credentials for select to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.bot_projects p
      where p.id = bot_credentials.project_id
        and p.user_id = (select auth.uid())
    )
  );

drop policy if exists "Users can create their own bot credentials" on public.bot_credentials;
create policy "Users can create their own bot credentials"
  on public.bot_credentials for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.bot_projects p
      where p.id = bot_credentials.project_id
        and p.user_id = (select auth.uid())
    )
  );

drop policy if exists "Users can update their own bot credentials" on public.bot_credentials;
create policy "Users can update their own bot credentials"
  on public.bot_credentials for update to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.bot_projects p
      where p.id = bot_credentials.project_id
        and p.user_id = (select auth.uid())
    )
  )
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.bot_projects p
      where p.id = bot_credentials.project_id
        and p.user_id = (select auth.uid())
    )
  );

drop policy if exists "Users can delete their own bot credentials" on public.bot_credentials;
create policy "Users can delete their own bot credentials"
  on public.bot_credentials for delete to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.bot_projects p
      where p.id = bot_credentials.project_id
        and p.user_id = (select auth.uid())
    )
  );
