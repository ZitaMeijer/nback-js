import baseConfig, { mergeConfig } from './config.js';
import { cellsOf, makeBlock } from './engine/sequence.js';
import { decide, nextN } from './engine/level.js';
import { createBackend } from './data/index.js';
import { createTrialQueue } from './data/queue.js';
import { uuid } from './data/storage.js';
import { DRAGONS, BACKGROUNDS } from './dragons.js';
import { examples, collectionGrid } from './ui/diagrams.js';
import { preloadAudio, play } from './ui/audio.js';
import { $, render, fill, escapeHtml } from './ui/dom.js';
import * as screens from './ui/screens.js';
import { gridTrial } from './ui/grid.js';

const params = new URLSearchParams(location.search);
const DEBUG = params.has('debug');
const bgFor = (n) => BACKGROUNDS[Math.min(n, BACKGROUNDS.length) - 1];
const showCollection = (strings, earned) => screens.professor({ html: fill(strings.collection.title, { n: earned, total: DRAGONS.length }), extra: collectionGrid(DRAGONS, earned), button: strings.ui.continue });
const keyText = (T) => ({ keyMatch: T.keys.match.toUpperCase(), keyNo: T.keys.nomatch.toUpperCase() });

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
  const done = Number(user.sessionsCompleted) || 0, firstSession = done === 0;
  const earned0 = Math.min(DRAGONS.length, Math.max(1, Number(user.extra?.dragons) || 1)), dragon = DRAGONS[earned0 - 1]; // dragons are earned by moving up and kept across sessions
  const p = { ...keyText(config.task), minutes: Math.round(config.session.durationSec / 60), dragon: dragon.name, ...examples(strings, dragon.image) };
  if (firstSession) for (let i = 0; i < strings.instr.pages.length; i++) await screens.professor({ html: fill(strings.instr.pages[i], p), image: i === 0 ? dragon.image : null, button: strings.ui.continue });
  else await screens.professor({ html: fill(strings.welcomeBack, p), image: dragon.image, button: strings.ui.continue });
  if (!firstSession) await showCollection(strings, earned0);
  await screens.professor({ html: fill(firstSession ? strings.beginFirst : strings.beginSession, p), button: firstSession ? strings.ui.continue : strings.ui.beginTraining });
  const result = await runSession({ config, strings, lang, backend, user, dragon, earned: earned0, firstSession });
  $('#header').hidden = true; $('#session-footer').hidden = true;
  await backend.logout();
  await showCollection(strings, result.earned);
  await screens.professor({ html: fill(strings.ending, p), image: DRAGONS[result.earned - 1].image });
}

async function runSession({ config, strings, lang, backend, user, dragon, earned, firstSession }) {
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

  let seq = 0, pendingProgress = null;
  const runBlock = async ({ n, phase, block }) => {
    $('#background').style.backgroundImage = `url("${bgFor(n)}")`;
    $('#current-character').src = dragon.image;
    $('#level-display').textContent = fill(strings.header.level, { n });
    const sequence = makeBlock({ n, cells, scorable: T.scorable, targetShare: T.targetShare });
    let errors = 0;
    for (let i = 0; i < sequence.length; i++) {
      const s = sequence[i], back = i >= n ? sequence[i - n].cell : null;
      const isMatch = back ? (s.cell.id === back.id ? 1 : 0) : null;
      const expected = s.scorable ? (isMatch ? 'match' : 'nomatch') : null;
      const shownAt = new Date().toISOString();
      const r = await gridTrial({ cells, cell: s.cell, dragon: dragon.image, stimulusMs: T.stimulusMs, itiMs: T.itiMs, keys: T.keys, strings, counter: fill(strings.trialCounter, { i: i + 1, total: sequence.length }), autoAnswer: DEBUG ? expected : null, feedback: phase === 'practice' && T.practiceFeedback && expected ? { expected } : null });
      const correct = s.scorable ? (r.response === expected ? 1 : 0) : null; // no response counts as incorrect
      if (s.scorable && !correct) errors++;
      const last = i === sequence.length - 1 && phase === 'main';
      seq++;
      queue.push({
        sessionId, seq, userId: user.id, username: user.username, phase, n, block, trialInBlock: i + 1, scorable: s.scorable ? 1 : 0,
        cell: s.cell.id, col: s.cell.col, row: s.cell.row, isTarget: s.scorable ? (s.target ? 1 : 0) : null, isMatch, expected,
        response: r.response, key: r.key, correct, rtMs: r.rtMs, timedOut: r.response ? 0 : 1,
        blockErrors: last ? errors : null, levelEvent: last ? decide(errors, T) : null, dragon: dragon.name,
        stimulusMs: T.stimulusMs, itiMs: T.itiMs, gridCells: cells.length, shownAt, clientTime: new Date().toISOString(),
      });
    }
    return errors;
  };
  if (firstSession) { // practice: one 1-back and one 2-back stage (block 0, phase 'practice'), not used for progression
    for (const pn of [1, 2]) {
      await screens.professor({ html: fill(strings.practice[pn - 1], keyText(T)), button: strings.ui.beginPractice });
      await runBlock({ n: pn, phase: 'practice', block: 0 });
    }
    await screens.professor({ html: strings.afterPractice, button: strings.ui.beginTraining });
  }
  let n = T.startN, maxN = n, block = 0, blocks = 0;
  while (Date.now() < deadline) { // a started stage is always finished
    block++;
    const errors = await runBlock({ n, phase: 'main', block });
    const event = decide(errors, T), next = nextN(n, event, T);
    const higher = event === 'up' && next > maxN; // a level not yet reached in this session
    blocks++; maxN = Math.max(maxN, next);
    let found = null; // reaching a higher N-back level unlocks the next dragon, which becomes the stimulus
    if (higher && earned < DRAGONS.length) { earned++; dragon = DRAGONS[earned - 1]; found = dragon; }
    const prog = { stage: maxN, extra: { lastN: next, dragons: earned } };
    backend.saveProgress(prog).then(() => { if (pendingProgress === prog) pendingProgress = null; }).catch(() => { pendingProgress = prog; });
    play(event === 'up' ? 'fanfare' : event === 'down' ? 'fail' : 'pop');
    await screens.professor({ html: fill(strings.block[event], { errors, n, next }) + (found ? '<br><br>' + fill(strings.newDragon, { dragon: found.name }) + '<br><br><i>' + escapeHtml(found.fact[lang] || found.fact.en) + '</i>' + (earned === DRAGONS.length ? '<br><br>' + strings.allFound : '') : ''), image: dragon.image, button: strings.ui.continue });
    n = next;
  }
  clearInterval(clock);
  removeEventListener('beforeunload', unload);
  await queue.flush();
  if (pendingProgress) { try { await backend.saveProgress(pendingProgress); } catch (e) { console.warn(e); } }
  queue.stop();
  try { await backend.endSession(sessionId, { endedAt: new Date().toISOString(), stageEnd: n, levelsPassed: blocks, trialsCompleted: seq, endReason: 'time' }); } catch (e) { console.warn(e); }
  return { maxN, earned };
}

boot().catch((e) => { console.error(e); render(`<div class="centered"><p class="form-error">${e.message || e}</p></div>`); });
