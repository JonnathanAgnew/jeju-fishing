// Keeps the pointer away from the frozen game; the keyboard and the gamepad go to Photo Mode's own sheet (ui/actions.ts). A
// button that was down when it froze and came up meanwhile is let go again afterwards, so nothing stays stuck to the pointer.
const POINTER = ['pointerdown', 'pointerup', 'pointermove', 'pointercancel', 'mousedown', 'mouseup', 'mousemove', 'touchstart', 'touchmove', 'touchend', 'touchcancel'] as const;

export class InputGate {
  private press: PointerEvent | null = null;
  private last: PointerEvent | null = null;
  private layer: HTMLElement | null = null;
  private held: PointerEvent | null = null;
  private dropped = false;

  /** Listens for good, ahead of every scene, so make it before the first scene starts. */
  constructor() {
    window.addEventListener('blur', () => { this.press = null; });
    for (const type of POINTER) window.addEventListener(type, (e) => this.pointer(e), { capture: true, passive: true });
  }

  /** From now on only `layer` hears the pointer. */
  shut(layer: HTMLElement): void {
    this.layer = layer;
    this.held = this.press ? this.last ?? this.press : null; this.dropped = false;
    for (const type of POINTER) layer.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
  }
  /** Give the game the pointer back, `canvas` being where it takes it. */
  lift(canvas: HTMLElement): void {
    this.layer = null;
    const p = this.held;
    if (p && this.dropped) {
      const at = { bubbles: true, button: 0, buttons: 0, clientX: p.clientX, clientY: p.clientY };
      canvas.dispatchEvent(new PointerEvent('pointerup', { ...at, pointerId: p.pointerId, pointerType: p.pointerType, isPrimary: p.isPrimary }));
      canvas.dispatchEvent(new MouseEvent('mouseup', at));
    }
    this.held = null;
  }

  private pointer(e: Event): void {
    if (e.type === 'pointerdown' && !this.layer) this.press = e as PointerEvent;
    if (e.type.startsWith('pointer') && !this.layer) this.last = e as PointerEvent;
    if (e.type === 'pointerup' || e.type === 'pointercancel') { this.press = null; if (this.layer) this.dropped = true; }
    if (this.layer && !this.layer.contains(e.target as Node)) e.stopImmediatePropagation();
  }
}
