import { notFound } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';

// The first gate in the plan: 5,000 weekly players by the end of January. Change both when the gate moves.
const GOAL = 5000;
const GOAL_BY = 'the end of January';

type Day = { date: string; joined: number; active: number; kb_started: number; kb_finished: number; calls: number; poll_votes: number };
type Stats = {
  today: string; members: number; joined_today: number; joined_7d: number; joined_prev_7d: number;
  active_today: number; active_7d: number; active_prev_7d: number; never_played: number;
  kb_started_7d: number; kb_finished_7d: number; leagues: number; leagues_7d: number; in_a_league: number;
  next_day: { cohort: number; returned: number }; first_week: { cohort: number; returned: number }; daily: Day[];
};

const n = (v: number) => v.toLocaleString('en-NG');
const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : 'n/a');
function dayLabel(d: string) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(d + 'T00:00:00Z'));
}
/** "up 12 on the week before", "down 3 on the week before" or "same as the week before". */
function change(now: number, before: number) {
  if (now === before) return 'same as the week before';
  return `${now > before ? 'up' : 'down'} ${n(Math.abs(now - before))} on the week before`;
}

function Tile({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="card stack" style={{ gap: 4 }}>
      <p className="eyebrow">{label}</p>
      <p className="num" style={{ fontSize: 40, fontWeight: 700 }}>{value}</p>
      <p className="cap">{note}</p>
    </div>
  );
}

export default async function StatsPage() {
  const supabase = await supabaseServer();
  const { data: role } = await supabase.rpc('my_role');
  if (role !== 'admin') notFound();
  const { data, error } = await supabase.rpc('admin_stats', { p_days: 14 });

  if (error || !data) {
    return (
      <div className="card stack">
        <h1 className="display d-m">The numbers aren't set up yet</h1>
        <p>This page needs one new database file. In Supabase, open SQL Editor, paste the contents of <code>supabase/migrations/20261210000007_stats.sql</code> from GitHub, and click Run. Then refresh this page.</p>
      </div>
    );
  }
  const s = data as Stats;
  const toGoal = Math.min(100, Math.round((s.active_7d / GOAL) * 100));

  return (
    <div className="stack" style={{ gap: 28 }}>
      <section className="card stack" style={{ gap: 10 }}>
        <div className="between">
          <p className="eyebrow">Weekly players</p>
          <span className="cap">Goal: {n(GOAL)} by {GOAL_BY}</span>
        </div>
        <p className="num" style={{ fontSize: 56, fontWeight: 700, lineHeight: 1 }}>{n(s.active_7d)}</p>
        <div className="bar" role="img" aria-label={`${toGoal}% of the goal`}><span style={{ width: `${toGoal}%` }} /></div>
        <p className="cap">Players who did at least one thing in the last 7 days, {change(s.active_7d, s.active_prev_7d)}. {toGoal}% of the goal.</p>
      </section>

      <div className="grid2">
        <Tile label="Members" value={n(s.members)} note={`${n(s.never_played)} have joined but never played.`} />
        <Tile label="Joined in the last 7 days" value={n(s.joined_7d)} note={`${n(s.joined_today)} today, ${change(s.joined_7d, s.joined_prev_7d)}.`} />
        <Tile label="Playing today" value={n(s.active_today)} note="Players who have done at least one thing today." />
        <Tile label="Know Ball finished" value={pct(s.kb_finished_7d, s.kb_started_7d)}
              note={`${n(s.kb_finished_7d)} of ${n(s.kb_started_7d)} quizzes started in the last 7 days were finished.`} />
        <Tile label="Came back the next day" value={pct(s.next_day.returned, s.next_day.cohort)}
              note={`${n(s.next_day.returned)} of the ${n(s.next_day.cohort)} players who joined 2 to 8 days ago played the day after joining.`} />
        <Tile label="Came back in their first week" value={pct(s.first_week.returned, s.first_week.cohort)}
              note={`${n(s.first_week.returned)} of the ${n(s.first_week.cohort)} players who joined 8 to 14 days ago played again within 7 days.`} />
        <Tile label="Leagues" value={n(s.leagues)} note={`${n(s.leagues_7d)} created in the last 7 days. ${n(s.in_a_league)} players are in at least one league.`} />
      </div>

      <section className="stack">
        <h2 className="display d-m">Day by day</h2>
        <div className="card" style={{ padding: '6px 16px' }}>
          <div className="tbl-wrap">
            <table className="t">
              <thead>
                <tr><th>Day</th><th className="r">Joined</th><th className="r">Players</th><th className="r">Know Ball started</th><th className="r">Finished</th><th className="r">Calls</th><th className="r">Poll votes</th></tr>
              </thead>
              <tbody>
                {s.daily.map((d) => (
                  <tr key={d.date}>
                    <td>{dayLabel(d.date)}{d.date === s.today ? ' (today)' : ''}</td>
                    <td className="r num">{n(d.joined)}</td><td className="r num">{n(d.active)}</td>
                    <td className="r num">{n(d.kb_started)}</td><td className="r num">{n(d.kb_finished)}</td>
                    <td className="r num">{n(d.calls)}</td><td className="r num">{n(d.poll_votes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <p className="cap">Days are Lagos days. Admins, editors and stewards are left out, so these are players only. A player counts once a day however much they do. Calls are counted on the day they were last changed.</p>
      </section>
    </div>
  );
}
