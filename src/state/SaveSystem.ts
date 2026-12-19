// localStorage persistence. The run saves each morning, after night results and after every purchase
// or cosmetic change. The avatar is also kept under its own key so a New Game starts from your last look.
import { SAVE_KEY } from '../config/gameConfig';
import { state, type SaveData } from './GameState';

const AVATAR_KEY = 'jeju-fishing-avatar-v1';

export const SaveSystem = {
  hasSave(): boolean {
    try { return localStorage.getItem(SAVE_KEY) !== null; } catch { return false; }
  },
  save(): void {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state.toSave()));
      localStorage.setItem(AVATAR_KEY, JSON.stringify(state.avatar));
    } catch { /* storage unavailable */ }
  },
  load(): boolean {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      state.fromSave(JSON.parse(raw) as SaveData);
      return true;
    } catch {
      return false;
    }
  },
  /** Restore the last-used avatar (call once at boot, before any save is loaded). */
  loadAvatar(): void {
    try {
      const raw = localStorage.getItem(AVATAR_KEY);
      if (!raw) return;
      // fromSave sanitizes; reuse it on a copy of the current save shape so bad data can't slip in.
      const probe = { ...state.toSave(), avatar: JSON.parse(raw) } as SaveData;
      const keep = state.toSave();
      state.fromSave(probe);
      const avatar = state.avatar;
      state.fromSave(keep);
      state.avatar = avatar;
    } catch { /* ignore */ }
  },
  clear(): void {
    try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
  },
};
