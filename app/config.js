/** Task parameters follow the preregistration; URL: ?lang=en ?debug ?backend=local ?api=https://... ?study=CODE */
export default {
  language: 'nl', languages: ['nl', 'en'],
  backend: { type: 'rest', url: ' https://nback-api.zita-meijer.workers.dev', studyCode: '' }, // url = your nback-api worker; empty falls back to local storage
  session: { durationSec: 1859 },                     // as SMART; a started stage is always finished
  task: {
    cols: 3, rows: 3, excludeCentre: false,  // 3 x 3 grid; true = 8 positions (centre never used)
    stimulusMs: 3000, itiMs: 500,            // trial 3000 ms, then 500 ms inter-trial interval
    scorable: 20, targetShare: 0.3,          // 20 + N trials per stage, 30% targets (6 of 20)
    startN: 1, maxN: 12, upBelow: 3, downAbove: 5, // < 3 errors up, > 5 errors down, 3-5 repeat
    keys: { match: 'f', nomatch: 'j' },
    practiceFeedback: true,                  // first session: 1-back and 2-back practice stage, with right/wrong feedback
  },
  data: { batchSize: 5, flushIntervalMs: 15000 },
  debug: { session: { durationSec: 300 } },
};

/** Deep-merge helper used for debug overrides. */
export function mergeConfig(base, extra) {
  const out = { ...base };
  for (const [k, v] of Object.entries(extra || {})) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) ? mergeConfig(base[k] || {}, v) : v;
  }
  return out;
}
