// Every object on the site is described here as a set of coloured blocks.
// Shapes are generated in code (no model files to download).
import { logoPath } from '../../data/logo';

export type Shape = {
  /** x, y, z, size per block, fitted into a radius-1 sphere (or wider when `spread` is set) */
  pos: Float32Array;
  /** r, g, b per block, 0..1 sRGB */
  col: Float32Array;
  count: number;
  /** resting rotation */
  yaw: number;
  pitch: number;
  /** how far it swings while idle, in radians */
  sway: number;
  /** ripple height, for the flat field */
  wave: number;
  /** 0..1 contact shadow strength */
  shadow: number;
  /** y of the ground the object stands on */
  floor: number;
};

type RGB = [number, number, number];
type Vox = { x: number; y: number; z: number; c: RGB };
type Look = Partial<Pick<Shape, 'yaw' | 'pitch' | 'sway' | 'wave' | 'shadow'>> & { radius?: number };

const hex = (h: string): RGB => [
  parseInt(h.slice(1, 3), 16) / 255,
  parseInt(h.slice(3, 5), 16) / 255,
  parseInt(h.slice(5, 7), 16) / 255,
];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rnd = (seed: number) => {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
};

const INK = hex('#141a3c');
const ICE = hex('#f3f6ff');
const BLUE = hex('#3f63ff');
const CYAN = hex('#45c6ee');
const POP = ['#2fd3bd', '#5fb2ff', '#ffd23f', '#c79bff', '#ff7d52'].map(hex);

/** Sample fn over a w*h*d box centred on the origin and keep only blocks that can be seen. */
function volume(w: number, h: number, d: number, fn: (x: number, y: number, z: number) => RGB | null): Vox[] {
  const grid: (RGB | null)[] = new Array(w * h * d);
  const at = (i: number, j: number, k: number) =>
    i < 0 || j < 0 || k < 0 || i >= w || j >= h || k >= d ? null : grid[i + w * (j + h * k)];
  for (let k = 0; k < d; k++)
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) grid[i + w * (j + h * k)] = fn(i - (w - 1) / 2, j - (h - 1) / 2, k - (d - 1) / 2);
  const out: Vox[] = [];
  for (let k = 0; k < d; k++)
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const c = at(i, j, k);
        if (!c) continue;
        if (at(i - 1, j, k) && at(i + 1, j, k) && at(i, j - 1, k) && at(i, j + 1, k) && at(i, j, k - 1) && at(i, j, k + 1)) continue;
        out.push({ x: i - (w - 1) / 2, y: j - (h - 1) / 2, z: k - (d - 1) / 2, c });
      }
  return out;
}

/** Draw in 2D, read it back as a grid of filled cells. */
function raster(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const q = 6;
  const cv = document.createElement('canvas');
  cv.width = w * q;
  cv.height = h * q;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  g.scale(q, q);
  g.fillStyle = g.strokeStyle = '#fff';
  draw(g);
  const px = g.getImageData(0, 0, w * q, h * q).data;
  return (x: number, y: number) => {
    const i = Math.round(x + (w - 1) / 2);
    const j = Math.round((h - 1) / 2 - y);
    if (i < 0 || j < 0 || i >= w || j >= h) return false;
    let sum = 0;
    for (let b = 0; b < q; b++) for (let a = 0; a < q; a++) sum += px[((j * q + b) * w * q + i * q + a) * 4 + 3];
    return sum / (q * q) > 118;
  };
}

function finish(vox: Vox[], look: Look = {}): Shape {
  // bottom-up order keeps the flight paths of two shapes roughly parallel
  const r = rnd(7);
  const order = vox.map((v) => ({ v, k: v.y + r() * 5 })).sort((a, b) => a.k - b.k);
  let minY = Infinity,
    maxY = -Infinity,
    minX = Infinity,
    maxX = -Infinity;
  for (const { x, y } of vox) {
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
  }
  const cy = (minY + maxY) / 2;
  const cx = (minX + maxX) / 2;
  let far = 0;
  for (const { x, y, z } of vox) far = Math.max(far, Math.hypot(x - cx, y - cy, z));
  const s = (look.radius ?? 1) / (far + 0.5);
  const pos = new Float32Array(vox.length * 4);
  const col = new Float32Array(vox.length * 3);
  order.forEach(({ v }, i) => {
    pos.set([(v.x - cx) * s, (v.y - cy) * s, v.z * s, s * 0.5 * 0.94], i * 4);
    col.set(v.c, i * 3);
  });
  return {
    pos,
    col,
    count: vox.length,
    yaw: look.yaw ?? -0.45,
    pitch: look.pitch ?? 0.16,
    sway: look.sway ?? 0.28,
    wave: look.wave ?? 0,
    shadow: look.shadow ?? 1,
    floor: (minY - 0.5 - cy) * s,
  };
}

/* ───────── the logo ───────── */
function logo(): Shape {
  const W = 62,
    H = 56;
  const k = W / 406;
  const on = raster(W, H, (g) => {
    g.scale(k, k);
    g.lineWidth = 21;
    g.lineJoin = 'miter';
    g.stroke(new Path2D(logoPath));
  });
  const r = rnd(3);
  return finish(
    volume(W, H, 5, (x, y) => {
      if (!on(x, y)) return null;
      const t = (x + y) / (W + H) + 0.5;
      if (r() < 0.045) return POP[(r() * POP.length) | 0];
      return t < 0.42 ? mix(BLUE, CYAN, t / 0.42) : mix(CYAN, ICE, Math.min(1, (t - 0.42) / 0.2));
    }),
    { yaw: -0.42, pitch: 0.1, sway: 0.3, radius: 1.12, shadow: 0 },
  );
}

/* ───────── Convertfloor: two documents, one becoming the other ───────── */
function documents(): Shape {
  const W = 22,
    H = 29,
    fold = 7;
  const sheet = (x: number, y: number, back: boolean): RGB | null => {
    const i = x + W / 2,
      j = H / 2 - y; // from the top-left corner
    if (i < 0 || j < 0 || i >= W || j >= H) return null;
    const diag = i - (W - fold) - j;
    if (diag > 0) return null;
    if (diag > -1.2 || (i > W - fold && j < fold && diag > -fold)) return back ? hex('#0b5f58') : hex('#b9d8d6');
    return back ? hex('#0e8579') : ICE;
  };
  const line = (x: number, y: number) => {
    const j = Math.round(H / 2 - y);
    const i = x + W / 2;
    return i > 3.5 && ((j === 10 || j === 11) && i < 12 ? 1 : (j === 16 || j === 20 || j === 24) && i < (j === 24 ? 12 : 18.5) ? 2 : 0);
  };
  return finish(
    [
      ...volume(W + 2, H + 2, 2, (x, y, z) => {
        const c = sheet(x, y, false);
        if (!c) return null;
        const l = z > 0 ? line(x, y) : 0;
        return l === 1 ? hex('#ff7d52') : l === 2 ? INK : c;
      }).map((v) => ({ ...v, x: v.x - 5, y: v.y - 4, z: v.z + 5 })),
      ...volume(W + 2, H + 2, 2, (x, y, z) => {
        const c = sheet(x, y, true);
        return c && z > 0 && line(x, y) ? hex('#8ff0e2') : c;
      }).map((v) => ({ ...v, x: v.x + 6, y: v.y + 4, z: v.z - 5 })),
    ],
    { yaw: 0.52, pitch: 0.12, sway: 0.24 },
  );
}

/* ───────── RentABazar: a car, the most-listed category ───────── */
function car(): Shape {
  const RED = hex('#ff4f3d'),
    DARK = hex('#c22f2a'),
    GLASS = hex('#16204d'),
    TYRE = hex('#1b1f33'),
    RIM = hex('#dfe6f5');
  const L = 38,
    H = 16,
    D = 18;
  return finish(
    volume(L, H, D, (x, y, z) => {
      const j = y + H / 2 - 0.5; // 0 = road
      const az = Math.abs(z);
      // wheels
      for (const wx of [-10.5, 11.5]) {
        const r = Math.hypot(x - wx, j - 3.5);
        if (az > 5.4 && az < 9 && r < 4.2) return r < 1.9 && az > 7.4 ? RIM : TYRE;
        if (r < 5.2 && az > 5.4) return null;
      }
      const w = 8.6;
      // lower body
      if (j >= 2.5 && j < 8.6 && az < w && Math.abs(x) < 18.6) {
        const nose = Math.abs(x) - 17;
        if (nose > 0 && (j > 7.4 || az > w - nose - 0.2)) return null;
        if (x < -17.4 && j > 5 && j < 7.4 && az > 4) return hex('#fff3b8');
        if (x > 17.4 && j > 5 && j < 7.4 && az > 4) return hex('#8f1420');
        if (Math.abs(x) > 17.4 && j < 4.6) return RIM;
        if (j < 3.6) return DARK;
        if (az > w - 1.2 && Math.abs(x - 1) < 0.6 && j > 3.6) return DARK;
        return RED;
      }
      // cabin, tapering towards the roof
      if (j >= 8.6 && j < 15) {
        const t = (j - 8.6) / 6.4;
        const front = -8.6 + t * 4.4,
          back = 12.6 - t * 3.4,
          side = 7.6 - t * 1.6;
        if (x < front || x > back || az > side) return null;
        if (j > 13.4) return RED;
        const pillar = az > side - 1.1 && (x < front + 1 || x > back - 1 || Math.abs(x - 1.5) < 0.6);
        return pillar ? RED : GLASS;
      }
      return null;
    }),
    { yaw: 0.62, pitch: 0.26, sway: 0.42, radius: 1.12 },
  );
}

/* ───────── PFA App: food, inspected ───────── */
function apple(): Shape {
  const N = 27;
  return finish(
    volume(N, N + 6, N, (x, y, z) => {
      const rr = Math.hypot(x, z);
      const yy = y + 3;
      // leaf and stem
      if (rr < 1.3 && yy > 6 && yy < 15) return hex('#6b3a1e');
      const lx = x - 5.4,
        ly = yy - 13 - x * 0.18;
      if ((lx * lx) / 24 + (z * z) / 7 < 1 && Math.abs(ly) < 1.1) return hex(z === 0 ? '#8fe06a' : '#37b24d');
      // body: a sphere with dimples top and bottom
      const dip = 4.6 * Math.exp(-(rr * rr) / 15);
      const top = 11.4 - dip - (rr * rr) / 90;
      const R = 12.6 - Math.max(0, -yy) * 0.12;
      const shell = (rr * rr) / (R * R) + (yy * yy) / (11.8 * 11.8);
      if (shell > 1 || yy > top || yy < -11.4 + dip * 0.6) return null;
      // tick on the front
      const f = Math.abs(yy + 1 - (x < -2 ? -(x + 2) - 4 : (x + 2) * 1.05 - 4));
      if (z > 5 && x > -6.5 && x < 5.5 && f < 1.5) return ICE;
      return mix(hex('#b3122f'), hex('#ff3b46'), Math.min(1, (yy + 11) / 20));
    }),
    { yaw: -0.3, pitch: 0.2, sway: 0.4 },
  );
}

/* ───────── Capital Diversa: returns as a mountain range ───────── */
function peaks(): Shape {
  const N = 29;
  const hill = (x: number, z: number, cx: number, cz: number, h: number, w: number) => h * Math.max(0, 1 - Math.hypot(x - cx, z - cz) / w);
  const height = (x: number, z: number) =>
    Math.round(
      2 +
        Math.max(hill(x, z, 5, -5, 22, 10.5), hill(x, z, -5, 0, 17, 8), hill(x, z, -9, 8, 10, 6.5), hill(x, z, 9, 8, 8, 6)) +
        Math.sin(x * 1.7) * Math.cos(z * 1.3) * 0.7,
    );
  return finish(
    volume(N, 28, N, (x, y, z) => {
            const j = y + 13.5;
      const h = height(x, z);
      if (j > h) return null;
      if (h - j > 5 && Math.max(Math.abs(x), Math.abs(z)) < 14) return null; // hollow
      if (h > 11 && j > 11.5 + Math.sin(x * 2 + z) * 1.2) return ICE;
      if (h > 5) return mix(hex('#4a3aa8'), hex('#8c6bff'), Math.min(1, j / 14));
      return j < 2 ? hex('#2b2468') : hex('#ff9a4d');
    }),
    { yaw: 0.55, pitch: 0.34, sway: 0.4 },
  );
}

/* ───────── E-Cafe: a cup of coffee ───────── */
function cup(): Shape {
  const COFFEE = hex('#4a2416'),
    CREMA = hex('#b9723c');
  return finish(
    volume(37, 30, 31, (x, y, z) => {
      const X = x + 2.5;
      const j = y + 14.5;
      const r = Math.hypot(X, z);
      // saucer
      if (j < 2.5) return r < 8 + j * 3.3 && r > (j > 1 ? 11 : 0) ? (j > 1 && r > 13.2 ? BLUE : ICE) : null;
      // body
      const R = 7.2 + Math.sqrt(Math.max(0, j - 2)) * 1.15;
      if (j < 18.5 && r < R) {
        if (r > R - 1.6) return j > 14 && j < 16 ? BLUE : ICE;
        if (j < 4) return ICE;
        if (j > 14.6 && j < 16) return r < 5.4 && Math.abs(r - 3.6) < 1 ? CREMA : r > 8.6 ? CREMA : COFFEE;
        return null;
      }
      // handle
      const hr = Math.hypot(X - 11.2, j - 11);
      if (Math.abs(z) < 1.6 && X > 10 && hr > 3.6 && hr < 6) return ICE;
      // steam
      if (j > 20) {
        for (const [ox, oz, a, b] of [[-3.5, 1, 20.5, 27], [1.5, -1, 21, 29.5], [5, 2, 20.5, 26]])
          if (j > a && j < b && Math.abs(X - ox - Math.sin(j * 0.75 + ox) * 1.4) < 0.8 && Math.abs(z - oz) < 0.8) return hex('#ffe9dc');
      }
      return null;
    }),
    { yaw: -0.5, pitch: 0.36, sway: 0.36 },
  );
}

/* ───────── a solid cube: the raw material ───────── */
function cube(): Shape {
  const r = rnd(11);
  const n = 16;
  return finish(
    volume(n, n, n, () => (r() < 0.36 ? POP[(r() * POP.length) | 0] : mix(BLUE, ICE, r() < 0.5 ? 0 : 0.92))),
    { yaw: 0.7, pitch: 0.5, sway: 0.5 },
  );
}

/* ───────── flat rippling field behind the About text ───────── */
function field(): Shape {
  const W = 72,
    D = 34;
  const r = rnd(5);
  const vox: Vox[] = [];
  for (let k = 0; k < D; k++)
    for (let i = 0; i < W; i++) {
      const c = r() < 0.05 ? POP[(r() * POP.length) | 0] : mix(hex('#24307e'), BLUE, r() * 0.7);
      vox.push({ x: (i - (W - 1) / 2) * 1.12, y: 0, z: (k - (D - 1) / 2) * 1.12, c });
    }
  return finish(vox, { yaw: 0, pitch: 0.42, sway: 0.05, wave: 0.11, shadow: 0, radius: 2.3 });
}

/* ───────── the stack, literally: four slabs, one pulled forward ───────── */
function slabs(active: number): Shape {
  const cols = ['#45c6ee', '#6fd06a', '#ffd23f', '#ff7d52'].map(hex); // front end on top
  const vox: Vox[] = [];
  for (let l = 0; l < 4; l++) {
    const on = l === active;
    const y = (1.5 - l) * 7.4;
    for (const v of volume(19, 3, 19, (x, _, z) => {
      if (Math.abs(x) + Math.abs(z) > 17) return null; // clipped corners
      return cols[l];
    }))
      vox.push({
        x: v.x + (on ? 6.5 : 0),
        y: y + v.y,
        z: v.z + (on ? 6.5 : 0),
        c: on ? (v.y > 0 && Math.abs(v.x) < 5 && Math.abs(v.z) < 5 ? ICE : v.c) : mix(v.c, hex('#28306b'), active < 0 ? 0 : 0.72),
      });
  }
  return finish(vox, { yaw: 0.785, pitch: 0.5, sway: 0.1, radius: 1.1 });
}

/* ───────── contact ───────── */
function bubble(): Shape {
  const W = 38,
    H = 32;
  const on = raster(W, H, (g) => {
    g.beginPath();
    g.roundRect(0, 0, W, 24, 7);
    g.fill();
    g.beginPath();
    g.moveTo(6, 22);
    g.lineTo(6, 32);
    g.lineTo(17, 22);
    g.fill();
  });
  return finish(
    volume(W, H, 6, (x, y, z) => {
      if (!on(x, y)) return null;
      if (z > 2)
        for (const [i, dx] of [-9, 0, 9].entries()) if (Math.hypot(x - dx, y - 4) < 2.7) return [POP[4], POP[2], BLUE][i];
      return z < -1 ? hex('#c9d4ff') : ICE;
    }),
    { yaw: -0.4, pitch: 0.1, sway: 0.3 },
  );
}

function tick(): Shape {
  const on = raster(42, 34, (g) => {
    g.lineWidth = 8.5;
    g.lineJoin = 'miter';
    g.beginPath();
    g.moveTo(4, 17);
    g.lineTo(16, 28);
    g.lineTo(38, 5);
    g.stroke();
  });
  return finish(volume(42, 34, 7, (x, y) => (on(x, y) ? mix(hex('#17b67a'), hex('#8df5bd'), (x + 21) / 42) : null)), {
    yaw: -0.35,
    pitch: 0.1,
    sway: 0.4,
  });
}

function notFound(): Shape {
  const on = raster(66, 26, (g) => {
    g.font = '900 32px Mona, Arial Black, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('404', 33, 14.5, 64);
  });
  return finish(volume(66, 26, 6, (x, y) => (on(x, y) ? (x < -11 ? POP[4] : x > 11 ? POP[0] : ICE) : null)), {
    yaw: -0.3,
    pitch: 0.12,
    sway: 0.3,
    radius: 1.25,
  });
}

const make = {
  logo,
  documents,
  car,
  apple,
  peaks,
  cup,
  cube,
  field,
  stack: () => slabs(-1),
  stack0: () => slabs(0),
  stack1: () => slabs(1),
  stack2: () => slabs(2),
  stack3: () => slabs(3),
  bubble,
  tick,
  notFound,
};
export type ShapeName = keyof typeof make;

const cache = new Map<ShapeName, Shape>();
export function getShape(name: ShapeName): Shape {
  let s = cache.get(name);
  if (!s) cache.set(name, (s = make[name]()));
  return s;
}
export const isShape = (n: string): n is ShapeName => n in make;
