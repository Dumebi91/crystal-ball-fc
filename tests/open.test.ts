import { describe, expect, it } from 'vitest';
import { remindersFor, stillToPlay, type OpenInput } from '../src/lib/open';

// Saturday 19 December 2026, 1pm in Lagos.
const now = Date.parse('2026-12-19T13:00:00+01:00');
const day: OpenInput = {
  now,
  quiz: { opens_at: '2026-12-19T09:00:00+01:00', closes_at: '2026-12-20T00:00:00+01:00' },
  attempt: null,
  poll: { opens_at: '2026-12-19T12:00:00+01:00', closes_at: '2026-12-19T23:59:00+01:00' },
  voted: false,
  fixtures: [
    { id: 1, kickoff_at: '2026-12-19T13:30:00+01:00', status: 'NS' },
    { id: 2, kickoff_at: '2026-12-19T16:00:00+01:00', status: 'NS' },
    { id: 3, kickoff_at: '2026-12-20T17:30:00+01:00', status: 'NS' },
  ],
  calledIds: [],
  takes: [{ slug: 'title-race', voted: false }],
};
const keys = (i: OpenInput) => stillToPlay(i).map((x) => x.key);

describe('still to play today', () => {
  it('lists every open game for a member who has played nothing', () => {
    expect(stillToPlay(day)).toEqual([
      { key: 'kb', label: 'Know Ball', href: '/knowball' },
      { key: 'call', label: '3 calls to make', href: '/callit' },
      { key: 'poll', label: "Today's poll", href: '/today' },
      { key: 'take', label: 'Cold Take', href: '/takes/title-race' },
    ]);
  });

  it('shows nothing once everything is played', () => {
    expect(stillToPlay({ ...day, attempt: { status: 'done' }, voted: true, calledIds: [1, 2, 3], takes: [{ slug: 'title-race', voted: true }] })).toEqual([]);
  });

  it('Know Ball: asks to finish a started quiz, and stays quiet before 9am, after midnight and on a day with no quiz', () => {
    expect(stillToPlay({ ...day, attempt: { status: 'playing' } })[0].label).toBe('Finish Know Ball');
    expect(keys({ ...day, now: Date.parse('2026-12-19T08:59:00+01:00') })).not.toContain('kb');
    expect(keys({ ...day, now: Date.parse('2026-12-20T00:00:00+01:00') })).not.toContain('kb');
    expect(keys({ ...day, quiz: null })).not.toContain('kb');
  });

  it('Call It: counts only games that have not kicked off, been postponed or been called', () => {
    expect(stillToPlay({ ...day, calledIds: [1, 2] }).find((x) => x.key === 'call')?.label).toBe('1 call to make');
    expect(stillToPlay({ ...day, now: Date.parse('2026-12-19T13:30:00+01:00') }).find((x) => x.key === 'call')?.label).toBe('2 calls to make');
    const postponed = { ...day, fixtures: day.fixtures.map((f) => (f.id === 3 ? { ...f, status: 'PST' } : f)) };
    expect(stillToPlay(postponed).find((x) => x.key === 'call')?.label).toBe('2 calls to make');
    expect(keys({ ...day, fixtures: [] })).not.toContain('call');
  });

  it('Poll: only between noon and its close, and only until the member votes', () => {
    expect(keys({ ...day, now: Date.parse('2026-12-19T11:59:00+01:00') })).not.toContain('poll');
    expect(keys({ ...day, now: Date.parse('2026-12-19T23:59:00+01:00') })).not.toContain('poll');
    expect(keys({ ...day, voted: true })).not.toContain('poll');
    expect(keys({ ...day, poll: null })).not.toContain('poll');
  });

  it('Cold Take: points to the newest take the member has not voted on', () => {
    const two = { ...day, takes: [{ slug: 'evening', voted: true }, { slug: 'noon', voted: false }] };
    expect(stillToPlay(two).find((x) => x.key === 'take')?.href).toBe('/takes/noon');
    expect(keys({ ...day, takes: [] })).not.toContain('take');
  });
});

describe('where the reminders show', () => {
  const all = stillToPlay(day);
  it('stays hidden during Know Ball, on Today, while joining and in the admin area', () => {
    for (const p of ['/', '/knowball', '/today', '/login', '/join', '/auth/callback', '/admin', '/admin/quiz']) {
      expect(remindersFor(all, p), p).toEqual([]);
    }
  });
  it('shows everything on other pages, but never reminds a page of itself', () => {
    expect(remindersFor(all, '/table').map((x) => x.key)).toEqual(['kb', 'call', 'poll', 'take']);
    expect(remindersFor(all, '/callit').map((x) => x.key)).toEqual(['kb', 'poll', 'take']);
    expect(remindersFor(all, '/takes/title-race').map((x) => x.key)).toEqual(['kb', 'call', 'poll']);
    expect(remindersFor(all, '/takes/another-take').map((x) => x.key)).toEqual(['kb', 'call', 'poll', 'take']);
    expect(remindersFor(all, '/knowballs').map((x) => x.key)).toEqual(['kb', 'call', 'poll', 'take']);
  });
});
