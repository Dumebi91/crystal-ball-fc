import { beforeAll, describe, expect, it } from 'vitest';
import { makeDb, fails, type Db } from './harness';

let db: Db;
let admin: string, steward: string;
const ids: Record<string, string> = {};

/** A player who joined on a Lagos day. */
async function player(handle: string, joined: string) {
  const id = await db.member(handle);
  await db.pg.query(`update public.profiles set created_at = ($2 || ' 10:00+01')::timestamptz where id = $1`, [id, joined]);
  ids[handle] = id;
  return id;
}
async function vote(handle: string, day: string) {
  await db.pg.query(
    `insert into public.poll_votes (poll_id, user_id, option, created_at)
     values ((select id from public.polls where poll_date = $2::date), $1, 0, ($2 || ' 13:00+01')::timestamptz)`, [ids[handle], day]);
}

beforeAll(async () => {
  db = await makeDb();
  await db.at('2026-11-20 12:00');
  admin = await db.member('the_boss');
  steward = await db.member('steward_one');
  ids.steward_one = steward;
  await db.pg.query(`update public.profiles set role = 'admin' where id = $1`, [admin]);
  await db.pg.query(`update public.profiles set role = 'steward' where id = $1`, [steward]);
  for (const d of ['2026-11-10', '2026-11-16', '2026-11-20']) {
    await db.pg.query(`insert into public.polls (poll_date, question, options, opens_at, closes_at)
                       values ($1::date, 'Who wins?', array['A','B'], ($1 || ' 12:00+01')::timestamptz, ($1 || ' 23:59+01')::timestamptz)`, [d]);
  }
  await player('week_one_back', '2026-11-08');    // joined 12 days ago, played 2 days later
  await player('week_one_gone', '2026-11-09');    // joined 11 days ago, never played
  await player('next_day_back', '2026-11-15');    // joined 5 days ago, played the day after
  await player('next_day_late', '2026-11-17');    // joined 3 days ago, first played today
  await player('joined_today', '2026-11-20');
  await vote('week_one_back', '2026-11-10');
  await vote('next_day_back', '2026-11-16');
  await vote('next_day_late', '2026-11-20');
  await vote('steward_one', '2026-11-20');        // staff don't count
  await db.pg.query(`insert into public.kb_quizzes (quiz_date, opens_at, closes_at) values ('2026-11-20', '2026-11-20 09:00+01', '2026-11-21 00:00+01')`);
  await db.pg.query(
    `insert into public.kb_attempts (user_id, quiz_id, plan, status, score, started_at, finished_at)
     values ($1, (select id from public.kb_quizzes where quiz_date = '2026-11-20'), '[]', 'done', 7, '2026-11-20 09:30+01', '2026-11-20 09:31+01')`, [ids.joined_today]);
});

describe('the admin numbers page', () => {
  it('is for admins only', async () => {
    await db.as(ids.week_one_back);
    await fails(db.one(`select public.admin_stats()`), 'not_allowed');
    await db.as(steward);
    await fails(db.one(`select public.admin_stats()`), 'not_allowed');
    await db.as(null);
    await fails(db.one(`select public.admin_stats()`), 'not_allowed');
  });

  it('counts players, not staff', async () => {
    await db.as(admin);
    const s = await db.one<any>(`select public.admin_stats()`);
    expect(s.today).toBe('2026-11-20');
    expect(s.members).toBe(5);
    expect(s.never_played).toBe(1);
    expect(s.daily[0]).toMatchObject({ date: '2026-11-20', joined: 1, active: 2, kb_started: 1, kb_finished: 1, poll_votes: 1 });
  });

  it('compares this week with the week before', async () => {
    await db.as(admin);
    const s = await db.one<any>(`select public.admin_stats()`);
    expect([s.joined_today, s.joined_7d, s.joined_prev_7d]).toEqual([1, 3, 2]);
    expect([s.active_today, s.active_7d, s.active_prev_7d]).toEqual([2, 3, 1]);
    expect([s.kb_started_7d, s.kb_finished_7d]).toEqual([1, 1]);
  });

  it('measures who came back, only for players whose window has closed', async () => {
    await db.as(admin);
    const s = await db.one<any>(`select public.admin_stats()`);
    // Joined 2 to 8 days ago: next_day_back (played the day after) and next_day_late (didn't).
    expect(s.next_day).toEqual({ cohort: 2, returned: 1 });
    // Joined 8 to 14 days ago: week_one_back (played within a week) and week_one_gone (didn't).
    expect(s.first_week).toEqual({ cohort: 2, returned: 1 });
  });

  it('gives a row for every day asked for, newest first, even quiet days', async () => {
    await db.as(admin);
    const s = await db.one<any>(`select public.admin_stats(14)`);
    expect(s.daily).toHaveLength(14);
    expect(s.daily[13].date).toBe('2026-11-07');
    expect(s.daily[1]).toMatchObject({ date: '2026-11-19', joined: 0, active: 0 });
  });

  it('counts leagues and the players in them', async () => {
    await db.as(ids.next_day_back);
    await db.one(`select public.create_league('Office Oracles', 'Office')`);
    await db.as(admin);
    const s = await db.one<any>(`select public.admin_stats()`);
    expect([s.leagues, s.leagues_7d, s.in_a_league]).toEqual([1, 1, 1]);
  });
});
