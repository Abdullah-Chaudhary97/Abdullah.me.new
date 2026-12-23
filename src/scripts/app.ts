import Lenis from 'lenis';
import type { Stage } from './blocks/engine';
import type { ShapeName } from './blocks/shapes';

const root = document.documentElement;
const reduced = root.classList.contains('rm');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;

const $ = <T extends Element = HTMLElement>(s: string, p: ParentNode = document) => p.querySelector<T>(s);
const $$ = <T extends Element = HTMLElement>(s: string, p: ParentNode = document) => Array.from(p.querySelectorAll<T>(s));
const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const safe = (fn: () => void) => {
  try {
    fn();
  } catch (e) {
    console.error(e);
  }
};

type FrameFn = (t: number, dt: number) => void;
const scrollFns: ((y: number, v: number) => void)[] = [];
const frameFns: FrameFn[] = [];
let lenis: Lenis | null = null;
let stage: Stage | null = null;
let speed = 0; // px per ms, smoothed
let jumping = 0; // time until which an anchor jump is running

/* ───────── scrolling + the one animation loop ───────── */
function initScroll() {
  let py = scrollY,
    pt = performance.now();
  const emit = (y: number, v: number) => {
    const t = performance.now();
    if (t > pt) speed += (Math.abs(y - py) / (t - pt) - speed) * 0.35;
    py = y;
    pt = t;
    scrollFns.forEach((fn) => fn(y, v));
  };
  frameFns.push((t) => {
    if (performance.now() - pt > 60) speed = 0;
  });
  if (!reduced) {
    lenis = new Lenis({ lerp: 0.11, smoothWheel: true });
    lenis.on('scroll', (l: Lenis) => emit(l.scroll, l.velocity));
    let last = performance.now();
    const loop = (t: number) => {
      lenis!.raf(t);
      const dt = t - last;
      last = t;
      for (const fn of frameFns) fn(t, dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  } else {
    addEventListener('scroll', () => emit(scrollY, 0), { passive: true });
  }
  addEventListener('resize', () => emit(scrollY, 0));

  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
    if (!a || e.ctrlKey || e.metaKey) return;
    const hash = a.getAttribute('href')!;
    const target = document.querySelector<HTMLElement>(hash);
    if (!target) return;
    e.preventDefault();
    setMenu(false);
    jumping = performance.now() + 1700;
    if (lenis) lenis.scrollTo(hash === '#top' ? 0 : target, { duration: 1.4, easing: (x) => 1 - Math.pow(1 - x, 4) });
    else target.scrollIntoView();
    // keyboard users continue from where they landed
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
    history.replaceState(null, '', hash === '#top' ? location.pathname : hash);
  });
}

/* ───────── scenes: each section names a shape and a page colour ───────── */
type Look = { shape: string; ground: string; ink: boolean; slot: Element | null };
let look: Look | null = null;
let swap = 0;
let pending: (() => void) | null = null;
let painted = -1e4;

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];

const WIPE = 600;
function paint(ground: string, ink: boolean) {
  const box = $('[data-grounds]')!;
  const layer = document.createElement('i');
  layer.style.background = ground;
  box.append(layer);
  const colours = () => {
    root.style.setProperty('--ground', ground);
    root.style.setProperty('--fg', ink ? '#0b0f2b' : '#eef2ff');
    $('meta[name="theme-color"]')?.setAttribute('content', ground);
  };
  // a newer wipe must not strand the text in the older colour
  clearTimeout(swap);
  pending?.();
  pending = null;
  painted = performance.now();
  const older = () => {
    while (box.firstChild && box.firstChild !== layer) box.firstChild.remove();
  };
  if (reduced || box.childElementCount === 1) {
    colours();
    return older();
  }
  // the new colour opens out from behind the object
  const r = look?.slot?.getBoundingClientRect();
  const x = r ? clamp(r.left + r.width / 2, 0, innerWidth) : innerWidth / 2;
  const y = r ? clamp(r.top + r.height / 2, 0, innerHeight) : innerHeight / 2;
  const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  layer.animate([{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${far + 40}px at ${x}px ${y}px)` }], {
    duration: WIPE,
    easing: 'cubic-bezier(.5,0,.5,1)',
  }).onfinish = older;
  // text changes colour as the edge of the circle crosses the text column
  const reach = clamp(Math.hypot(x - innerWidth * 0.28, y - innerHeight * 0.5) / far);
  pending = () => {
    colours();
    pending = null;
  };
  swap = window.setTimeout(() => pending?.(), WIPE * (0.24 + 0.52 * reach));
}

function apply(next: Look, opts?: { duration?: number; arc?: number }) {
  const prev = look;
  look = next;
  if (!prev || prev.ground !== next.ground) paint(next.ground, next.ink);
  if (stage) {
    stage.ground(rgb(next.ground));
    stage.show(next.shape as ShapeName, next.slot, opts);
  }
}

function initScenes() {
  const scenes = $$('[data-scene]').map((el) => ({
    el,
    look: { shape: el.dataset.shape!, ground: el.dataset.ground!, ink: 'ink' in el.dataset, slot: $('[data-slot]', el) } as Look,
  }));
  if (!scenes.length) return;
  let active = -1;
  let override: Look | null = null;
  let waiting = false;

  /* the stack section walks down its layers while pinned */
  const stackEl = $('[data-stack]');
  const layers = $$('[data-layer]');
  let layer = -2;
  const setLayer = (n: number) => {
    if (n === layer) return;
    layer = n;
    layers.forEach((l, i) => l.classList.toggle('on', n < 0 || i === n));
  };
  let hovered = -1;

  const update = () => {
    // during a fast flick or a menu jump, wait and morph once at the destination
    if (look && !reduced && speed > 2.6) return void (waiting = true);
    waiting = false;
    // projects take over early so their object is built on arrival; dark sections
    // wait until the coloured one before them has mostly left
    const early = innerWidth > 900 ? 0.78 : 0.64;
    let n = 0;
    scenes.forEach((s, i) => {
      if (s.el.getBoundingClientRect().top <= innerHeight * (s.look.ink ? early : 0.5)) n = i;
    });
    const s = scenes[n];
    if (n !== active) {
      active = n;
      override = null;
    }
    let next = override ?? s.look;
    let opts: { duration?: number; arc?: number } | undefined;
    if (s.el === stackEl && layers.length) {
      const r = s.el.getBoundingClientRect();
      const p = clamp(-r.top / Math.max(1, r.height - innerHeight));
      const l = hovered >= 0 ? hovered : r.top > 4 ? -1 : Math.min(3, Math.floor(p * 4));
      const inside = look?.slot === next.slot;
      setLayer(l);
      next = { ...next, shape: l < 0 ? 'stack' : `stack${l}` };
      if (inside) opts = { duration: 700, arc: 0 };
    }
    // never more than about two full-screen colour changes a second
    if (look && !reduced && look.ground !== next.ground && performance.now() - painted < 450) return void (waiting = true);
    if (s.look.shape === 'field' && look?.shape !== 'field') opts = { duration: 900, arc: 0.3 };
    if (!look || look.shape !== next.shape || look.slot !== next.slot || look.ground !== next.ground) apply(next, opts);
  };

  layers.forEach((l, i) => {
    l.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse') return;
      hovered = i;
      update();
    });
    l.addEventListener('pointerleave', () => {
      hovered = -1;
      update();
    });
  });

  /* hovering a name in the index previews that project */
  const index = $('[data-index]');
  if (index) {
    const base = scenes.find((s) => s.el.contains(index))!;
    const preview = (a: HTMLElement | null) => {
      if (scenes[active] !== base) return;
      override = a ? { shape: a.dataset.shape!, ground: a.dataset.ground!, ink: true, slot: base.look.slot } : null;
      update();
    };
    // Rows sliding under a still cursor also fire pointer events, so require
    // a real movement, a settled page, and a short dwell.
    let dwell = 0;
    let want: HTMLElement | null = null;
    const intend = (a: HTMLElement | null) => {
      if (a === want) return;
      want = a;
      clearTimeout(dwell);
      dwell = window.setTimeout(() => (speed < 0.05 ? preview(want) : (want = null)), a ? 110 : 60);
    };
    if (finePointer)
      addEventListener(
        'pointermove',
        (e) => {
          if (scenes[active] !== base || !(e.movementX || e.movementY)) return;
          if (speed > 0.05) return;
          const t = e.target as Element;
          intend(index.contains(t) ? (t.closest<HTMLElement>('a') ?? want) : null);
        },
        { passive: true },
      );
    index.addEventListener('focusin', (e) => (e.target as Element).matches(':focus-visible') && preview(e.target as HTMLElement));
    index.addEventListener('focusout', () => preview(null));
  }

  scrollFns.push(update);
  frameFns.push(() => waiting && update());
  update();
}

function initBlocks() {
  const canvas = $<HTMLCanvasElement>('[data-blocks]');
  if (!canvas) return;
  // Phones and laptops can drop the graphics context at any time: rebuild it.
  let giveUp = 0;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    giveUp = window.setTimeout(() => root.classList.add('no-gl'), 4000);
  });
  canvas.addEventListener('webglcontextrestored', async () => {
    clearTimeout(giveUp);
    root.classList.remove('no-gl');
    stage?.dispose();
    const { createStage } = await import('./blocks/engine');
    stage = await createStage(canvas, { reduced });
    if (stage && look) {
      stage.ground(rgb(look.ground));
      stage.show(look.shape as ShapeName, look.slot, { instant: true });
    }
    if (import.meta.env.DEV) (window as unknown as { stage: Stage | null }).stage = stage;
  });
  import('./blocks/engine')
    .then(async ({ createStage }) => {
      stage = await createStage(canvas, { reduced });
      if (!stage) return void root.classList.add('no-gl');
      if (look) {
        stage.ground(rgb(look.ground));
        stage.show(look.shape as ShapeName, look.slot, { duration: 1700 });
      }
      frameFns.push((t, dt) => stage?.frame(t, dt));
      scrollFns.push((_, v) => (reduced ? stage?.frame(performance.now(), 40) : stage?.nudge(v * 0.0002)));
      for (const el of $$('[data-grab]'))
        el.addEventListener('pointerdown', (e) => {
          if (e.pointerType === 'mouse') e.preventDefault();
          stage?.grab(e.clientX);
        });
      if (import.meta.env.DEV) (window as unknown as { stage: Stage }).stage = stage;

      // build the remaining shapes while the visitor reads the first screen
      const { getShape, isShape } = await import('./blocks/shapes');
      const todo = [...new Set($$('[data-shape]').map((e) => e.dataset.shape!)), 'stack0', 'stack1', 'stack2', 'stack3'].filter(isShape);
      const idle = window.requestIdleCallback ?? ((fn: () => void) => setTimeout(fn, 120));
      const next = () => {
        const n = todo.shift();
        if (!n) return;
        getShape(n);
        idle(next);
      };
      setTimeout(() => idle(next), 1200);
    })
    .catch((e) => console.error(e));
}

/* ───────── nav ───────── */
function initNav() {
  const nav = $('[data-nav]');
  if (!nav) return;
  let last = 0;
  const hire = $('[data-hire]');
  const contact = $('#contact');
  scrollFns.push((y) => {
    if (root.classList.contains('menu-open')) return;
    nav.classList.toggle('is-scrolled', y > 40);
    // after a menu jump the nav stays, so the next jump is one click away
    if (performance.now() < jumping) nav.classList.remove('is-hidden');
    else if (Math.abs(y - last) > 3) nav.classList.toggle('is-hidden', y > last && y > 200);
    hire?.classList.toggle('is-on', y > innerHeight * 0.8 && contact!.getBoundingClientRect().top > innerHeight * 0.7);
    last = y;
  });
  const links = $$<HTMLAnchorElement>('.nav__links a');
  const ids = ['top', 'work', 'about', 'stack', 'contact'];
  const io = new IntersectionObserver(
    (entries) => {
      for (const en of entries) {
        if (!en.isIntersecting) continue;
        const id = en.target.matches('.proj') ? 'work' : en.target.id;
        links.forEach((l) => l.classList.toggle('is-active', l.hash === `#${id}`));
      }
    },
    { rootMargin: '-45% 0px -50% 0px' },
  );
  [...ids.map((id) => document.getElementById(id)), ...$$('.proj')].forEach((el) => el && io.observe(el));

  $('[data-menu-btn]')?.addEventListener('click', () => setMenu(!root.classList.contains('menu-open')));
  addEventListener('keydown', (e) => e.key === 'Escape' && setMenu(false));
  matchMedia('(min-width: 901px)').addEventListener('change', (e) => e.matches && setMenu(false));
}

function setMenu(open: boolean) {
  const btn = $('[data-menu-btn]');
  if (!btn || open === root.classList.contains('menu-open')) return;
  root.classList.toggle('menu-open', open);
  btn.setAttribute('aria-expanded', String(open));
  btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  $$('main, .footer').forEach((el) => (el.inert = open));
  if (open) lenis?.stop();
  else lenis?.start();
}

function initClock() {
  const els = $$('[data-clock]');
  const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', hour: '2-digit', minute: '2-digit' });
  const set = () => els.forEach((el) => (el.textContent = fmt.format(new Date())));
  set();
  setInterval(set, 15000);
}

/* ───────── hero name: letters thin out and widen under the pointer ───────── */
function initName() {
  const name = $('[data-name]');
  if (!name || !finePointer || reduced) return;
  const chars = $$('.ch', name);
  const state = chars.map(() => ({ w: 0, x: 0, y: 0 }));
  let px = -9999,
    py = -9999,
    active = false,
    dirty = true;
  addEventListener('resize', () => (dirty = true));
  setTimeout(() => (dirty = true), 1800); // once the letters have landed
  addEventListener(
    'pointermove',
    (e) => {
      px = e.clientX;
      py = e.clientY + scrollY;
      active = true;
    },
    { passive: true },
  );
  frameFns.push(() => {
    if (!active || scrollY > innerHeight) return;
    if (dirty) {
      chars.forEach((c, i) => {
        const r = c.getBoundingClientRect();
        state[i].x = r.left + r.width / 2;
        state[i].y = r.top + r.height / 2 + scrollY;
      });
      dirty = false;
    }
    let moving = false;
    chars.forEach((c, i) => {
      const s = state[i];
      const next = lerp(s.w, clamp(1 - Math.hypot(px - s.x, py - s.y) / 320), 0.14);
      if (Math.abs(next - s.w) > 0.001) moving = true;
      else return;
      s.w = next;
      const e = next * next * (3 - 2 * next);
      c.style.fontVariationSettings = `'wght' ${Math.round(900 - e * 620)}, 'wdth' ${Math.round(112 + e * 13)}`;
    });
    if (!moving) active = false;
  });
}

/* ───────── about: words light up as you read ───────── */
function initWords() {
  const p = $('[data-words]');
  if (!p || reduced) return;
  const words = $$('.w', p);
  let lit = -1;
  const run = () => {
    const r = p.getBoundingClientRect();
    if (r.top > innerHeight && lit <= 0) return;
    const n = Math.round(clamp((innerHeight * 0.88 - r.top) / (r.height + innerHeight * 0.2)) * words.length);
    if (n === lit) return;
    lit = n;
    words.forEach((w, i) => w.classList.toggle('on', i < n));
  };
  scrollFns.push(run);
  run();
}

/* ───────── contact ───────── */
function initCopy() {
  for (const btn of $$<HTMLButtonElement>('[data-copy]')) {
    const label = $('[data-copy-label]', btn)!;
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copy!);
        label.textContent = 'Copied';
        setTimeout(() => (label.textContent = 'Copy'), 2200);
      } catch {
        location.href = `mailto:${btn.dataset.copy}`;
      }
    });
  }
}

function initForm() {
  const form = $<HTMLFormElement>('[data-form]');
  if (!form) return;
  const status = $('[data-status]', form)!;
  const btn = $<HTMLButtonElement>('button[type="submit"]', form)!;
  const label = $('[data-send-label]', form)!;
  const say = (msg: string, kind: '' | 'ok' | 'err' = '') => {
    status.textContent = msg;
    status.className = `form__status ${kind}`;
  };
  const mark = (f: HTMLInputElement | HTMLTextAreaElement, bad: boolean) => {
    const box = f.closest('.field')!;
    const err = $('.field__err', box)!;
    box.classList.toggle('invalid', bad);
    f.setAttribute('aria-invalid', String(bad));
    err.textContent = bad ? err.dataset.msg! : '';
  };
  form.addEventListener('input', (e) => mark(e.target as HTMLInputElement, false));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fields = $$<HTMLInputElement | HTMLTextAreaElement>('input, textarea', form);
    const bad = fields.filter((f) => !f.value.trim() || !f.checkValidity());
    fields.forEach((f) => mark(f, bad.includes(f)));
    if (bad.length) return bad[0].focus();

    const data = new FormData(form);
    btn.disabled = true;
    label.textContent = 'Sending…';
    say('');
    try {
      const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service_id: form.dataset.service,
          template_id: form.dataset.template,
          user_id: form.dataset.key,
          template_params: { from_name: data.get('from_name'), email: data.get('email'), message: data.get('message') },
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      form.reset();
      say("Message sent. Thank you for reaching out, I'll get back to you soon.", 'ok');
      // the speech bubble turns into a tick
      const scene = form.closest<HTMLElement>('[data-scene]');
      if (scene && look) {
        scene.dataset.shape = 'tick';
        stage?.show('tick');
        look.shape = 'tick';
      }
    } catch (err) {
      console.error(err);
      say('The message did not send. Please try again, or email me directly.', 'err');
    } finally {
      btn.disabled = false;
      label.textContent = 'Send message';
    }
  });
}

[initScroll, initScenes, initBlocks, initNav, initClock, initName, initWords, initCopy, initForm].forEach(safe);
