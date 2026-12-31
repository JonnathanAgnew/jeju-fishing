// The Fish Journal's album: six Polaroids across the open pages, newest first. Click one to see it large, save it, reword it or
// take it out. Photos this save shouldn't have yet are neither shown nor counted.
import type Phaser from 'phaser';
import { photoStore, type Photo, type PhotoStore } from '../../state/PhotoStore';
import { albumFor, albumPage, albumPages, nthOfDay, photoFileName } from '../../systems/PhotoFrame';
import { ALBUM } from '../../config/photoData';
import type { OldBox } from '../../state/GameState';
import { loadPenFont } from '../dom/penFont';
import { sheetFoot } from '../dom/sheetFoot';
import { glassButton, h, mountSceneUi } from '../dom/UiOverlay';
import { openSheet, type ActionEvent } from '../actions';
import { padBadge } from '../dom/padHints';
import { prompt, swap } from '../dom/prompts';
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
  private large: { el: HTMLElement; photo: Photo; commit(): void; free(): void; act(e: ActionEvent): void; giveBack(): void } | null = null;
  private readonly off: () => void;
  private gone = false;

  /** `count` writes "12 photos" on the page. */
  constructor(private readonly scene: Phaser.Scene, private readonly box: OldBox, private readonly count: (text: string) => void, private readonly store: PhotoStore = photoStore) {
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
  /** How many photos it shows. */
  get size(): number { return this.photos.length; }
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
        h('p', {}, refused ? "This browser won't store photos, so there is nothing to keep here."
          : swap(['No photos yet. Press C anywhere to take one.'], ['No photos yet. ', prompt('logbook.album/photo', { key: '' }), ' anywhere to take one.']))));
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
    const write = () => { words.focus(); words.select(); };
    const save = () => { commit(); void savePng(photo.picture, photo.caption, photoFileName(photo.day, nthOfDay(this.photos, photo))); };
    const usual = () => row.replaceChildren(sheetFoot(
      glassButton(['Close', padBadge('logbook.photo/back')], () => this.shut(), { ariaLabel: 'Close' }),
      glassButton(['Save as PNG', padBadge('logbook.photo/savePng')], save, { variant: 'primary', ariaLabel: 'Save as PNG' }),
      glassButton(['Change the words', padBadge('logbook.photo/caption')], write, { ariaLabel: 'Change the words' }),
      glassButton(['Delete', padBadge('logbook.photo/deletePhoto')], ask, { ariaLabel: 'Delete' })));
    const ask = () => {
      const keep = glassButton('Keep it', usual);
      row.replaceChildren(sheetFoot(keep, glassButton('Delete it', () => void this.remove(photo), { variant: 'danger' }), h('span', {}, 'Delete this photo for good?')));
      keep.focus({ preventScroll: true });
    };
    usual();
    const el = h('div', { class: 'album-large', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Photo', tabindex: '-1' }, h('div', { class: 'album-large__photo' }, card.el), row);
    const act = (e: ActionEvent) => {
      if (!e.down) return;
      if (e.id === 'back') this.shut();
      else if (e.id === 'left' || e.id === 'right') {
        const next = this.photos[this.photos.findIndex((p) => p.id === photo.id) + (e.id === 'left' ? -1 : 1)];
        if (next) this.open(next);
      } else if (e.id === 'savePng') save();
      else if (e.id === 'caption') write();
      else if (e.id === 'deletePhoto') ask();
    };
    this.large = { el, photo, commit, free: card.free, act, giveBack: openSheet({ step: 'logbook.photo', el, scene: this.scene, on: act }) };
    this.layer.classList.add('is-open');
    this.layer.append(el);
    el.focus({ preventScroll: true });
  }
  private close(): void {
    const was = this.large;
    this.large = null;
    was?.commit(); was?.free(); was?.el.remove(); was?.giveBack();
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

  /** On the open pages: the arrow keys turn them, and the pad works on the photo its ring is on. */
  act(e: ActionEvent): void {
    if (!e.down) return;
    const by = e.id === 'left' ? -1 : e.id === 'right' ? 1 : 0, to = this.page + by;
    if (by) { if (to >= 0 && to < albumPages(this.photos.length)) this.turn(by); return; }
    if (e.id !== 'savePng' && e.id !== 'caption' && e.id !== 'deletePhoto') return;
    const nth = [...this.spread.querySelectorAll('.album-photo')].indexOf(document.activeElement!), photo = albumPage(this.photos, this.page)[nth];
    if (!photo) return;
    if (e.id !== 'savePng') this.open(photo);
    else void savePng(photo.picture, photo.caption, photoFileName(photo.day, nthOfDay(this.photos, photo)));
    this.large?.act(e);
  }
}
