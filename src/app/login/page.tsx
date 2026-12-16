'use client';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import { isThrowawayError, looksLikeEmail, safeNext, THROWAWAY_MESSAGE } from '@/lib/next';

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get('next'));
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState(
    params.get('error') === 'email' ? THROWAWAY_MESSAGE : params.get('error') ? "That sign-in didn't finish. Please try again." : '');
  const supabase = supabaseBrowser();

  // Google and the link in the login email both come back through /auth/callback.
  const callback = () => `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

  async function google() {
    setBusy(true); setError('');
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: callback() } });
    if (error) { setBusy(false); setError("We couldn't open Google sign-in. Try again, or use your email."); }
  }

  async function sendCode(address: string): Promise<boolean> {
    const { error } = await supabase.auth.signInWithOtp({ email: address, options: { shouldCreateUser: true, emailRedirectTo: callback() } });
    if (!error) return true;
    setError(isThrowawayError(error.message) ? THROWAWAY_MESSAGE
      : error.status === 429 ? "You've asked for a few codes in a row. Wait a minute, then try again."
      : "We couldn't send a code. Check the address and try again.");
    return false;
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const address = email.trim().toLowerCase();
    if (!looksLikeEmail(address)) return setError('Enter your email address, for example ade@gmail.com.');
    setBusy(true); setError(''); setNotice('');
    const ok = await sendCode(address);
    setBusy(false);
    if (ok) setSentTo(address);
  }

  async function resend() {
    if (!sentTo) return;
    setBusy(true); setError(''); setNotice('');
    const ok = await sendCode(sentTo);
    setBusy(false);
    if (ok) setNotice('We sent a new code. Use the newest one.');
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (!sentTo) return;
    setBusy(true); setError(''); setNotice('');
    const { data, error } = await supabase.auth.verifyOtp({ email: sentTo, token: code.replace(/\D/g, ''), type: 'email' });
    if (error || !data.user) { setBusy(false); return setError("That code didn't work. Check it, or ask for a new one."); }
    const { data: profile } = await supabase.from('profiles').select('id').eq('id', data.user.id).maybeSingle();
    router.replace(profile ? next : `/join?next=${encodeURIComponent(next)}`);
    router.refresh();
  }

  return (
    <div className="wrap page" style={{ maxWidth: 520 }}>
      <div className="card stack" style={{ gap: 18 }}>
        <p className="eyebrow">Join or sign in</p>
        <h1 className="display d-l">Claim your seat</h1>
        {!sentTo ? (
          <>
            <button type="button" className="btn ghost block" onClick={google} disabled={busy}>Continue with Google</button>
            <p className="or"><span>or</span></p>
            <form className="stack" onSubmit={send}>
              <div className="field">
                <label htmlFor="email">Your email address</label>
                <input id="email" className="input" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
                       placeholder="ade@gmail.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
              <p className="cap">We'll email you a code to sign in. Your email address is never shown to anyone.</p>
              {error && <p className="err" role="alert">{error}</p>}
              <button className="btn primary" disabled={busy}>{busy ? 'Sending…' : 'Email me a code'}</button>
            </form>
          </>
        ) : (
          <form className="stack" onSubmit={verify}>
            <div className="field">
              <label htmlFor="code">The code we sent to {sentTo}</label>
              <input id="code" className="input" inputMode="numeric" autoComplete="one-time-code" maxLength={10} pattern="[0-9 ]{6,10}"
                     value={code} onChange={(e) => setCode(e.target.value)} required autoFocus />
            </div>
            <p className="cap">It can take a minute to arrive. Check your spam or promotions folder if you don't see it.</p>
            {notice && <p className="cap" role="status">{notice}</p>}
            {error && <p className="err" role="alert">{error}</p>}
            <button className="btn primary" disabled={busy}>{busy ? 'Checking…' : 'Sign in'}</button>
            <button type="button" className="linkbtn" onClick={resend} disabled={busy}>Send me a new code</button>
            <button type="button" className="linkbtn" onClick={() => { setSentTo(null); setCode(''); setError(''); setNotice(''); }}>Use a different email</button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>;
}
