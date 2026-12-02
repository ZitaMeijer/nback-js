import baseConfig, { mergeConfig } from './config.js';
import { cellsOf, makeBlock } from './engine/sequence.js';
import { decide, nextN } from './engine/level.js';
import { createBackend } from './data/index.js';
import { createTrialQueue } from './data/queue.js';
import { uuid } from './data/storage.js';
import { preloadAudio, play } from './ui/audio.js';
import { $, render, fill } from './ui/dom.js';
import * as screens from './ui/screens.js';
import { gridTrial } from './ui/grid.js';

const params = new URLSearchParams(location.search);
const DEBUG = params.has('debug');
const DRAGONS = ['Emeralion 5', 'Dracor 6', 'Cindri 7', 'Dandelion 8', 'Herbion 9', 'Thornscale 10', 'Leafdrake 11', 'Aqualis 14'].map((n) => `static/${n}.png`);
const dragonFor = (n) => DRAGONS[Math.min(n, DRAGONS.length) - 1];

async function boot() {
  let config = baseConfig;
  if (DEBUG) config = mergeConfig(config, config.debug);
  if (params.get('backend') === 'local') config = mergeConfig(config, { backend: { type: 'local' } });
  if (params.get('api')) config = mergeConfig(config, { backend: { type: 'rest', url: params.get('api') } });
  if (params.get('study')) config = mergeConfig(config, { backend: { studyCode: params.get('study') } });
  const lang = config.languages.includes(params.get('lang')) ? params.get('lang') : config.language;
  const strings = (await import(`./i18n/${lang}.js`)).default;
  document.documentElement.lang = lang;
  const backend = createBackend(config, { firstStage: config.task.startN });
  preloadAudio();
  await screens.fullscreenPrompt(strings);
  await backend.init();
  let user = await backend.restore();
  if (!user) user = await screens.loginScreen({ strings, backend, language: lang, studyCodeRequired: backend.requiresStudyCode });
  const p = { keyMatch: config.task.keys.match.toUpperCase(), keyNo: config.task.keys.nomatch.toUpperCase(), minutes: Math.round(config.session.durationSec / 60) };
  if (user.isNew) for (const t of strings.intro) await screens.professor({ html: fill(t, p), image: dragonFor(1), button: strings.ui.continue });
  else await screens.professor({ html: strings.welcomeBack, image: dragonFor(1), button: strings.ui.continue });
  await screens.professor({ html: fill(strings.instructions, p), button: strings.ui.beginTraining });
  const result = await runSession({ config, strings, lang, backend, user });
  $('#header').hidden = true; $('#session-footer').hidden = true;
  await backend.logout();
  await screens.professor({ html: strings.ending, image: dragonFor(result.maxN) });
}

async function runSession({ config, strings, lang, backend, user }) {
  const T = config.task, cells = cellsOf(T), sessionId = uuid();
  backend.startSession({ id: sessionId, stage: T.startN, language: lang, startedAt: new Date().toISOString(), userAgent: navigator.userAgent, screen: `${screen.width}x${screen.height}`, viewport: `${innerWidth}x${innerHeight}`, debug: DEBUG }).catch((e) => console.warn(e));
  const queue = createTrialQueue(backend, { username: user.username, batchSize: config.data.batchSize, flushIntervalMs: config.data.flushIntervalMs });
  queue.start();
  const unload = (e) => { e.preventDefault(); e.returnValue = strings.ui.unloadWarning; return strings.ui.unloadWarning; };
  addEventListener('beforeunload', unload);
  $('#header').hidden = false; $('#session-footer').hidden = false;
  const deadline = Date.now() + config.session.durationSec * 1000;
  const tick = () => {
    const left = Math.max(0, deadline - Date.now());
    $('#session-timer-bar').style.width = `${((config.session.durationSec * 1000 - left) / (config.session.durationSec * 10))}%`;
    $('#session-countdown').textContent = left > 0 ? fill(strings.ui.minutesLeft, { n: Math.ceil(left / 60000) }) : strings.ui.finished;
  };
  tick(); const clock = setInterval(tick, 1000);

  let n = T.startN, maxN = n, block = 0, seq = 0, blocks = 0, pendingProgress = null;
  while (Date.now() < deadline) { // a started stage is always finished
    block++;
    const dragon = dragonFor(n);
    $('#current-character').src = dragon;
    $('#level-display').textContent = fill(strings.header.level, { n });
    const sequence = makeBlock({ n, cells, scorable: T.scorable, targetShare: T.targetShare });
    let errors = 0;
    for (let i = 0; i < sequence.length; i++) {
      const s = sequence[i], back = i >= n ? sequence[i - n].cell : null;
      const isMatch = back ? (s.cell.id === back.id ? 1 : 0) : null;
      const expected = s.scorable ? (isMatch ? 'match' : 'nomatch') : null;
      const shownAt = new Date().toISOString();
      const r = await gridTrial({ cells, cell: s.cell, dragon, stimulusMs: T.stimulusMs, itiMs: T.itiMs, keys: T.keys, strings, autoAnswer: DEBUG ? expected : null });
      const correct = s.scorable ? (r.response === expected ? 1 : 0) : null; // no response counts as incorrect
      if (s.scorable && !correct) errors++;
      const last = i === sequence.length - 1;
      seq++;
      queue.push({
        sessionId, seq, userId: user.id, username: user.username, n, block, trialInBlock: i + 1, scorable: s.scorable ? 1 : 0,
        cell: s.cell.id, col: s.cell.col, row: s.cell.row, isTarget: s.scorable ? (s.target ? 1 : 0) : null, isMatch, expected,
        response: r.response, key: r.key, correct, rtMs: r.rtMs, timedOut: r.response ? 0 : 1,
        blockErrors: last ? errors : null, levelEvent: last ? decide(errors, T) : null,
        stimulusMs: T.stimulusMs, itiMs: T.itiMs, gridCells: cells.length, shownAt, clientTime: new Date().toISOString(),
      });
    }
    const event = decide(errors, T), next = nextN(n, event, T);
    blocks++; maxN = Math.max(maxN, next);
    const prog = { stage: maxN, extra: { lastN: next } };
    backend.saveProgress(prog).then(() => { if (pendingProgress === prog) pendingProgress = null; }).catch(() => { pendingProgress = prog; });
    play(event === 'up' ? 'fanfare' : event === 'down' ? 'fail' : 'pop');
    await screens.professor({ html: fill(strings.block[event], { errors, n, next }), image: dragonFor(next), button: strings.ui.continue });
    n = next;
  }
  clearInterval(clock);
  removeEventListener('beforeunload', unload);
  await queue.flush();
  if (pendingProgress) { try { await backend.saveProgress(pendingProgress); } catch (e) { console.warn(e); } }
  queue.stop();
  try { await backend.endSession(sessionId, { endedAt: new Date().toISOString(), stageEnd: n, levelsPassed: blocks, trialsCompleted: seq, endReason: 'time' }); } catch (e) { console.warn(e); }
  return { maxN };
}

boot().catch((e) => { console.error(e); render(`<div class="centered"><p class="form-error">${e.message || e}</p></div>`); });
