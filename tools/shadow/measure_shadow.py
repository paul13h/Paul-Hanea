# measure_shadow.py <clip> <landmarks.json> <run.json for yaw> <frames-spec> [imgdir]
# Per region: skin brightness (median of a 7x7 patch, luminance) relative to the reference patch on the lower cheek,
# median over the frames. imgdir: images to sample (default the clip's own frames); frames-spec "a-b" or "a,b,c".
# Use: shadow darkness = ratio(with frame) / ratio(without frame) per region.
import sys, json, os, numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from regions import REG, pts
D = os.path.expanduser('~/Documents/Virtual Try-On/tryon-data')
clip, Lf, runf, spec = sys.argv[1:5]; imgdir = sys.argv[5] if len(sys.argv) > 5 else f'{D}/{clip}'
L = json.load(open(Lf)); rec = {o['i']: o for o in json.loads(open(runf).read().replace('NaN', 'null'))['rec']}
fr = [int(x) for x in spec.split(',')] if ',' in spec else list(range(*[int(x) for x in spec.split('-')]))
fr = [i for i in fr if L[i] and os.path.exists(f'{imgdir}/{i:04d}.jpg') and abs(rec.get(i, {}).get('yaw') or 99) < 12]
def lum(a, x, y):
    x, y = int(round(x)), int(round(y)); q = a[max(0, y - 3):y + 4, max(0, x - 3):x + 4]
    return float(np.median(.3 * q[..., 0] + .6 * q[..., 1] + .1 * q[..., 2]))
R = {n: [] for n in REG if n != 'ref'}
for i in fr:
    a = np.asarray(Image.open(f'{imgdir}/{i:04d}.jpg').convert('RGB')).astype(float)
    if a.shape[1] != 960: a = np.asarray(Image.open(f'{imgdir}/{i:04d}.jpg').convert('RGB').resize((960, 640))).astype(float)
    ref = [lum(a, x, y) for x, y in pts(L[i], 'ref')]
    for n in R:
        for s, (x, y) in enumerate(pts(L[i], n)): R[n].append(lum(a, x, y) / max(1, ref[s]))
print(json.dumps({'frames': len(fr), **{n: round(float(np.median(v)), 3) for n, v in R.items()}}))
