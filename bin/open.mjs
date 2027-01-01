#!/usr/bin/env node
// `npm run open`: opens the dashboard in your browser, signed in. 00Dojo must already be running.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { dataDir } from './icon.mjs';

const url = `http://localhost:${process.env.MAJORDOMO_PORT || process.env.PORT || 4317}`;
try {
  const key = fs.readFileSync(path.join(dataDir(), 'access-key'), 'utf8').trim();
  const res = await fetch(`${url}/api/session/code`, { method: 'POST', headers: { 'X-Dojo-Key': key }, signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`it answered HTTP ${res.status}`);
  const link = `${url}/#code=${await res.text()}`;
  const opened = spawnSync(process.platform === 'darwin' ? 'open' : 'xdg-open', [link], { stdio: 'ignore' });
  if (opened.status !== 0) console.log(`\n  Open this in your browser. It works once, for ten minutes:\n\n  ${link}\n`);
} catch (err) {
  console.error(`\n  Could not reach 00Dojo at ${url} (${err instanceof Error ? err.message : err}).\n  Start it first: open the app, or run npm start.\n`);
  process.exit(1);
}
