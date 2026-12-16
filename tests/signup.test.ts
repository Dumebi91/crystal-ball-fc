import { beforeAll, describe, expect, it } from 'vitest';
import { makeDb, type Db } from './harness';
import { isThrowawayError, THROWAWAY_MESSAGE } from '../src/lib/next';

let db: Db;
const hook = (email: unknown) =>
  db.one<any>(`select public.hook_before_user_created($1::jsonb)`, [JSON.stringify({ user: { email } })]);

beforeAll(async () => { db = await makeDb(); });

describe('throwaway email check', () => {
  it('lets everyday email services through', async () => {
    const everyday = ['gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.uk', 'ymail.com', 'rocketmail.com', 'outlook.com',
      'hotmail.com', 'hotmail.co.uk', 'live.com', 'msn.com', 'icloud.com', 'me.com', 'aol.com', 'proton.me', 'protonmail.com',
      'zoho.com', 'mail.com', 'gmx.com', 'yandex.com', 'fastmail.com', 'crystalballfc.com', 'unilag.edu.ng', 'company.com.ng'];
    for (const d of everyday) {
      expect(await db.one(`select public.email_is_throwaway($1)`, [`ade@${d}`]), d).toBe(false);
      expect(await hook(`ade@${d}`), d).toEqual({});
    }
  });

  it('turns away throwaway services, whatever the capitals or sub-address', async () => {
    for (const e of ['ade@mailinator.com', 'ADE@Mailinator.COM', ' ade@mailinator.com ', 'ade@inbox.mailinator.com', 'x@yopmail.com', 'x@guerrillamail.com']) {
      expect(await db.one(`select public.email_is_throwaway($1)`, [e]), e).toBe(true);
    }
    const res = await hook('ade@mailinator.com');
    expect(res.error.http_code).toBe(400);
    expect(isThrowawayError(res.error.message)).toBe(true);
    expect(res.error.message).toContain(THROWAWAY_MESSAGE);
  });

  it('never blocks a whole country ending or a lookalike', async () => {
    for (const d of ['co.uk', 'com.ng', 'org.ng', 'edu.ng', 'gov.ng', 'co.za', 'com.au', 'com.gh', 'co.ke', 'com', 'net', 'org']) {
      expect(await db.one(`select count(*)::int from public.blocked_email_domains where domain = $1`, [d]), d).toBe(0);
    }
    expect(await db.one(`select public.email_is_throwaway('ade@notmailinator.com.ng')`)).toBe(false);
    expect(await db.one(`select public.email_is_throwaway('mailinator.com@gmail.com')`)).toBe(false);
  });

  it('lets sign-up through when there is no usable email or the check breaks', async () => {
    for (const e of [null, '', 'no-at-sign', 'ade@', '@', 'ade@localhost']) expect(await hook(e), String(e)).toEqual({});
    expect(await db.one(`select public.hook_before_user_created('{}'::jsonb)`)).toEqual({});
    await db.pg.exec(`alter table public.blocked_email_domains rename to blocked_tmp`);
    try {
      expect(await hook('ade@mailinator.com')).toEqual({});
    } finally {
      await db.pg.exec(`alter table public.blocked_tmp rename to blocked_email_domains`);
    }
  });

  it('keeps the list and the check away from members', async () => {
    await expect(db.asRole('authenticated', `select * from public.blocked_email_domains limit 1`)).rejects.toThrow();
    await expect(db.asRole('anon', `select public.email_is_throwaway('a@b.com')`)).rejects.toThrow();
    await expect(db.asRole('authenticated', `select public.hook_before_user_created('{}'::jsonb)`)).rejects.toThrow();
    const can = await db.one(`select has_function_privilege('supabase_auth_admin', 'public.hook_before_user_created(jsonb)', 'execute')`);
    expect(can).toBe(true);
  });

  it('can be run twice, and a wrongly listed service can be taken off', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const before = await db.one(`select count(*)::int from public.blocked_email_domains`);
    expect(before).toBeGreaterThan(10000);
    await db.pg.exec(readFileSync(join(__dirname, '..', 'supabase', 'migrations', '20261216000008_signup_guard.sql'), 'utf8'));
    expect(await db.one(`select count(*)::int from public.blocked_email_domains`)).toBe(before);
    await db.pg.query(`delete from public.blocked_email_domains where domain = 'yopmail.com'`);
    expect(await hook('x@yopmail.com')).toEqual({});
  });
});
