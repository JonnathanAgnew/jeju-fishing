// Keeps the keyboard and the pointer away from the frozen game. Keys and buttons that were down when it froze and came up
// meanwhile are let go again afterwards, so no hook keeps sinking and nothing stays stuck to the pointer.
const POINTER = ['pointerdown', 'pointerup', 'pointermove', 'pointercancel', 'mousedown', 'mouseup', 'mousemove', 'touchstart', 'touchmove', 'touchend', 'touchcancel'] as const;

export class InputGate {
  private keys = new Set<string>();
  private press: PointerEvent | null = null;
  private last: PointerEvent | null = null;
  private layer: HTMLElement | null = null;
  private heldKeys = new Set<string>();
  private keyUps: KeyboardEvent[] = [];
  private heldPress: PointerEvent | null = null;
  private dropped = false;

  /** Listens for good, ahead of every scene, so make it before the first scene starts. `key` gets each press; true uses it up. */
  constructor(private readonly key: (e: KeyboardEvent, shut: boolean) => boolean) {
    window.addEventListener('keydown', (e) => this.down(e), true);
    window.addEventListener('keyup', (e) => this.up(e), true);
    window.addEventListener('blur', () => { this.keys.clear(); this.press = null; });
    for (const type of POINTER) window.addEventListener(type, (e) => this.pointer(e), { capture: true, passive: true });
  }

  /** From now on only `layer` hears anything. */
  shut(layer: HTMLElement): void {
    this.layer = layer;
    this.heldKeys = new Set(this.keys); this.keyUps = [];
    this.heldPress = this.press ? this.last ?? this.press : null; this.dropped = false;
    for (const type of POINTER) layer.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
  }
  /** Give the game its input back, `canvas` being where it takes the pointer. */
  lift(canvas: HTMLElement): void {
    this.layer = null;
    // Phaser lets its own keys go when a scene pauses, so only the DOM listeners need to hear this.
    for (const { code, key } of this.keyUps) window.dispatchEvent(new KeyboardEvent('keyup', { code, key, bubbles: true }));
    const p = this.heldPress;
    if (p && this.dropped) {
      const at = { bubbles: true, button: 0, buttons: 0, clientX: p.clientX, clientY: p.clientY };
      canvas.dispatchEvent(new PointerEvent('pointerup', { ...at, pointerId: p.pointerId, pointerType: p.pointerType, isPrimary: p.isPrimary }));
      canvas.dispatchEvent(new MouseEvent('mouseup', at));
    }
    this.heldKeys.clear(); this.keyUps = []; this.heldPress = null;
  }

  private down(e: KeyboardEvent): void {
    const shut = this.layer !== null;
    if (this.key(e, shut) || shut) e.stopImmediatePropagation();
    // The key that opened or closed the gate was never the game's.
    else this.keys.add(e.code);
  }
  private up(e: KeyboardEvent): void {
    this.keys.delete(e.code);
    if (!this.layer) return;
    e.stopImmediatePropagation();
    if (this.heldKeys.delete(e.code)) this.keyUps.push(e);
  }
  private pointer(e: Event): void {
    if (e.type === 'pointerdown' && !this.layer) this.press = e as PointerEvent;
    if (e.type.startsWith('pointer') && !this.layer) this.last = e as PointerEvent;
    if (e.type === 'pointerup' || e.type === 'pointercancel') { this.press = null; if (this.layer) this.dropped = true; }
    if (this.layer && !this.layer.contains(e.target as Node)) e.stopImmediatePropagation();
  }
}
