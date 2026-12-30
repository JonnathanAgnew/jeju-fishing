// One moment of a story scene as a small picture, for the replay list. It is staged like the scene itself, so the
// ribbon's picture wears the truck's paint of today.
import type { CutsceneId } from '../../config/storyData';
import { STAGE, stageAt } from '../../systems/Cutscene';
import { paintProp, PROP_ART, skinFor, type Skin } from './propArt';
import { paintShot } from './sceneryArt';

/** Canvas pixels per stage unit. */
const D = 2;
/** The second each scene is remembered by. */
const MOMENT: Record<CutsceneId, number> = { intro: 2.2, truck: 12.6, ribbon: 5.8 };

export function storyStill(id: CutsceneId, look: Skin): HTMLCanvasElement {
  const skin = skinFor(id, look);
  const c = document.createElement('canvas'), s = stageAt(id, MOMENT[id]), ctx = c.getContext('2d')!;
  c.width = STAGE.w * D; c.height = STAGE.h * D;
  c.dataset.scene = id;
  ctx.imageSmoothingEnabled = false;
  const shot = paintShot(s.shot);
  ctx.drawImage(shot, -s.pan * D, 0);
  for (const p of [...s.props].sort((a, b) => Number(a.close) - Number(b.close) || a.y - b.y)) {
    const art = PROP_ART[p.id], w = art.w * p.scale * D, h = art.h * p.scale * D;
    ctx.save();
    ctx.globalAlpha = p.alpha;
    ctx.translate((p.x - s.pan) * D, (p.y - p.up) * D - h / 2); ctx.rotate(p.turn); if (p.flip) ctx.scale(-1, 1);
    ctx.drawImage(paintProp(p.id, p.frame, skin), -w / 2, -h / 2, w, h);
    ctx.restore();
  }
  return c;
}
