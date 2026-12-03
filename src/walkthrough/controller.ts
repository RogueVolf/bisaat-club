import type { SiteContent, Zone } from "@/content/schema";
import type { CameraState, RoomRenderer } from "@/scene/types";
import { moreLabel } from "@/content/format";
import { initialMode, parseDeepLink, readStoredMode, storeMode } from "./deep-link";
import { needsFrame, resolutionStep, spotDom, spotWrites, type SpotCache } from "./frame";
import { placeHotspots } from "./hotspots";
import { EYE } from "./math";

type Vec3 = [number, number, number];
/** The sign on the reception wall: its own 1024x256 file (WebGL1 mipmaps need power-of-two sides), not the header's logo.webp. */
const SIGN_LOGO_URL = '/brand/sign.webp';
interface Walk { t0: number; dur: number; x0: number; z0: number; y0: number; p0: number; x1: number; z1: number; dy: number; p1: number; ly: number; lp: number; steps: number }

declare global {
  /** performance.now() of the first room frame, set once; read by `npm run measure:iphone`. One number, no data. */
  interface Window { __bisaatFirstFrame?: number }
}

/** All the controller reads; the page sends nothing else to the browser (no page prose, no events). */
export type WalkthroughContent = Pick<SiteContent, "zones">;

function ease(t: number) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

/**
 * Drives the walk-through on the server-rendered stage markup: light/dark mode, camera walks
 * between zones, drag to look, the sheet copy, hotspots and the render-on-dirty frame loop.
 * Ported from the reference page script. Unlike the reference, the frame loop runs only while there is
 * something to draw or animate and stops when the page is hidden. Returns a cleanup that undoes
 * everything it set up.
 */
export function startWalkthrough(root: HTMLElement, content: WalkthroughContent, renderer: RoomRenderer): () => void {
  const el = <T extends Element = HTMLElement>(id: string): T => {
    const e = root.querySelector<T>('#' + id);
    if (!e) throw new Error(`walkthrough: #${id} missing`);
    return e;
  };
  const view = el('view'), canvas = el<HTMLCanvasElement>('gl'), hint = el('hint');
  const kicker = el('kicker'), title = el('title'), body = el('body'), price = el('price');
  const modeBtn = el('mode'), nextBtn = el('next'), nogl = el('nogl'), more = el<HTMLAnchorElement>('more');
  const html = document.documentElement;

  /* Zone order comes from `order`, not from the caller's array order */
  const zones = [...content.zones].sort((a, b) => a.order - b.order);
  const ZONES = new Map<string, Zone>(zones.map((z) => [z.id, z]));
  const ORDER = zones.map((z) => z.id);
  const start = zones[0];

  const listeners: [EventTarget, string, EventListener][] = [];
  const on = <E extends Event>(target: EventTarget, type: string, fn: (e: E) => void, opts?: AddEventListenerOptions) => {
    target.addEventListener(type, fn as EventListener, opts); listeners.push([target, type, fn as EventListener]);
  };

  /* ---------- On-demand frame scheduling ---------- */
  let dirty = true, raf = 0, stopped = false, liveTimer: ReturnType<typeof setTimeout> | undefined;
  function kick() { if (!raf && !stopped && document.visibilityState !== 'hidden') raf = requestAnimationFrame(frame); }
  function invalidate() { dirty = true; kick(); }

  /* ---------- WebGL setup ---------- */
  const ok = renderer.init(canvas, { logoUrl: SIGN_LOGO_URL, onNeedsRender: invalidate });
  if (!ok) { nogl.style.display = 'flex'; hint.style.display = 'none'; }
  /* A lost context draws nothing, so the canvas must not fade in over the poster until it is back
     (the renderer handles the loss and asks for a frame once restored). The lost event is queued as a task and
     can arrive after a frame, so the ready check also asks the context itself (same 'webgl' context, or null). */
  let glLost = false;
  on(canvas, 'webglcontextlost', function () { glLost = true; });
  on(canvas, 'webglcontextrestored', function () { glLost = false; });
  const contextLost = () => { if (glLost) return true; const g = canvas.getContext('webgl'); return !!g && g.isContextLost(); };

  /* ---------- Light and dark mode ---------- */
  let day = 1, dayTarget = 1;
  function setMode(night: boolean, instant?: boolean) { html.dataset.mode = night ? 'night' : 'day'; dayTarget = night ? 0 : 1; if (instant) day = dayTarget; invalidate(); }
  const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  /* Same start as the pre-paint script: a stored choice beats the system scheme (the deep link is applied below) */
  setMode(initialMode(null, readStoredMode(), !!(mq && mq.matches)) === 'night', true);
  if (mq && typeof mq.addEventListener === 'function') on<MediaQueryListEvent>(mq, 'change', function (e) { if (!readStoredMode()) setMode(e.matches); });
  on(modeBtn, 'click', function () { const night = html.dataset.mode !== 'night'; setMode(night); storeMode(night ? 'night' : 'day'); });

  /* ---------- Camera ---------- */
  const cam = { x: start.cam[0], z: start.cam[1], yaw: start.yaw, pitch: start.pitch, bob: 0 };
  const look = { yaw: 0, pitch: 0 };
  let walk: Walk | null = null, at = start.id, W = 1, H = 1, sharpAt = 0, lowRes = false;
  const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const camera = (): CameraState => ({ x: cam.x, z: cam.z, eyeY: EYE + cam.bob, yaw: cam.yaw + look.yaw, pitch: cam.pitch + look.pitch });
  /* Render at reduced resolution while moving, then sharpen once still: keeps iPhones smooth */
  /* Changing the backing size clears the canvas, so a size change always needs a new frame */
  function sizeCanvas(low: boolean) { const pw = canvas.width, ph = canvas.height, dpr = Math.min(window.devicePixelRatio || 1, 2) * (low ? .55 : 1); W = view.clientWidth; H = view.clientHeight; renderer.resize(W, H, dpr); lowRes = low; if (canvas.width !== pw || canvas.height !== ph) dirty = true; }
  on(window, 'resize', function () { sizeCanvas(false); invalidate(); });
  let ro: ResizeObserver | null = null;
  if (window.ResizeObserver) { ro = new ResizeObserver(function () { sizeCanvas(lowRes); invalidate(); }); ro.observe(view); }
  sizeCanvas(false);

  /* ---------- Walking ---------- */
  const spots = Array.from(root.querySelectorAll<HTMLButtonElement>('.spot'));
  const placeable = spots.flatMap((s) => { const z = ZONES.get(s.dataset.go ?? ''); return z && z.at ? [{ el: s, id: z.id, at: z.at as Vec3, last: {} as SpotCache }] : []; });
  /* A spot with no position in the room can never be placed, so it never shows */
  spots.forEach(function (s) { if (!placeable.some((p) => p.el === s)) s.hidden = true; });
  function fill(id: string) { const z = ZONES.get(id)!; kicker.textContent = z.kicker; title.textContent = z.title; body.textContent = z.body; price.textContent = z.price;
    /* The zone's page link: hidden (and not a link) for a zone with no page */
    more.textContent = moreLabel(z); more.hidden = !z.pageSlug;
    if (z.pageSlug) more.href = '/' + z.pageSlug; else more.removeAttribute('href'); }
  function go(id: string) {
    const z = ZONES.get(id);
    if (!z) return;
    if (id === at && !walk) return;
    const dy = ((z.yaw - cam.yaw + 540) % 360) - 180, d = Math.hypot(z.cam[0] - cam.x, z.cam[1] - cam.z);
    walk = { t0: performance.now(), dur: reduce ? 1 : Math.max(1500, d * 560), x0: cam.x, z0: cam.z, y0: cam.yaw, p0: cam.pitch, x1: z.cam[0], z1: z.cam[1], dy: dy, p1: z.pitch, ly: look.yaw, lp: look.pitch, steps: Math.max(2, Math.round(d / .7)) };
    at = id; fill(id); invalidate(); hint.style.opacity = '0';
    /* Without WebGL the poster is the only picture of the room, so it follows the card */
    if (!ok) html.dataset.zone = id;
  }
  spots.forEach(function (s) { on(s, 'click', function () { go(s.dataset.go ?? ''); }); });
  on(nextBtn, 'click', function () { go(ORDER[(ORDER.indexOf(at) + 1) % ORDER.length]); });
  fill(start.id);
  /* Deep links: #lib opens at the reading room, #lib-night opens it in dark mode */
  {
    const link = parseDeepLink(location.hash || '', ORDER);
    if (link.mode === 'night') setMode(true, true); else if (link.mode === 'day') setMode(false, true);
    if (link.zone) { const z = ZONES.get(link.zone)!; cam.x = z.cam[0]; cam.z = z.cam[1]; cam.yaw = z.yaw; cam.pitch = z.pitch; at = z.id; fill(z.id); hint.style.display = 'none'; }
  }
  /* The poster shows the starting zone. The <head> script set data-zone from the hash of the document's first
     URL; after a client navigation to / (say from /visit#lib) that is stale, so set it from where we start */
  html.dataset.zone = at;

  /* ---------- Looking around ---------- */
  let drag: { x: number; y: number; yaw: number; pitch: number } | null = null;
  const passive = { passive: true };
  on<PointerEvent>(view, 'pointerdown', function (e) { if (e.target instanceof Element && e.target.closest('.spot')) return; drag = { x: e.clientX, y: e.clientY, yaw: look.yaw, pitch: look.pitch }; kick(); });
  on<PointerEvent>(window, 'pointermove', function (e) { if (!drag || walk) return; look.yaw = Math.max(-80, Math.min(80, drag.yaw - (e.clientX - drag.x) * .22)); look.pitch = Math.max(-22, Math.min(22, drag.pitch + (e.clientY - drag.y) * .16)); invalidate(); hint.style.opacity = '0'; }, passive);
  on(window, 'pointerup', function () { drag = null; }, passive); on(window, 'pointercancel', function () { drag = null; }, passive);

  /* Background tabs: stop the loop; on return, redraw (iOS may have dropped the GL context meanwhile) */
  on(document, 'visibilitychange', function () {
    if (document.visibilityState === 'hidden') { if (raf) cancelAnimationFrame(raf); raf = 0; } else invalidate();
  });

  /* ---------- Frame loop (renders only when something changed, runs only while needed) ---------- */
  function frame(now: number) {
    raf = 0;
    const moving = !!walk || !!drag || day !== dayTarget;
    if (walk) { const t = Math.min(1, (now - walk.t0) / walk.dur), k = ease(t);
      cam.x = walk.x0 + (walk.x1 - walk.x0) * k; cam.z = walk.z0 + (walk.z1 - walk.z0) * k; cam.yaw = walk.y0 + walk.dy * k; cam.pitch = walk.p0 + (walk.p1 - walk.p0) * k;
      look.yaw = walk.ly * (1 - k); look.pitch = walk.lp * (1 - k); cam.bob = reduce ? 0 : Math.sin(k * Math.PI * walk.steps) * .02 * Math.sin(t * Math.PI);
      if (t >= 1) { walk = null; cam.bob = 0; } dirty = true; }
    if (day !== dayTarget) { day += Math.sign(dayTarget - day) * Math.min(Math.abs(dayTarget - day), reduce ? 1 : .035); dirty = true; }
    const res = resolutionStep({ moving, dirty, lowRes, now, sharpAt }); sharpAt = res.sharpAt;
    if (res.low !== lowRes) { sizeCanvas(res.low); if (!res.low) dirty = true; }
    if (dirty) { dirty = false; if (ok) {
      renderer.render(camera(), day);
      if (window.__bisaatFirstFrame === undefined) window.__bisaatFirstFrame = performance.now();
      /* The room poster (#view's background) shows until the first frame; this fades the live view in over it.
         Per canvas, not per window: coming back to / from an inner page makes a new canvas. */
      if (canvas.dataset.ready === undefined && !contextLost()) { canvas.dataset.ready = '';
        /* Once the fade is over the poster is hidden for good, so a day/night switch does not fetch another one */
        liveTimer = setTimeout(function () { view.dataset.live = ''; }, 400); }
      const placed = placeHotspots({ spots: placeable.map((s) => ({ id: s.id, at: s.at })), current: at, walking: !!walk, W, H, camX: cam.x, camZ: cam.z, yawNow: cam.yaw + look.yaw, project: (p) => renderer.project(p) });
      /* Write a spot's hidden flag, class and transform only when they change */
      placed.forEach(function (p, i) { const sp = placeable[i], s = sp.el, w = spotWrites(sp.last, spotDom(p));
        if (w.hidden !== undefined) s.hidden = w.hidden;
        if (w.right !== undefined) s.classList.toggle('r', w.right);
        if (w.transform !== undefined) s.style.transform = w.transform;
        Object.assign(sp.last, w); }); } }
    if (needsFrame({ dirty, walking: !!walk, dragging: !!drag, fading: day !== dayTarget, lowRes })) kick();
  }
  if (!ok) spots.forEach(function (s) { s.hidden = true; });
  kick();

  return function cleanup() {
    stopped = true;
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(liveTimer);
    listeners.forEach(([t, type, fn]) => t.removeEventListener(type, fn));
    listeners.length = 0;
    if (ro) ro.disconnect();
    renderer.dispose();
  };
}
