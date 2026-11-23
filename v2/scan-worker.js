// perf2 (?sw=1): the face-scan maths in a module worker, so the page keeps drawing while it runs (36-120 ms in headless WebKit,
// seconds on a slow phone). Message in: { id, model, frames, cam, rigid, dz }; out: { id, model } or { id, error }.
import { scanModel } from './scan.js?v=32';
self.onmessage = ({ data: d }) => {
  try { self.postMessage({ id: d.id, model: scanModel(d.model, d.frames, d.cam, d.rigid, d.dz) }); }
  catch (e) { self.postMessage({ id: d.id, error: String(e) }); }
};
