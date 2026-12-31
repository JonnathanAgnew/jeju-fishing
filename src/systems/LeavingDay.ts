// What a player is asked before a day or a night is cut short, and what it really costs them. The game saves as a day dawns
// and again once the night is banked, so anything between the two starts over from the morning.
import { GameState } from '../state/GameState';

export interface Question { title: string; text: string; stay: string; go: string }

const clock = (sec: number): string => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const fish = (n: number): string => (n === 1 ? '1 fish' : `${n} fish`);

/** Before ending the day with time on the clock. Null when there is nothing to lose: no clock, or none left on it. */
export function endDayQuestion(day: { open: boolean; over: boolean; left: number }, caught: number): Question | null {
  if (day.open || day.over) return null;
  const left = clock(Math.max(1, Math.ceil(day.left)));
  return {
    title: 'End the day early?',
    text: caught ? `You head in with ${fish(caught)} and ${left} of daylight left.` : `You head in with an empty cooler and ${left} of daylight left.`,
    stay: 'Keep fishing', go: 'End day',
  };
}

/** Before the title, by the scene it is left from. Null where everything is saved already. */
export function titleQuestion(scene: string, s: Pick<GameState, 'day' | 'caught' | 'served'>): Question | null {
  const morning = `Continue picks up on the morning of Day ${s.day}`, title = 'Return to Title?', go = 'Return to Title';
  if (scene === 'Fishing') return { title, go, stay: 'Keep fishing', text: `${morning}, ${s.caught.length ? `without the ${fish(s.caught.length)} you caught today` : 'and today starts over'}.` };
  if (scene === 'Cooking' || scene === 'FoodTruck' || scene === 'Sushi') {
    return { title, go, stay: 'Keep cooking', text: `${morning}, without today's catch${s.served.length ? ' or what you earned tonight' : ''}.` };
  }
  return null;
}
