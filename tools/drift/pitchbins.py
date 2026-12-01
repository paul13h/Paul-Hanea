# pitchbins.py <data> <run> [straight_from straight_to] : ghost-vs-real offset of the front per pitch bin, from <run>_drift.json
# (measure.py). Per bin, median mm: dy of the whole front, of its top half (T) and bottom half (B); + = ghost sits too HIGH.
# taller = T.dy - B.dy: how much taller than the real front the ghost looks (top too high and/or bottom too low).
import sys, json, statistics as st
D, g = sys.argv[1], sys.argv[2]; s0, s1 = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (400, 440)
d = {int(k): v for k, v in json.load(open(f'{D}/{g}_drift.json')).items()}
ok = lambda x: x and x[2] > .2 and not x[3]
rows = [(i, v['yaw'], v['pitch'], v) for i, v in sorted(d.items()) if ok(v['all'])]
p0 = st.median([p for i, y, p, v in rows if s0 <= i <= s1])
print(f'== {g}: {len(rows)} frames, straight pitch {p0:.1f} (frames {s0}-{s1}); mm, + = ghost too high')
B = [('up>18', lambda y, p: p - p0 > 18), ('up8..18', lambda y, p: 8 < p - p0 <= 18), ('straight', lambda y, p: abs(p - p0) <= 8),
     ('down8..18', lambda y, p: -18 <= p - p0 < -8), ('down>18', lambda y, p: p - p0 < -18)]
for n, f in B:
    s = [v for i, y, p, v in rows if abs(y) < 15 and f(y, p)]
    if len(s) < 3: continue
    m = lambda k, j: st.median([x[k][j] / x['pxmm'] for x in s if ok(x[k])]) if any(ok(x[k]) for x in s) else float('nan')
    print(f'  {n:10s} n {len(s):3d}  dy {m("all",1):+5.1f}  top {m("T",1):+5.1f}  bottom {m("B",1):+5.1f}  taller {m("T",1)-m("B",1):+5.1f}   dx {m("all",0):+5.1f}')
