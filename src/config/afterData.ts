// What life after the voyage says and costs. Like endingData.ts, only src/ui/ending/ may import this at runtime.
import { COPY } from './copy';
import type { Keepsakes } from '../systems/GoldenRetirement';

export const KEEPSAKES: { id: keyof Keepsakes; name: string; cost: number; blurb: string }[] = [
  { id: 'trim', name: 'Gold trim', cost: 5000, blurb: 'A gilded rail for every boat, over any paint.' },
  { id: 'hat', name: 'Straw hat', cost: 2000, blurb: 'For the cat. He says it was his idea.' },
  { id: 'lanterns', name: 'Pier lanterns', cost: 3000, blurb: 'Paper lanterns all along the pier.' },
];
export const KEEP_UI = { open: 'Keepsakes', title: 'Little things for the golden years', done: COPY.toHarbor, owned: 'Yours', short: 'need {short} more' };

export const SLOW_UI = {
  label: 'Slow tide', on: 'No clock today. Come in when you like.', off: 'Fish without a clock.',
};
export const CARD_UI = {
  from: 'A postcard from {name}', album: 'Album', title: 'Postcards', back: 'Back to the paper', granted: 'Wish granted',
  empty: 'No cards yet. Grant a wish and its card stays here.', day: 'Day {day}', kept: '{name}\'s card is in your album.', more: 'Next', less: 'Previous',
};

/** `wish` is the short line on the pill, `note` what they wrote. By card id (quietData.ts). */
export const CARD_WORDS: Record<string, { wish: string; note: string }> = {
  'moon-tilefish': { wish: 'Land a Red Tilefish', note: 'Skipper, land a red tilefish today. I only want to know that they are still down there.' },
  'moon-haul': { wish: 'Land six fish', note: 'Six fish in one outing. That was my rule on days off, and I was never bored.' },
  'moon-mackerel': { wish: 'Land a Spanish Mackerel over 1.8 kg', note: 'My old mate swore no Spanish mackerel here went past 1.8 kg. Prove him wrong for me.' },
  'moon-truck': { wish: 'Serve at the Food Truck tonight', note: 'Take the truck out tonight. I like to see its lights from my window.' },
  'moon-supper': { wish: 'Serve three plates tonight', note: 'Three plates tonight, no more. A short watch is still a watch.' },
  'moon-reef': { wish: 'Cook something from the reef tonight', note: 'Cook something from the reef tonight. The deep ones taste of patience.' },
  'bora-flying': { wish: 'Land a Flying Fish', note: 'A flying fish passed me on a wave. Rude! Please land one on my behalf.' },
  'bora-yellowtail': { wish: 'Land a Yellowtail over 4.2 kg', note: 'Find me a yellowtail over 4.2 kg. I have a bet on, and the loser waxes the boards.' },
  'bora-grill': { wish: 'Serve at the Beach Grill tonight', note: 'Beach Grill tonight? I will be the one with sand in my hair, waving.' },
  'bora-favorite': { wish: 'Land a Taste of the Day fish', note: 'Bring in one of the fish everybody is asking for. You get to look very cool about it.' },
  'bora-cat': { wish: 'Give the cat a scratch', note: 'Scratch the cat behind the ears from me. My hands are always salty, and he notices.' },
  'bora-shallows': { wish: 'Cook something from the shallows tonight', note: 'Cook something from the shallows tonight. That is my side of the sea.' },
  'baek-grouper': { wish: 'Land a Longtooth Grouper', note: 'Land a longtooth grouper. I will not be reviewing it. I simply sleep better.' },
  'baek-perfect': { wish: 'Serve one perfect plate tonight', note: 'One perfect plate tonight. For anyone. I have stopped keeping score, mostly.' },
  'baek-pier': { wish: 'Serve at Pier Sunset tonight', note: 'Open the Pier Sunset tonight. I have written nothing down for a week and I miss the view.' },
  'baek-bream': { wish: 'Land a Red Sea Bream over 5.5 kg', note: 'A red sea bream over 5.5 kg, please. Small ones have so little to say.' },
  'baek-midwater': { wish: 'Cook something from mid-water tonight', note: 'Cook something from mid-water tonight. Everyone praises the deep. I praise the middle.' },
  'baek-favorite': { wish: 'Land a Taste of the Day fish', note: 'Land what the island is craving today. It is wrong about many things, but not lunch.' },
  'haneul-mackerel': { wish: 'Land a Jeju Mackerel', note: 'I have a tune called Jeju Mackerel, and no last verse. Land one and tell me how it ends.' },
  'haneul-sardine': { wish: 'Land a Sardine over 0.3 kg', note: 'Land a sardine over 0.3 kg. A big small fish. There is a song in that.' },
  'haneul-grill': { wish: 'Serve at the Beach Grill tonight', note: 'Light the Beach Grill tonight. The waves keep better time than I do.' },
  'haneul-crowd': { wish: 'Serve four plates tonight', note: 'Four plates tonight. Four is a band.' },
  'haneul-cat': { wish: 'Give the cat a scratch', note: 'Pet the cat tonight and listen for the note. I think it is a low D.' },
  'haneul-hairtail': { wish: 'Land a Giant Hairtail', note: 'Have you seen a giant hairtail turn in the light? Bring one up, and look for a second longer.' },
  'sora-yellowtail': { wish: 'Land a Yellowtail', note: 'I ran out of yellow. Land a yellowtail and tell me exactly which yellow it is.' },
  'sora-tilefish': { wish: 'Land a Red Tilefish over 1.6 kg', note: 'I am painting a red tilefish life size. Land one over 1.6 kg, so I can use the big paper.' },
  'sora-pier': { wish: 'Serve at Pier Sunset tonight', note: 'Serve at the Pier Sunset tonight. I will be on the breakwater, painting your windows.' },
  'sora-truck': { wish: 'Serve at the Food Truck tonight', note: 'Take the truck out tonight, please. It is the best color on the whole shore.' },
  'sora-surface': { wish: 'Cook something from the surface tonight', note: 'Cook something from the surface tonight. Those fish still have the sky on them.' },
  'sora-rockfish': { wish: 'Land a Black Rockfish', note: 'Everybody says a black rockfish is black. Land one and look again.' },
  'elder-croaker': { wish: 'Land a Yellow Croaker', note: 'A yellow croaker, dear. My mother dried them on a string outside this very window.' },
  'elder-anchovy': { wish: 'Land an Anchovy', note: 'One anchovy. Small things hold up the soup, and most of the world.' },
  'elder-haul': { wish: 'Land five fish', note: 'Five fish is a good day. I have counted a great many days.' },
  'elder-perfect': { wish: 'Serve one perfect plate tonight', note: 'Make one plate just right tonight, slowly. Nobody is waiting that cannot wait.' },
  'elder-shallows': { wish: 'Cook something from the shallows tonight', note: 'Cook something from the shallows tonight. We dived for those before breakfast.' },
  'elder-cat': { wish: 'Give the cat a scratch', note: 'Pet that cat for me. His grandmother stole my lunch once, and I never minded.' },
};
