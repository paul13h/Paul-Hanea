// Tom Ford FT5902-B, black acetate, 54□17-145. Built from Paul's own frame (photos + webcam video).
// Units: mm. x right, y up, z towards the viewer. Origin: frame centre at lens-centre height.
import * as THREE from 'three';
import { TF_OUTER, TF_LENS_L, TF_LENS_R } from './tomford-data.js?v=17';

export const SPEC = {
  name: 'Tom Ford FT5902-B', lens: 54, bridge: 17, temple: 145, price: '€ 330',
  padHalfX: 8.2,      // where the high acetate bridge touches the sides of the nose
  padY: -4.5,         // checked against Paul's real frame in his webcam video (red overlay test)
  padZ: -6.2,
  // v17: the hinge sits just inside the back of the front's corner (before, it was 0.5 mm in front of it and the arm's
  // front end showed on the front), with the arm's outer side flush with the corner's outer edge (x = 70.4).
  // v18: right at the back of the corner; the arm reaches 1.2 mm into it, so there is no gap
  // v19: hinge 2 mm lower and the arm a fixed 12° from the front's normal, as on a real frame: with the arm's line through the
  // middle of the arm, the T then lands mid-corner and the arm's top meets the top of the corner (checked against Paul's
  // real frame in his laptop video, 9 Nov). earY: where the arm meets the top of the ear, above the side-of-face landmarks
  hingeX: 68.2, hingeY: +(new URLSearchParams(location.search).get('hy') ?? 14), hingeZ: 0,   // hingeZ: set below, from the shape of the corner
  armAngle: 12, earY: 9,
  wrapR: 320
};
// the front curves round the face, and its outer 5 mm turn back steeply, as the corners of the real frame do (about 65° at
// the edge): seen from the side, the T's stem on the corner then already points back along the arm, as on the real frame
const CORNER_X0 = 65.5, CORNER_K0 = .2;
// ?cx/?ck (test): where the corner starts turning back and how steeply. The hinge stays where the v17 corner put it (below),
// so the fit does not move; only the corner's shape and where the arm meets it change.
const QC = new URLSearchParams(location.search), CORNER_X = +(QC.get('cx') ?? CORNER_X0), CORNER_K = +(QC.get('ck') ?? CORNER_K0);
// CS (?cs, mm; 0 = v35): the corner's curvature ramps in over +-CS around CORNER_X instead of jumping from 0 to full there. The jump
// made a crease in the reflections: a pale vertical streak ~1.5 mm inside the T's crossbar (worn, imix 452: the T read as a "7"
// or two strokes). g(d) = d^2 past the ramp (plus CS^2/3), cubic inside it, so the slope and the edge are as before.
const CS = +(new URLSearchParams(location.search).get('cs') ?? 0);
const cornerG = d => !CS ? (d > 0 ? d * d : 0) : d <= -CS ? 0 : d < CS ? (d + CS) ** 3 / (6 * CS) : d * d + CS * CS / 3;
const cornerG1 = d => !CS ? (d > 0 ? 2 * d : 0) : d <= -CS ? 0 : d < CS ? (d + CS) ** 2 / (2 * CS) : 2 * d;
const wrapZ = x => -x * x / (2 * SPEC.wrapR) - CORNER_K * cornerG(Math.abs(x) - CORNER_X);
const wrapSlope = x => -x / SPEC.wrapR - CORNER_K * Math.sign(x) * cornerG1(Math.abs(x) - CORNER_X);
SPEC.hingeZ = -70.4 * 70.4 / (2 * SPEC.wrapR) - CORNER_K0 * (70.4 - CORNER_X0) ** 2 - 5.9;   // = v17's wrapZ(70.4) - 5.9   // just behind the back of the corner
const bend = g => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + wrapZ(p.getX(i))); p.needsUpdate = true; g.computeVertexNormals(); return g; };
// Smooth shading for the acetate: average the normals of faces that meet at a shallow angle, keep real edges crisp.
function smooth(g, creaseDeg = 38) {
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, key = i => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
  const groups = new Map(); for (let i = 0; i < p.count; i++) { const k = key(i); (groups.get(k) || groups.set(k, []).get(k)).push(i); }
  const cos = Math.cos(creaseDeg * Math.PI / 180), out = new Float32Array(n.count * 3);
  for (const ids of groups.values()) for (const i of ids) {
    let x = 0, y = 0, z = 0; const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
    for (const j of ids) { const mx = n.getX(j), my = n.getY(j), mz = n.getZ(j); if (nx * mx + ny * my + nz * mz >= cos) { x += mx; y += my; z += mz; } }
    const l = Math.hypot(x, y, z) || 1; out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l;
  }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3)); return g;
}
// v28 (polish): the front's faces are flat triangles between outline points, often 10-20 mm long. bend() moves only their corners,
// so where the front turns back steeply at the corners (5 mm over the last 5 mm) a long triangle stayed one flat facet: the
// faceted, differently shining patch on top of the corner block, and a crease along the top bar. Split every edge longer than
// `maxLen` (2.5 mm within 3 mm of the corners) before bending, so the surface follows the curve. The rule depends on the edge only,
// so both triangles that share an edge split it the same way and no cracks open. Shape and outline are unchanged. 72k -> 93k
// triangles (0.8 mm near the corners gave 130k and looked the same). ?tess=0 turns it off, ?tess=8,2.5 sets the lengths.
const TESS = (new URLSearchParams(location.search).get('tess') ?? '8,2.5').split(',').map(Number), CAP_N = new URLSearchParams(location.search).get('cn') !== '0';
function tessellate(g, maxLen = TESS[0], cornerLen = TESS[1], cornerX = CORNER_X - 3) {
  if (!maxLen) return g;
  if (g.index) g = g.toNonIndexed();
  const names = Object.keys(g.attributes).filter(n => n !== 'normal'), A = names.map(n => g.attributes[n]);
  let tris = []; const P = g.attributes.position;
  for (let i = 0; i < P.count; i += 3) tris.push([i, i + 1, i + 2].map(k => A.map(a => Array.from({ length: a.itemSize }, (_, c) => a.array[k * a.itemSize + c]))));
  const limit = (p, q) => (Math.max(Math.abs(p[0][0]), Math.abs(q[0][0])) > cornerX ? cornerLen : maxLen);
  const long = (p, q) => Math.hypot(p[0][0] - q[0][0], p[0][1] - q[0][1]) > limit(p, q);   // in x-y only: bend() does not depend on z
  const mid = (p, q) => { const [a, b] = p[0][0] < q[0][0] || (p[0][0] === q[0][0] && p[0][1] <= q[0][1]) ? [p, q] : [q, p]; return a.map((at, j) => at.map((x, c) => (x + b[j][c]) / 2)); };
  for (let pass = 0; pass < 6; pass++) {
    let split = false; const out = [];
    for (const [a, b, c] of tris) {
      const s = [long(a, b), long(b, c), long(c, a)], n = s.filter(Boolean).length;
      if (!n) { out.push([a, b, c]); continue; }
      split = true; const ab = s[0] && mid(a, b), bc = s[1] && mid(b, c), ca = s[2] && mid(c, a);
      if (n === 3) out.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]);
      else if (n === 1) { if (ab) out.push([a, ab, c], [ab, b, c]); else if (bc) out.push([a, b, bc], [a, bc, c]); else out.push([a, b, ca], [ca, b, c]); }
      else if (!ca) out.push([a, ab, c], [ab, b, bc], [ab, bc, c]);
      else if (!ab) out.push([a, b, ca], [ca, b, bc], [ca, bc, c]);
      else out.push([a, ab, ca], [ab, b, c], [ab, c, ca]);
    }
    tris = out; if (!split) break;
  }
  const res = new THREE.BufferGeometry();
  names.forEach((n, j) => { const sz = A[j].itemSize, arr = new Float32Array(tris.length * 3 * sz); let o = 0; for (const t of tris) for (const v of t) for (const x of v[j]) arr[o++] = x; res.setAttribute(n, new THREE.BufferAttribute(arr, sz)); });
  return res;
}
// The flat front and back faces of the front get the normals of the bent surface itself (from wrapSlope) instead of the averaged
// normals of their long chord triangles, which pulled neighbouring vertices' normals off and made the corner shine in patches.
// ?cn=0 turns it off.
function frontGeo(fg, lenses) {
  const g = tessellate(fg), p = g.attributes.position, z0 = Float32Array.from({ length: p.count }, (_, i) => p.getZ(i));
  let lo = Infinity, hi = -Infinity; for (const z of z0) { lo = Math.min(lo, z); hi = Math.max(hi, z); }
  smooth(bend(g));
  const n = g.attributes.normal, near = (z, c) => Math.abs(z - c) < 1e-3;
  if (CAP_N) for (let i = 0; i < p.count; i += 3) for (const [c, s] of [[hi, 1], [lo, -1]]) {
    if (!(near(z0[i], c) && near(z0[i + 1], c) && near(z0[i + 2], c))) continue;
    for (let k = i; k < i + 3; k++) { const m = -wrapSlope(p.getX(k)) * s, l = Math.hypot(m, 1); n.setXYZ(k, m / l, 0, s / l); }
  }
  n.needsUpdate = true;
  g.setAttribute('occ', new THREE.BufferAttribute(innerWallOcclusion(p, n, lenses), 1));
  return g;
}
// v28 (polish): the inner walls of the lens openings face across the opening, at the lens, the other wall and the face, not at the
// room: on the real frame they stay black. Lit by the whole room they showed as a bright line round the inside of each rim (most
// visible on the laptop clip under the ceiling light). Per vertex: how much the normal points to the lens centre, within 1.6 mm
// of the lens outline -> less reflected room light (occ, used by occlude() below); the same, weaker, for faces turned down.
// ?occk=0 turns it off.
const LOOK_T = +(new URLSearchParams(location.search).get('look') ?? 32);   // default look=32 (app.js); ?look=0: v34's look
// polish 3, ?look=31: occk 1 and occd 4. At 3/4 views (imix 712/342) the near rim's inner wall faces the camera and was only
// darkened to 15%: it showed as a light strip between the front edge and the back of the lens opening, a double outline where
// the real rim is one solid black band. Fully darkened over 4 mm it reads as one band.
const OCC_K = +(new URLSearchParams(location.search).get('occk') ?? (LOOK_T === 31 || LOOK_T === 32 ? 1 : .85));
// OCC_D: how far from the lens outline (mm) the inner wall counts. Polish 3 (?look=30): 2.6. At 1.6 the rounded edge where the
// lower rim's front face turns into the lens opening still mirrored the ceiling: a bright white streak along the inside of the
// lower rim (laptop clip kmix 403/428) that the real frame does not show. ?occd= sets it.
const OCC_D = +(new URLSearchParams(location.search).get('occd') ?? (LOOK_T === 31 || LOOK_T === 32 ? 4 : LOOK_T >= 30 ? 2.6 : 1.6));
function innerWallOcclusion(p, n, lenses) {
  const out = new Float32Array(p.count).fill(1); if (!OCC_K) return out;
  const L = lenses.map(c => {
    let cx = 0, cy = 0; c.forEach(q => { cx += q[0]; cy += q[1]; }); cx /= c.length; cy /= c.length;
    const r = new Float32Array(720).fill(-1);
    for (const q of c) { const b = Math.round((Math.atan2(q[1] - cy, q[0] - cx) / Math.PI + 1) * 360) % 720; r[b] = Math.max(r[b], Math.hypot(q[0] - cx, q[1] - cy)); }
    for (let pass = 0; pass < 4; pass++) for (let b = 0; b < 720; b++) if (r[b] < 0) r[b] = Math.max(r[(b + 719) % 720], r[(b + 1) % 720]);
    return { cx, cy, r };
  });
  for (let i = 0; i < p.count; i++) {
    // faces turned down (underside of the bridge and of the rims) look at the nose and cheeks, not at the room either
    if (n.getY(i) < 0) out[i] = 1 - .6 * OCC_K * Math.min(1, -n.getY(i) * 1.4);
    const x = p.getX(i), y = p.getY(i), l = L[x < 0 ? 0 : 1], dx = x - l.cx, dy = y - l.cy, rr = Math.hypot(dx, dy) || 1;
    const d = Math.abs(rr - l.r[Math.round((Math.atan2(dy, dx) / Math.PI + 1) * 360) % 720]); if (d > OCC_D) continue;
    const s = -(n.getX(i) * dx + n.getY(i) * dy) / rr; if (s <= 0) continue;
    out[i] = Math.min(out[i], 1 - OCC_K * Math.min(1, s) * Math.min(1, (OCC_D - d) / .6));
  }
  return out;
}
// GRAZE (polish 3, ?look=30: .3): surfaces seen edge-on (inner walls of the lens openings, the sides of the bridge, the rim's
// outer edge) mirror the room at up to 100% by Fresnel, so they showed as thin bright white lines along the bridge and round
// the rims (laptop clip kmix 403/428). What such a surface really mirrors is the frame itself, the lens and the face next to
// it, so the real frame stays black there. Edge-on reflections are scaled down to GRAZE. ?gz= sets it (1 = off).
const GRAZE = +(new URLSearchParams(location.search).get('gz') ?? (LOOK_T >= 30 ? .3 : 1));
// multiplies the room light reflected by the material with the geometry's `occ` attribute
function occlude(m) {
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float occ; varying float vOcc;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOcc = occ;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOcc;').replace('#include <aomap_fragment>',
      '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= vOcc; reflectedLight.indirectSpecular *= vOcc;\n#ifdef USE_CLEARCOAT\nclearcoatSpecularIndirect *= vOcc;\n#endif' +
      (GRAZE < 1 ? `\n{ float gz = mix(${GRAZE.toFixed(3)}, 1., smoothstep(.05, .45, abs(dot(geometryNormal, geometryViewDir))));\nreflectedLight.indirectSpecular *= gz;\n#ifdef USE_CLEARCOAT\nclearcoatSpecularIndirect *= gz;\n#endif\n}` : ''));
  };
  m.customProgramCacheKey = () => 'occ' + GRAZE; return m;
}
const v2 = a => a.map(p => new THREE.Vector2(p[0], p[1]));
// The outline and lenses were traced from photos pixel by pixel: their edges are staircases (steps of 0.14 mm), which the
// glossy finish showed as ridges across the top of the frame. Smoothed along the edge (gaussian, sigma in mm).
function smoothLoop(c, sigma) {
  const r = resample(c, .25), n = r.length, k = Math.ceil(3 * sigma / .25), wts = [];
  for (let j = -k; j <= k; j++) wts.push(Math.exp(-((j * .25) ** 2) / (2 * sigma * sigma)));
  const W = wts.reduce((a, b) => a + b, 0);
  return r.map((_, i) => { let x = 0, y = 0; for (let j = -k; j <= k; j++) { const q = r[(i + j + n) % n], w = wts[j + k]; x += q[0] * w; y += q[1] * w; } return [x / W, y / W]; });
}
function resample(c, step) {
  const out = [];
  for (let i = 0; i < c.length; i++) {
    const a = c[i], b = c[(i + 1) % c.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
  }
  return out;
}

function lensGeo(c) {
  const g = new THREE.ShapeGeometry(new THREE.Shape(v2(c)), 24);
  const p = g.attributes.position; let cx = 0, cy = 0; c.forEach(q => { cx += q[0]; cy += q[1]; }); cx /= c.length; cy /= c.length;
  for (let i = 0; i < p.count; i++) { const dx = p.getX(i) - cx, dy = p.getY(i) - cy; p.setZ(i, -2.2 - (dx * dx + dy * dy) / 600); }
  return bend(g);
}

// Sweeps a rounded section along a curve (arms, silver line). sec(u) -> [width, height, x offset, y offset] in the section's
// frame: x along `sideV`, y along `up` = the direction perpendicular to the curve and to sideV.
const PROF = []; for (let i = 0; i < 16; i++) { const t = i / 16 * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); PROF.push([Math.sign(c) * Math.abs(c) ** .35, Math.sign(s) * Math.abs(s) ** .35]); }
function sweep(curve, u0, u1, n, sec, sideV = new THREE.Vector3(1, 0, 0)) {
  const pos = [], dist = [], len = curve.getLength();
  for (let i = 0; i <= n; i++) {
    const u = u0 + (u1 - u0) * i / n, p = curve.getPointAt(u), tg = curve.getTangentAt(u).normalize();
    const sv = sideV.clone().addScaledVector(tg, -sideV.dot(tg)).normalize(), up = new THREE.Vector3().crossVectors(tg, sv).normalize().negate();
    const [w, h, ox, oy] = sec(u);
    for (const [a, b] of PROF) { const q = p.clone().addScaledVector(sv, a * w / 2 + ox).addScaledVector(up, b * h / 2 + oy); pos.push(q.x, q.y, q.z); dist.push(u * len); }
  }
  const idx = []; for (let i = 0; i < n; i++) for (let j = 0; j < 16; j++) { const a = i * 16 + j, b = i * 16 + (j + 1) % 16; idx.push(a, a + 16, b, b, a + 16, b + 16); }
  return { pos, idx, dist, len };
}

// The arm as on Paul's frame (photos IMG_1403 side, IMG_1410 front, and the real frame turned in Paul's video).
// On the real frame the block behind the front's corner points the same way as the arm, so the T's line runs as one straight
// line from the corner along the arm. Here the arm itself forms that block: it starts at the front face (L mm before the
// hinge seam), following its own direction up and down, with only its outward opening taken at the hinge, so its side stays
// flush with the corner. Its top is cut back there so it never stands above the corner. At the hinge it is as tall and wide as
// the corner (8 x 4.2 mm), then the bottom edge rises to about 6 mm by the middle and 5.5 mm at the ear while the top stays
// straight; it runs straight back past the ear and down behind it with a fuller tip.
const ARM_TOP = 4.6, LINE_LEN = 22, LINE_OFF = -.6, LINE_H = new URLSearchParams(location.search).get('tq') === '0' ? .9 : 1.2;   // arm line 1.2 mm tall like the real one (IMG_1411), was 0.9
const LINE_D = .495;   // how far the line and the T's stem stand out (unchanged)
const QT = new URLSearchParams(location.search), EAR_END = +(QT.get('ee') ?? 2), EAR_FADE = +(QT.get('ef') ?? 6);
// ARM_HK (?ahk, mm): how much taller than its middle the arm is at the hinge (its top edge stays level with the corner, so a smaller
// value raises its bottom edge). v19 made it 9.5 mm there (6.6 + 2.9); since fit round 4 it is 7.5 mm (0.9): in normal renders
// next to the real arm (iPhone imix 330/342/420/432, laptop kmix 576/784) the band behind the T is ~40/43/52 px (real/0.9/2.9) at
// the same scale; the arm's top edge and its ear end are unchanged. ?ahk=2.9 gives the old arm.
const ARM_HK = +(QT.get('ahk') ?? .9);
// ?olm=0 (test) only: how much of the far arm the lens lets through (opacity), and the offset of its two soft copies (mm)
const LENS_T = Math.min(.99, +(QT.get('olt') ?? .85)), LENS_SOFT = +(QT.get('ols') ?? .3);
// FD (?fd, mm): total depth of the front (back face to front face, bevels included). The back face stays where it rests on the
// nose; the front face, the T and the start of the arm move with it. FRONT_DZ: how far the front face moves back.
const FD = +(QT.get('fd') ?? 5), FRONT_DZ = FD - 6;   // v33 (tfshape): 5 mm, was 6 (?fd=6 for the old front)
// BV (?bv, mm): radius of the rounded edge of the front (bevel size; its depth is 1.1x). 0.9 since v17.
const BV = +(QT.get('bv') ?? .5), BT = BV === .9 ? 1.0 : BV * 1.1;   // v36: 0.5 (crisper, flat-faced rims like IMG_1410); ?bv=.9 for v35
// ARM_TIP (?atip=0 for the old hook): the tip behind the ear bends down ~25° (12° -> 29° along it) instead of hooking ~45°:
// Paul's frame on the table (IMG_1403, side) bends 16-20° from ~112 mm, the retailer's side photo ~34°. Same 145 mm temple.
// Worn, the arm is drawn only to just past the ear (~85 mm), so this shows in product shots and near profile only.
const ARM_TIP = QT.get('atip') !== '0';
// TQ (?tq=0 for the old T): the T as on Paul's frame (IMG_1410 zoomed, 5.3 px/mm, camera blur taken off): crossbar 1.2 x 5.4 mm
// with rounded ends (was a 0.9 x 4.8 box), stem 1.1 mm tall (was 1.0), and inlaid: 0.1 mm proud of the acetate on the flat
// face (was 0.4); at the corner's rounded edge the stem keeps its old offset so it still wraps round it (IMG_1411: no side wall
// of the T shows even at 3/4).
// CT (?ct, mm, 0 = old): the top edge of the front drops this much more towards the corners (smoothly from |x| 55 to 70 mm, top
// edge only). IMG_1410: from x 40 to 70 mm Paul's frame's top drops 4.7 mm, the outline 3.8 (the corner tops were set by hand,
// the retailer photo's arms cover them); the corner then stood ~1.5 mm above the arm's top edge, which on the real frame
// (IMG_1411, IMG_1403) runs flush from the front into the arm.
const CT = +(QT.get('ct') ?? 1);
const OUTER = CT ? TF_OUTER.map(([x, y]) => { const t = Math.min(1, Math.max(0, (Math.abs(x) - 55) / 15)), w = Math.min(1, Math.max(0, (y - 12) / 4)); return [x, y - CT * t * t * (3 - 2 * t) * w]; }) : TF_OUTER;
const TQ = QT.get('tq') !== '0', T_W = TQ ? 1.2 : .9, T_H = TQ ? 5.4 : 4.8, T_STEM = TQ ? 1.1 : 1.0;
const tZ = x => (TQ && Math.abs(x) < 70 ? .25 : .55) + FRONT_DZ;   // T centre in front of wrapZ (T is 0.5 mm thick)
// the stem with TQ: 0.1 mm proud of the acetate all the way, so it follows the front's rounded outer edge (bevel BV x BT from
// x 69.5 to the edge at 70.4) round the corner to its side, where the arm's line starts; before, its end stood ~1.1 mm off the edge
const T_EDGE = 70.25;   // the outline's edge at the T's height (70.2-70.35 before smoothing)
const T_XS = TQ ? [66.9, 67.8, 68.7, 69.2, 69.6, 69.95, 70.15, 70.25] : [66.9, 67.8, 68.7, 69.6, 70.5];
const tStemZ = x => {
  if (!TQ) return wrapZ(x) + .55 + FRONT_DZ;
  const e = T_EDGE - BV, t = Math.min(1, Math.max(0, (x - e) / BV));
  return wrapZ(x) + FRONT_DZ + .4 + .1 - LINE_D / 2 - BT * (1 - Math.sqrt(1 - t * t));   // face + 0.1 - half its depth
};
function tCross() {
  if (!TQ) return new THREE.BoxGeometry(.9, 4.8, .5);
  const w = T_W / 2, h = T_H / 2, r = .3, sh = new THREE.Shape();
  sh.moveTo(-w + r, -h); sh.lineTo(w - r, -h); sh.quadraticCurveTo(w, -h, w, -h + r); sh.lineTo(w, h - r); sh.quadraticCurveTo(w, h, w - r, h);
  sh.lineTo(-w + r, h); sh.quadraticCurveTo(-w, h, -w, h - r); sh.lineTo(-w, -h + r); sh.quadraticCurveTo(-w, -h, -w + r, -h);
  const b = .08, g = new THREE.ExtrudeGeometry(sh, { depth: .5 - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 2, curveSegments: 4 });
  g.translate(0, 0, -(.5 - 2 * b) / 2); return g;
}
function armCurve(f) {
  const ox = f.side * f.L * Math.tan(f.open);
  const pts = [new THREE.Vector3(ox, 0, f.L), new THREE.Vector3(ox / 2, 0, f.L / 2), new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -.3, -22),
    new THREE.Vector3(0, -.8, -62), new THREE.Vector3(0, -2, -112), ...(ARM_TIP ? [new THREE.Vector3(0, -4.5, -124), new THREE.Vector3(0, -8.5, -133), new THREE.Vector3(0, -13.5, -145)]
      : [new THREE.Vector3(0, -6, -124), new THREE.Vector3(0, -13, -134), new THREE.Vector3(0, -21, -141)])];
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
}
// v19: taller, as the real arm looks next to the front in Paul's laptop video: 9.5 mm at the hinge (IMG_1403), ~7 mm halfway
// to the ear. Its top is level with the top of the corner where they meet, so the corner no longer stands above the arm.
function armSection(u, len, f) {
  const d = u * len - f.L, k = Math.max(0, 1 - Math.max(0, d) / 80);
  const h = 6.6 - .8 * u + ARM_HK * k ** 1.3 + (u > .9 ? (ARM_TIP ? 1.8 : 1.1) * (u - .9) / .1 : 0), w = 4.2 - 1.0 * u;
  // in front of the hinge the arm rises with its angle; it is only cut back where it would stand above the corner (y 20)
  const top = ARM_TOP - .3 * u - (u > .9 ? .3 * (u - .9) / .1 : 0), cut = d < 0 ? Math.max(0, -d * Math.tan(f.rel) - (20 - CT - SPEC.hingeY - ARM_TOP)) : 0;
  return { w, h: h - cut, mid: top - cut - (h - cut) / 2 };
}
function buildArm(f) {
  const curve = armCurve(f), len = curve.getLength(), N = 100;
  const arm = sweep(curve, 0, 1, N, u => { const s = armSection(u, len, f); return [s.w, s.h, 0, s.mid]; });
  // two groups: the outer side and top (lit like the front), and the inner side and underside, which face the head and are in
  // its shadow (on the real frame they stay black even when the outside catches the ceiling light)
  const outer = [], inner = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < 16; j++) {
    const a = i * 16 + j, b = i * 16 + (j + 1) % 16, x = PROF[j][0] + PROF[(j + 1) % 16][0], y = PROF[j][1] + PROF[(j + 1) % 16][1];
    (x * f.side < -.2 || y < -.6 ? inner : outer).push(a, a + 16, b, b, a + 16, b + 16);
  }
  const g = new THREE.BufferGeometry(); g.addGroup(0, outer.length, 0); g.addGroup(outer.length, inner.length, 1);
  g.setAttribute('position', new THREE.Float32BufferAttribute(arm.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(arm.dist.map(() => [1, 1, 1, 1]).flat(), 4));
  g.setIndex([...outer, ...inner]); g.computeVertexNormals(); g.userData.dist = arm.dist.map(x => x - f.L);
  // the silver line on the outside of the arm, from the front face to LINE_LEN mm behind the hinge seam
  // v19: one straight line through the middle of the arm, as on the real frame (v18 kept it at the T's height, which put it
  // on the arm's bottom edge when the arm angles down from the front). It starts at the front face, where the T's stem meets it
  const u0 = .2 / len, u1 = (f.L + LINE_LEN) / len, mid0 = armSection(f.L / len, len, f).mid + LINE_OFF;
  const ln = sweep(curve, u0, u1, 40, u => {
    const s = armSection(u, len, f), d = u * len - f.L;
    return [.35, LINE_H, f.side * (s.w / 2 + .05), d < 0 ? mid0 : s.mid + LINE_OFF];
  });
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(ln.pos, 3)); lg.setIndex(ln.idx); lg.computeVertexNormals();
  return { arm: g, line: lg };
}

function temple(side, mats) {
  const grp = new THREE.Group(), geo = buildArm({ side, L: 6, open: .15, rel: .25 });
  const arm = new THREE.Mesh(geo.arm, [mats.acetate, mats.shade]); arm.renderOrder = 3; grp.add(arm);
  const line = new THREE.Mesh(geo.line, mats.metal); line.renderOrder = 3; grp.add(line);
  // the arm as seen through the lens (?olm=0, switched on by occluder.js): two faint flat-dark copies drawn only inside the lens
  // shapes, 0.3 mm above and below the arm, so it reads lower in contrast and slightly soft there, like an arm seen through a real lens
  const inLens = [];
  if (mats.inLens) for (const dy of [-LENS_SOFT, LENS_SOFT]) {
    const a = new THREE.Mesh(geo.arm, mats.inLens); a.position.y = dy; a.renderOrder = 3; a.visible = false; grp.add(a); inLens.push(a);
  }
  // the side of the head and the ear below the arm (invisible, depth only): seen from below, as when looking up,
  // they hide the back half of the arm like on Paul's real frame; from the side or from above they are below the arm
  // and hide nothing. Hangs 4 mm under the arm, from 48 mm behind the hinge, 14 mm towards the head to 5 mm outside it.
  const occ = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  const under = new THREE.Mesh(new THREE.BoxGeometry(19, 66, 102), occ);
  under.position.set(-side * 4.5, -4 - 33, -48 - 51); under.renderOrder = -2;
  if (!/[?&]ub=0/.test(location.search)) grp.add(under);
  // the ear (invisible, depth only): an upright oval just outside the arm, its front edge where the arm meets the top of
  // the ear. Seen from the side the arm goes behind the ear there, as on the real frame, instead of being drawn over it.
  const ear = new THREE.Mesh(new THREE.CircleGeometry(1, 40), occ); ear.scale.set(15, 30, 1); ear.rotation.y = Math.PI / 2; ear.renderOrder = -2;
  if (!/[?&]eo=0/.test(location.search)) grp.add(ear);
  grp.userData = { side, arm, line, ear, inLens, key: '' };
  return grp;
}

// Fits the arms to the face: rebuilds them for the current angles between arm and front, puts the ear where the arm meets
// the top of the ear (ear = distance along the arm from the hinge, from the face scan), fades out the tip that runs behind
// the ear, and puts the T where the arm's silver line meets the front.
function setArmEnd(temples, tees, earAll) {
  for (const pivot of Object.values(temples)) {
    const t = pivot.children[0], u = t.userData, side = u.side, ear = typeof earAll === 'number' ? earAll : earAll[side < 0 ? 'L' : 'R'];
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(pivot.quaternion);          // the arm's direction, front coordinates
    const zf = wrapZ(70.4) + .2 + FRONT_DZ, L = zf - SPEC.hingeZ;                                   // front face to hinge seam
    // rel is rounded to 0.01 rad (0.6°): looking down, the fit changes the arm/front angle every frame (app.js poseFit), and the
    // arm is only rebuilt when the rounded angle changes
    const rel = Math.round(Math.atan2(-dir.y, -dir.z) / .01) * .01, open = Math.round(Math.abs(Math.atan2(dir.x, -dir.z)) / .01) * .01;
    const f = { side, L, open, rel }, key = [rel, open].map(x => x.toFixed(3)).join();
    if (key !== u.key) {
      const geo = buildArm(f); u.arm.geometry.dispose(); u.line.geometry.dispose();
      u.arm.geometry = geo.arm; u.line.geometry = geo.line; u.key = key;
      for (const m of u.inLens) m.geometry = geo.arm;
    }
    const g = u.arm.geometry, c = g.attributes.color, d = g.userData.dist;
    // v20: the arm ends where it meets the ear: it fades out over the last few mm (EAR_FADE) and the ear hides it from there on,
    // so the end is soft like on the Jil Sander try-on and an ear a few mm off does not show as a gap or an arm across the ear.
    // v19 let the arm's top edge run 25 mm past the ear (the ear's top was level with the arm): a thin spike over the ear.
    for (let i = 0; i < d.length; i++) c.setW(i, Math.max(0, Math.min(1, (ear + EAR_END - d[i]) / EAR_FADE)));
    c.needsUpdate = true;
    // the ear: an upright oval 30 x 60 mm, its top 12 mm above the arm, so its front edge crosses the arm steeply
    u.ear.position.set(side * 5.2, -18, -(ear + EAR_END + 12)); u.ear.rotation.set(0, Math.PI / 2 - side * .26, 0);
    // the T: its stem runs round the corner from the crossbar to where the arm's line starts, already sloping like the arm,
    // so crossbar, stem and line read as one T with a long stem, as on the real frame seen from the side
    // the T: its stem runs round the corner from the crossbar to where the arm's line starts, sloping like the arm, so
    // crossbar, stem and line read as one straight T with a long stem, as on the real frame seen from the side
    const yEdge = SPEC.hingeY + armSection(0, 1, { L: 0, rel: 0 }).mid + LINE_OFF + L * Math.tan(rel), [cross, stem] = tees[side < 0 ? 'L' : 'R'];
    // TQ: half the old slope. With the full slope (stem in the plane of the arm's line) it drooped ~1 mm seen from the front, where
    // Paul's frame shows it level (IMG_1410); level, it kinked into the arm's line at 3/4 (IMG_1411 shows them nearly in line)
    const pts = T_XS.map(x => new THREE.Vector3(side * x, yEdge + (TQ ? .5 : 1) * (wrapZ(x) - wrapZ(TQ ? T_EDGE : 70.4)) * Math.tan(rel), tStemZ(x)));
    const sw = sweep(new THREE.CatmullRomCurve3(pts), 0, 1, 12, () => [T_STEM, LINE_D, 0, 0], new THREE.Vector3(0, 1, 0));
    stem.geometry.dispose(); stem.geometry = new THREE.BufferGeometry(); stem.geometry.setAttribute('position', new THREE.Float32BufferAttribute(sw.pos, 3));
    stem.geometry.setIndex(sw.idx); stem.geometry.computeVertexNormals(); stem.position.y = 0;
    cross.position.y = pts[0].y;
  }
}

export function buildTomFord() {
  // v29 (polish 2): the real acetate is black with sharp, bright streaks along the rim bevels (IMG_1403/1410/1411), not a grey
  // sheen. v28 had one glossy layer at roughness .22 over the whole frame at 55% of the room light: a soft grey film everywhere.
  // Now: a dim, rougher base (specular .35, roughness .35) under a sharp clear coat (roughness .015) at the room's full strength,
  // so the room's bright parts (HDR) come out as thin streaks on the rounded bevels and the flat faces stay dark.
  // Default / ?m28=1: v28 materials; ?look=29: these. Test: ?br= base roughness, ?bs= base specular, ?cr= coat roughness, ?ai= room strength.
  // round 2 is off by default until checked live: ?look=29 turns all of it on (materials, lens, room, black floor, exposure)
  const MQ = new URLSearchParams(location.search), LOOK = LOOK_T, M28 = !(LOOK === 29 || LOOK === 30) || MQ.get('m28') === '1', L30 = LOOK === 30;   // look=31 keeps v31's materials
  // polish 3 (?look=30): base specular .2 and room strength 1. Physically the black acetate is one glossy surface: look=29's full
  // base specular under the clear coat mirrored the room twice, a grey sheen over the whole front. Frame median brightness on
  // the laptop clip (real 19-30) was 44-58 with look=29.
  const acetate = M28 ? new THREE.MeshPhysicalMaterial({ color: 0x0a0a0b, roughness: .22, metalness: 0, clearcoat: 1, clearcoatRoughness: .025, envMapIntensity: .55 })
    : new THREE.MeshPhysicalMaterial({ color: 0x060607, roughness: +(MQ.get('br') ?? .3), specularIntensity: +(MQ.get('bs') ?? (L30 ? .2 : 1)), metalness: 0, clearcoat: 1, clearcoatRoughness: +(MQ.get('cr') ?? .015), envMapIntensity: +(MQ.get('ai') ?? (L30 ? 1 : 1.3)) });
  // polished silver: a little emissive so it stays bright silver like the real T instead of mirroring the skin (pinkish).
  // v29: smoother (.08) and less emissive, so it shows the room's highlights like the real T's; the crossbar is rounded (below)
  const metal = M28 ? new THREE.MeshStandardMaterial({ color: 0xf2f3f5, metalness: 1, roughness: .16, envMapIntensity: 1.0, emissive: 0x3c3d40 })
    : new THREE.MeshStandardMaterial({ color: 0xf2f3f5, metalness: 1, roughness: +(MQ.get('tr') ?? .08), envMapIntensity: 1.15, emissive: 0x26272a });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9b46c, metalness: 1, roughness: .2 });   // kept for other colourways; this one has silver T's
  // v29 lens: anti-reflection coated, as on Paul's frame (green-tinted reflections in IMG_1410). Straight on it reflects ~0.8%
  // (greenish), at grazing angles up to ~half (slightly purple), on top of the usual Fresnel rise. v28 reflected a flat 0.7% of
  // the 8-bit room; a plain 2% (round 1 test) put a green haze over the eyes. ?lr= strength, ?lr=0 / ?m28=1 old lens.
  const LR = M28 ? 0 : +(MQ.get('lr') ?? 1);
  const lensMat = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: LR ? .05 : .04, metalness: 0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: LR || .18 });
  if (LR) { lensMat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
    { float fr = pow(1. - saturate(abs(dot(geometryNormal, geometryViewDir))), 3.);
      reflectedLight.indirectSpecular *= mix(vec3(.15, .24, .17), vec3(.5, .45, .56), fr); }`); }; lensMat.customProgramCacheKey = () => 'arlens'; }
  // same finish as the front: on Paul's real frame the arms catch the light just like the front does
  const armAcetate = acetate.clone(); armAcetate.envMapIntensity = +(MQ.get('ae') ?? (M28 ? .5 : acetate.envMapIntensity * .9)); armAcetate.vertexColors = true; armAcetate.transparent = true;
  const armMetal = metal.clone(); armMetal.emissive.setHex(M28 ? 0x6a6b6e : 0x4a4b4e);   // the line on the arm faces sideways and caught less light than the T: on the real arm it stands out as brightly
  const armShade = armAcetate.clone(); armShade.envMapIntensity = .08; armShade.clearcoat = .3;
  if (GRAZE < 1) { armAcetate.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
    { float gz = mix(${GRAZE.toFixed(3)}, 1., smoothstep(.05, .45, abs(dot(geometryNormal, geometryViewDir))));
      reflectedLight.indirectSpecular *= gz;
      #ifdef USE_CLEARCOAT
      clearcoatSpecularIndirect *= gz;
      #endif
    }`); }; armAcetate.customProgramCacheKey = () => 'armgz' + GRAZE; }   // the arms' top and bottom edges, seen edge-on (GRAZE)
  // through a lens you see your own temple, never the arm (it runs behind the head's side):
  // the lens shapes mark the stencil, and the arms are not drawn where it is marked
  for (const m of [armAcetate, armShade, armMetal]) Object.assign(m, { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp });
  // ?olm=0: the arm drawn only inside the lens shapes, faint and soft (LENS_T: its opacity where the two soft copies overlap; 0.85
  // matches the real arm seen through Paul's lenses: iPhone imix 408/420/712 real 64-76 vs ours 71-75, laptop kmix 576/584 35-38 vs 42)
  // Plain dark colour, no reflections: through a lens the arm reads as a flat dark band (iPhone imix 420/712, laptop kmix 576/584);
  // with the glossy materials made faint only their highlights were left (two thin grey lines)
  // (no silver line: through the lens you see the arm's inner side). userData.op0: full opacity, faded by occluder.js at strong turns
  const inLens = [0x101012, 0x0c0c0e].map(col => new THREE.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false,
    vertexColors: true, opacity: 1 - Math.sqrt(1 - LENS_T), stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc,
    stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp }));
  for (const m of inLens) m.userData.op0 = m.opacity;
  const maskMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false, side: THREE.DoubleSide, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp });
  const root = new THREE.Group(), front = new THREE.Group(); root.add(front);

  // smoothed (see smoothLoop) and resampled every 0.6 mm so it also bends smoothly round the face
  const OUT = resample(smoothLoop(OUTER, 1.2), .6), LENS = [TF_LENS_L, TF_LENS_R].map(c => resample(smoothLoop(c, 1.2), .6));
  const shape = new THREE.Shape(v2(OUT));
  for (const c of LENS) shape.holes.push(new THREE.Path(v2(c)));
  // bevelOffset keeps the rounded edge inside the traced outline, so the rims stay as slim as on the real frame
  const fg = new THREE.ExtrudeGeometry(shape, { depth: FD - 2 * BT, bevelEnabled: true, bevelThickness: BT, bevelSize: BV, bevelOffset: -BV, bevelSegments: 5, curveSegments: 6, steps: 1 });
  fg.translate(0, 0, -5.6 + BT);   // back face at z -5.6
  const fm = new THREE.Mesh(frontGeo(fg, LENS), occlude(acetate.clone())); fm.renderOrder = 2; front.add(fm);
  for (const c of LENS) { const m = new THREE.Mesh(lensGeo(c), lensMat); m.renderOrder = 6; m.visible = MQ.get('lens') !== '0'; front.add(m);   // ?lens=0: test only, no lens surface
  const k = new THREE.Mesh(m.geometry, maskMat); k.renderOrder = 1; front.add(k); }

  // the silver T on both corners, as on Paul's frame (photo IMG_1410): the crossbar stands upright on the lens side, the stem
  // runs outwards to the corner, wraps round its outer edge and carries on along the arm (strip in temple()) as one line
  const tees = {};
  for (const s of [-1, 1]) {
    const y = 14.6, zf = x => wrapZ(x) + tZ(x);                      // measured on IMG_1410: crossbar 3.5 mm in from the edge
    const cross = new THREE.Mesh(tCross(), metal); cross.position.set(s * 66.9, y, zf(66.9)); cross.rotation.y = -Math.atan(wrapSlope(s * 66.9)); front.add(cross);
    // the stem follows the corner's curve from the crossbar to the edge
    const sc = new THREE.CatmullRomCurve3([66.9, 68.1, 69.3, 70.5].map(x => new THREE.Vector3(s * x, 0, zf(x))));
    const sw = sweep(sc, 0, 1, 12, () => [T_STEM, .5, 0, 0], new THREE.Vector3(0, 1, 0)), sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sw.pos, 3)); sg.setIndex(sw.idx); sg.computeVertexNormals();
    const stem = new THREE.Mesh(sg, metal); stem.position.y = y; front.add(stem);
    tees[s < 0 ? 'L' : 'R'] = [cross, stem];                       // height set by setArmEnd, level with the arm's line
  }
  const temples = {};
  for (const [n, s] of [['L', -1], ['R', 1]]) {
    const pivot = new THREE.Group(); pivot.position.set(s * SPEC.hingeX, SPEC.hingeY, SPEC.hingeZ + wrapZ(SPEC.hingeX) * 0); root.add(pivot);
    pivot.add(temple(s, { acetate: armAcetate, metal: armMetal, shade: armShade, inLens })); temples[n] = pivot;
  }
  // test (?hp=line,stem,cross,arm): hide these parts, to find what draws what in a render
  const HP = (QT.get('hp') || '').split(',');
  for (const n of ['L', 'R']) { const u = temples[n].children[0].userData; if (HP.includes('line')) u.line.visible = false; if (HP.includes('arm')) u.arm.visible = false;
    if (HP.includes('cross')) tees[n][0].visible = false; if (HP.includes('stem')) tees[n][1].visible = false; }
  return { root, front, temples, lenses: LENS, materials: { acetate: fm.material, metal, gold, lensMat }, setArmEnd: ear => setArmEnd(temples, tees, ear) };
}
