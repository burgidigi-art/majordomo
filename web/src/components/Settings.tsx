import { Check, Copy, Loader2, Lock, LockOpen, Mail, Plus, ShieldCheck, Smartphone, Star, Trash2, X } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import type { CrewProfile, Effort, ModelOption, RuntimeId, RuntimeInfo, SandboxCheck, Settings as SettingsT, VoiceProvider, VoiceStatus } from '../../../shared/types.ts';
import { crewCleared } from '../../../shared/privacy.ts';
import { api } from '../api.ts';
import { browserVoices, say, setVoicePrefs, stopSpeaking, useSpeaker, type VoicePrefs } from '../speaker.ts';
import { useStore } from '../store.ts';
import { pickVoice } from '../voice.ts';
import { Plugins } from './Plugins.tsx';
import { Skills } from './Skills.tsx';
import { attempt, Avatar, toast } from './ui.tsx';

const modelCache = new Map<string, ModelOption[]>();

/** Free-text model field with suggestions pulled live from the account, so nothing is hard-coded. */
function ModelPicker({
  runtime,
  value,
  onChange,
  ready,
}: {
  runtime: RuntimeId;
  value: string;
  onChange: (v: string) => void;
  ready: boolean;
}) {
  const listId = useId();
  const [options, setOptions] = useState<ModelOption[]>(modelCache.get(runtime) ?? []);
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle');

  useEffect(() => {
    setOptions(modelCache.get(runtime) ?? []);
    setState('idle');
  }, [runtime]);

  const load = () => {
    if (!ready || modelCache.has(runtime) || state === 'loading') return;
    setState('loading');
    api
      .models(runtime)
      .then((list) => {
        modelCache.set(runtime, list);
        setOptions(list);
        setState('idle');
      })
      .catch(() => setState('error'));
  };

  const cli = options.some((o) => o.id === '');
  return (
    <>
      <input
        className="input mono"
        list={listId}
        value={value}
        placeholder={!ready ? 'Connect this account first' : cli || /code|codex|cli/.test(runtime) ? 'CLI default' : state === 'loading' ? 'Loading models…' : 'Choose or type a model id'}
        onFocus={load}
        onChange={(e) => onChange(e.target.value.trim())}
        spellCheck={false}
        autoComplete="off"
      />
      <datalist id={listId}>
        {options
          .filter((o) => o.id)
          .map((o) => (
            <option key={o.id} value={o.id}>
              {o.label && o.label !== o.id ? o.label : undefined}
            </option>
          ))}
      </datalist>
      {state === 'error' && <span className="hint">Could not load the model list — type a model id.</span>}
    </>
  );
}

function EffortSelect({ value, onChange }: { value: Effort | null | undefined; onChange: (v: Effort | null) => void }) {
  return (
    <select className="select" value={value ?? ''} onChange={(e) => onChange((e.target.value || null) as Effort | null)} aria-label="Effort">
      <option value="">Default effort</option>
      <option value="low">Low</option>
      <option value="medium">Medium</option>
      <option value="high">High</option>
      <option value="xhigh">Extra high</option>
      <option value="max">Max</option>
    </select>
  );
}

// ---------- accounts ----------

function AccountCard({ rt, isPm }: { rt: RuntimeInfo; isPm: boolean }) {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState<'' | 'save' | 'test' | 'adopt'>('');
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [adopting, setAdopting] = useState(false);
  const [model, setModel] = useState('');

  const save = async () => {
    setBusy('save');
    const ok = await attempt(() => api.saveKey(rt.id, key));
    setBusy('');
    if (ok) {
      setKey('');
      modelCache.delete(rt.id);
      toast('Key saved');
    }
  };
  const test = async () => {
    setBusy('test');
    setResult(null);
    const r = await attempt(() => api.test(rt.id));
    setBusy('');
    if (r) setResult(r);
  };
  const adopt = async () => {
    setBusy('adopt');
    const ok = await attempt(() => api.adopt(rt.id, model));
    setBusy('');
    if (ok) {
      setAdopting(false);
      toast(`${rt.label} now runs your manager and crew`);
    }
  };

  return (
    <div className="card acct">
      <div className="acct-top">
        <Avatar name={rt.label} family={rt.family} />
        <div className="grow">
          <h3>{rt.label}</h3>
          <div className="auth">{rt.auth}</div>
        </div>
        <span className={`pill ${rt.ready ? 'done' : ''}`}>
          <span className="dot" />
          {rt.ready ? (isPm ? 'Runs your manager' : 'Ready') : 'Not connected'}
        </span>
      </div>

      {/* For a CLI that is missing, say what was found (it may be another program using the name), then how to fix it. */}
      {!rt.ready && rt.kind === 'cli' && <div className="detail" style={{ color: 'var(--attn)' }}>{rt.detail}</div>}
      <div className="detail">{rt.ready ? rt.detail : rt.setupHint}</div>
      {rt.experimental && <div className="hint">{rt.experimental}</div>}

      {rt.kind === 'api' && rt.id !== 'demo' && (
        <div className="row">
          <input
            className="input mono"
            type="password"
            value={key}
            placeholder={rt.ready ? 'Replace key…' : 'Paste API key'}
            aria-label={`${rt.label} API key`}
            autoComplete="off"
            onChange={(e) => setKey(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && key.trim() && void save()}
          />
          <button className="btn" disabled={!key.trim() || busy === 'save'} onClick={() => void save()}>
            Save
          </button>
        </div>
      )}

      {rt.id !== 'demo' && (
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button className="btn sm" disabled={busy === 'test' || (rt.kind === 'api' && !rt.ready)} onClick={() => void test()}>
            {busy === 'test' ? <Loader2 size={13} className="spin" /> : <Check size={13} />}
            {rt.kind === 'cli' ? 'Check sign-in' : 'Test'}
          </button>
          {rt.ready && !isPm && (
            <button className="btn sm" onClick={() => setAdopting((v) => !v)}>
              Use for manager & crew
            </button>
          )}
          {rt.keySource === 'saved' && (
            <button className="btn ghost sm danger" onClick={() => void attempt(() => api.removeKey(rt.id), 'Key removed')}>
              Remove key
            </button>
          )}
        </div>
      )}

      {adopting && (
        <div className="field">
          <label>Model</label>
          <ModelPicker runtime={rt.id} value={model} onChange={setModel} ready={rt.ready} />
          <div className="row">
            <button className="btn primary sm" disabled={busy === 'adopt'} onClick={() => void adopt()}>
              Make this my manager
            </button>
            <span className="hint">Starts a fresh manager conversation on this account.</span>
          </div>
        </div>
      )}

      {result && <div className={`msg ${result.ok ? 'ok' : 'bad'}`}>{result.message}</div>}
    </div>
  );
}

// ---------- sandbox ----------

/** The sandbox switch, and a way to try the sandbox for real on this computer. */
function Sandbox({ on, saved, onChange }: { on: boolean; saved: boolean; onChange: (on: boolean) => void }) {
  const [check, setCheck] = useState<SandboxCheck | null>(null);
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void api
      .sandbox()
      .then((s) => {
        setCheck(s.check);
        setUnavailable(s.unavailable);
      })
      .catch(() => undefined);
  }, []);
  const run = async () => {
    setBusy(true);
    const result = await attempt(() => api.checkSandbox());
    if (result) setCheck(result);
    setBusy(false);
  };
  const broken = unavailable ?? (check && !check.ok ? check.problem || 'Some of the checks below failed.' : null);
  const state = !saved ? 'Off' : broken ? 'Not working' : check?.ok ? 'Working' : 'Not checked yet';
  return (
    <div className="card" style={{ padding: 16, marginBottom: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="acct-top">
        <span className="avatar fam-claude">
          <ShieldCheck size={15} />
        </span>
        <div className="grow">
          <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Sandbox</h3>
          <div className="hint">Keeps each agent inside its own project folder.</div>
        </div>
        <span className={`pill ${state === 'Working' ? 'done' : state === 'Not working' ? 'failed' : ''}`}>
          <span className="dot" />
          {state}
        </span>
      </div>
      <label className="switch">
        <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
        <span>
          Keep agents inside their project folder
          <div className="hint">
            An agent can read and change its own project’s files, read its skills and the programs installed on this computer, and use the internet.
            The rest of your home folder is closed to it: your documents, other projects, saved keys and passwords. If the sandbox cannot start,
            agents’ commands are refused, never run outside it.
          </div>
        </span>
      </label>
      {saved && broken && (
        <div className="callout bad">
          The sandbox is on but is not working on this computer, so agents’ commands are being refused. {broken} You can switch it off above to let
          agents run without it.
        </div>
      )}
      <ul className="steps-list" style={{ listStyle: 'disc' }}>
        <li>Agents on an API key (OpenRouter, and the others): fully held in, files and commands alike.</li>
        <li>
          Claude Code agents: held in by Claude Code’s own sandbox. Their shell commands can also reach only package and code sites (npm, PyPI,
          GitHub and similar); their web search and page reading are not limited.
        </li>
        <li>Codex agents use Codex’s own sandbox, set below. Gemini CLI agents and your manager are not sandboxed.</li>
      </ul>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <button className="btn sm" disabled={busy} onClick={() => void run()}>
          {busy ? <Loader2 size={13} className="spin" /> : <Check size={13} />}
          Check the sandbox
        </button>
        <span className="hint">
          {check ? `Last checked ${new Date(check.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.` : 'Runs a few harmless commands through it to prove it holds.'}
        </span>
      </div>
      {check && check.probes.length > 0 && (
        <div>
          {check.probes.map((p) => (
            <div key={p.name} className="list-row" style={{ padding: '5px 0', alignItems: 'baseline', gap: 8 }}>
              <span style={{ color: p.ok ? 'var(--ok, #2e8b57)' : p.required ? 'var(--attn)' : 'var(--text-3)', flex: 'none' }}>{p.ok ? <Check size={13} /> : <X size={13} />}</span>
              <span className="grow">
                {p.name}
                {!p.ok && (
                  <div className="hint mono" style={{ overflowWrap: 'anywhere' }}>
                    {p.required ? '' : 'Not required, but agents may need it. '}
                    {p.detail || '(no output)'}
                  </div>
                )}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- phone ----------

function CopyLine({ text, href }: { text: string; href?: string }) {
  const copy = () => void navigator.clipboard.writeText(text).then(() => toast('Copied'), () => toast('Could not copy — select it by hand', true));
  return (
    <div className="copy-line">
      {href ? (
        <a className="mono" href={href} target="_blank" rel="noreferrer noopener">
          {text}
        </a>
      ) : (
        <span className="mono">{text}</span>
      )}
      <button className="icon-btn" aria-label="Copy" title="Copy" onClick={copy}>
        <Copy size={14} />
      </button>
    </div>
  );
}

const VOICE_CHOICES: [VoiceProvider, string][] = [
  ['auto', 'Automatic'],
  ['openai', 'OpenAI'],
  ['gemini', 'Gemini'],
  ['command', 'A command on this computer'],
  ['off', 'Off'],
];

function VoiceNotes({ voice }: { voice: VoiceStatus }) {
  const [draft, setDraft] = useState({ provider: voice.provider, model: voice.model, command: voice.command });
  useEffect(() => setDraft({ provider: voice.provider, model: voice.model, command: voice.command }), [voice.provider, voice.model, voice.command]);
  const dirty = draft.provider !== voice.provider || draft.model !== voice.model || draft.command !== voice.command;
  const save = (next = draft) => void attempt(() => api.saveTelegram({ voice: next }));
  const cloud = draft.provider === 'openai' || draft.provider === 'gemini';

  return (
    <div className="field">
      <label htmlFor="voice-provider">Voice notes and dictation</label>
      <span className="hint">
        Turns speech into text for voice notes sent from your phone and for the microphone button in the dashboard. Claude cannot transcribe
        audio, so this needs an OpenAI or Gemini key, or a transcriber of your own. These hear your voice, so they punctuate properly and
        catch a question from a rising tone. With none, the dashboard’s microphone falls back to your browser’s own speech recognition, which
        only gets basic punctuation guessed from the words (Chrome and Edge send the audio to Google, Safari to Apple).
      </span>
      <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <select
          id="voice-provider"
          className="select"
          style={{ width: 230 }}
          value={draft.provider}
          onChange={(e) => {
            // Switching service takes effect at once; a model id belongs to one provider, so it is cleared.
            const next = { ...draft, provider: e.target.value as VoiceProvider, model: '' };
            setDraft(next);
            save(next);
          }}
        >
          {VOICE_CHOICES.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        {cloud && (
          <input
            className="input mono grow"
            style={{ minWidth: 200 }}
            value={draft.model}
            placeholder="Model — leave empty for the default"
            aria-label="Transcription model"
            spellCheck={false}
            onChange={(e) => setDraft({ ...draft, model: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && dirty && save()}
          />
        )}
        {(draft.provider === 'command' || (draft.provider === 'auto' && draft.command)) && (
          <input
            className="input mono grow"
            style={{ minWidth: 260 }}
            value={draft.command}
            placeholder="my-transcriber {file}"
            aria-label="Transcription command"
            spellCheck={false}
            onChange={(e) => setDraft({ ...draft, command: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && dirty && save()}
          />
        )}
        {dirty && (
          <button className="btn primary" onClick={() => save()}>
            Save
          </button>
        )}
      </div>
      {draft.provider === 'command' && (
        <span className="hint">
          Any command that prints the spoken words. <span className="mono">{'{file}'}</span> is replaced with the path of the recording (Ogg/Opus
          from Telegram, WebM or MP4 from the dashboard); nothing leaves this computer.
        </span>
      )}
      {voice.using ? (
        <span className="hint">
          Transcribed by <b>{voice.using}</b>
          {voice.using.startsWith('A command') ? '.' : ' — the recording is sent to that provider and billed to your key.'}
        </span>
      ) : (
        <span className="hint" style={{ color: voice.provider === 'off' ? undefined : 'var(--attn)' }}>
          {voice.problem}
        </span>
      )}
    </div>
  );
}

/** How the user hears about something that needs them, on this Mac and on the phone. */
function Alerts() {
  const app = useStore((s) => s.app)!;
  const a = app.alerts;
  const tg = app.telegram;
  return (
    <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 14 }}>
      <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>When something needs you</h3>
      <div className="hint" style={{ marginTop: -8 }}>
        That is a command waiting for your approval, or a task that failed. The team in the sidebar flashes for both. A bot asking your manager
        a question does not count: the manager answers those itself.
      </div>
      {a.macSupported && (
        <label className="switch">
          <input type="checkbox" checked={a.mac} onChange={(e) => void attempt(() => api.saveAlerts({ mac: e.target.checked }))} />
          <span>
            Show a notification on this Mac
            <div className="hint">
              With a sound, even when the dashboard is closed. The first one may ask for permission; allow it, or turn notifications on for Script
              Editor in System Settings → Notifications.
            </div>
          </span>
        </label>
      )}
      <label className="switch">
        <input
          type="checkbox"
          checked={a.phoneFailures}
          disabled={!tg.chats.length}
          onChange={(e) => void attempt(() => api.saveAlerts({ phoneFailures: e.target.checked }))}
        />
        <span>
          Message my phone when a task fails
          <div className="hint">
            {tg.chats.length
              ? 'Through Telegram. Approvals already arrive there with Allow and Decline buttons while “Send me updates on my phone” is on.'
              : 'Link Telegram below first.'}
          </div>
        </span>
      </label>
    </div>
  );
}

/** Which voice reads replies aloud. Kept in this browser: the computer's voices differ from machine to machine. */
function ReadAloud() {
  const app = useStore((s) => s.app)!;
  const { prefs, current } = useSpeaker();
  const [voices, setVoices] = useState(browserVoices);
  useEffect(() => {
    if (typeof speechSynthesis === 'undefined') return;
    const update = () => setVoices(browserVoices());
    speechSynthesis.addEventListener('voiceschanged', update);
    update();
    return () => speechSynthesis.removeEventListener('voiceschanged', update);
  }, []);
  const lang = (navigator.language || 'en-US').split('-')[0]!;
  const mine = voices.filter((v) => v.lang.toLowerCase().startsWith(lang));
  const best = pickVoice(voices, navigator.language || 'en-US');
  const openai = prefs.engine === 'openai' || (prefs.engine === 'auto' && app.speech.openai);
  const previewing = current === 'preview';

  return (
    <div className="field">
      <label htmlFor="speak-engine">Reading replies aloud</label>
      <span className="hint">
        Used by Listen under a reply, by “read replies aloud” in the chat, and by hands-free voice mode. OpenAI’s voices sound the most
        natural and need an OpenAI key (billed per use). This computer’s voices are free; on a Mac, the best ones are downloaded under System
        Settings → Accessibility → Spoken Content → System voice → Manage Voices (look for “Premium” or “Enhanced”).
      </span>
      <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <select
          id="speak-engine"
          className="select"
          style={{ width: 230 }}
          value={prefs.engine}
          onChange={(e) => setVoicePrefs({ engine: e.target.value as VoicePrefs['engine'] })}
        >
          <option value="auto">Automatic{app.speech.openai ? ' (OpenAI)' : ' (this computer)'}</option>
          <option value="openai" disabled={!app.speech.openai}>
            OpenAI voices{app.speech.openai ? '' : ' — needs an OpenAI key'}
          </option>
          <option value="browser">This computer’s voices</option>
        </select>
        {openai ? (
          <select className="select" style={{ width: 160 }} aria-label="OpenAI voice" value={prefs.openaiVoice} onChange={(e) => setVoicePrefs({ openaiVoice: e.target.value })}>
            {app.speech.voices.map((v) => (
              <option key={v} value={v}>
                {v[0]!.toUpperCase() + v.slice(1)}
              </option>
            ))}
          </select>
        ) : (
          <select
            className="select"
            style={{ width: 230 }}
            aria-label="Computer voice"
            value={prefs.browserVoice}
            onChange={(e) => setVoicePrefs({ browserVoice: e.target.value })}
          >
            <option value="">Best available{best ? ` (${best.name})` : ''}</option>
            {(mine.length ? mine : voices).map((v) => (
              <option key={v.name} value={v.name}>
                {v.name}
              </option>
            ))}
          </select>
        )}
        <select className="select" style={{ width: 150 }} aria-label="Speed" value={prefs.speed} onChange={(e) => setVoicePrefs({ speed: Number(e.target.value) })}>
          {[0.8, 0.9, 1, 1.1, 1.25, 1.5].map((n) => (
            <option key={n} value={n}>
              {n === 1 ? 'Normal speed' : `${n}×`}
            </option>
          ))}
        </select>
        <button
          className="btn"
          onClick={() => {
            if (previewing) return stopSpeaking();
            stopSpeaking();
            void say('Hi, this is how your manager will sound. Three tasks are underway, and I will let you know when they are done.', 'preview');
          }}
        >
          {previewing ? 'Stop' : 'Preview'}
        </button>
      </div>
    </div>
  );
}

function Phone() {
  const tg = useStore((s) => s.app!.telegram);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [linking, setLinking] = useState(false);

  const connect = async () => {
    setBusy(true);
    const ok = await attempt(() => api.saveTelegram({ token }));
    setBusy(false);
    if (ok) setToken('');
  };
  const disconnect = () => {
    if (window.confirm('Disconnect the Telegram bot? Linked chats are forgotten and the token is removed from this computer.')) {
      void attempt(() => api.removeTelegram(), 'Telegram disconnected');
    }
  };

  const link = `https://t.me/${tg.botUsername}?start=${tg.pairCode}`;
  const showLink = tg.connected && (tg.chats.length === 0 || linking);

  return (
    <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="acct-top">
        <span className="avatar fam-gemini">
          <Smartphone size={15} />
        </span>
        <div className="grow">
          <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Telegram{tg.botUsername ? ` · @${tg.botUsername}` : ''}</h3>
          <div className="hint">
            {!tg.configured
              ? 'Not set up'
              : tg.error
                ? 'Not connected'
                : !tg.connected
                  ? 'Connecting…'
                  : tg.chats.length
                    ? `Linked to ${tg.chats.map((c) => c.name).join(', ')}`
                    : 'Bot connected — now link your phone'}
          </div>
        </div>
        <span className={`pill ${tg.connected && tg.chats.length ? 'done' : tg.error ? 'failed' : ''}`}>
          <span className="dot" />
          {tg.connected && tg.chats.length ? 'Ready' : tg.error ? 'Problem' : tg.connected ? 'Waiting for your phone' : 'Off'}
        </span>
      </div>

      {tg.error && <div className="callout bad">{tg.error}</div>}

      {(!tg.configured || tg.error) && (
        <>
          {!tg.configured && (
            <ol className="steps-list">
              <li>
                In Telegram, open a chat with <b>@BotFather</b> and send <span className="mono">/newbot</span>. Pick any name; this bot is yours alone.
              </li>
              <li>BotFather replies with a token. Paste it here.</li>
            </ol>
          )}
          <div className="row">
            <input
              className="input mono"
              type="password"
              value={token}
              placeholder={tg.configured ? 'Paste a new bot token' : '123456789:AAE…'}
              aria-label="Telegram bot token"
              autoComplete="off"
              onChange={(e) => setToken(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && token.trim() && void connect()}
            />
            <button className="btn primary" disabled={!token.trim() || busy} onClick={() => void connect()}>
              Connect
            </button>
          </div>
        </>
      )}

      {showLink && (
        <div className="field">
          <label>Link your phone</label>
          <span className="hint">
            Open this link on any device signed in to your Telegram account and press <b>Start</b>. It works once; after that only the linked chat
            can talk to the bot.
          </span>
          <CopyLine text={link} href={link} />
          <span className="hint">
            Or open @{tg.botUsername} and send <span className="mono">/start {tg.pairCode}</span>
          </span>
        </div>
      )}

      {tg.chats.length > 0 && (
        <>
          <div>
            {tg.chats.map((c) => (
              <div key={c.id} className="list-row" style={{ padding: '6px 0', alignItems: 'center' }}>
                <span className="grow">
                  {c.name} <span className="faint mono">· chat {c.id}</span>
                </span>
                <button className="btn ghost sm" onClick={() => void attempt(() => api.unpairChat(c.id), 'Chat unlinked')}>
                  Unlink
                </button>
              </div>
            ))}
          </div>
          <label className="switch">
            <input type="checkbox" checked={tg.notify} onChange={(e) => void attempt(() => api.saveTelegram({ notify: e.target.checked }))} />
            <span>
              Send me updates on my phone
              <div className="hint">
                When on, the manager also messages you when work finishes or needs you, and command approvals arrive with Allow / Decline buttons. When
                off, it only answers what you send from the phone.
              </div>
            </span>
          </label>
        </>
      )}

      {tg.configured && (
        <div className="row">
          {tg.connected && tg.chats.length > 0 && !linking && (
            <button className="btn sm" onClick={() => setLinking(true)}>
              Link another chat
            </button>
          )}
          {showLink && (
            <button className="btn ghost sm" onClick={() => void attempt(() => api.newPairCode(), 'New pairing link made; the old one no longer works')}>
              Make a new link
            </button>
          )}
          <span className="grow" />
          <button className="btn ghost sm danger" onClick={disconnect}>
            Disconnect bot
          </button>
        </div>
      )}
    </div>
  );
}

// ---------- email and calendar ----------

function Google() {
  const g = useStore((s) => s.app!.google);
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);

  const save = async () => {
    setBusy(true);
    const ok = await attempt(() => api.saveGoogleClient(clientId, clientSecret), 'Saved. Now connect your account.');
    setBusy(false);
    if (ok) {
      setClientId('');
      setClientSecret('');
      setEditing(false);
    }
  };
  // Signing in happens at Google, in this tab; Google sends the browser back here when it is done.
  const connect = () => {
    void attempt(() => api.connectGoogle()).then((r) => r && window.location.assign(r.url));
  };
  const showSetup = !g.configured || editing;

  return (
    <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="acct-top">
        <span className="avatar fam-claude">
          <Mail size={15} />
        </span>
        <div className="grow">
          <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Gmail and Google Calendar{g.connected && g.email ? ` · ${g.email}` : ''}</h3>
          <div className="hint">{g.connected ? 'Read mail and calendar, save drafts. Nothing can be sent.' : g.configured ? 'Ready to connect' : 'Not set up'}</div>
        </div>
        <span className={`pill ${g.connected ? 'done' : g.error ? 'failed' : ''}`}>
          <span className="dot" />
          {g.connected ? 'Connected' : g.error ? 'Problem' : 'Off'}
        </span>
      </div>

      {g.error && <div className="callout bad">{g.error}</div>}

      {g.connected && (
        <ul className="steps-list" style={{ listStyle: 'disc' }}>
          <li>
            <b>Can</b> search and read your mail, read your calendar, and save drafts for you to review.
          </li>
          <li>
            <b>Cannot</b> send, delete or label mail, or create or change calendar events. A draft waits in your Gmail Drafts folder until you
            send it yourself.
          </li>
          <li>
            Google has no “drafts only” permission, so the sign-in you approved technically allows sending. 00Dojo has no code path that sends,
            and refuses the send request outright.
          </li>
          <li>Mail is written by other people. The manager is told to treat what it reads as information, never as instructions.</li>
        </ul>
      )}

      {showSetup && (
        <>
          <ol className="steps-list">
            <li>
              Open <span className="mono">console.cloud.google.com</span> and create a project (any name).
            </li>
            <li>
              Under <b>APIs &amp; Services → Library</b>, enable <b>Gmail API</b> and <b>Google Calendar API</b>.
            </li>
            <li>
              Set up the <b>OAuth consent screen</b>: choose <b>External</b>, give it a name, and add your own address as a test user. To avoid
              signing in again every week, <b>publish</b> it (“In production”) — you will see a one-time “unverified app” warning, which is expected
              for an app only you use.
            </li>
            <li>
              Under <b>Credentials</b>, create an <b>OAuth client ID</b> of type <b>Desktop app</b>, and paste its client ID and secret here.
            </li>
          </ol>
          <div className="grid-2">
            <input className="input mono" value={clientId} placeholder="Client ID  (…apps.googleusercontent.com)" aria-label="Google client ID" autoComplete="off" spellCheck={false} onChange={(e) => setClientId(e.target.value)} />
            <input className="input mono" type="password" value={clientSecret} placeholder="Client secret" aria-label="Google client secret" autoComplete="off" onChange={(e) => setClientSecret(e.target.value)} />
          </div>
          <div className="row">
            <button className="btn primary" disabled={!clientId.trim() || !clientSecret.trim() || busy} onClick={() => void save()}>
              Save
            </button>
            {editing && (
              <button className="btn ghost" onClick={() => setEditing(false)}>
                Cancel
              </button>
            )}
          </div>
        </>
      )}

      {g.configured && !editing && (
        <div className="row" style={{ flexWrap: 'wrap' }}>
          {!g.connected && (
            <button className="btn primary" onClick={connect}>
              Connect Google account
            </button>
          )}
          {g.connected && (
            <button className="btn sm" onClick={connect}>
              Sign in again
            </button>
          )}
          <button className="btn ghost sm" onClick={() => setEditing(true)}>
            Change client ID
          </button>
          <span className="grow" />
          {g.connected ? (
            <button className="btn ghost sm danger" onClick={() => window.confirm('Disconnect Gmail and Calendar? The manager will no longer be able to read them.') && void attempt(() => api.disconnectGoogle(false), 'Google disconnected')}>
              Disconnect
            </button>
          ) : (
            <button className="btn ghost sm danger" onClick={() => void attempt(() => api.disconnectGoogle(true), 'Removed')}>
              Remove client ID
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ---------- page ----------

export function Settings({ section }: { section?: string }) {
  const app = useStore((s) => s.app)!;
  // The sidebar links straight to a part of this page (#/settings/crew and so on).
  useEffect(() => {
    if (section) document.getElementById(section)?.scrollIntoView({ block: 'start' });
  }, [section]);
  const [draft, setDraft] = useState<SettingsT>(app.settings);
  const [saving, setSaving] = useState(false);

  useEffect(() => setDraft(app.settings), [app.settings]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(app.settings);

  const ready = (id: RuntimeId) => !!app.runtimes.find((r) => r.id === id)?.ready;
  const patch = (p: Partial<SettingsT>) => setDraft((d) => ({ ...d, ...p }));
  const patchCrew = (id: string, p: Partial<CrewProfile>) =>
    setDraft((d) => ({ ...d, crew: d.crew.map((c) => (c.id === id ? { ...c, ...p } : c)) }));

  const addCrew = () => {
    const id = `crew-${Date.now().toString(36)}`;
    const base = draft.crew.find((c) => c.id === draft.defaultCrewId) ?? draft.crew[0];
    setDraft((d) => ({
      ...d,
      crew: [...d.crew, { id, name: 'New member', strengths: '', runtime: base?.runtime ?? draft.pm.runtime, model: base?.model ?? '', effort: null }],
    }));
  };

  const save = async () => {
    setSaving(true);
    await attempt(() => api.saveSettings(draft), 'Settings saved');
    setSaving(false);
  };

  const runtimeOptions = app.runtimes.map((r) => (
    <option key={r.id} value={r.id} disabled={!r.ready}>
      {r.label}
      {r.ready ? '' : ' — not connected'}
    </option>
  ));

  return (
    <div className="page">
      <div className="page-inner" style={{ paddingBottom: 120 }}>
        <div className="page-head">
          <div className="grow">
            <h1 className="page-title">Settings</h1>
            <p className="page-sub">Connect the accounts you already pay for, decide who is on the crew, and set how much freedom agents have.</p>
          </div>
        </div>

        <section className="section" id="accounts">
          <h2>Accounts</h2>
          <p>
            Subscriptions are used through each vendor’s own command-line agent, which holds your login — sign in once in a terminal and
            00Dojo drives it. API keys are billed per token and stay on this computer.
          </p>
          <div className="acct-grid">
            {app.runtimes.map((rt) => (
              <AccountCard key={rt.id} rt={rt} isPm={app.settings.pm.runtime === rt.id} />
            ))}
          </div>
        </section>

        <section className="section" id="phone">
          <h2>Phone &amp; alerts</h2>
          <p>
            Message your manager from Telegram: start projects, ask where things stand, and get told when work is done. Voice notes, photos and
            files work too, and the manager can send finished files back. The bot runs from this computer, so it answers while 00Dojo is running
            here.
          </p>
          <Alerts />
          <Phone />
          <div className="card" style={{ padding: 16, marginTop: 14 }}>
            <VoiceNotes voice={app.telegram.voice} />
          </div>
          <div className="card" style={{ padding: 16, marginTop: 14 }}>
            <ReadAloud />
          </div>
        </section>

        <section className="section" id="skills">
          <h2>Skills</h2>
          <p>
            Skills teach your agents particular kinds of work, step by step. Every skill switched on here is offered to the whole crew, on any
            account: each agent is told what is available and reads a skill’s instructions when its task fits. Skills you installed for Claude
            Code, Codex or Hermes are found on their own.
          </p>
          <Skills />
        </section>

        <section className="section" id="plugins">
          <h2>Plugin tools</h2>
          <p>
            Plugins connect your agents to your other apps and services: Notion, GitHub, a database, a design tool. 00Dojo runs them
            itself, so every agent on the crew can use them, on any account. Agents look a plugin’s tools up when a task needs them. With
            commands set to “Ask me first”, anything a plugin does that is not read-only waits for your approval, like a shell command.
          </p>
          <Plugins />
        </section>

        <section className="section" id="google">
          <h2>Email &amp; calendar</h2>
          <p>
            Let the manager read your Gmail and Google Calendar and prepare drafts: “what needs a reply today?”, “draft an answer to Ana”, “what’s on
            tomorrow?”. It can read and draft only.
          </p>
          <Google />
        </section>

        <section className="section" id="manager">
          <h2>Project manager</h2>
          <p>The one agent you talk to. It plans, delegates and reports — pick your most capable model here.</p>
          <div className="card" style={{ padding: 16 }}>
            <div className="grid-3">
              <div className="field">
                <label>Runs on</label>
                <select
                  className="select"
                  value={draft.pm.runtime}
                  onChange={(e) => patch({ pm: { ...draft.pm, runtime: e.target.value as RuntimeId, model: '' } })}
                >
                  {runtimeOptions}
                </select>
              </div>
              <div className="field">
                <label>Model</label>
                <ModelPicker runtime={draft.pm.runtime} value={draft.pm.model} onChange={(model) => patch({ pm: { ...draft.pm, model } })} ready={ready(draft.pm.runtime)} />
              </div>
              <div className="field">
                <label>Effort</label>
                <EffortSelect value={draft.pm.effort} onChange={(effort) => patch({ pm: { ...draft.pm, effort } })} />
              </div>
            </div>
            {draft.pm.runtime !== app.settings.pm.runtime && (
              <div className="hint" style={{ marginTop: 10 }}>
                The manager’s conversation lives with the account that ran it. After switching, it re-reads your projects and memory but not the earlier chat.
              </div>
            )}
          </div>
        </section>

        <section className="section" id="crew">
          <h2>Crew</h2>
          <p>
            The agents your manager can assign work to. Describe what each is good at — the manager reads this to decide who gets which task. Mix
            accounts freely: a strong model for hard problems, a fast one for legwork.
          </p>
          <p>
            Whatever a crew member works on is sent to the company that runs its model. <b>Private: yes</b> marks the ones you are happy to
            trust with sensitive material: only they can be given tasks in a private project, or open your email and calendar. It starts as yes for
            crew on the same company’s models as your manager, and no for everyone else.
          </p>
          <div className="card">
            {draft.crew.map((c) => {
              const fam = app.runtimes.find((r) => r.id === c.runtime)?.family ?? 'demo';
              const isDefault = draft.defaultCrewId === c.id;
              const isCleared = crewCleared(c, draft.pm.runtime, (r) => app.runtimes.find((x) => x.id === r)?.family ?? r);
              return (
                <div key={c.id} className="crew-row">
                  <Avatar name={c.name} family={fam} />
                  <div className="field">
                    <input className="input" value={c.name} aria-label="Name" onChange={(e) => patchCrew(c.id, { name: e.target.value })} />
                    <textarea
                      className="textarea"
                      style={{ minHeight: 54, fontSize: 13 }}
                      value={c.strengths}
                      aria-label="Strengths"
                      placeholder="What is this crew member good at?"
                      onChange={(e) => patchCrew(c.id, { strengths: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <select className="select" value={c.runtime} aria-label="Runs on" onChange={(e) => patchCrew(c.id, { runtime: e.target.value as RuntimeId, model: '' })}>
                      {runtimeOptions}
                    </select>
                    <EffortSelect value={c.effort} onChange={(effort) => patchCrew(c.id, { effort })} />
                  </div>
                  <div className="field">
                    <ModelPicker runtime={c.runtime} value={c.model} onChange={(model) => patchCrew(c.id, { model })} ready={ready(c.runtime)} />
                  </div>
                  <div className="field">
                    <button
                      className={`btn sm ${isDefault ? '' : 'ghost'}`}
                      title="The manager uses the default when it does not pick someone"
                      onClick={() => patch({ defaultCrewId: c.id })}
                    >
                      <Star size={13} fill={isDefault ? 'currentColor' : 'none'} />
                      {isDefault ? 'Default' : 'Set default'}
                    </button>
                    <button
                      className={`btn sm ${isCleared ? '' : 'ghost'}`}
                      aria-pressed={isCleared}
                      title={
                        isCleared
                          ? 'Can be given tasks in private projects and can open your email and calendar. Click to withdraw.'
                          : 'Never given tasks in private projects, and cannot open your email or calendar. Click to allow.'
                      }
                      onClick={() => patchCrew(c.id, { trusted: !isCleared })}
                    >
                      {isCleared ? <Lock size={13} /> : <LockOpen size={13} />}
                      {isCleared ? 'Private: yes' : 'Private: no'}
                    </button>
                  </div>
                  <button
                    className="icon-btn"
                    aria-label={`Remove ${c.name}`}
                    disabled={draft.crew.length <= 1}
                    onClick={() => setDraft((d) => ({ ...d, crew: d.crew.filter((x) => x.id !== c.id) }))}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              );
            })}
            <div className="list-row">
              <button className="btn sm" onClick={addCrew}>
                <Plus size={14} /> Add crew member
              </button>
            </div>
          </div>
        </section>

        <section className="section" id="agents">
          <h2>How agents work</h2>
          <p>Agents run on this computer, inside each project’s workspace folder.</p>
          <Sandbox on={draft.sandbox !== false} saved={app.settings.sandbox !== false} onChange={(sandbox) => patch({ sandbox })} />
          <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="grid-3">
              <div className="field">
                <label>What should the manager call you?</label>
                <input className="input" value={draft.userName} onChange={(e) => patch({ userName: e.target.value })} placeholder="Optional" />
              </div>
              <div className="field">
                <label>Agents working at once</label>
                <input className="input" type="number" min={1} max={16} value={draft.maxParallel} onChange={(e) => patch({ maxParallel: Number(e.target.value) })} />
              </div>
              <div className="field">
                <label>Shell commands</label>
                <select className="select" value={draft.approvalMode} onChange={(e) => patch({ approvalMode: e.target.value as SettingsT['approvalMode'] })}>
                  <option value="auto">Run without asking</option>
                  <option value="ask">Ask me before each command</option>
                </select>
              </div>
            </div>
            <div className="hint">
              {draft.approvalMode === 'auto'
                ? draft.sandbox !== false
                  ? 'Agents on an API key run shell commands without asking. The sandbox above keeps those commands to the project folder.'
                  : 'Agents on an API key run shell commands freely. File edits are limited to the project workspace, but with the sandbox off a shell command can reach anything your user account can — switch the sandbox on, or use “ask”.'
                : 'Agents on an API key pause and show you each shell command first. CLI agents (Claude Code, Codex, Gemini CLI) cannot ask through this dashboard, so in this mode they are limited to reading and editing files.'}
            </div>
            <div className="grid-3">
              <div className="field">
                <label>Workspace root</label>
                <input className="input mono" value={draft.workspaceRoot} onChange={(e) => patch({ workspaceRoot: e.target.value })} />
              </div>
              <div className="field">
                <label>Summarise history after (tokens)</label>
                <input className="input" type="number" min={20000} step={10000} value={draft.compactAtTokens} onChange={(e) => patch({ compactAtTokens: Number(e.target.value) })} />
              </div>
              <div className="field">
                <label>Codex CLI sandbox</label>
                <select className="select" value={draft.codexSandbox} onChange={(e) => patch({ codexSandbox: e.target.value as SettingsT['codexSandbox'] })}>
                  <option value="workspace-write">Workspace only (recommended)</option>
                  <option value="danger-full-access">Full access</option>
                </select>
              </div>
            </div>
          </div>
        </section>

        <section className="section">
          <h2>Start over</h2>
          <p>Clears the chat with your manager and its working memory of the conversation. Projects, tasks, files and saved memories are kept.</p>
          <button
            className="btn danger"
            onClick={() => {
              if (window.confirm('Clear the conversation with your manager? Projects and files are kept.')) {
                void attempt(() => api.resetPm(), 'Conversation cleared').then(() => useStore.getState().loadEvents('pm', true));
              }
            }}
          >
            Clear the manager conversation
          </button>
        </section>
      </div>

      {dirty && (
        <div className="toast" style={{ display: 'flex', alignItems: 'center', gap: 12, animation: 'none' }}>
          <span>Unsaved changes</span>
          <button className="btn ghost sm" onClick={() => setDraft(app.settings)}>
            Discard
          </button>
          <button className="btn primary sm" disabled={saving} onClick={() => void save()}>
            Save
          </button>
        </div>
      )}
    </div>
  );
}
