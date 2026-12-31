// The Logbook's album: six Polaroids across the open pages, newest first. Click one to see it large, save it, reword it or
// take it out. Photos this save shouldn't have yet are neither shown nor counted.
import type Phaser from 'phaser';
import { photoStore, type Photo, type PhotoStore } from '../../state/PhotoStore';
import { albumFor, albumPage, albumPages, nthOfDay, photoFileName } from '../../systems/PhotoFrame';
import { ALBUM } from '../../config/photoData';
import type { OldBox } from '../../state/GameState';
import { loadPenFont } from '../dom/penFont';
import { glassButton, h, mountSceneUi } from '../dom/UiOverlay';
import { onPhotosTaken } from './photoMode';
import { savePng } from './picture';
import { captionBox, fitWords, photoCard, type Card } from './polaroid';
import './photo.css';

/** How each place on the spread is tilted, in degrees. */
const TILT = [-2.2, 1.6, -1, 1.8, -1.4, 2.4];

export class AlbumPage {
  private readonly layer: HTMLElement;
  private readonly spread = h('div', { class: 'album-spread' });
  private photos: Photo[] = [];
  private page = 0;
  private cards: Card[] = [];
  private large: { el: HTMLElement; photo: Photo; commit(): void; free(): void } | null = null;
  private readonly off: () => void;
  private gone = false;

  /** `count` writes "12 photos" on the page. */
  constructor(scene: Phaser.Scene, private readonly box: OldBox, private readonly count: (text: string) => void, private readonly store: PhotoStore = photoStore) {
    loadPenFont();
    this.layer = mountSceneUi(scene, 'nautical', 'album-ui');
    this.layer.append(this.spread);
    this.off = onPhotosTaken(() => void this.refresh());
    scene.events.once('shutdown', () => this.destroy());
    void this.refresh();
  }

  destroy(): void {
    if (this.gone) return;
    this.gone = true;
    this.off(); this.close(); this.clear(); this.layer.remove();
  }
  private clear(): void { for (const c of this.cards) c.free(); this.cards = []; this.spread.replaceChildren(); }

  private async refresh(): Promise<void> {
    const all = await this.store.list();
    if (this.gone) return;
    this.photos = albumFor(all ?? [], this.box);
    this.draw(all === null);
  }

  private draw(refused = false): void {
    this.clear();
    const { photos } = this, pages = albumPages(photos.length);
    this.page = Math.max(0, Math.min(pages - 1, this.page));
    this.count(photos.length ? `${photos.length} ${photos.length === 1 ? 'photo' : 'photos'}` : '');
    if (!photos.length) {
      this.spread.append(h('div', { class: 'album-empty' }, h('div', { class: 'album-empty__frame', 'aria-hidden': 'true' }),
        h('p', {}, refused ? "This browser won't store photos, so there is nothing to keep here." : 'No photos yet. Press C anywhere to take one.')));
      return;
    }
    albumPage(photos, this.page).forEach((p, i) => {
      const card = photoCard(p), b = h('button', { type: 'button', class: `album-photo at-${i}`, 'aria-label': `Open ${p.caption || `a photo from Day ${p.day}`}` }, card.el);
      b.style.setProperty('--tilt', `${TILT[i]}deg`);
      b.addEventListener('click', () => this.open(p));
      this.cards.push(card); this.spread.append(b);
      fitWords(card.el);
    });
    if (pages < 2) return;
    const turn = (label: string, by: number, off: boolean) => { const b = h('button', { type: 'button', class: 'album-turn', disabled: off }, label); b.addEventListener('click', () => { b.blur(); this.turn(by); }); return b; };
    this.spread.append(h('nav', { class: 'album-nav', 'aria-label': 'Album pages' }, turn('Newer', -1, this.page === 0), h('span', {}, `Page ${this.page + 1} of ${pages}`), turn('Older', 1, this.page === pages - 1)));
  }

  private turn(by: number): void { this.page += by; this.draw(); }

  // ---------- one photo, large ----------
  private open(photo: Photo): void {
    this.close();
    const words = captionBox(photo.caption, () => commit()), card = photoCard(photo, words), row = h('div', { class: 'album-large__row' });
    const commit = () => {
      if (words.value === photo.caption) return;
      const was = photo;
      photo = { ...was, caption: words.value };
      this.photos = this.photos.map((p) => (p.id === photo.id ? photo : p));
      if (this.large) this.large.photo = photo;
      void this.store.reword(was, photo.caption);
    };
    const usual = () => {
      const save = glassButton('Save as PNG', () => { commit(); void savePng(photo.picture, photo.caption, photoFileName(photo.day, nthOfDay(this.photos, photo))); }, { variant: 'primary' });
      row.replaceChildren(save, glassButton('Change the words', () => { words.focus(); words.select(); }), glassButton('Delete', ask), glassButton('Close', () => this.shut()));
    };
    const ask = () => {
      const keep = glassButton('Keep it', usual);
      row.replaceChildren(h('span', { class: 'album-large__ask' }, 'Delete this photo for good?'), keep, glassButton('Delete it', () => void this.remove(photo), { variant: 'danger' }));
      keep.focus({ preventScroll: true });
    };
    usual();
    const el = h('div', { class: 'album-large', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Photo', tabindex: '-1' }, h('div', { class: 'album-large__photo' }, card.el), row);
    // Phaser and the Logbook's keys listen on the window; what is typed here is for the photo alone.
    for (const type of ['keydown', 'keyup', 'keypress'] as const) words.addEventListener(type, (e) => { e.stopPropagation(); if (type === 'keydown' && !e.isComposing && (e.key === 'Enter' || e.key === 'Escape')) words.blur(); });
    this.large = { el, photo, commit, free: card.free };
    this.layer.classList.add('is-open');
    this.layer.append(el);
    el.focus({ preventScroll: true });
  }
  private close(): void {
    this.large?.commit(); this.large?.free(); this.large?.el.remove();
    this.large = null;
    this.layer.classList.remove('is-open');
  }
  private shut(): void {
    // The arrows may have gone past the page this photo was opened from.
    const nth = Math.max(0, this.photos.findIndex((p) => p.id === this.large?.photo.id)), at = nth % ALBUM.perPage;
    this.page = Math.floor(nth / ALBUM.perPage);
    this.close(); this.draw();
    this.spread.querySelector<HTMLElement>(`.at-${at}`)?.focus({ preventScroll: true });
  }

  private async remove(photo: Photo): Promise<void> {
    await this.store.remove(photo.id);
    if (this.gone) return;
    this.close();
    await this.refresh();
  }

  /** True when the album used the key. */
  key(e: KeyboardEvent): boolean {
    // onKey() cancels Space, so a focused button never gets its own click from it. Enter still does.
    const at = document.activeElement;
    if (e.code === 'Space' && at instanceof HTMLButtonElement && this.layer.contains(at)) { at.click(); return true; }
    const by = e.code === 'ArrowLeft' || e.code === 'KeyA' ? -1 : e.code === 'ArrowRight' || e.code === 'KeyD' ? 1 : 0;
    if (this.large) {
      if (e.code === 'Escape') this.shut();
      else if (by) {
        const next = this.photos[this.photos.findIndex((p) => p.id === this.large!.photo.id) + by];
        if (next) this.open(next);
      }
      return e.code !== 'KeyC';
    }
    if (!by) return false;
    const to = this.page + by;
    if (to >= 0 && to < albumPages(this.photos.length)) this.turn(by);
    return true;
  }
}
