// The key that lets this browser use 00Dojo's API (see server/access.ts). It arrives once, in
// exchange for the one-time code in the address the app opens, and is kept for this address and port.
const SLOT = 'dojo-key';
let key = '';
try {
  key = localStorage.getItem(SLOT) ?? '';
} catch {
  /* storage is off: the key lasts as long as the window */
}

function keep(next: string): void {
  key = next;
  try {
    localStorage.setItem(SLOT, next);
  } catch {
    /* as above */
  }
}

export const LOCKED = 'This browser is not signed in to 00Dojo.';

/** Headers every API request carries. */
export const keyHeader = (): Record<string, string> => (key ? { 'X-Dojo-Key': key } : {});
/** For the few things a browser fetches by address alone: the live stream, and files sent in. */
export const withKey = (url: string): string => `${url}${url.includes('?') ? '&' : '?'}key=${encodeURIComponent(key)}`;

/** Take the code (or, from another device, the access token) out of the address and sign in with it. */
export async function signIn(): Promise<void> {
  const query = new URLSearchParams(location.search);
  const token = query.get('token');
  const code = /^#code=([\w-]+)$/.exec(location.hash)?.[1];
  if (!token && !code) return;
  query.delete('token');
  const rest = query.toString();
  history.replaceState(null, '', `${location.pathname}${rest ? `?${rest}` : ''}${code ? '#/' : location.hash}`);
  if (token) return keep(token);
  try {
    const res = await fetch('/api/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) });
    if (res.ok) keep(((await res.json()) as { key: string }).key);
  } catch {
    /* the dashboard says what is wrong when its first request fails */
  }
}
