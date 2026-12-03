import { $, render, sleep } from './dom.js';
/** One trial: dragon in one cell for stimulusMs (responses F/J or on-screen buttons), then an empty grid for itiMs. */
export async function gridTrial({ cells, cell, dragon, stimulusMs, itiMs, keys, strings, autoAnswer, feedback }) {
  const cols = Math.max(...cells.map((c) => c.col)) + 1, rows = Math.max(...cells.map((c) => c.row)) + 1;
  let html = '';
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const k = cells.find((x) => x.col === c && x.row === r);
    html += `<div class="cell${k ? '' : ' unused'}">${k && k.id === cell.id ? `<img class="dragon-stim" src="${dragon}" alt="">` : ''}</div>`;
  }
  render(`<div class="nb"><div class="nb-grid" style="--cols:${cols};--rows:${rows}">${html}</div>
    <div class="nb-keys"><button class="answer answer-yes" id="nb-match"><b>${keys.match.toUpperCase()}</b> ${strings.match}</button>
    <button class="answer answer-no" id="nb-nomatch"><b>${keys.nomatch.toUpperCase()}</b> ${strings.nomatch}</button></div><div class="nb-fb" id="nb-fb"></div></div>`);
  const shown = performance.now();
  let response = null, rtMs = null, key = null;
  const press = (resp, k) => { if (response) return; response = resp; key = k; rtMs = Math.round(performance.now() - shown); $(`#nb-${resp}`)?.classList.add('pressed'); };
  const onKey = (e) => { const k = e.key.toLowerCase(); if (k === keys.match) press('match', k); else if (k === keys.nomatch) press('nomatch', k); };
  addEventListener('keydown', onKey);
  for (const r of ['match', 'nomatch']) $(`#nb-${r}`).addEventListener('pointerdown', (e) => { e.preventDefault(); press(r, 'click'); });
  if (autoAnswer) setTimeout(() => press(autoAnswer, 'auto'), 150);
  await sleep(stimulusMs);
  removeEventListener('keydown', onKey);
  $('.dragon-stim')?.remove();
  if (feedback) { const ok = response === feedback.expected; const el = $('#nb-fb'); el.textContent = ok ? strings.feedback.correct : strings.feedback.incorrect; el.className = 'nb-fb ' + (ok ? 'ok' : 'bad'); }
  await sleep(itiMs);
  return { response, rtMs, key };
}
