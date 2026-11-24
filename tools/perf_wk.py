# perf_wk.py <data> <clip> <out.json> "<query>" <port> [browser]
# Main-thread cost per frame in WebKit (default) or Chromium, software GL: replays saved FaceMesh landmarks (L_<clip>.json)
# through the real page with ?stats=1, frame by frame, and records onResults time (window.__tryon.ms) plus the page's own
# per-step timings (bg, track, light, env, render). Also records the scan-end frame and its cost, and saves the canvas of
# frames listed in env SHOTS (for pixel compares) to <out>_shots/NNNN.png.
# Env: POSE=1 records head.visible, head.matrix and the raw pose per frame; LFILE = landmarks file instead of <data>/L_<clip>.json.
# VIDEO = mp4 of the clip (feeds a <video> element instead of a canvas), N = frames to run (default all), ROOT = repo to serve (default this one), SERVE = path of a threaded server script.
import subprocess, time, sys, json, base64, os
from playwright.sync_api import sync_playwright
D, clip, outp, query, port = sys.argv[1:6]; browser = sys.argv[6] if len(sys.argv) > 6 else 'webkit'
root = os.environ.get('ROOT') or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
serve = os.environ.get('SERVE') or os.path.join(root, 'tools', 'serve.py')
frames = sorted(os.listdir(f'{D}/{clip}')); L = json.load(open(os.environ.get('LFILE') or f'{D}/L_{clip}.json'))   # LFILE: other landmarks (e.g. with simulated face losses)
N = int(os.environ.get('N', len(frames))); SHOTS = set(int(x) for x in os.environ.get('SHOTS', '').split(',') if x)
os.makedirs(outp.replace('.json', '_shots'), exist_ok=True)
srv = subprocess.Popen([sys.executable, serve, port], cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
STEP = '''async ([i, L, shot, t]) => {
  let src = cv;
  if (window.vid) { await new Promise(r => { vid.onseeked = r; vid.currentTime = (i + .5) / 30; }); src = vid; }
  else { const img = new Image(); img.src = '/__f/' + i; await img.decode(); cv.getContext('2d').drawImage(img, 0, 0, W, H); }
  const lm = L ? L.map(p => ({ x: p[0] / 960, y: p[1] / 640, z: 0 })) : null;
  const T = window.__tryon, s0 = T.scan.on, a = performance.now();
  T.onResults({ image: src, multiFaceLandmarks: lm ? [lm] : [], t });
  const ms = performance.now() - a;
  const pend = T.scanPending; let wait = 0; if (pend && !window.NOWAIT) { const b = performance.now(); await pend; wait = performance.now() - b; }   // ?sw=1: worker time (not main-thread time)
  const o = { i, ms, wait, scanning: T.scan.on, scanEnd: s0 && !T.scan.on, vis: T.head.visible, scanMs: s0 && !T.scan.on ? T.scanMs : undefined, steps: T.perf ? Object.fromEntries(Object.entries(T.perf.steps).map(([k, v]) => [k, [v.n, v.sum]])) : null };
  if (window.POSE) { const P = T.pose; o.hv = T.head.visible; o.flip = T.flip ? T.flip.since : 0; o.hm = T.head.visible ? Array.from(T.head.matrix.elements) : null; if (P) { o.raw = P.raw.R; o.rawT = P.raw.t; o.rms = P.raw.rms; } }
  if (shot) o.png = document.getElementById('view').toDataURL('image/png');
  return o; }'''
try:
    with sync_playwright() as p:
        B = getattr(p, browser).launch(args=[] if browser == 'webkit' else ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = B.new_page(viewport={'width': 1100, 'height': 900}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        VID = os.environ.get('VIDEO')   # a video of the clip (all-intra mp4): the page then gets a <video> element, like the camera
        if VID: pg.route('**/__v.mp4', lambda r: r.fulfill(path=VID, headers={'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes'}))
        pg.route('**/__f/*', lambda r: r.fulfill(path=f'{D}/{clip}/' + frames[int(r.request.url.rsplit('/', 1)[1])]))
        pg.goto(f'http://localhost:{port}/v2/tf.html?capture=1&stats=1&nopre&{query}', timeout=180000); pg.wait_for_function('window.__tryon', timeout=90000)
        pg.evaluate("window.W=960;window.H=640;window.cv=document.createElement('canvas');cv.width=W;cv.height=H;document.getElementById('startView').hidden=true;window.__tryon.beginScan()")
        if VID: pg.evaluate("new Promise((ok, no) => { const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.src = '/__v.mp4'; v.onloadeddata = () => { window.vid = v; ok(); }; v.onerror = () => no('video error ' + (v.error && v.error.code)); document.body.appendChild(v); v.style.cssText = 'position:fixed;left:0;top:0;width:96px;opacity:.01'; v.load(); })")
        if os.environ.get('POSE'): pg.evaluate('window.POSE = 1')
        rec = []; t0 = time.time()
        for i in range(N):
            if os.environ.get('HOOK', ':').split(':', 1)[0] == str(i): print('hook', pg.evaluate(os.environ['HOOK'].split(':', 1)[1]))
            o = pg.evaluate(STEP, [i, L[i], i in SHOTS, 1000 + i * 1000 / 30])
            if 'png' in o: open(f"{outp.replace('.json', '_shots')}/{i:04d}.png", 'wb').write(base64.b64decode(o.pop('png').split(',')[1]))
            rec.append(o)
            if o['scanEnd']: time.sleep(float(os.environ.get('SCANWAIT', '0')))   # lets an asynchronous scan finish in real time
        json.dump({'rec': rec, 'errors': errs}, open(outp, 'w'))
        print(browser, 'frames', len(rec), 'sec', round(time.time() - t0), 'errors', errs[:3])
        B.close()
finally: srv.terminate()
