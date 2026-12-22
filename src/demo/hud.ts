// HTML glass over both renderers: the switcher bar, one small panel per scene, hints and readouts.
import { BOATS, RODS } from '../config/upgradeData';
import { SEA, type ModeId, type SceneId } from './shared/sims';
import { boat, rod, SEASONINGS, shaker } from './shared/sprites';
import type { DemoCtx, DemoEvent, StageView } from './shared/stage';

const MODES: [ModeId, string, string][] = [['a', 'Option A', '2D HD-2D'], ['b', 'Option B', '3D HD-2D'], ['c', 'Option C', 'Hybrid']];
const SCENES: [SceneId, string][] = [['harbor', 'Harbor & Upgrades'], ['fishing', 'Fishing'], ['grill', 'Beach Grill']];
const HINT: Record<SceneId, string> = {
  harbor: 'Pet the cats. Click the boat to fish or the shack to grill.',
  fishing: 'Hold Space or click to drop the hook. Steer with the mouse or A / D.',
  grill: 'Click the grill to lay down a fillet.',
};

const esc = (s: string) => s.replace(/&/g, '&amp;');
function el<T extends HTMLElement = HTMLElement>(html: string): T {
  const t = document.createElement('template'); t.innerHTML = html.trim();
  return t.content.firstElementChild as T;
}

export interface HudActions { mode(m: ModeId): void; scene(s: SceneId): void; sound(): boolean }

export class Hud {
  private bar: HTMLElement;
  private hint = el('<p class="hint glass" role="status"></p>');
  private panels: Record<SceneId, HTMLElement>;
  private rings: HTMLElement[] = [];
  private toasts = el('<div class="toasts"></div>');
  private fps = el('<span class="fps" title="Frames per second">-- fps</span>');
  private mode: ModeId = 'a';
  private scene: SceneId = 'harbor';
  private acc = { t: 0, n: 0 };
  private hinted = '';

  constructor(root: HTMLElement, private ctx: DemoCtx, act: HudActions) {
    this.bar = el(`<header class="bar glass">
      <nav class="seg modes" aria-label="Visual style">${MODES.map(([id, a, b]) => `<button data-mode="${id}" aria-label="${a}: ${b}"><span class="opt">${a}:</span> ${b}</button>`).join('')}</nav>
      <nav class="seg scenes" aria-label="Scene">${SCENES.map(([id, a], i) => `<button data-scene="${id}">${i + 1}. ${esc(a)}</button>`).join('')}</nav>
    </header>`);
    this.bar.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button'); if (!b) return;
      if (b.dataset.mode) act.mode(b.dataset.mode as ModeId); else act.scene(b.dataset.scene as SceneId);
      if (!b.matches(':focus-visible')) b.blur();
    });
    this.panels = { harbor: this.harborCard(), fishing: this.fishingPanel(), grill: this.grillDock() };
    const foot = el('<div class="foot glass"><button class="snd" aria-pressed="true">Sound on</button></div>');
    foot.prepend(this.fps);
    foot.querySelector('button')!.addEventListener('click', (e) => { const b = e.currentTarget as HTMLElement; const on = act.sound(); b.textContent = on ? 'Sound on' : 'Sound off'; b.setAttribute('aria-pressed', String(on)); b.blur(); });
    root.append(this.bar, ...Object.values(this.panels), this.toasts, this.hint, foot);
    for (let i = 0; i < 3; i++) { const r = el('<div class="ring" hidden><i></i><b></b></div>'); this.rings.push(r); root.append(r); }
    this.gear();
  }

  // ---------- harbor ----------
  private harborCard(): HTMLElement {
    const col = (k: 'boat' | 'rod', name: string) => `<section data-gear="${k}"><h2>${name}</h2><div class="pic"></div><p class="now"></p><button class="buy"></button></section>`;
    const c = el(`<div class="panel card glass">${col('boat', 'Boat')}${col('rod', 'Fishing rod')}</div>`);
    c.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button'); if (!b) return;
      const k = b.closest('section')!.dataset.gear as 'boat' | 'rod';
      this.ctx.gear[k] = (this.ctx.gear[k] % 6) + 1;
      this.gear();
      this.ctx.emit({ type: 'gear' });
      if (!b.matches(':focus-visible')) b.blur();
    });
    return c;
  }
  private gear(): void {
    for (const k of ['boat', 'rod'] as const) {
      const lv = this.ctx.gear[k], list = k === 'boat' ? BOATS : RODS, s = this.panels.harbor.querySelector(`[data-gear="${k}"]`)!;
      s.querySelector('.pic')!.replaceChildren(k === 'boat' ? boat(lv).canvas : rod(lv));
      s.querySelector('.now')!.textContent = list[lv - 1].name;
      s.querySelector('.buy')!.textContent = lv < 6 ? `Try ${list[lv].name}` : `Back to ${list[0].name}`;
    }
  }

  // ---------- fishing ----------
  private fishingPanel(): HTMLElement {
    return el('<div class="panel depth glass"><div class="gauge"><i></i></div><p class="m">0 m</p><p class="n">0 fish</p></div>');
  }

  // ---------- grill ----------
  private grillDock(): HTMLElement {
    const d = el(`<div class="panel dock glass">${SEASONINGS.map((s, i) => `<button data-i="${i}" aria-label="Shake ${s.name}"><span class="jar"></span>${s.name}<kbd>${s.key}</kbd></button>`).join('')}<p class="served">0 plated</p></div>`);
    d.querySelectorAll('.jar').forEach((j, i) => j.replaceWith(Object.assign(shaker(SEASONINGS[i].color), { className: 'jar' })));
    d.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('button'); if (b) { this.shake(+b.dataset.i!); if (!b.matches(':focus-visible')) b.blur(); } });
    return d;
  }
  shake(i: number): void { if (!this.ctx.grill.season(i)) this.toast('Lay a fillet on the grill first'); }

  // ---------- shell hooks ----------
  select(m: ModeId, s: SceneId): void {
    this.bar.querySelectorAll<HTMLElement>('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
    this.bar.querySelectorAll<HTMLElement>('[data-scene]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.scene === s)));
  }
  ready(m: ModeId, s: SceneId): void {
    this.mode = m; this.scene = s; this.hinted = '';
    document.body.dataset.scene = s; document.body.dataset.mode = m;
    this.toasts.replaceChildren();
    this.rings.forEach((r) => { r.hidden = true; });
    this.acc = { t: 0, n: 0 };
  }
  fail(msg: string): void { this.say(msg); this.toast(msg); }
  private say(t: string): void { if (t !== this.hinted) { this.hinted = t; this.hint.textContent = t; } }

  event(e: DemoEvent): void {
    if (e.type === 'land' && e.fish) this.toast(`${e.fish.name} landed`, 'gold');
    if (e.type === 'bite' && e.fish?.id === 'lanternfish') this.toast('Abyss Lanternfish on the line!', 'glow');
    if ((e.type === 'flip' || e.type === 'serve') && e.text) this.toast(e.text, e.good ? 'gold' : '');
    if (e.type === 'serve') this.panels.grill.querySelector('.served')!.textContent = `${this.ctx.grill.served} plated`;
  }
  private toast(text: string, tone = ''): void {
    const t = el(`<p class="toast glass ${tone}"></p>`); t.textContent = text;
    this.toasts.append(t);
    while (this.toasts.childElementCount > 2) this.toasts.firstElementChild!.remove();
    setTimeout(() => t.remove(), 2100);
  }

  frame(dt: number, view: StageView | null): void {
    const now = performance.now();
    if (!this.acc.t) this.acc.t = now;
    if (++this.acc.n && now - this.acc.t > 700) { this.fps.textContent = `${Math.round((this.acc.n * 1000) / (now - this.acc.t))} fps`; this.acc = { t: now, n: 0 }; }
    void dt;
    if (this.scene === 'fishing') {
      const f = this.ctx.fishing, p = this.panels.fishing;
      const k = f.hook.y / SEA.depth;
      (p.querySelector('i') as HTMLElement).style.top = `${k * 100}%`;
      p.querySelector('.m')!.textContent = `${Math.round(k * 300)} m`;
      p.querySelector('.n')!.textContent = `${f.total} fish`;
      this.say(f.onHook ? `${f.onHook.name} on the line. Hold to reel faster.` : f.state === 'idle' ? (f.total ? 'Drop again. Something glows at the very bottom.' : HINT.fishing) : f.state === 'sink' ? 'Steer into a fish, or let go to reel back up.' : 'Reeling up. You can still snag a fish on the way.');
    } else if (this.scene === 'harbor') this.say(this.mode === 'a' ? HINT.harbor : `${HINT.harbor} Move the mouse to look around.`);
    else {
      const g = this.ctx.grill; let any = false, ready = false;
      this.rings.forEach((r, i) => {
        const s = g.status(i), at = s && view?.anchor(`slot${i}`);
        r.hidden = !at; if (!s || !at) return;
        any = true; ready ||= s.tone !== 'cook';
        r.className = `ring ${s.tone}`; r.style.transform = `translate(${at.x}px, ${at.y}px)`; r.style.setProperty('--p', `${s.frac * 100}%`);
        r.lastElementChild!.textContent = s.label;
      });
      this.say(ready ? 'Golden: click the fillet now.' : any ? 'Season it while it sears. Flip when the ring turns gold.' : HINT.grill);
    }
  }
}
