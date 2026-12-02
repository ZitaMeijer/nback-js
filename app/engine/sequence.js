import { shuffle, pick } from './random.js';
/** Grid cells; id = row * cols + col so ids stay stable when the centre is excluded. */
export function cellsOf({ cols = 3, rows = 3, excludeCentre = false } = {}) {
  const out = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (excludeCentre && c === (cols - 1) / 2 && r === (rows - 1) / 2) continue;
    out.push({ id: r * cols + c, col: c, row: r });
  }
  return out;
}
/**
 * One stage = n starter trials (not scored) + `scorable` scored trials. Exactly round(scorable * targetShare)
 * scored trials are targets (same cell as n back), at random positions; all other scored trials are
 * guaranteed NOT to match the cell n back.
 */
export function makeBlock({ n, cells, scorable = 20, targetShare = 0.3, rng = Math.random }) {
  const k = Math.round(scorable * targetShare);
  const flags = shuffle([...Array(k).fill(true), ...Array(scorable - k).fill(false)], rng);
  const seq = [];
  for (let i = 0; i < n + scorable; i++) {
    if (i < n) { seq.push({ cell: pick(cells, rng), scorable: false, target: false }); continue; }
    const back = seq[i - n].cell, target = flags[i - n];
    seq.push({ cell: target ? back : pick(cells.filter((c) => c.id !== back.id), rng), scorable: true, target });
  }
  return seq;
}
