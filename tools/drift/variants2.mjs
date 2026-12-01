// variants2.mjs <data>: perf2 round 2, tracking variants vs the real frame (BASE run), swim + jitter + lag.
import { evalVariant } from './drift.mjs';
const LOWER = new Set([0,11,12,13,14,15,16,17,37,39,40,61,78,80,81,82,84,87,88,91,95,146,178,181,185,191,267,269,270,291,308,310,311,312,314,317,318,321,324,375,402,405,409,415,152,148,176,149,150,136,172,58,132,377,400,378,379,365,397,288,361,18,200,199,175,83,313,406,182,201,194,32,140,171,396,369,262,421,418,424,422,430,434,431,395,394,170,169,210,211,212,202,204,106,43,57,186,92,165,167,164,393,391,322,410,287,273,335,406]);
const wLow = k => idx => idx.map(i => LOWER.has(i) ? k : 1);
const V = [
  ['base', {}],
  ['anchor filter 1.5,.5', { anc: [1.5, .5] }],
  ['anchor filter 1,.3', { anc: [1, .3] }],
  ['anchor filter 3,1.5', { anc: [3, 1.5] }],
  ['solver iters 6', { iters: 6 }],
  ['lower face weight .3', { weights: wLow(.3) }],
  ['lower face weight 0 (upper only)', { weights: wLow(0) }],
  ['z filter 1.5,.02', { z: [1.5, .02] }],
];
for (const [n, o] of V) evalVariant(n, o, false);
