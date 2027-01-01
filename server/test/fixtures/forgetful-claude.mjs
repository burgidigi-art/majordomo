#!/usr/bin/env node
// Stands in for a Claude Code that has deleted its old conversations: resuming one fails just as the real
// program does (copied from 2.1.358), and a new one works. Records each prompt it is given.
import fs from 'node:fs';
if (process.argv.includes('--version')) {
  console.log('2.1.400 (Claude Code)');
  process.exit(0);
}
const out = (o) => process.stdout.write(`${JSON.stringify(o)}\n`);
let prompt = '';
process.stdin.on('data', (b) => (prompt += b));
process.stdin.on('end', () => {
  const at = process.argv.indexOf('--resume');
  const resume = at > 0 ? process.argv[at + 1] : '';
  fs.appendFileSync(process.env.FORGETFUL_LOG, `${JSON.stringify({ resume, prompt })}\n`);
  if (resume === 'broken') {
    out({ type: 'result', subtype: 'error_during_execution', is_error: true, errors: ['Something else went wrong'] });
    process.exitCode = 1;
  } else if (resume && resume !== 'new-session') {
    out({ type: 'result', subtype: 'error_during_execution', is_error: true, num_turns: 0, session_id: resume, usage: {} });
    process.stderr.write(`No conversation found with session ID: ${resume}\n`);
    process.exitCode = 1;
  } else {
    out({ type: 'system', subtype: 'init', session_id: 'new-session', model: 'claude-opus-5-5' });
    out({ type: 'result', subtype: 'success', session_id: 'new-session', result: 'Hello again.', usage: { input_tokens: 10, output_tokens: 2 } });
  }
});
