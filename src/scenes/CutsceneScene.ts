// Plays any of the three story scenes. One delta clock (systems/Cutscene.ts) says what is on stage, and the 2D stage and
// the 3D set both draw it. It ends by itself or on a skip, and leads to the scene's own next step. A replay runs on top
// of a paused scene instead, saves nothing, and hands back exactly where it was.
import Phaser from 'phaser';
import { GAME_WIDTH, RENDER_ZOOM } from '../config/gameConfig';
import type { CutsceneId } from '../config/storyData';
import { attachBackdrop, backdropModule, showArt, type BackdropHandle } from '../render3d/backdrop';
import type { StorySet, StoryState } from '../render3d/screens/story';
import { catLookOf } from '../systems/CatCare';
import { state } from '../state/GameState';
import { AFTER, CutscenePlayer, NEW_FISHER, STAGE } from '../systems/Cutscene';
import { loadPenFont, onPenFont } from '../ui/dom/penFont';
import { glassButton, mountSceneUi } from '../ui/dom/UiOverlay';
import { beatSound, playSceneSound } from '../ui/story/sceneSound';
import { StoryStage } from '../ui/story/storyStage';
import { onAction, setSteps } from '../ui/actions';
import { prompt } from '../ui/dom/prompts';
import { goTo } from '../ui/widgets';
import '../ui/dom/cutscene.css';

const STORY_3D = backdropModule<StoryState>(() => import('../render3d/screens/story').then((m) => m.StorySet));

/** `over` is the paused scene a replay runs on top of. */
export interface CutsceneData { id: CutsceneId; over?: string }

export class CutsceneScene extends Phaser.Scene {
  player!: CutscenePlayer;
  private over: string | null = null;
  private stage!: StoryStage;
  private set3d!: BackdropHandle<StoryState, StorySet>;
  private veil!: Phaser.GameObjects.Rectangle;
  private beat = '';
  private leaving = false;

  constructor() { super('Cutscene'); }

  init(data: CutsceneData): void {
    this.player = new CutscenePlayer(data.id);
    this.over = data.over ?? null;
    this.beat = ''; this.leaving = false;
  }

  create(): void {
    const cam = this.cameras.main, id = this.player.id;
    cam.setOrigin(0, 0).setZoom((GAME_WIDTH / STAGE.w) * RENDER_ZOOM).setBackgroundColor(0x05060f);
    if (this.over) this.hideBeneath();
    const quiet = playSceneSound();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { if (this.over) quiet(); });

    const skin = { avatar: state.avatar, cat: catLookOf(state), truck: state.truckLook };
    this.stage = new StoryStage(this, id, skin);
    this.veil = this.add.rectangle(0, 0, STAGE.w, STAGE.h, 0x05060f).setOrigin(0);
    this.set3d = attachBackdrop<StoryState, StorySet>(this, {
      module: STORY_3D, state: () => ({ id, ...skin }),
      on3d: (on) => { showArt(this, [this.stage.root], !on); cam.setBackgroundColor(on ? 'rgba(0,0,0,0)' : 0x05060f); },
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.stage.destroy());

    // The letter is written on a canvas, which can't swap a late font in by itself.
    if (id === 'intro') {
      loadPenFont();
      onPenFont((ready) => { if (ready && this.sys.isActive()) { this.stage.repaint(); this.set3d.current?.repaint(); } });
    }

    const layer = mountSceneUi(this, 'nautical', 'story-ui');
    layer.append(glassButton(['Skip', prompt('cutscene.play/skip', { key: '' })], () => this.press(), { class: 'story-skip' }));
    setSteps(this, () => (this.leaving ? null : 'cutscene.play'));
    onAction(this, (e) => { if (e.down) { e.prevent(); this.press(); } });
    this.show();
  }

  /** The paused scenes underneath keep drawing, and in 3D this one has a see-through canvas. */
  private hideBeneath(): void {
    const mgr = this.scene, under = this.game.scene.getScenes(false).filter((s) => s !== this && s.sys.isVisible() && s.sys.settings.status >= Phaser.Scenes.RUNNING && s.sys.settings.status <= Phaser.Scenes.SLEEPING);
    for (const s of under) mgr.setVisible(false, s);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { for (const s of under) mgr.setVisible(true, s); });
  }

  private press(): void { if (this.player.press()) this.leave(); }

  update(_t: number, ms: number): void {
    if (this.leaving) return;
    this.player.step(Math.min(ms, 100) / 1000);
    this.show();
    if (this.player.done) this.leave();
  }

  private show(): void {
    const s = this.player.stage, set = this.set3d.current;
    if (s.beat !== this.beat) { this.beat = s.beat; beatSound(s.beat); }
    this.veil.setAlpha(s.veil);
    if (set) set.clock = this.player.clock; else this.stage.show(s);
  }

  private leave(): void {
    if (this.leaving) return;
    this.leaving = true;
    const id = this.player.id, over = this.over;
    if (!over) { goTo(this, AFTER[id], id === 'intro' ? NEW_FISHER : undefined); return; }
    const cam = this.cameras.main;
    cam.fadeOut(220, 23, 20, 28);
    cam.once('camerafadeoutcomplete', () => { this.scene.resume(over); this.scene.stop(); });
  }
}
