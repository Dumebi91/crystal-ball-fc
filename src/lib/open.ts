// What a member still has to play today. Pure rules, so they can be tested without a browser or a database.

export type OpenInput = {
  /** The time now, in milliseconds. */
  now: number;
  quiz: { opens_at: string; closes_at: string } | null;
  attempt: { status: string } | null;
  poll: { opens_at: string; closes_at: string } | null;
  voted: boolean;
  /** Featured games in the current matchweek. */
  fixtures: { id: number; kickoff_at: string; status: string }[];
  calledIds: number[];
  /** Today's Cold Takes, newest first, with whether the member has voted on each. */
  takes: { slug: string; voted: boolean }[];
};

export type OpenItem = { key: 'kb' | 'call' | 'poll' | 'take'; label: string; href: string };

const between = (now: number, from: string, to: string) => now >= Date.parse(from) && now < Date.parse(to);

/** The games still open for this member right now, in the order the day runs. */
export function stillToPlay(i: OpenInput): OpenItem[] {
  const items: OpenItem[] = [];

  if (i.quiz && between(i.now, i.quiz.opens_at, i.quiz.closes_at) && i.attempt?.status !== 'done') {
    items.push({ key: 'kb', label: i.attempt ? 'Finish Know Ball' : 'Know Ball', href: '/knowball' });
  }

  // A game locks at kick-off, so only games that haven't started count.
  const called = new Set(i.calledIds);
  const left = i.fixtures.filter((f) => f.status === 'NS' && Date.parse(f.kickoff_at) > i.now && !called.has(f.id)).length;
  if (left > 0) items.push({ key: 'call', label: `${left} ${left === 1 ? 'call' : 'calls'} to make`, href: '/callit' });

  if (i.poll && between(i.now, i.poll.opens_at, i.poll.closes_at) && !i.voted) {
    items.push({ key: 'poll', label: "Today's poll", href: '/today' });
  }

  const take = i.takes.find((t) => !t.voted);
  if (take) items.push({ key: 'take', label: 'Cold Take', href: `/takes/${take.slug}` });

  return items;
}

/**
 * Which reminders to show on a given page. Nothing shows during Know Ball (the clock is running), while joining
 * or signing in, in the admin area, or on Today, which already lists every game. A page never reminds you of itself.
 */
export function remindersFor(items: OpenItem[], path: string): OpenItem[] {
  const quiet = ['/knowball', '/today', '/login', '/join', '/auth', '/admin'];
  if (path === '/' || quiet.some((p) => path === p || path.startsWith(`${p}/`))) return [];
  return items.filter((it) => !(path === it.href || (it.key === 'call' && path.startsWith('/callit'))));
}
