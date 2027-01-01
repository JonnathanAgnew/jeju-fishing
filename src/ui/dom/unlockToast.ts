// Morning banner for a newly opened pier activity, in the toast lane.
import type Phaser from 'phaser';
import { TOAST } from '../../config/toastData';
import { takeUnlockNews } from '../../systems/PierActivities';
import { audio } from '../../systems/AudioManager';
import { h } from './UiOverlay';
import { queueToast } from './toastLane';
import './awards.css';

/** Announce today's unlock, once per day. True when there was one. Safe to call every time the Harbor opens. */
export function showUnlockNews(scene: Phaser.Scene): boolean {
  const news = takeUnlockNews();
  if (!news) return false;
  queueToast(scene, {
    el: h('div', { class: 'toast award award--unlock', role: 'status' },
      h('div', { class: 'award-well unlock-day' }, h('span', {}, 'Day'), h('b', {}, String(news.day))),
      h('div', { class: 'award-text' },
        h('div', { class: 'award-label' }, 'New at the pier'),
        h('div', { class: 'award-title' }, news.name),
        h('div', { class: 'award-detail' }, news.news))),
    holdMs: TOAST.unlockMs, shown: () => audio.chime(),
  });
  return true;
}
