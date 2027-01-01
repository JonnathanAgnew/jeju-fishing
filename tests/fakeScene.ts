// Just enough of a Phaser scene to build 2D art in Node: every call works, and it remembers which textures went on stage.
// And the same question for a 3D set: which named pictures is it wearing?
import type Phaser from 'phaser';
import type * as THREE from 'three';

type Any = Record<string | symbol, unknown>;
/** An object where every unknown method exists, does nothing and returns the object. */
function anything(own: Any): Any {
  const p: Any = new Proxy(own, { get: (o, k) => (k in o ? o[k] : k === 'then' ? undefined : () => p) });
  return p;
}

export interface Placed { key: string; x: number; y: number }
export function fakeScene(): { scene: Phaser.Scene; textures: string[]; placed: Placed[] } {
  const textures: string[] = [], placed: Placed[] = [], known = new Set<string>();
  const image = (x: number, y: number, key: string) => {
    textures.push(key); placed.push({ key, x, y });
    const o = anything({ x, y, width: 1, height: 1, scaleX: 1, scaleY: 1, alpha: 1, visible: true });
    o.setTexture = (k: string) => { textures.push(k); return o; };
    return o;
  };
  const frame = () => ({ cutWidth: 1, cutHeight: 1, source: {}, data: { sourceSize: {} } });
  const texture = () => anything({ get: frame, add: frame, getContext: () => document.createElement('canvas').getContext('2d') });
  const scene = {
    textures: { exists: (k: string) => known.has(k), remove: (k: string) => known.delete(k), get: texture, addCanvas: (k: string) => { known.add(k); return texture(); }, createCanvas: (k: string) => { known.add(k); return texture(); } },
    sys: { renderer: { type: 2 }, isActive: () => true },
    anims: anything({ exists: () => true }),
    cameras: { main: anything({ id: 1 }) },
    children: { list: [] },
    events: anything({}),
    add: anything({ image, sprite: image, graphics: () => anything({ x: 0, y: 0 }), rectangle: () => anything({ x: 0, y: 0 }), container: () => anything({ x: 0, y: 0 }) }),
  };
  return { scene: scene as unknown as Phaser.Scene, textures, placed };
}

/** The names of every texture in a 3D set. */
export function texturesIn(root: THREE.Object3D): string[] {
  const out: string[] = [];
  root.traverse((o) => { for (const m of [(o as THREE.Mesh).material].flat() as (THREE.MeshStandardMaterial | undefined)[]) if (m?.map?.name) out.push(m.map.name); });
  return out;
}
