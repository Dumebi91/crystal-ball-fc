import { NextResponse, type NextRequest } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { isThrowawayError, safeNext } from '@/lib/next';

// Google sign-in and the link in the login email both land here with a one-time code.
// We swap it for a session, then send new members to pick a handle and everyone else on to the game.
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const next = safeNext(url.searchParams.get('next'));
  const code = url.searchParams.get('code');
  const failed = new URL(`/login?error=signin&next=${encodeURIComponent(next)}`, url.origin);
  // A Google account on a throwaway email service is turned away by the database before a login is made.
  if (!code && isThrowawayError(url.searchParams.get('error_description'))) {
    return NextResponse.redirect(new URL(`/login?error=email&next=${encodeURIComponent(next)}`, url.origin));
  }
  if (!code) return NextResponse.redirect(failed);

  const supabase = await supabaseServer();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return NextResponse.redirect(failed);

  const { data: profile } = await supabase.from('profiles').select('id').eq('id', data.user.id).maybeSingle();
  const to = profile ? next : `/join?next=${encodeURIComponent(next)}`;
  return NextResponse.redirect(new URL(to, url.origin));
}
