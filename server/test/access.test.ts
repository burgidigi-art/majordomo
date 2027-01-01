import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { dashboard, tempHome } from './helpers.ts';

const home = tempHome();
const { app } = await import('../http.ts');
const access = await import('../access.ts');
const local = { host: 'localhost:4317', 'content-type': 'application/json' };

test('every route that reads or changes anything needs the key, even from this computer', async () => {
  // Taken from the server itself, so a route added later is covered without anyone remembering to.
  const open = new Set(['/api/health', '/api/brand.svg', '/api/session', '/api/google/callback', '/api/plugins/oauth/callback']);
  const routes = app.routes.filter((r) => r.path.startsWith('/api/') && r.method !== 'ALL');
  assert.ok(routes.length > 50);
  for (const r of routes) {
    if (open.has(r.path)) continue;
    const res = await app.request(r.path.replace(/:\w+/g, 'x'), { method: r.method, headers: local });
    assert.equal(res.status, 401, `${r.method} ${r.path}`);
  }
  assert.equal((await app.request('/api/state', { headers: { ...local, 'x-dojo-key': 'guess' } })).status, 401);
  assert.equal((await (await dashboard()).request('/api/state', { headers: local })).status, 200);
});

test('the key may ride in the address only where a browser has no other way', async () => {
  const q = `?key=${access.accessKey()}`;
  assert.equal((await app.request(`/api/inbox/none.png${q}`, { headers: local })).status, 404, 'past the door; there is just no such file');
  assert.equal((await app.request(`/api/state${q}`, { headers: local })).status, 401);
  assert.equal((await app.request(`/api/pm/stop${q}`, { method: 'POST', headers: local })).status, 401);
});

test('a code opens the door once, and not after it runs out', async () => {
  const code = await (await (await dashboard()).request('/api/session/code', { method: 'POST', headers: local })).text();
  const trade = (c: string) => app.request('/api/session', { method: 'POST', headers: local, body: JSON.stringify({ code: c }) });
  assert.deepEqual(await (await trade(code)).json(), { key: access.accessKey() });
  assert.equal((await trade(code)).status, 401, 'used');
  assert.equal((await trade('made-up')).status, 401);
  assert.equal(access.redeemCode(access.issueCode(0), 10 * 60_000), null, 'run out');
});

test('the key is kept where only the user can read it', () => {
  const file = path.join(home, 'access-key');
  assert.equal(fs.readFileSync(file, 'utf8').trim(), access.accessKey());
  assert.equal(fs.statSync(file).mode & 0o077, 0);
});

test('the token for other devices opens the API too', async () => {
  process.env.MAJORDOMO_TOKEN = 'remote-token';
  assert.ok(access.validKey('remote-token'));
  delete process.env.MAJORDOMO_TOKEN;
  assert.ok(!access.validKey('remote-token'));
});
