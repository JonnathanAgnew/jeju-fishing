// Polaroid Photo Mode. One listener for the whole game (C, or View held down) and one button in the pause menu: freeze whatever is on
// screen, frame it, take it, and hand the game back on the same frame. No scene knows about it.
import type Phaser from 'phaser';
import { state } from '../../state/GameState';
import { photoStore, type Photo, type PhotoStore } from '../../state/PhotoStore';
import { SaveSystem } from '../../state/SaveSystem';
import { albumFor, allowsPhotos, cutCaption, defaultCaption, groupFor, mustReplace, nthOfDay, photoFileName } from '../../systems/PhotoFrame';
import { countToward } from '../../systems/Trophies';
import { audio } from '../../systems/AudioManager';
import type { StepId } from '../../config/controlsData';
import { beforeActions, openSheet, type ActionEvent } from '../actions';
import { loadPenFont } from '../dom/penFont';
import { h, uiRoot } from '../dom/UiOverlay';
import { hideHud } from '../hud';
import { isChanging } from '../widgets';
import { Developed, TAKEN } from './developed';
import { freezeGame } from './freeze';
import { InputGate } from './inputGate';
import { catchFrame, savePng, toPng, type Still } from './picture';
import { photosKnown } from './photoHint';
import { fitWords } from './polaroid';
import { askReplace } from './replaceSheet';
import { freshAim, Viewfinder } from './viewfinder';
import './photo.css';

export const REFUSED = "This browser won't store photos, so your album can't keep this one. Save as PNG still works.";
/** A way out waits this long for the album, in ms. After that the photo counts as refused, though it may still land. */
const ALBUM_WAIT = 4000;

const changed = new Set<() => void>();
/** Called whenever the album may hold something new. A photo can land after Photo Mode has closed. Returns an unsubscribe. */
export function onPhotosTaken(fn: () => void): () => void { changed.add(fn); return () => { changed.delete(fn); }; }
const tell = (): void => { for (const fn of changed) fn(); };

export class PhotoMode {
  private readonly gate = new InputGate();
  private layer: HTMLElement | null = null;
  private step: StepId = 'photo.frame';
  private onPress: ((e: ActionEvent) => void) | null = null;
  private leave: () => void = () => undefined;
  /** Photos the album doesn't show, by day, so two saved on one day still get two names. */
  private loose = new Map<number, number>();

  constructor(private readonly game: Phaser.Game, private readonly store: PhotoStore = photoStore) {
    beforeActions((e) => { if (e.id !== 'photo') return false; this.open(); return true; });
  }

  /** Freeze what is on screen and frame it. False when there is nothing to photograph right now. */
  open(): boolean {
    const { scene } = this.game, running = scene.getScenes(true), top = running[running.length - 1];
    if (this.layer || !top || !allowsPhotos(top.scene.key) || running.some(isChanging)) return false;
    const thaw = freezeGame(this.game);
    if (!thaw) return false;
    photosKnown();
    const focus = document.activeElement as HTMLElement | null, key = top.scene.key;
    const showHud = hideHud(scene.getScenes(false).filter((s) => s.children));
    let still: Still | null = null;
    const layer = this.layer = h('div', { class: 'ui-layer theme-nautical photo-ui is-in', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Photo Mode', tabindex: '-1' });
    this.gate.shut(layer);
    this.step = 'photo.frame';
    const giveBack = openSheet({ step: () => this.step, el: layer, exclusive: true, on: (e) => { if (e.down) this.onPress?.(e); } });
    audio.hold(true);
    loadPenFont();
    this.leave = () => {
      this.layer = this.onPress = null;
      still?.swing(0);
      layer.remove();
      showHud();
      audio.hold(false);
      thaw();
      giveBack();
      this.gate.lift(this.game.canvas);
      if (focus?.isConnected) focus.focus({ preventScroll: true });
    };
    void catchFrame(this.game).then((caught) => {
      still = caught;
      uiRoot().append(layer);
      layer.focus({ preventScroll: true });
      this.frame(layer, caught, key, freshAim());
    });
    return true;
  }

  private frame(layer: HTMLElement, still: Still, key: string, aim: ReturnType<typeof freshAim>): void {
    // On the title screen no run is loaded yet, and the picture shows the saved one.
    const from = (key === 'Title' && SaveSystem.peek()) || state;
    // The night's receipt comes up after the calendar has turned.
    const run = { oldBox: from.oldBox, day: key === 'NightSummary' ? from.day - 1 : from.day };
    const words = defaultCaption(key, run.day);
    const finder = new Viewfinder(still, aim, words, {
      take: (picture) => { finder.stop(); audio.shutter(); if (from === state) countToward(state, 'photos'); this.keep(layer, picture, words, run, () => this.frame(layer, still, key, aim)); },
      leave: () => { finder.stop(); this.leave(); },
    });
    this.step = 'photo.frame';
    this.onPress = (e) => { if (e.id === 'back') { finder.stop(); this.leave(); } else finder.act(e); };
    layer.replaceChildren(finder.el);
  }

  /** The photo is out. It goes into the album by itself; only a full album asks something first. */
  private keep(layer: HTMLElement, picture: HTMLCanvasElement, first: string, run: Pick<typeof state, 'day' | 'oldBox'>, again: () => void): void {
    const { day, oldBox } = run;
    let words = first, kept: Photo | null = null, asking: (() => void) | null = null;
    const nth = async (): Promise<number> => {
      const shown = kept && albumFor(await this.store.list() ?? [], oldBox);
      if (kept && shown?.some((p) => p.id === kept!.id)) return nthOfDay(shown, kept);
      return (await looseNth);
    };
    const looseNth = this.store.list().then((all) => {
      const n = (this.loose.get(day) ?? 0) + 1;
      return n + albumFor(all ?? [], oldBox).filter((p) => p.day === day).length;
    });
    const retake = () => { again(); layer.focus({ preventScroll: true }); };
    // A full album or a refusal has to be told before the photo is out of sight, so a quick way out waits until the photo is stored.
    let answered = false, next: (() => void) | null = null;
    const go = (way: () => void) => {
      view.commit();
      if (answered) way(); else if (!asking) { next = way; view.say('Putting it in your album...'); }
    };
    const stay = (why: string) => { answered = true; next = null; view.say(why); };
    const wait = () => setTimeout(() => stay(REFUSED), ALBUM_WAIT);
    let clock = wait();
    const save = () => { view.commit(); void nth().then((n) => savePng(picture, words, photoFileName(day, n))); };
    const view = new Developed(picture, words, {
      reword: (w) => {
        const now = cutCaption(w);
        if (now === words) return;
        words = now;
        if (kept) { const was = kept; kept = { ...was, caption: now }; void this.store.reword(was, now).then(tell); }
      },
      save,
      again: () => go(retake),
      leave: () => go(this.leave),
    });
    layer.replaceChildren(view.el);
    layer.focus({ preventScroll: true });
    this.step = 'photo.print';
    this.onPress = (e) => {
      if (e.id === 'back') { if (asking) asking(); else go(this.leave); }
      else if (e.id === 'savePng') save();
      else if (e.id === 'caption') view.write();
    };

    void (async () => {
      const photo = { day, group: groupFor(oldBox), picture: await toPng(picture) }, all = await this.store.list();
      let instead: number | undefined;
      if (!view.el.isConnected) { this.unkept(day); return; }
      if (all && mustReplace(all, oldBox)) {
        const ask = askReplace(albumFor(all, oldBox));
        asking = ask.cancel; this.step = 'sheet.open';
        next = null;
        clearTimeout(clock);
        layer.append(ask.el);
        ask.el.querySelectorAll<HTMLElement>('.polaroid').forEach(fitWords);
        const gone = await ask.answer;
        ask.el.remove(); asking = null; this.step = 'photo.print';
        layer.focus({ preventScroll: true });
        if (!gone) { this.unkept(day); stay(`Your album still has all ${albumFor(all, oldBox).length} photos. Save as PNG keeps this one.`); return; }
        instead = gone.id;
        answered = false;
        clock = wait();
      }
      const sent = words;
      kept = all && await this.store.keep({ ...photo, caption: sent }, instead);
      clearTimeout(clock);
      if (!kept) { this.unkept(day); stay(REFUSED); return; }
      tell();
      if (words !== sent) { kept = { ...kept, caption: words }; void this.store.reword(kept, words).then(tell); }
      if (kept.group === 2 && oldBox !== 'sailed') this.unkept(day);
      answered = true;
      view.say(TAKEN);
      (next as (() => void) | null)?.();
    })().catch(() => { clearTimeout(clock); this.unkept(day); stay(REFUSED); });
  }
  private unkept(day: number): void { this.loose.set(day, (this.loose.get(day) ?? 0) + 1); }
}

let mode: PhotoMode | null = null;
/** Call once, before the first scene starts, so it freezes the pointer ahead of every scene. */
export function initPhotoMode(game: Phaser.Game): void { mode = new PhotoMode(game); }
export const openPhotoMode = (): void => { mode?.open(); };
