// Who may use the local API.
//
// "It came from this computer" is not enough: the agents' own commands run on this computer and can
// reach the network, so without a key they could ask the server for files the sandbox keeps from
// them, or switch the sandbox off. So every API request must carry a key that lives in the data
// folder, which sandboxed agents cannot read.
//
// The browser gets the key by trading in a one-time code. Whoever can read the key (the Mac app,
// `npm run open`, the server printing its start-up link) asks for a code and opens the dashboard at
// /#code=…; the page swaps the code for the key and keeps it. A code works once, for ten minutes, so
// one seen in a process list or a browser's history is no use. The key itself never goes in a command line.
//
// It is sent as a header rather than kept in a cookie because cookies ignore ports: a page an agent
// serves on another local port would be handed it.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './db.ts';

const KEY_FILE = path.join(DATA_DIR, 'access-key');
const CODE_LIFE_MS = 10 * 60_000;

function loadKey(): string {
  try {
    const saved = fs.readFileSync(KEY_FILE, 'utf8').trim();
    if (saved.length >= 32) return saved;
  } catch {
    /* first start: make one below */
  }
  const fresh = randomBytes(32).toString('base64url');
  fs.writeFileSync(KEY_FILE, `${fresh}\n`, { mode: 0o600 });
  fs.chmodSync(KEY_FILE, 0o600);
  return fresh;
}

const key = loadKey();
export const accessKey = (): string => key;

const digest = (s: string) => createHash('sha256').update(s).digest();
export const sameSecret = (a: string, b: string): boolean => timingSafeEqual(digest(a), digest(b));

/** MAJORDOMO_TOKEN, when set, is the key for people on other devices; it opens the API here too. */
export function validKey(given: string | undefined | null): boolean {
  if (!given) return false;
  const remote = process.env.MAJORDOMO_TOKEN;
  return sameSecret(given, key) || (!!remote && sameSecret(given, remote));
}

const codes = new Map<string, number>();

export function issueCode(now = Date.now()): string {
  for (const [code, until] of codes) if (until <= now) codes.delete(code);
  const code = randomBytes(24).toString('base64url');
  codes.set(code, now + CODE_LIFE_MS);
  return code;
}

/** The key, in exchange for a code that has not been used and has not run out. */
export function redeemCode(code: string, now = Date.now()): string | null {
  const until = codes.get(code);
  codes.delete(code);
  return until && until > now ? key : null;
}
