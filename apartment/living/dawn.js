// Adapted from Leon Lin, Room at Dawn (MIT). See NOTICE.txt.
import * as THREE from 'three';
// Deterministic randomness + noise. Everything procedural in the scene must go through
// these so the baked lighting file always lines up with the regenerated geometry.

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class RNG {
  constructor(seed = 1) { this.f = mulberry32(seed); }
  next() { return this.f(); }
  range(a, b) { return a + (b - a) * this.f(); }
  int(a, b) { return Math.floor(this.range(a, b + 1)); }
  pick(arr) { return arr[Math.floor(this.f() * arr.length)]; }
  chance(p) { return this.f() < p; }
  sign() { return this.f() < 0.5 ? -1 : 1; }
  gauss() {
    let u = 0; while (u === 0) u = this.f();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * this.f());
  }
  fork() { return new RNG(Math.floor(this.f() * 2147483647)); }
}

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const fract = (x) => x - Math.floor(x);

function h2(ix, iy, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function h3(ix, iy, iz, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2246822519) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export const hash2 = h2, hash3 = h3;
const mod = (a, n) => ((a % n) + n) % n;

// Value noise 0..1. period>0 makes it tile every `period` lattice cells.
export function vnoise2(x, y, seed = 0, period = 0) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  let x0 = ix, x1 = ix + 1, y0 = iy, y1 = iy + 1;
  if (period) { x0 = mod(x0, period); x1 = mod(x1, period); y0 = mod(y0, period); y1 = mod(y1, period); }
  const a = h2(x0, y0, seed), b = h2(x1, y0, seed), c = h2(x0, y1, seed), d = h2(x1, y1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function vnoise3(x, y, z, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const n = (a, b, c) => h3(ix + a, iy + b, iz + c, seed);
  const x00 = lerp(n(0, 0, 0), n(1, 0, 0), u), x10 = lerp(n(0, 1, 0), n(1, 1, 0), u);
  const x01 = lerp(n(0, 0, 1), n(1, 0, 1), u), x11 = lerp(n(0, 1, 1), n(1, 1, 1), u);
  return lerp(lerp(x00, x10, v), lerp(x01, x11, v), w);
}

// fbm 0..1 (roughly). period applies to the base octave and doubles per octave.
export function fbm2(x, y, { oct = 4, gain = 0.5, lac = 2, seed = 0, period = 0 } = {}) {
  let a = 0.5, s = 0, n = 0, f = 1;
  for (let i = 0; i < oct; i++) {
    s += a * vnoise2(x * f, y * f, seed + i * 17, period ? Math.round(period * f) : 0);
    n += a; a *= gain; f *= lac;
  }
  return s / n;
}
export function fbm3(x, y, z, { oct = 4, gain = 0.5, lac = 2, seed = 0 } = {}) {
  let a = 0.5, s = 0, n = 0, f = 1;
  for (let i = 0; i < oct; i++) { s += a * vnoise3(x * f, y * f, z * f, seed + i * 17); n += a; a *= gain; f *= lac; }
  return s / n;
}
// "Billow": round tops, sharp creases. Good for pillowy cloth.
export function billow2(x, y, opts = {}) {
  const { oct = 4, gain = 0.5, lac = 2, seed = 0 } = opts;
  let a = 0.5, s = 0, n = 0, f = 1;
  for (let i = 0; i < oct; i++) { s += a * Math.abs(vnoise2(x * f, y * f, seed + i * 17) * 2 - 1); n += a; a *= gain; f *= lac; }
  return s / n;
}
// Cellular (Worley) noise: returns [f1, f2, cellId] in lattice units. Tiles with `period`.
export function worley2(x, y, seed = 0, period = 0) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let f1 = 9, f2 = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    let cx = ix + i, cy = iy + j;
    const hx = period ? mod(cx, period) : cx, hy = period ? mod(cy, period) : cy;
    const px = cx + h2(hx, hy, seed), py = cy + h2(hx, hy, seed + 101);
    const d = Math.hypot(px - x, py - y);
    if (d < f1) { f2 = f1; f1 = d; id = h2(hx, hy, seed + 202); } else if (d < f2) f2 = d;
  }
  return [f1, f2, id];
}

// Procedural texture plumbing: float height fields -> normal maps, canvases -> textures.


export let MAX_ANISO = 8;
export function setMaxAniso(n) { MAX_ANISO = n; }

export function makeCanvas(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}

// Fill a Float32Array height field. fn(u, v, x, y) with u,v in 0..1.
export function field(w, h, fn) {
  const H = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) H[y * w + x] = fn(x / w, y / h, x, y);
  return H;
}

// Height field -> tangent-space normal map (RGBA8). `strength` is in texels of height per unit.
export function normalData(H, w, h, strength = 1, wrap = true) {
  const out = new Uint8Array(w * h * 4);
  const at = (x, y) => {
    if (wrap) { x = (x + w) % w; y = (y + h) % h; } else { x = Math.min(w - 1, Math.max(0, x)); y = Math.min(h - 1, Math.max(0, y)); }
    return H[y * w + x];
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * 0.5 * strength;
    const dy = (at(x, y + 1) - at(x, y - 1)) * 0.5 * strength;
    const il = 1 / Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    out[i] = (-dx * il * 0.5 + 0.5) * 255; out[i + 1] = (-dy * il * 0.5 + 0.5) * 255; out[i + 2] = (il * 0.5 + 0.5) * 255; out[i + 3] = 255;
  }
  return out;
}

function finish(t, { srgb = false, repeat = null, aniso = MAX_ANISO, wrap = true, flipY = false, mip = true } = {}) {
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = aniso; t.flipY = flipY;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  t.needsUpdate = true;
  return t;
}

export function dataTex(data, w, h, opts) { return finish(new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType), opts); }
export function canvasTex(canvas, opts = {}) { return finish(new THREE.CanvasTexture(canvas), { flipY: true, ...opts }); }
export function normalTex(H, w, h, strength, opts = {}) { return dataTex(normalData(H, w, h, strength, opts.wrap !== false), w, h, opts); }

// Pack up to 3 float fields (0..1) into an RGBA8 data texture (e.g. AO / roughness / metal).
export function packTex(w, h, r, g, b, opts) {
  const out = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    out[i * 4] = r ? r[i] * 255 : 255; out[i * 4 + 1] = g ? g[i] * 255 : 255; out[i * 4 + 2] = b ? b[i] * 255 : 255; out[i * 4 + 3] = 255;
  }
  return dataTex(out, w, h, opts);
}

// RGB colour field from fn(u,v,x,y) -> [r,g,b] in sRGB 0..1.
export function colorTex(w, h, fn, opts = {}) {
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = fn(x / w, y / h, x, y), i = (y * w + x) * 4;
    out[i] = c[0] * 255; out[i + 1] = c[1] * 255; out[i + 2] = c[2] * 255; out[i + 3] = c.length > 3 ? c[3] * 255 : 255;
  }
  return dataTex(out, w, h, { srgb: true, ...opts });
}

// Average linear colour of a canvas / data array, used as bounce albedo for the light bake.
export function avgColor(data) {
  let r = 0, g = 0, b = 0; const n = data.length / 4;
  const lin = (c) => Math.pow(c / 255, 2.2);
  for (let i = 0; i < data.length; i += 16) { r += lin(data[i]); g += lin(data[i + 1]); b += lin(data[i + 2]); }
  const k = 4 / n; return [r * k, g * k, b * k];
}

const cache = new Map();
function once(key, fn) { if (!cache.has(key)) cache.set(key, fn()); return cache.get(key); }
export function weaveNormal(slub = 0.3, strength = 2.0, threads = 96) {
  return once(`weave${slub}|${strength}|${threads}`, () => {
    const N = 512, T = threads;
    const H = field(N, N, (u, v) => {
      const x = u * T, y = v * T;
      const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      const over = (ix + iy) & 1;                           // which thread is on top
      const wx = 0.75 + slub * (hash2(ix, 7, 1) - 0.5) * 1.6, wy = 0.75 + slub * (hash2(3, iy, 2) - 0.5) * 1.6;
      const tx = Math.max(0, 1 - Math.abs(fx - 0.5) * 2 / wx), ty = Math.max(0, 1 - Math.abs(fy - 0.5) * 2 / wy);
      const warp = Math.sqrt(tx) * (over ? 1 : 0.55) * (0.6 + 0.4 * Math.sin(fy * Math.PI));
      const weft = Math.sqrt(ty) * (over ? 0.55 : 1) * (0.6 + 0.4 * Math.sin(fx * Math.PI));
      return Math.max(warp, weft) + (vnoise2(u * 40, v * 40, 4, 40) - 0.5) * 0.25 * slub;
    });
    return normalTex(H, N, N, strength);
  });
}
export function captureEnv(renderer, scene, pos, boxMin, boxMax, size = 256) {
  const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cam = new THREE.CubeCamera(0.03, 200, rt);
  cam.position.copy(pos);
  
  cam.update(renderer, scene);
  const pm = new THREE.PMREMGenerator(renderer);
  const target = pm.fromCubemap(rt.texture);
  pm.dispose(); rt.dispose();
  return {target,pos,boxMin,boxMax};
}

