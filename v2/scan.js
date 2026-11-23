// The face-scan maths of finishScan (perf2): refine the face model from the scan frames, then scale it to real size from the
// iris (close to 11.7 mm wide in almost all adults). Used by scan-worker.js (off the main thread, ?sw=1) and by app.js as the
// fallback, so both give exactly the same numbers.
import { v, solvePose, refineModel, median } from './solver.js?v=31';
export function scanModel(model, fr, cam, RIGID, SCAN_DZ = 1) {
  for (let pass = 0; pass < 2; pass++) {
    model = refineModel(model, fr, cam, 478, pass ? .01 : .03);
    for (const f of fr) f.pose = solvePose(model, RIGID, f.pts, cam, f.pose, 4);
  }
  const sizes = [];
  for (const f of fr) if (Math.abs(f.yaw) < 12) {
    const d1 = Math.hypot(f.pts[469][0] - f.pts[471][0], f.pts[469][1] - f.pts[471][1]), d2 = Math.hypot(f.pts[474][0] - f.pts[476][0], f.pts[474][1] - f.pts[476][1]);
    const mm = ((d1 + d2) / 2) * -f.pose.t[2] / cam.f; sizes.push(11.7 / mm);
  }
  const s = sizes.length ? Math.max(.82, Math.min(1.18, median(sizes))) : 1;
  model = model.map(p => v.mul(p, s));
  if (SCAN_DZ !== 1) model = model.map(p => [p[0], p[1], p[2] * SCAN_DZ]);   // test (?sdz): deeper face model
  return model;
}
