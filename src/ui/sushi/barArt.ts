// The Full Bar's drinks in pixel art.
import type { BarGarnish } from '../../config/barData';
import type { DrinkMix, DrinkOrder } from '../../systems/Bar';

const blank = (width: number, height: number): HTMLCanvasElement => Object.assign(document.createElement('canvas'), { width, height });

/** The finished drink as a small icon, 16x20 px, for tickets, the shelf and the tip popup. */
export function drinkIcon(_order: DrinkOrder): HTMLCanvasElement { return blank(16, 20); }
/** The glass as it's being made, up close. `t` is seconds, for the pour's stream and the bubbles. */
export function paintGlass(_ctx: CanvasRenderingContext2D, _mix: DrinkMix, _t: number): void {}
export function garnishIcon(_g: BarGarnish): HTMLCanvasElement { return blank(20, 20); }
