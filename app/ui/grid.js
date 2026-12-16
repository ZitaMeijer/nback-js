import { $, render, sleep } from './dom.js';
/** One trial: dragon in one cell for stimulusMs (F/J or on-screen buttons), then an empty grid for itiMs.
 *  counter = text such as "Trial 7 of 21"; feedback = { expected } shows a result badge ON the grid during the interval. */
export async function gridTrial({ cells, cell, dragon, stimulusMs, itiMs, keys, strings, autoAnswer, feedback, counter }) {
  const cols = Math.max(...cells.map((c) => c.col)) + 1, rows = Math.max(...cells.map((c) => c.row)) + 1;
  let html = '';
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const k = cells.find((x) => x.col === c && x.row === r);
    html += `<div class="cell${k ? '' : ' unused'}">${k && k.id === cell.id ? `<img class="dragon-stim" src="${dragon}" alt="">` : ''}</div>`;
  }
  render(`<div class="nb"><div class="nb-count">${counter || ''}</div>
    <div class="nb-grid" id="nb-grid" style="--cols:${cols};--rows:${rows}">${html}<div class="nb-fb" id="nb-fb"></div></div>
    <div class="nb-keys"><button class="answer answer-yes" id="nb-match"><b>${keys.match.toUpperCase()}</b> ${strings.match}</button>
    <button class="answer answer-no" id="nb-nomatch"><b>${keys.nomatch.toUpperCase()}</b> ${strings.nomatch}</button></div></div>`);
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
  if (feedback) {
    const ok = response === feedback.expected, el = $('#nb-fb');
    el.textContent = ok ? strings.feedback.correct : strings.feedback.incorrect;
    el.className = 'nb-fb ' + (ok ? 'ok' : 'bad');
    $('#nb-grid').classList.add(ok ? 'fb-ok' : 'fb-bad');
  }
  await sleep(itiMs);
  return { response, rtMs, key };
}
