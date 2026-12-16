'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import { lagosDate } from '@/lib/time';
import { remindersFor, stillToPlay, type OpenItem } from '@/lib/open';

/** Reads what the signed-in member has and hasn't played today. Any failure means no reminders, never a wrong one. */
async function load(): Promise<OpenItem[]> {
  const supabase = supabaseBrowser();
  const now = new Date();
  const iso = now.toISOString();
  const today = lagosDate(now);

  const [quizR, pollR, runningR, takesR] = await Promise.all([
    supabase.from('kb_quizzes').select('id, opens_at, closes_at').eq('quiz_date', today).maybeSingle(),
    supabase.from('polls').select('id, opens_at, closes_at').eq('poll_date', today).maybeSingle(),
    supabase.from('matchweeks').select('id').lte('starts_at', iso).gt('ends_at', iso).order('starts_at').limit(1).maybeSingle(),
    supabase.from('takes').select('id, slug').eq('kind', 'take').gte('published_at', `${today}T00:00:00+01:00`)
      .order('published_at', { ascending: false }).limit(4),
  ]);
  if (quizR.error || pollR.error || runningR.error || takesR.error) return [];

  let mwId: number | null = runningR.data?.id ?? null;
  if (mwId === null) {
    const next = await supabase.from('matchweeks').select('id').gt('starts_at', iso).order('starts_at').limit(1).maybeSingle();
    if (next.error) return [];
    mwId = next.data?.id ?? null;
  }
  const quiz = quizR.data, poll = pollR.data, takes = takesR.data ?? [];

  const [attemptR, voteR, fixturesR, takeVotesR] = await Promise.all([
    quiz ? supabase.from('kb_attempts').select('status').eq('quiz_id', quiz.id).maybeSingle() : null,
    poll ? supabase.from('poll_votes').select('option').eq('poll_id', poll.id).maybeSingle() : null,
    mwId !== null ? supabase.from('fixtures').select('id, kickoff_at, status').eq('matchweek_id', mwId).eq('featured', true) : null,
    takes.length ? supabase.from('take_votes').select('take_id').in('take_id', takes.map((t) => t.id)) : null,
  ]);
  if (attemptR?.error || voteR?.error || fixturesR?.error || takeVotesR?.error) return [];

  const fixtures = fixturesR?.data ?? [];
  const open = fixtures.filter((f) => f.status === 'NS' && Date.parse(f.kickoff_at) > now.getTime());
  const callsR = open.length ? await supabase.from('calls').select('fixture_id').in('fixture_id', open.map((f) => f.id)) : null;
  if (callsR?.error) return [];

  const votedTakes = new Set((takeVotesR?.data ?? []).map((v) => v.take_id));
  return stillToPlay({
    now: now.getTime(),
    quiz, attempt: attemptR?.data ?? null,
    poll, voted: !!voteR?.data,
    fixtures, calledIds: (callsR?.data ?? []).map((c) => c.fixture_id),
    takes: takes.map((t) => ({ slug: t.slug, voted: votedTakes.has(t.id) })),
  });
}

/** A slim bar under the header that tells a member which of today's games they still have to play. */
export function StillToPlay() {
  const path = usePathname();
  const [items, setItems] = useState<OpenItem[]>([]);

  useEffect(() => {
    let live = true;
    const refresh = () => { load().then((it) => { if (live) setItems(it); }).catch(() => { if (live) setItems([]); }); };
    refresh();
    const onShow = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', onShow);
    return () => { live = false; document.removeEventListener('visibilitychange', onShow); };
  }, [path]);

  const show = remindersFor(items, path);
  if (show.length === 0) return null;
  return (
    <nav className="todo" aria-label="Still to play today">
      <div className="wrap">
        <span className="todo-label"><span className="long">Still to play today</span><span className="short" aria-hidden="true">To play</span></span>
        {show.map((it) => <Link key={it.key} href={it.href} className="todo-item">{it.label}</Link>)}
      </div>
    </nav>
  );
}
