// localStorage persistence. Saves at the start of each morning.
import { SAVE_KEY } from '../config/gameConfig';
import { state, type SaveData } from './GameState';

export const SaveSystem = {
  hasSave(): boolean {
    try { return localStorage.getItem(SAVE_KEY) !== null; } catch { return false; }
  },
  save(): void {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state.toSave())); } catch { /* storage unavailable */ }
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
  clear(): void {
    try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
  },
};
