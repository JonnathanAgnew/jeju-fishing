// Fruit Squeezing Stand (v0.8): the ten fruits you can juice beside the Beach Grill, and how a jug is made.
// The tip per glass is JUICE_TIP in cookingData.ts; the stand's price is JUICER in upgradeData.ts.
// GameState imports this file, so it must stay free of game imports.

export type FruitId = 'pineapple' | 'coconut' | 'mango' | 'tangerine' | 'strawberry' | 'watermelon' | 'passionfruit' | 'lime' | 'guava' | 'peach';

export interface FruitDef {
  id: FruitId;
  name: string;
  juice: string; // name of the drink
  group: 'florida' | 'world';
  /** Skin, cut flesh, and the juice that fills the jug. */
  skin: number; flesh: number; tint: number;
}

export const FRUITS: FruitDef[] = [
  { id: 'pineapple', name: 'Pineapple', juice: 'Pineapple juice', group: 'florida', skin: 0xd9942a, flesh: 0xffe06a, tint: 0xffd23c },
  { id: 'coconut', name: 'Coconut', juice: 'Coconut water', group: 'florida', skin: 0x7a4a2c, flesh: 0xfaf6ea, tint: 0xf1eede },
  { id: 'mango', name: 'Mango', juice: 'Mango nectar', group: 'florida', skin: 0xf0782e, flesh: 0xffb42a, tint: 0xffa21e },
  { id: 'tangerine', name: 'Tangerine', juice: 'Tangerine juice', group: 'florida', skin: 0xf5821f, flesh: 0xffa63a, tint: 0xff7f17 },
  { id: 'strawberry', name: 'Strawberry', juice: 'Strawberry juice', group: 'world', skin: 0xe32b3c, flesh: 0xff8a8e, tint: 0xf0364a },
  { id: 'watermelon', name: 'Watermelon', juice: 'Watermelon juice', group: 'world', skin: 0x2f8a3e, flesh: 0xff5a62, tint: 0xff6a6e },
  { id: 'passionfruit', name: 'Passionfruit', juice: 'Passionfruit juice', group: 'world', skin: 0x6a2f6e, flesh: 0xf2b22c, tint: 0xd9930f },
  { id: 'lime', name: 'Lime', juice: 'Limeade', group: 'world', skin: 0x52ab34, flesh: 0xc8ea7a, tint: 0xa6dc3e },
  { id: 'guava', name: 'Guava', juice: 'Guava nectar', group: 'world', skin: 0xa9cc58, flesh: 0xff8fa0, tint: 0xf8839c },
  { id: 'peach', name: 'Peach', juice: 'Peach nectar', group: 'world', skin: 0xf8a07a, flesh: 0xffd49a, tint: 0xffb98a },
];

export const DEFAULT_FRUIT: FruitId = 'tangerine';
export const isFruit = (id: unknown): id is FruitId => FRUITS.some((f) => f.id === id);
export const fruitById = (id: string): FruitDef => FRUITS.find((f) => f.id === id) ?? FRUITS.find((f) => f.id === DEFAULT_FRUIT)!;

/** Making a jug. Nothing here can fail: a jug always gets filled, and the grill waits while the stand is open. */
export const SQUEEZE = {
  fruits: 7, // fruits to cut and press for one jug
  jugsPerNight: 1,
  knifeSpeed: 190, // px of the stall's own 320x180 art per second, stick at full tilt
};
