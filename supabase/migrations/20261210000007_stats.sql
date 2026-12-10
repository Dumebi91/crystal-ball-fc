-- Crystal Ball FC: the numbers page in the admin area (/admin/stats).
-- Everything is counted from data the game already holds, so it needs no cookies and no outside analytics tool.
-- Days are Lagos days. Staff accounts (admins, editors, stewards) are left out, so the numbers are players only.
-- "Active" means a player did at least one thing that day: started Know Ball, made or changed a call,
-- voted in the poll, voted on a take or posted a reply.

create or replace function public.admin_stats(p_days int default 14) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  today date := (app_now() at time zone 'Africa/Lagos')::date;
  days  int  := least(greatest(coalesce(p_days, 14), 7), 60);
  result jsonb;
begin
  perform require_role(array['admin']);

  with players as (
    select id, (created_at at time zone 'Africa/Lagos')::date as joined from profiles where role = 'member'
  ),
  activity as (
    select user_id, (started_at at time zone 'Africa/Lagos')::date as day from kb_attempts
    union select user_id, (updated_at at time zone 'Africa/Lagos')::date from calls
    union select user_id, (created_at at time zone 'Africa/Lagos')::date from poll_votes
    union select user_id, (created_at at time zone 'Africa/Lagos')::date from take_votes
    union select user_id, (created_at at time zone 'Africa/Lagos')::date from replies
  ),
  act as (
    select a.user_id, a.day from activity a join players p on p.id = a.user_id
  ),
  kb as (
    select (k.started_at at time zone 'Africa/Lagos')::date as day, k.status
      from kb_attempts k join players p on p.id = k.user_id
  ),
  series as (
    select generate_series(today - (days - 1), today, interval '1 day')::date as day
  ),
  daily as (
    select s.day,
           (select count(*) from players p where p.joined = s.day)                                   as joined,
           (select count(*) from act a where a.day = s.day)                                          as active,
           (select count(*) from kb where kb.day = s.day)                                            as kb_started,
           (select count(*) from kb where kb.day = s.day and kb.status = 'done')                     as kb_finished,
           (select count(*) from calls c join players p on p.id = c.user_id
             where (c.updated_at at time zone 'Africa/Lagos')::date = s.day)                         as calls,
           (select count(*) from poll_votes v join players p on p.id = v.user_id
             where (v.created_at at time zone 'Africa/Lagos')::date = s.day)                         as poll_votes
      from series s
  ),
  -- Next-day return: players who joined 2 to 8 days ago, so the day after they joined is complete.
  d1 as (
    select count(*) as cohort,
           count(*) filter (where exists (select 1 from act a where a.user_id = p.id and a.day = p.joined + 1)) as returned
      from players p where p.joined between today - 8 and today - 2
  ),
  -- First-week return: players who joined 8 to 14 days ago, so their first week is complete.
  d7 as (
    select count(*) as cohort,
           count(*) filter (where exists (select 1 from act a where a.user_id = p.id
                                             and a.day between p.joined + 1 and p.joined + 7)) as returned
      from players p where p.joined between today - 14 and today - 8
  )
  select jsonb_build_object(
    'today', today,
    'members', (select count(*) from players),
    'joined_today', (select count(*) from players where joined = today),
    'joined_7d', (select count(*) from players where joined between today - 6 and today),
    'joined_prev_7d', (select count(*) from players where joined between today - 13 and today - 7),
    'active_today', (select count(*) from act where day = today),
    'active_7d', (select count(distinct user_id) from act where day between today - 6 and today),
    'active_prev_7d', (select count(distinct user_id) from act where day between today - 13 and today - 7),
    'never_played', (select count(*) from players p where not exists (select 1 from act a where a.user_id = p.id)),
    'kb_started_7d', (select count(*) from kb where day between today - 6 and today),
    'kb_finished_7d', (select count(*) from kb where day between today - 6 and today and status = 'done'),
    'leagues', (select count(*) from leagues),
    'leagues_7d', (select count(*) from leagues where (created_at at time zone 'Africa/Lagos')::date between today - 6 and today),
    'in_a_league', (select count(distinct m.user_id) from league_members m join players p on p.id = m.user_id),
    'next_day', (select jsonb_build_object('cohort', cohort, 'returned', returned) from d1),
    'first_week', (select jsonb_build_object('cohort', cohort, 'returned', returned) from d7),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object(
                'date', day, 'joined', joined, 'active', active, 'kb_started', kb_started,
                'kb_finished', kb_finished, 'calls', calls, 'poll_votes', poll_votes) order by day desc), '[]') from daily)
  ) into result;
  return result;
end $$;

grant execute on function public.admin_stats(int) to authenticated;
