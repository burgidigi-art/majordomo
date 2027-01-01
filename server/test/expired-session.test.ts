import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { tempHome, until } from './helpers.ts';

const home = tempHome();
const log = path.join(home, 'prompts.log');
process.env.FORGETFUL_LOG = log;
process.env.MAJORDOMO_CLAUDE_BIN = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'forgetful-claude.mjs');

const db = await import('../db.ts');
const settings = await import('../settings.ts');
const { orch, runner } = await import('../orchestrator.ts');
settings.saveSettings({ ...settings.getSettings(), pm: { runtime: 'claude-code', model: '', effort: null } });
const calls = () => fs.readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { resume: string; prompt: string });
const say = async (text: string) => {
  orch.chat(text);
  await until(() => !runner.isBusy('pm') && !runner.queued('pm'));
};
const last = () => db.events.list('pm').at(-1)!;

test('a manager whose conversation Claude Code has deleted carries on in a new one, caught up', async () => {
  db.events.insert('pm', 'user', { from: 'user', text: 'My sister is called Ana' });
  db.events.insert('pm', 'text', { text: 'Noted, Ana.' });
  db.kvSet('session:pm', 'deleted-long-ago');
  db.kvSet('session-rt:pm', 'claude-code');

  await say('What is her name?');
  const [tried, fresh] = calls();
  assert.equal(tried!.resume, 'deleted-long-ago');
  assert.equal(fresh!.resume, '');
  assert.match(fresh!.prompt, /<earlier_conversation>[\s\S]*User: My sister is called Ana\n\nYou: Noted, Ana\./);
  assert.equal(fresh!.prompt.split('What is her name?').length, 2, 'the new message is given once, not repeated in the recap');
  const seen = db.events.list('pm');
  assert.ok(!seen.some((e) => e.type === 'error'));
  assert.ok(seen.some((e) => e.type === 'notice' && /expired/.test(e.data.text)));

  await say('Thanks');
  assert.equal(calls().length, 3);
  assert.equal(calls()[2]!.resume, 'new-session', 'and the new conversation is the one continued from then on');
});

test('any other failure is reported with its reason, and is not retried', async () => {
  db.kvSet('session:pm', 'broken');
  const before = calls().length;
  await say('hi');
  assert.equal(calls().length, before + 1);
  assert.deepEqual([last().type, last().data.message], ['error', 'Something else went wrong']);
});
