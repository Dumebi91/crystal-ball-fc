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
