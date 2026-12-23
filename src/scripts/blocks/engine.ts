// One instanced mesh, one draw call: a few thousand bevelled blocks that fly
// from any shape to any other. Raw WebGL2, no 3D library.
import { getShape, type Shape, type ShapeName } from './shapes';

const common = `#version 300 es
precision highp float;
layout(location=0) in vec3 p;
layout(location=1) in vec3 n;
layout(location=2) in vec4 a;   // from: xyz, size
layout(location=3) in vec4 b;   // to:   xyz, size
layout(location=4) in vec3 ca;
layout(location=5) in vec3 cb;
layout(location=6) in vec4 sd;  // tumble axis, delay
uniform float u_m, u_time, u_push, u_arc;
uniform vec2 u_wave, u_ptr;
uniform mat3 u_rot;

mat3 spin(vec3 k, float t){
  float s = sin(t), c = cos(t), o = 1.0 - c;
  return mat3(o*k.x*k.x+c, o*k.x*k.y+k.z*s, o*k.x*k.z-k.y*s,
              o*k.x*k.y-k.z*s, o*k.y*k.y+c, o*k.y*k.z+k.x*s,
              o*k.x*k.z+k.y*s, o*k.y*k.z-k.x*s, o*k.z*k.z+c);
}
float ripple(vec3 q){
  return sin(q.x*3.1 + u_time*1.1) * cos(q.z*3.7 - u_time*0.8) + 0.5*sin(q.x*1.3 - q.z*2.2 + u_time*0.6);
}
// returns the block's vertex in world space, writes its normal and colour mix
vec3 place(out vec3 nw, out float e){
  float t = clamp(u_m * 1.55 - sd.w * 0.55, 0.0, 1.0);
  e = t < 0.5 ? 4.0*t*t*t : 1.0 - pow(-2.0*t + 2.0, 3.0) * 0.5;
  float mid = 4.0 * e * (1.0 - e);
  vec3 c = mix(a.xyz, b.xyz, e);
  c += (sd.xyz * 0.55 + normalize(c + sd.xyz * 0.3) * 0.5) * mid * u_arc;
  c.y += mix(u_wave.x * ripple(a.xyz), u_wave.y * ripple(b.xyz), e);
  float size = mix(a.w, b.w, e) * (1.0 - 0.25 * mid);
  vec3 w = u_rot * c;
  // blocks shy away from the pointer
  vec2 d = w.xy - u_ptr;
  float k = u_push * exp(-dot(d, d) * 20.0);
  w.xy += normalize(d + 1e-4) * k * 0.14;
  w.z += k * (0.2 + 0.2 * sd.w);
  mat3 r = u_rot * spin(normalize(sd.xyz), e * 6.28318 * step(0.001, u_arc) + k * 1.6);
  nw = r * n;
  return w + r * (p * size);
}
`;

const VS = common + `
uniform vec4 u_view;    // offset xy, scale, distance
uniform vec2 u_proj;    // f/aspect, f
uniform mat3 u_light;
uniform float u_lr;
out vec3 v_n, v_c, v_w, v_s;
void main(){
  float e;
  vec3 w = place(v_n, e);
  v_c = mix(ca, cb, smoothstep(0.0, 0.45, e));
  v_w = w;
  vec3 l = u_light * (w + v_n * 0.02) / u_lr;
  v_s = vec3(l.xy, -l.z) * 0.5 + 0.5;
  vec3 q = w * u_view.z;
  float z = q.z - u_view.w;
  gl_Position = vec4(q.xy * u_proj + u_view.xy * -z, z * -1.002 - 0.2, -z);
}`;

const FS = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 v_n, v_c, v_w, v_s;
uniform vec3 u_ground, u_ldir;
uniform sampler2DShadow u_shadow;
uniform float u_hasShadow, u_eye;
out vec4 o;
vec3 lin(vec3 c){ return c * c * (0.3 * c + 0.7); }
void main(){
  vec3 N = normalize(v_n);
  vec3 V = normalize(vec3(0.0, 0.0, u_eye) - v_w);
  vec3 H = normalize(u_ldir + V);
  float ndl = max(dot(N, u_ldir), 0.0);
  float sh = 1.0;
  if (u_hasShadow > 0.5) {
    sh = 0.0;
    for (int i = 0; i < 4; i++)
      sh += texture(u_shadow, vec3(v_s.xy + (vec2(i & 1, i >> 1) - 0.5) / 700.0, v_s.z - 0.004));
    sh *= 0.25;
  }
  vec3 ground = lin(u_ground);
  vec3 sky = mix(ground * 0.7 + 0.03, vec3(0.62, 0.70, 0.88), N.y * 0.5 + 0.5);
  vec3 base = lin(v_c);
  vec3 col = base * (sky * 0.72 + vec3(1.0, 0.97, 0.92) * 1.3 * ndl * sh);
  // fill from the left, in the ground colour
  col += base * ground * 0.5 * max(dot(N, normalize(vec3(-0.9, -0.1, 0.45))), 0.0);
  float spec = pow(max(dot(N, H), 0.0), 70.0);
  col += vec3(0.55) * spec * sh;
  float fr = pow(1.0 - max(dot(N, V), 0.0), 4.0);
  col += (ground * 0.6 + 0.12) * fr * 0.55;
  col = col / (1.0 + max(max(col.r, col.g), col.b) * 0.12) * 1.06;
  o = vec4(pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.1)), 1.0);
}`;

const VS_DEPTH = common + `
uniform mat3 u_light;
uniform float u_lr;
void main(){
  float e; vec3 nn;
  vec3 l = u_light * place(nn, e) / u_lr;
  gl_Position = vec4(l.xy, -l.z, 1.0);
}`;
const FS_DEPTH = `#version 300 es
precision mediump float;
void main(){}`;

const VS_FLOOR = `#version 300 es
layout(location=0) in vec2 p;
uniform vec4 u_view;
uniform vec2 u_proj, u_tilt; // sin, cos of the pitch
uniform float u_floor;
out vec2 v;
void main(){
  v = p;
  vec3 q = vec3(p.x * 1.7, u_floor - 0.05, p.y * 1.7);
  q = vec3(q.x, q.y * u_tilt.y - q.z * u_tilt.x, q.y * u_tilt.x + q.z * u_tilt.y) * u_view.z;
  float z = q.z - u_view.w;
  gl_Position = vec4(q.xy * u_proj + u_view.xy * -z, z * -1.002 - 0.2, -z);
}`;
const FS_FLOOR = `#version 300 es
precision mediump float;
in vec2 v;
uniform vec3 u_ground;
uniform float u_a;
out vec4 o;
void main(){
  float r = length(v);
  float k = u_a * smoothstep(1.0, 0.0, r) * smoothstep(1.0, 0.1, r);
  o = vec4(u_ground * 0.12 * k, k);
}`;

const N = 3400;
const DIST = 5.2;
const FOV = 1 / Math.tan((30 * Math.PI) / 360);
const LIGHT: [number, number, number] = (() => {
  const v = [-0.42, 0.78, 0.62];
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
})();

function block() {
  // 24 corners carrying face normals; bevels blend between them
  const b = 0.8;
  const pos: number[] = [],
    nor: number[] = [],
    idx: number[] = [];
  const id = new Map<string, number>();
  const axes = [0, 1, 2];
  for (const ax of axes)
    for (const s of [-1, 1])
      for (const u of [-1, 1])
        for (const v of [-1, 1]) {
          const q = [0, 0, 0];
          q[ax] = s;
          q[(ax + 1) % 3] = u * b;
          q[(ax + 2) % 3] = v * b;
          const m = [0, 0, 0];
          m[ax] = s;
          const c = [0, 0, 0];
          c[ax] = s;
          c[(ax + 1) % 3] = u;
          c[(ax + 2) % 3] = v;
          id.set(`${ax}|${c}`, pos.length / 3);
          pos.push(...q);
          nor.push(...m);
        }
  const get = (ax: number, c: number[]) => id.get(`${ax}|${c}`)!;
  const tri = (a: number, c: number, d: number) => {
    const P = (i: number) => pos.slice(i * 3, i * 3 + 3);
    const [A, B, C] = [P(a), P(c), P(d)];
    const e1 = B.map((x, i) => x - A[i]),
      e2 = C.map((x, i) => x - A[i]);
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const out = cr[0] * (A[0] + B[0] + C[0]) + cr[1] * (A[1] + B[1] + C[1]) + cr[2] * (A[2] + B[2] + C[2]) > 0;
    idx.push(a, out ? c : d, out ? d : c);
  };
  const quad = (a: number, c: number, d: number, e: number) => {
    tri(a, c, d);
    tri(c, e, d);
  };
  for (const ax of axes)
    for (const s of [-1, 1]) {
      const c = (u: number, v: number) => {
        const r = [0, 0, 0];
        r[ax] = s;
        r[(ax + 1) % 3] = u;
        r[(ax + 2) % 3] = v;
        return get(ax, r);
      };
      quad(c(-1, -1), c(1, -1), c(-1, 1), c(1, 1));
    }
  for (const ax of axes) {
    const u = (ax + 1) % 3,
      v = (ax + 2) % 3;
    for (const s of [-1, 1])
      for (const t of [-1, 1]) {
        const c = (e: number) => {
          const r = [0, 0, 0];
          r[ax] = e;
          r[u] = s;
          r[v] = t;
          return r;
        };
        quad(get(u, c(-1)), get(u, c(1)), get(v, c(-1)), get(v, c(1)));
      }
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(get(0, [x, y, z]), get(1, [x, y, z]), get(2, [x, y, z]));
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint8Array(idx) };
}

export type Stage = NonNullable<Awaited<ReturnType<typeof createStage>>>;

export async function createStage(canvas: HTMLCanvasElement, opts: { reduced: boolean }) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  if (!gl) return null;

  // Start all three compiles, then wait without blocking the page.
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const compile = (vs: string, fs: string) => {
    const pr = gl.createProgram()!;
    for (const [type, src] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(pr, s);
    }
    gl.linkProgram(pr);
    return pr;
  };
  const collect = (pr: WebGLProgram) => {
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS))
      throw new Error(gl.getAttachedShaders(pr)!.map((s) => gl.getShaderInfoLog(s)).join('\n') || 'link failed');
    const u: Record<string, WebGLUniformLocation> = {};
    const count = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const name = gl.getActiveUniform(pr, i)!.name;
      u[name] = gl.getUniformLocation(pr, name)!;
    }
    return { pr, u };
  };
  const linked = [compile(VS, FS), compile(VS_DEPTH, FS_DEPTH), compile(VS_FLOOR, FS_FLOOR)];
  if (parallel) {
    for (let i = 0; i < 250; i++) {
      if (linked.every((p) => gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR))) break;
      await new Promise((r) => setTimeout(r, 16));
    }
  }
  const [main, depth, floor] = linked.map(collect);

  /* geometry + instance buffers */
  const g = block();
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const attr = (loc: number, size: number, data: Float32Array, inst = false) => {
    const buf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, inst ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    if (inst) gl.vertexAttribDivisor(loc, 1);
    return buf;
  };
  const A = new Float32Array(N * 4),
    B = new Float32Array(N * 4),
    CA = new Float32Array(N * 3),
    CB = new Float32Array(N * 3),
    SD = new Float32Array(N * 4);
  let seed = 17;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < N; i++) {
    const z = rand() * 2 - 1,
      t = rand() * 6.2832,
      r = Math.sqrt(1 - z * z);
    SD.set([r * Math.cos(t), r * Math.sin(t), z, rand()], i * 4);
  }
  attr(0, 3, g.pos);
  attr(1, 3, g.nor);
  const bA = attr(2, 4, A, true),
    bB = attr(3, 4, B, true),
    bCA = attr(4, 3, CA, true),
    bCB = attr(5, 3, CB, true);
  attr(6, 4, SD, true);
  const ib = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.idx, gl.STATIC_DRAW);

  const quadVao = gl.createVertexArray();
  gl.bindVertexArray(quadVao);
  attr(0, 2, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
  gl.bindVertexArray(null);

  /* shadow map */
  const SM = 1024;
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SM, SM);
  for (const [k, v] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE],
  ])
    gl.texParameteri(gl.TEXTURE_2D, k, v);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
  gl.drawBuffers([gl.NONE]);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  // light basis (rows = right, up, towards the light)
  const [lx, ly, lz] = LIGHT;
  const rl = Math.hypot(lz, lx);
  const right = [lz / rl, 0, -lx / rl];
  const up = [ly * right[2], lz * right[0] - lx * right[2], -ly * right[0]];
  const lightM = new Float32Array([right[0], up[0], lx, right[1], up[1], ly, right[2], up[2], lz]);

  /* state */
  let from: Shape | null = null;
  let to: Shape | null = null;
  let toName = '';
  let slot: Element | null = null;
  let prevView: [number, number, number] | null = null; // x, y (ndc), scale at the moment of change
  let m = 1;
  let dur = 1500;
  let arc = 1;
  let yaw = 0,
    pitch = 0,
    yaw0 = 0,
    pitch0 = 0;
  let spin = 0,
    spinV = 0; // user/scroll rotation, eases back to rest
  let lookX = 0,
    lookY = 0;
  const ptr = { x: 0, y: 0, on: 0, tx: 0, ty: 0, push: 0, at: 0 };
  const ground = new Float32Array([0.05, 0.06, 0.17]);
  const groundTo = new Float32Array(ground);
  let used = 0;
  let W = 1,
    H = 1;
  let quality = 1; // share of the ideal resolution, lowered on slow devices
  let shadows = true;
  let cleared = false;
  let lost = false;

  // Setting canvas.width clears it, so only do that right before a draw.
  let dirty = true;
  const resize = () => {
    dirty = false;
    W = canvas.clientWidth || innerWidth;
    H = canvas.clientHeight || innerHeight;
    // integrated GPUs run out of memory on 4K multisampled buffers: cap total pixels
    const dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.2e6 / (W * H))) * quality;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  };
  resize();
  const watch = new ResizeObserver(() => {
    dirty = true;
    wake();
    if (opts.reduced) requestAnimationFrame(() => frame(performance.now(), 16));
  });
  watch.observe(canvas);

  const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  /** Freeze wherever the blocks are right now, so a morph can be interrupted mid-flight. */
  function snapshot() {
    if (m >= 1) {
      A.set(B);
      CA.set(CB);
      return;
    }
    for (let i = 0; i < N; i++) {
      const k = i * 4,
        c = i * 3;
      const e = ease(Math.min(1, Math.max(0, m * 1.55 - SD[k + 3] * 0.55)));
      const mid = 4 * e * (1 - e) * arc;
      const x = A[k] + (B[k] - A[k]) * e,
        y = A[k + 1] + (B[k + 1] - A[k + 1]) * e,
        z = A[k + 2] + (B[k + 2] - A[k + 2]) * e;
      const nx = x + SD[k] * 0.3,
        ny = y + SD[k + 1] * 0.3,
        nz = z + SD[k + 2] * 0.3;
      const l = Math.hypot(nx, ny, nz) || 1;
      A[k] = x + (SD[k] * 0.55 + (nx / l) * 0.5) * mid;
      A[k + 1] = y + (SD[k + 1] * 0.55 + (ny / l) * 0.5) * mid;
      A[k + 2] = z + (SD[k + 2] * 0.55 + (nz / l) * 0.5) * mid;
      A[k + 3] += (B[k + 3] - A[k + 3]) * e;
      const h = Math.min(1, e / 0.45);
      const ce = h * h * (3 - 2 * h);
      for (let q = 0; q < 3; q++) CA[c + q] += (CB[c + q] - CA[c + q]) * ce;
    }
  }

  function fill(s: Shape) {
    const n = Math.min(s.count, N);
    for (let i = 0; i < N; i++) {
      // spare blocks hide inside the shape at size zero, spread evenly so they never clump
      const j = i < n ? i : Math.floor(((i - n) / Math.max(1, N - n)) * n);
      B.set(s.pos.subarray(j * 4, j * 4 + 4), i * 4);
      if (i >= n) B[i * 4 + 3] = 0;
      CB.set(s.col.subarray(j * 3, j * 3 + 3), i * 3);
    }
    if (import.meta.env.DEV && s.count > N) console.warn(`shape has ${s.count} blocks, budget is ${N}`);
  }

  const put = (buf: WebGLBuffer, data: Float32Array) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
  };

  function viewOf(el: Element | null): [number, number, number] {
    const ppu = (H / 2) * (FOV / DIST);
    if (!el) return [0, 0, (Math.min(W, H) * 0.35) / ppu];
    const r = el.getBoundingClientRect();
    const wide = (el as HTMLElement).dataset.fit === 'width';
    const s = (wide ? r.width / 4.2 : Math.min(r.width, r.height) / 2) / ppu;
    return [((r.left + r.width / 2) / W) * 2 - 1, 1 - ((r.top + r.height / 2) / H) * 2, s];
  }

  function show(name: ShapeName, el?: Element | null, o: { duration?: number; arc?: number; instant?: boolean } = {}) {
    if (el === undefined) el = slot;
    if (name === toName && el === slot) return;
    const next = getShape(name);
    const e = ease(m);
    const cur = currentView(e);
    if (to) {
      snapshot();
      from = to;
      yaw0 = yaw;
      pitch0 = pitch;
      prevView = cur;
    } else {
      // first appearance: blocks rain in from all around
      for (let i = 0; i < N; i++) {
        const k = i * 4;
        const far = 2.2 + SD[k + 3] * 2.6;
        A.set([SD[k] * far * 1.3, SD[k + 1] * far, SD[k + 2] * far * 0.5 - 1, 0.02], k);
      }
      CA.set(next.col.subarray(0, N * 3));
      from = next;
      yaw0 = next.yaw + 2.2;
      pitch0 = next.pitch + 0.5;
      prevView = viewOf(el);
    }
    fill(next);
    put(bA, A);
    put(bB, B);
    put(bCA, CA);
    put(bCB, CB);
    used = N;
    to = next;
    toName = name;
    slot = el;
    dur = o.duration ?? 800;
    wake();
    arc = o.arc ?? 1;
    m = opts.reduced || o.instant ? 1 : 0;
    cleared = false;
    if (opts.reduced) frame(performance.now(), 16);
  }

  function currentView(e: number): [number, number, number] {
    const v = viewOf(slot);
    if (!prevView || e >= 1) return v;
    return [prevView[0] + (v[0] - prevView[0]) * e, prevView[1] + (v[1] - prevView[1]) * e, prevView[2] + (v[2] - prevView[2]) * e];
  }

  const rot = new Float32Array(9);
  const visible = (v: [number, number, number]) => {
    const rad = (v[2] * FOV) / DIST;
    const ext = (to?.wave ? 2.4 : 1.5) * rad;
    return Math.abs(v[1]) < 1 + ext && v[2] > 0.001;
  };

  function frame(now: number, dt: number) {
    if (!to || !from || lost) return;
    if (dirty) resize();
    const k = Math.min(dt / 16.7, 3);
    if (m < 1) m = Math.min(1, m + dt / dur);
    const e = ease(m);
    const v = currentView(e);
    if (!visible(v) && m >= 1) {
      if (!cleared) {
        gl!.clearColor(0, 0, 0, 0);
        gl!.clear(gl!.COLOR_BUFFER_BIT);
        cleared = true;
      }
      return;
    }
    cleared = false;
    const T = now / 1000;
    for (let i = 0; i < 3; i++) ground[i] += (groundTo[i] - ground[i]) * Math.min(1, 0.09 * k);

    // rotation: rest pose + idle swing + pointer + thrown spin
    spin += spinV * k;
    spinV *= Math.pow(0.94, k);
    if (!thrown) spin = Math.max(-0.42, Math.min(0.42, spin)); // scrolling may turn it, never to an edge-on view
    if (!dragging) spin += (Math.round(spin / 6.28318) * 6.28318 - spin) * 0.018 * k;
    if (thrown && !dragging && Math.abs(spin - Math.round(spin / 6.28318) * 6.28318) < 0.05) {
      thrown = false;
      spin -= Math.round(spin / 6.28318) * 6.28318;
    }
    lookX += (ptr.tx * 0.22 - lookX) * 0.06 * k;
    lookY += (ptr.ty * 0.12 - lookY) * 0.06 * k;
    const still = opts.reduced ? 0 : calm;
    const restYaw = to.yaw + Math.sin(T * 0.55) * to.sway * still + lookX * (to.wave ? 0.3 : 1);
    yaw = yaw0 + (restYaw - yaw0) * e;
    pitch = pitch0 + (to.pitch + Math.sin(T * 0.4) * 0.04 * still + lookY - pitch0) * e;
    const y = yaw + spin,
      cy = Math.cos(y),
      sy = Math.sin(y),
      cx = Math.cos(pitch),
      sx = Math.sin(pitch);
    rot.set([cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy]);

    // pointer in object space
    ptr.push += ((ptr.on && now - ptr.at < 500 ? 1 : 0) - ptr.push) * 0.08 * k;
    const aspect = W / H;
    const px = ((ptr.x - v[0]) * aspect * DIST) / FOV / v[2],
      py = ((ptr.y - v[1]) * DIST) / FOV / v[2];

    const lr = Math.max(from.wave ? 2.6 : 1.7, to.wave ? 2.6 : 1.7);
    const shared = (u: Record<string, WebGLUniformLocation>) => {
      gl!.uniform1f(u.u_m, m);
      gl!.uniform1f(u.u_time, T % 1000);
      gl!.uniform1f(u.u_push, ptr.push);
      gl!.uniform1f(u.u_arc, arc);
      gl!.uniform2f(u.u_wave, from!.wave, to!.wave);
      gl!.uniform2f(u.u_ptr, px, py);
      gl!.uniformMatrix3fv(u.u_rot, false, rot);
      gl!.uniformMatrix3fv(u.u_light, false, lightM);
      gl!.uniform1f(u.u_lr, lr);
    };

    gl!.enable(gl!.DEPTH_TEST);
    gl!.enable(gl!.CULL_FACE);
    gl!.disable(gl!.BLEND);
    gl!.depthMask(true);
    if (shadows) {
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, fb);
      gl!.viewport(0, 0, SM, SM);
      gl!.clear(gl!.DEPTH_BUFFER_BIT);
      gl!.enable(gl!.POLYGON_OFFSET_FILL);
      gl!.polygonOffset(1.5, 2);
      gl!.useProgram(depth.pr);
      shared(depth.u);
      gl!.bindVertexArray(vao);
      gl!.drawElementsInstanced(gl!.TRIANGLES, g.idx.length, gl!.UNSIGNED_BYTE, 0, used);
      gl!.disable(gl!.POLYGON_OFFSET_FILL);
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, null);
    }

    gl!.viewport(0, 0, canvas.width, canvas.height);
    gl!.clearColor(0, 0, 0, 0);
    gl!.clear(gl!.COLOR_BUFFER_BIT | gl!.DEPTH_BUFFER_BIT);

    const sh = (from.shadow + (to.shadow - from.shadow) * e) * (1 - 4 * e * (1 - e) * 0.7) * 0.42 * (toName && prevView && from === to ? e : 1);
    if (sh > 0.01) {
      gl!.useProgram(floor.pr);
      gl!.uniform4f(floor.u.u_view, v[0], v[1], v[2], DIST);
      gl!.uniform2f(floor.u.u_proj, FOV / aspect, FOV);
      gl!.uniform2f(floor.u.u_tilt, sx, cx);
      gl!.uniform1f(floor.u.u_floor, from.floor + (to.floor - from.floor) * e);
      gl!.uniform3fv(floor.u.u_ground, ground);
      gl!.uniform1f(floor.u.u_a, sh);
      gl!.disable(gl!.DEPTH_TEST);
      gl!.disable(gl!.CULL_FACE);
      gl!.bindVertexArray(quadVao);
      gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);
      gl!.enable(gl!.DEPTH_TEST);
      gl!.enable(gl!.CULL_FACE);
    }

    gl!.useProgram(main.pr);
    shared(main.u);
    gl!.uniform4f(main.u.u_view, v[0], v[1], v[2], DIST);
    gl!.uniform2f(main.u.u_proj, FOV / aspect, FOV);
    gl!.uniform3fv(main.u.u_ground, ground);
    gl!.uniform3fv(main.u.u_ldir, LIGHT);
    gl!.uniform1f(main.u.u_hasShadow, shadows ? 1 : 0);
    gl!.uniform1f(main.u.u_eye, DIST / v[2]);
    gl!.uniform1i(main.u.u_shadow, 0);
    gl!.bindVertexArray(vao);
    gl!.drawElementsInstanced(gl!.TRIANGLES, g.idx.length, gl!.UNSIGNED_BYTE, 0, used);
  }

  /* slower devices get fewer pixels first, then lose the shadow pass */
  let slow = 0,
    seen = 0;
  function tune(dt: number) {
    if (dt > 200 || cleared) return;
    seen++;
    if (dt > 24) slow++;
    if (seen < 50) return;
    if (slow > 25) {
      if (quality > 0.75) quality *= 0.84;
      else if (shadows) shadows = false;
      else if (quality > 0.45) quality *= 0.84;
      dirty = true;
    }
    seen = slow = 0;
  }

  /* pointer: look, repel, throw */
  const off = new AbortController();
  const { signal } = off;
  let dragging = false;
  let thrown = false;
  let lastX = 0;
  addEventListener(
    'pointermove',
    (ev) => {
      ptr.x = (ev.clientX / W) * 2 - 1;
      ptr.y = 1 - (ev.clientY / H) * 2;
      ptr.tx = ptr.x;
      ptr.ty = -ptr.y;
      ptr.on = ev.pointerType === 'mouse' ? 1 : 0;
      ptr.at = performance.now();
      wake();
      if (dragging) {
        const dx = ev.clientX - lastX;
        lastX = ev.clientX;
        spin += dx * 0.008;
        spinV = dx * 0.008;
      }
    },
    { passive: true, signal },
  );
  document.documentElement.addEventListener('pointerleave', () => (ptr.on = 0), { signal });
  const drop = () => (dragging = false);
  addEventListener('pointerup', drop, { signal });
  addEventListener('pointercancel', drop, { signal });
  canvas.addEventListener('webglcontextlost', () => (lost = true), { signal });

  /* Pacing. Full speed while something is happening; a gentle 30 fps sway when
     idle; nothing at all once the visitor has gone quiet or the work covers it. */
  let calm = 1;
  let owed = 0;
  let activeAt = performance.now();
  function wake() {
    activeAt = performance.now();
  }
  function covered() {
    const r = slot?.getBoundingClientRect();
    const c = slot?.parentElement?.querySelector('[data-cover]')?.getBoundingClientRect();
    if (!r || !c) return false;
    // what is left of the object's slot: on screen, and above the screenshot
    const top = Math.max(r.top, 0);
    const bottom = Math.min(r.bottom, innerHeight);
    const hidden = Math.max(0, Math.min(bottom, c.bottom) - Math.max(top, c.top));
    return bottom - top - hidden < r.height * 0.3;
  }

  return {
    show,
    wake,
    frame(now: number, dt: number) {
      owed += dt;
      const quiet = performance.now() - activeAt;
      const busy = m < 1 || dragging || Math.abs(spinV) > 0.002 || quiet < 900;
      calm += ((quiet > 14000 ? 0 : 1) - calm) * Math.min(1, dt / 700);
      if (!busy && (calm < 0.01 || covered())) {
        owed = 0;
        return;
      }
      if (owed < (busy ? 7.5 : 32)) return;
      frame(now, owed);
      if (busy) tune(owed);
      owed = 0;
    },
    dispose() {
      off.abort();
      watch.disconnect();
    },
    ground(rgb: [number, number, number]) {
      groundTo.set(rgb);
      if (opts.reduced) ground.set(rgb);
    },
    nudge(v: number) {
      wake();
      spinV = Math.max(-0.09, Math.min(0.09, spinV + v));
    },
    grab(x: number) {
      wake();
      dragging = thrown = true;
      lastX = x;
    },
    get name() {
      return toName;
    },
    get info() {
      return { quality, shadows, count: to?.count, m };
    },
  };
}
