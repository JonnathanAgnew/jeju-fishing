// The controls every paint studio shares: the hand, the tools and the tray. What undo and leaving do is the studio's business.
import type { ActionEvent } from '../actions';
import type { Dir } from '../dom/focus';
import type { StudioHud } from '../dom/studioHud';
import type { PaintHand } from './paintHand';

export interface StudioWays { live(): boolean; undo(): void; leave(): void; /** Switch between the hull and the flag. */ turn?(): void }
const DIRS: Partial<Record<ActionEvent['id'], Dir>> = { swatchUp: 'up', swatchDown: 'down', swatchLeft: 'left', swatchRight: 'right' };

export function studioAction(e: ActionEvent, hand: PaintHand, ui: StudioHud<string>, ways: StudioWays): void {
  if (!e.down) { hand.action(e); return; }
  if (e.id === 'leave') { ways.leave(); return; }
  if (e.id === 'paint' && e.device === 'keys' && ui.pressFocused()) return;
  if (!ways.live()) return;
  // Undo is also Ctrl+Z. Any other key with Ctrl is the browser's.
  if (e.id === 'undo') { e.prevent(); ways.undo(); return; }
  if (e.mod) return;
  if (hand.action(e)) { ui.dropFocus(); return; }
  const dir = DIRS[e.id], { tray } = ui;
  if (dir) { ui.walk(dir); return; }
  switch (e.id) {
    case 'brush': tray.pressBrush(e.index % 4); break;
    case 'eraser': tray.pressEraser(); break;
    case 'sand': tray.pressSanding(); break;
    case 'thinner': tray.stepOpacity(-1); break;
    case 'thicker': tray.stepOpacity(1); break;
    case 'toolPrev': tray.stepTool(-1); break;
    case 'toolNext': tray.stepTool(1); break;
    case 'usePaint': if (!ui.use() && tray.stampInHand) hand.dab(); break;
    case 'clear': tray.pressClear(); break;
    case 'restore': ui.big(); break;
    case 'hullOrFlag': ways.turn?.(); break;
    default:
  }
}
