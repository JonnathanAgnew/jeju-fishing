// Morning banner for a newly opened pier activity (v0.8). It drops in like an award toast and never blocks.
import Phaser from 'phaser';
import { takeUnlockNews } from '../../systems/PierActivities';
import { audio } from '../../systems/AudioManager';
import { h, mountSceneUi } from './UiOverlay';
import './awards.css';

const HOLD_MS = 4200;

/** Announce today's unlock, once per day. True when there was one. Safe to call every time the Harbor opens. */
export function showUnlockNews(scene: Phaser.Scene): boolean {
  const news = takeUnlockNews();
  if (!news) return false;
  const layer = mountSceneUi(scene, 'boathouse', 'award-ui unlock-ui');
  const el = h('div', { class: 'glass award award--unlock', role: 'status' },
    h('div', { class: 'award-well unlock-day' }, h('span', {}, 'Day'), h('b', {}, String(news.day))),
    h('div', { class: 'award-text' },
      h('div', { class: 'award-label' }, 'New at the pier'),
      h('div', { class: 'award-title' }, news.name),
      h('div', { class: 'award-detail' }, news.news)));
  scene.time.delayedCall(500, () => {
    layer.append(el);
    audio.chime();
    scene.time.delayedCall(HOLD_MS, () => {
      el.classList.add('is-leaving');
      scene.time.delayedCall(240, () => layer.remove());
    });
  });
  return true;
}
