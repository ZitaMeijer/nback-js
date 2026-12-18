import { escapeHtml } from './dom.js';
export const miniGrid = (idx, img) => `<span class="mini">${Array.from({ length: 9 }, (_, i) => `<i>${i === idx ? `<img src="${escapeHtml(img)}" alt="">` : ''}</i>`).join('')}</span>`;
/** Collection overview: earned dragons in colour, the others as silhouettes. */
export const collectionGrid = (dragons, earned) => `<div class="coll-grid">${dragons.map((d, i) => `<div class="coll-item${i < earned ? '' : ' locked'}"><img src="${escapeHtml(d.image)}" alt=""><small>${i < earned ? escapeHtml(d.name) : '?'}</small></div>`).join('')}</div>`;
/** Worked examples for the instruction pages: {ex1} (1-back) and {ex2} (2-back table). */
export function examples(strings, img) {
  const I = strings.instr, P = I.pos;
  const ex1 = `<div class="ex-pair"><div>${miniGrid(0, img)}<br>${I.turn} 1</div><div>${miniGrid(0, img)}<br>${I.turn} 2 → <b>F</b></div></div>`;
  const rows = [[1, 0], [2, 4], [3, 0]].map(([t, c]) => `<tr><td>${t}</td><td>${P[c]}</td><td>${miniGrid(c, img)}</td></tr>`).join('');
  const ex2 = `<table class="ex"><tr><th>${I.turn}</th><th>${I.position}</th><th></th></tr>${rows}</table>`;
  return { ex1, ex2 };
}
