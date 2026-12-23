// Graphics setting: '3d' (HD-2D dioramas) or '2d' (Lite, the original pixel backdrops).
// The choice is kept in localStorage. With no choice saved, a browser that can only draw WebGL in
// software (SwiftShader, llvmpipe...) starts in Lite, and one without WebGL 2 always uses Lite.
// `?gfx=3d` or `?gfx=2d` in the address forces a mode for that visit without saving it.
// This file must stay free of Three.js imports: Lite players never download the 3D code.

export type GraphicsMode = '3d' | '2d';
/** Why the game is in Lite when the player did not pick it. */
export type LiteReason = 'no-webgl' | 'software' | 'slow' | null;

const KEY = 'jeju-fishing-graphics';
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;

/** What this browser can do: 'gpu', 'software' (WebGL 2 on the CPU) or 'none'. Probed once. */
function probe(): 'gpu' | 'software' | 'none' {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return 'none';
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return SOFTWARE.test(name) ? 'software' : 'gpu';
  } catch { return 'none'; }
}

const isMode = (v: string | null): v is GraphicsMode => v === '3d' || v === '2d';

let support: ReturnType<typeof probe> | null = null;
let saved: GraphicsMode | null = null;
let dropped = false; // the watchdog (or a lost context) switched this visit to Lite
const listeners = new Set<(m: GraphicsMode) => void>();

try { const v = localStorage.getItem(KEY); if (isMode(v)) saved = v; } catch { /* default */ }
const query = new URLSearchParams(location.search).get('gfx');
let forced: GraphicsMode | null = isMode(query) ? query : null;

/** 'gpu', 'software' or 'none'. */
export const webglSupport = (): 'gpu' | 'software' | 'none' => (support ??= probe());
/** True while `?gfx=` pins the mode; the slow-machine watchdog stays out of the way then. */
export const isForced = (): boolean => forced !== null;

export function getGraphicsMode(): GraphicsMode {
  if (webglSupport() === 'none' || dropped) return '2d';
  return forced ?? saved ?? (webglSupport() === 'software' ? '2d' : '3d');
}

export function liteReason(): LiteReason {
  if (getGraphicsMode() === '3d') return null;
  if (webglSupport() === 'none') return 'no-webgl';
  if (dropped) return 'slow';
  return !forced && !saved ? 'software' : null;
}

function change(before: GraphicsMode): void {
  const now = getGraphicsMode();
  if (now !== before) for (const fn of [...listeners]) fn(now);
}

/** The player's choice: saved, and applied right away to whatever scene is open. */
export function setGraphicsMode(mode: GraphicsMode): void {
  const before = getGraphicsMode();
  saved = mode; forced = null; dropped = false;
  try { localStorage.setItem(KEY, mode); } catch { /* ignore */ }
  change(before);
}

/** This machine cannot keep up (or lost its 3D context): use Lite for the rest of the visit. */
export function dropToLite(): void {
  const before = getGraphicsMode();
  dropped = true;
  change(before);
}

/** Called on every mode change. Returns an unsubscribe. */
export function onGraphicsMode(fn: (m: GraphicsMode) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export const graphicsLabel = (): string => (getGraphicsMode() === '3d' ? '3D HD-2D' : '2D Lite');
/** One line for the settings sheet when Lite was not the player's own choice. */
export function graphicsNote(): string {
  switch (liteReason()) {
    case 'no-webgl': return 'This browser has no 3D support, so 2D Lite is used.';
    case 'software': return 'No graphics card found, so 2D Lite is on. You can still try 3D.';
    case 'slow': return '3D was too slow here, so the game switched to 2D Lite.';
    default: return '';
  }
}
