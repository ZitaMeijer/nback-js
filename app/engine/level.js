/** Preregistered rule: < 3 errors -> up, > 5 errors -> down, 3-5 -> repeat. Floor at 1-back. */
export const decide = (errors, { upBelow = 3, downAbove = 5 } = {}) => (errors < upBelow ? 'up' : errors > downAbove ? 'down' : 'stay');
export const nextN = (n, event, { maxN = 12 } = {}) => (event === 'up' ? Math.min(n + 1, maxN) : event === 'down' ? Math.max(n - 1, 1) : n);
