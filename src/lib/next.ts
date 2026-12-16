/** Where to send someone after sign-in. Only paths on this site are allowed, so a crafted link can't bounce a member elsewhere. */
export function safeNext(next: string | null | undefined, fallback = '/today'): string {
  if (!next) return fallback;
  if (!next.startsWith('/') || next.startsWith('//') || next.includes('\\') || /[\r\n\t]/.test(next)) return fallback;
  return next;
}

/** A light check that catches typos. The real proof is that the code arrives. */
export function looksLikeEmail(input: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(input.trim());
}

/** What a member sees when the database turns away a throwaway email address (see the signup_guard migration). */
export const THROWAWAY_MESSAGE = "Please use your everyday email address. Temporary email addresses can't join.";

/** True when a sign-in error is the database's throwaway-email refusal. */
export function isThrowawayError(message: string | null | undefined): boolean {
  return !!message && message.includes('throwaway_email');
}
