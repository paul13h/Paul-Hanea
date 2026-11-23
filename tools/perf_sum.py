# perf_sum.py <run.json>... : summary of perf_wk.py runs (onResults ms, per-step ms, every-30th frames, scan end)
import sys, json
def q(a, k): return a[min(len(a) - 1, int(len(a) * k))]
for f in sys.argv[1:]:
    rec = json.load(open(f))['rec']; ms = sorted(r['ms'] for r in rec)
    print(f'== {f}: {len(rec)} frames  onResults ms median {q(ms, .5):.1f} p90 {q(ms, .9):.1f} p99 {q(ms, .99):.1f} max {ms[-1]:.1f}')
    prev, per, e30, rest = {}, {}, [], []
    for r in rec:
        hit = False
        for k, (n, sm) in (r['steps'] or {}).items():
            pn, ps = prev.get(k, (0, 0))
            if n > pn:
                per.setdefault(k, []).append(sm - ps)
                if k == 'env': hit = True
            prev[k] = (n, sm)
        if not r['scanning'] and not r.get('scanEnd'): (e30 if hit else rest).append(r['ms'])
    for k, a in per.items(): a.sort(); print(f'   step {k:7s} n {len(a):4d}  mean {sum(a) / len(a):6.1f}  median {q(a, .5):6.1f}  p90 {q(a, .9):6.1f}  max {a[-1]:6.1f}')
    for nm, a in (('every-30th frames', e30), ('other frames', rest)):
        if a: a.sort(); print(f'   {nm:18s} n {len(a):4d}  onResults ms mean {sum(a) / len(a):6.1f}  median {q(a, .5):6.1f}  max {a[-1]:6.1f}')
    se = [r for r in rec if r.get('scanEnd')]
    if se:
        i = se[0]['i']; win = rec[max(0, i - 120):i + 30]; top = sorted(win, key=lambda r: -r['ms'])[:4]
        print(f'   scan {se[0].get("scanMs")}  worker wait {se[0].get("wait", 0):.0f} ms;  worst frames scan end -120..+30:', [(r['i'], round(r['ms'])) for r in top])
    if se: i = se[0]['i']; print(f'   scan end frame {i}: {se[0]["ms"]:.0f} ms; next frames', [round(r['ms']) for r in rec[i + 1:i + 8]], 'glasses visible from', next((r['i'] for r in rec[i:] if r['vis']), None))
