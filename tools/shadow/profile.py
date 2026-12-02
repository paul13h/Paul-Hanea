# profile.py <run_imgdir> [frames-spec] : darkening profile below the bottom rim of the RENDERED glasses, rendered / original
# (same frames, kmix no-glasses part), along eye bag (118/347) -> cheek (50/280), 12 steps (~2.3 mm each). Also bridge.
import sys, json, os, numpy as np
from PIL import Image
D = os.path.expanduser('~/Documents/Virtual Try-On/tryon-data'); g = sys.argv[1]; spec = sys.argv[2] if len(sys.argv) > 2 else '20-391'
L = json.load(open(f'{D}/L_kmix.json')); rec = {o['i']: o for o in json.loads(open(f'{D}/runs/p2base/kmix.json').read().replace('NaN', 'null'))['rec']}
fr = [i for i in range(*map(int, spec.split('-'))) if L[i] and os.path.exists(f'{g}/{i:04d}.jpg') and abs(rec.get(i, {}).get('yaw') or 99) < 12]
P, B = [], []
for i in fr:
    p = L[i]; a, b = [np.asarray(Image.open(f).convert('RGB')).astype(float) for f in (f'{D}/kmix/{i:04d}.jpg', f'{g}/{i:04d}.jpg')]
    la, lb = [.3 * x[..., 0] + .6 * x[..., 1] + .1 * x[..., 2] for x in (a, b)]
    m = lambda l, x, y: np.median(l[int(y) - 2:int(y) + 3, int(x) - 2:int(x) + 3])
    row = []
    for A, Bp in ((118, 50), (347, 280)):
        for k in range(12):
            f = k / 11; x = p[A][0] + (p[Bp][0] - p[A][0]) * f; y = p[A][1] + (p[Bp][1] - p[A][1]) * f; row.append(m(lb, x, y) / m(la, x, y))
    P.append(row); x, y = (p[168][0] + p[6][0]) / 2, (p[168][1] + p[6][1]) / 2; B.append(m(lb, x, y) / m(la, x, y))
r = np.median(np.array(P), 0); r = (r[:12] + r[12:]) / 2
print(f'{len(fr)} frames; below rim:', ' '.join('%.2f' % x for x in r), '| bridge %.3f' % np.median(B))
