// The Harbor's Customize sheet: you, your cat, your boards, your boat and your truck, each a door to where its look is changed.
// Every picture shows what the player has now, in a window with the same evening behind it.
import type Phaser from 'phaser';
import { TRUCK_PIC } from '../../config/truckStudioData';
import { state } from '../../state/GameState';
import { catLookOf } from '../../systems/CatCare';
import { isShowcased } from '../../systems/SurfboardRack';
import { personOf } from '../people/person';
import { personCanvas } from '../people/sprites';
import { boatDims, boatLayers, currentBoatLook } from '../boatArt';
import { playerCat } from '../cat/catCanvas';
import { paintRack } from '../surf/rackArt';
import { truckThumb } from '../truck/truckPicture';
import { harborSheet, type HarborSheet } from './harborSheet';
import { glassButton, h } from './UiOverlay';
import './customizeSheet.css';

export interface CustomizeActions { fisher(): void; cat(): void; surfboards(): void; boatLook(): void; paintTruck(): void }

/** Art pixels of the rack; its height is the picture's in customizeSheet.css. */
const RACK_W = 84, RACK_H = 50;

function canvasOf(w: number, hgt: number, draw: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const c = h('canvas', { width: String(w), height: String(hgt) });
  draw(c.getContext('2d')!);
  return c;
}

export const PICTURES: Record<keyof CustomizeActions, () => HTMLCanvasElement> = {
  fisher: () => personCanvas(personOf(state.avatar)),
  cat: () => playerCat(catLookOf(state)),
  surfboards: () => canvasOf(RACK_W, RACK_H, (ctx) => {
    const len = RACK_H - 5;
    paintRack(ctx, { x: 0, y: 0, w: RACK_W, h: RACK_H, len, half: len * 0.115 }, state.savedSurfboards.map((b) => b?.design ?? null), state.savedSurfboards.map((_, i) => isShowcased(i)));
  }),
  boatLook() {
    const look = currentBoatLook(), { w, h: tall } = boatDims(look.level), { back, front } = boatLayers(look);
    return canvasOf(w, tall, (ctx) => { for (const layer of [back, front]) ctx.drawImage(canvasOf(w, tall, (c) => layer.paint(c)), 0, 0); });
  },
  // Without the empty sky above and road below it, which are part of the paint canvas.
  paintTruck: () => canvasOf(TRUCK_PIC.w, 46, (ctx) => ctx.drawImage(truckThumb(state.truckLook), 0, -10)),
};

const TILES: { id: keyof CustomizeActions; name: string; line: string; label?: string }[] = [
  { id: 'fisher', name: 'Your Fisher', line: 'Body, hair and outfit' },
  { id: 'cat', name: 'Your Cat', line: 'Breed, coat and face' },
  { id: 'surfboards', name: 'Surfboards', line: 'Name them, put one on show' },
  { id: 'boatLook', name: 'Boat Look', line: 'Hull paint, decals and a flag' },
  { id: 'paintTruck', name: 'Food Truck', line: 'Paint it any way you like', label: 'Paint the Food Truck' },
];

/** `go` closes the sheet before the door opens. */
function tiles(act: CustomizeActions, go: (to: () => void) => void): HTMLElement[] {
  return TILES.filter((t) => t.id !== 'paintTruck' || state.truckOwned).map(({ id, name, line, label }) => {
    const art = PICTURES[id]();
    // The canvas's own size is in art pixels; the css multiplies it by a whole number of screen pixels.
    art.style.setProperty('--w', String(art.width)); art.style.setProperty('--h', String(art.height));
    const b = glassButton([h('span', { class: `cz-art cz-art--${id}`, 'aria-hidden': 'true' }, art), h('span', { class: 'cz-name' }, name), h('span', { class: 'cz-line', id: `cz-${id}` }, line)],
      () => go(() => act[id]()), { class: 'cz-tile', ariaLabel: label ?? name });
    b.setAttribute('aria-describedby', `cz-${id}`);
    return b;
  });
}

/** `more` goes under the tiles once it holds something. */
export function customizeSheet(scene: Phaser.Scene, layer: HTMLElement, o: { opener: () => HTMLElement; act: CustomizeActions; more: HTMLElement }): HarborSheet {
  const sheet = harborSheet(scene, layer, {
    title: 'Customize', className: 'pier-sheet--customize', opener: o.opener,
    rows: () => [...tiles(o.act, (to) => { sheet.close(); to(); }), ...(o.more.childElementCount ? [o.more] : [])],
  });
  // What it opens covers the Harbor, not this sheet. Capture closes this one before that one opens.
  o.more.addEventListener('click', () => sheet.close(), true);
  return sheet;
}
