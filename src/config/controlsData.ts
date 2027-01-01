// Every control in the game: what it does, its keys, what the mouse does, and its button on a gamepad. The game, the prompts on
// screen and the Controls guide all read this table, so none of them can disagree.
//
// A step is one job in one scene. No key or button may do two things in the same step (tests/controls.test.ts).
// Pad names follow the Xbox layout. L and R are the sticks pushed around, LS and RS the sticks pressed in.
import { COPY } from './copy';
import { NO_PHOTOS } from './photoData';

export const PAD_BUTTONS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS', 'Up', 'Down', 'Left', 'Right'] as const;
export type PadButton = (typeof PAD_BUTTONS)[number];
export type PadStick = 'L' | 'R';
export type PadInput = PadButton | PadStick;

export interface Binding<I extends string = string> {
  id: I;
  label: string;
  /** KeyboardEvent codes. With `indexed`, the event says which of them was pressed. */
  keys?: readonly string[];
  /** The key to show when the browser itself handles it, or a shorter name for several. */
  keyText?: string;
  /** The same keys by what they type, for keyboards that have them in another place. */
  chars?: readonly string[];
  /** What the mouse does instead, in words. */
  mouse?: string;
  pad?: readonly PadInput[];
  /** The pad gets here through another action of the same step, such as a number key that picks what the D-pad walks to. */
  alias?: string;
  /** Fires after PAD.holdSec, and turns the button's other job in the step into a tap. */
  hold?: true;
  /** Holding the button down keeps pressing it. */
  repeat?: true;
  indexed?: true;
  /** Neighbors with the same row share one line in the guide, under this label. */
  row?: string;
  /** Left out of the guide until the save has been all the way. */
  later?: true;
}

export interface Step {
  /** The guide's heading, and the scenes it belongs to. 'any' is for sheets that open over every scene. */
  title: string;
  scenes: readonly string[] | 'any';
  /** The D-pad and left stick move the focus ring, and A presses what it's on, unless an action here takes A. */
  focus?: true;
  later?: true;
  actions: readonly Binding[];
}

export const PAD = {
  deadZone: 0.18,
  trigger: { press: 0.5, release: 0.35 },
  /** How far the stick has to go to count as a D-pad press, and to stop counting. */
  flick: { press: 0.55, release: 0.4 },
  holdSec: 0.5,
  repeat: { after: 0.4, every: 0.12 },
  /** Lines of text a full stick scrolls in a second. */
  scroll: 22,
  /** px the mouse has to travel before the prompts swap back. */
  mouseSwap: 6,
  /** World px a second the laser dot moves at a full stick. */
  laserDot: 170,
  /** How far the stick leans before it aims a volleyball hit. */
  aimTilt: 0.25,
  /** Seconds a new card ignores a press that was meant for the game under it. */
  cardGuardSec: 0.35,
};

export type Rumble = 'bite' | 'perfect' | 'growl';
export const RUMBLE: Record<Rumble, { duration: number; weakMagnitude: number; strongMagnitude: number }> = {
  bite: { duration: 70, weakMagnitude: 0.5, strongMagnitude: 0.15 },
  perfect: { duration: 150, weakMagnitude: 0.6, strongMagnitude: 0.85 },
  growl: { duration: 420, weakMagnitude: 0, strongMagnitude: 0.35 },
};

const act = <const I extends string>(id: I, label: string, b: Omit<Binding, 'id' | 'label'>): Binding<I> => ({ id, label, ...b });

const FOCUS = [
  act('focusUp', 'Move', { keyText: 'Tab', mouse: 'Point', pad: ['Up'], repeat: true, row: 'Move' }),
  act('focusDown', 'Move', { mouse: 'Point', pad: ['Down'], repeat: true, row: 'Move' }),
  act('focusLeft', 'Move', { mouse: 'Point', pad: ['Left'], repeat: true, row: 'Move' }),
  act('focusRight', 'Move', { mouse: 'Point', pad: ['Right'], repeat: true, row: 'Move' }),
];
const CHOOSE = act('choose', 'Choose', { keyText: 'Enter', mouse: 'Click', pad: ['A'] });
const MENU = [...FOCUS, CHOOSE];
const BACK = act('back', 'Back', { keys: ['Escape'], pad: ['B'] });
const PAUSE = act('pause', 'Pause', { keys: ['Escape', 'KeyP'], pad: ['Menu'] });
const LEAVE = act('leave', 'Leave', { keys: ['Escape'], pad: ['B'] });
const CLOSE_UP = act('closeUp', 'Close up for the night', { mouse: 'Click Close up', pad: ['Menu'], hold: true });
const TABS = [
  act('tabPrev', 'Switch tabs', { mouse: 'Click a tab', pad: ['LB'], row: 'Switch tabs' }),
  act('tabNext', 'Switch tabs', { mouse: 'Click a tab', pad: ['RB'], row: 'Switch tabs' }),
];
/** The open Harbor has no tabs, so LB and RB jump between its header, its dock and the cat's toys. */
const PARTS = [
  act('tabPrev', 'Jump to another part', { mouse: 'Point', pad: ['LB'], row: 'Jump to another part' }),
  act('tabNext', 'Jump to another part', { mouse: 'Point', pad: ['RB'], row: 'Jump to another part' }),
];
const LEFT_KEYS = ['KeyA', 'ArrowLeft'], RIGHT_KEYS = ['KeyD', 'ArrowRight'], UP_KEYS = ['KeyW', 'ArrowUp'], DOWN_KEYS = ['KeyS', 'ArrowDown'];
const sideways = (row: string) => [
  act('left', `${row} left`, { keys: LEFT_KEYS, pad: ['Left'], row }), act('right', `${row} right`, { keys: RIGHT_KEYS, pad: ['Right'], row }),
];
const around = (row: string) => [
  act('up', `${row} up`, { keys: UP_KEYS, pad: ['Up'], row }), act('down', `${row} down`, { keys: DOWN_KEYS, pad: ['Down'], row }), ...sideways(row),
];
const stick = (label: string, mouse = 'Move the mouse') => act('stick', label, { mouse, pad: ['L'], row: label });
const LASER = [
  act('laser', 'Laser pointer on or off', { keys: ['KeyV'], pad: ['RS'] }),
  act('laserDot', 'Move the laser dot', { mouse: 'Move the mouse', pad: ['R'] }),
];
const TREAT = act('treat', 'Give him a treat', { mouse: 'Click the jar', pad: ['RS'], hold: true });
/** The cat beside a station, in the step where a guest is picked. */
const CAT = [
  act('petCat', 'Pet the cat', { mouse: 'Click him', pad: ['LS'] }),
  act('rubCat', 'Belly rub', { mouse: 'Hold on him', pad: ['LS'], hold: true }),
  TREAT,
  ...LASER,
];
const GUESTS = [
  act('guestPrev', 'Pick a guest', { keys: ['ArrowLeft'], pad: ['Left'], row: 'Pick a guest' }),
  act('guestNext', 'Pick a guest', { keys: ['ArrowRight'], pad: ['Right'], row: 'Pick a guest' }),
];
const WALL = act('wall', 'Read your wall', { keys: ['KeyN'], pad: ['Down'] });
const BARE = act('bare', 'Hide the buttons', { keys: ['KeyH'], pad: ['B'] });
const SEAT_KEYS = ['Digit1', 'Digit2', 'Digit3'];
const NIGHTS = ['Cooking', 'FoodTruck', 'Sushi'];
const PIER_GAMES = ['TrapHaul', 'MetalDetector', 'ReefDive', 'CastingDerby', 'Volleyball'];
const fruits = [
  act('fruitPrev', 'Pick a fruit', { keys: ['ArrowLeft'], pad: ['Left'], row: 'Pick a fruit' }),
  act('fruitNext', 'Pick a fruit', { keys: ['ArrowRight'], pad: ['Right'], row: 'Pick a fruit' }),
];

const TABLE = {
  // ---------- menus ----------
  'title.menu': { title: 'Title screen', scenes: ['Title'], focus: true, actions: [...MENU, BACK, act('continue', 'Continue', { keys: ['Enter', 'NumpadEnter'], pad: ['Menu'] })] },
  'pause.menu': { title: 'Pause menu', scenes: 'any', focus: true, actions: [...MENU, act('back', 'Resume', { keys: ['Escape', 'KeyP'], pad: ['B', 'Menu'] })] },
  'guide.pages': { title: 'Controls', scenes: 'any', focus: true, actions: [...MENU, ...TABS,
    act('scroll', 'Scroll', { mouse: 'Scroll', pad: ['R'], row: 'Scroll' }), act('scrollUp', 'Scroll', { keys: ['ArrowUp', 'PageUp'], keyText: '↑', alias: 'scroll', repeat: true, row: 'Scroll' }), act('scrollDown', 'Scroll', { keys: ['ArrowDown', 'PageDown'], keyText: '↓', alias: 'scroll', repeat: true, row: 'Scroll' }),
    act('back', 'Back', { keys: ['Escape'], pad: ['B', 'Menu'] })] },
  'replays.list': { title: 'Replay Cutscenes', scenes: 'any', focus: true, actions: [...MENU, BACK] },
  'sheet.open': { title: 'An open card', scenes: 'any', focus: true, actions: [...MENU, BACK] },
  'transition.play': { title: 'Morning and evening', scenes: ['Transition'], actions: [act('skip', 'Skip', { keys: ['Space', 'Enter', 'NumpadEnter'], mouse: 'Click', pad: ['A'] })] },
  'cutscene.play': { title: 'Story scenes', scenes: ['Cutscene'], actions: [act('skip', 'Skip', { keys: ['Space', 'Enter', 'NumpadEnter', 'Escape'], mouse: 'Click', pad: ['A'] })] },
  'night.receipt': { title: 'Night Summary', scenes: ['NightSummary'], focus: true, actions: [...MENU, act('scroll', 'Scroll the receipt or reviews', { mouse: 'Scroll', pad: ['R'] })] },

  // ---------- the day ----------
  'fishing.paper': {
    title: 'The Gazette', scenes: ['Fishing'], actions: [
      act('go', 'Go fishing', { keys: ['Space'], mouse: 'Click', pad: ['A'] }),
      act('slowTide', 'Slow tide', { keys: ['KeyT'], pad: ['Y'], later: true }),
      act('postcards', 'Postcards', { mouse: 'Click Postcards', pad: ['X'], later: true }),
    ],
  },
  'fishing.sea': {
    title: 'Fishing', scenes: ['Fishing'], actions: [
      act('drop', 'Hold to drop, let go to reel', { keys: ['Space'], mouse: 'Hold the button', pad: ['RT', 'A'] }),
      stick('Steer'), ...sideways('Steer'),
      act('endDay', 'End the day', { mouse: 'Click End day', pad: ['Y'], hold: true }), PAUSE,
    ],
  },
  'fishing.fight': {
    title: 'The fight', scenes: ['Fishing'], actions: [
      act('tug', 'Pop the Tug Bubble', { keys: ['Space'], mouse: 'Click', pad: ['A'] }), stick('Move the needle'), ...sideways('Move the needle'), PAUSE,
    ],
  },
  'orders.board': {
    title: 'Special Orders', scenes: ['SpecialOrders'], focus: true, actions: [
      ...MENU, act('order', 'Pick an order', { keys: ['Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3'], keyText: '1-3', indexed: true, alias: 'choose' }), LEAVE,
    ],
  },
  'cooler.pack': {
    title: 'Pack the Cooler', scenes: ['CoolerSelect'], actions: [
      stick('Move the hand'),
      ...([['up', 'Up'], ['down', 'Down'], ['left', 'Left'], ['right', 'Right']] as const).map(([id, b]) => act(id, `Hand ${id}`, { mouse: 'Move the mouse', pad: [b], row: 'Move the hand' })),
      act('grab', 'Pick up, place or press', { mouse: 'Drag', pad: ['A'] }),
      act('rotate', 'Rotate', { keys: ['KeyR'], mouse: 'Right-click', pad: ['X'] }),
      act('putBack', 'Put it back', { keys: ['Escape'], pad: ['B'] }),
      act('autoPack', 'Auto-Pack', { mouse: 'Click Auto-Pack', pad: ['Y'] }),
      act('leave', 'Head to work', { mouse: 'Click the button', pad: ['Menu'], hold: true }),
    ],
  },

  // ---------- the nights ----------
  'night.closed': { title: 'A quiet night', scenes: NIGHTS, focus: true, actions: [...MENU] },
  'wall.notes': { title: 'Your wall', scenes: NIGHTS, focus: true, actions: [
    ...MENU, act('left', 'Turn to the next', { keys: ['ArrowLeft'], alias: 'focusLeft', row: 'Turn to the next' }), act('right', 'Turn to the next', { keys: ['ArrowRight', 'KeyN'], alias: 'focusRight', row: 'Turn to the next' }), BACK,
  ] },
  'wall.trophies': { title: 'The Trophy Wall', scenes: ['Sushi'], focus: true, actions: [...MENU, BACK] },
  'grill.cook': {
    title: 'Beach Grill', scenes: ['Cooking'], actions: [
      ...GUESTS, act('slot', 'Pick a grill slot', { keys: SEAT_KEYS, keyText: '1-3', indexed: true, alias: 'guestNext' }),
      act('start', 'Start their fish', { keys: ['KeyE'], mouse: 'Click the guest', pad: ['A'] }),
      act('season', 'Next seasoning', { mouse: 'Drag a seasoning', pad: ['LB'] }), act('topping', 'Next topping', { mouse: 'Click a topping', pad: ['RB'] }),
      act('lid', 'Lid', { keys: ['Space', 'KeyL'], pad: ['Y'] }), act('flip', 'Flip', { keys: ['KeyF'], mouse: 'Click the fish', pad: ['X'] }),
      act('fan', 'Fan the coals', { mouse: 'Click the fan', pad: ['LT'] }), act('serve', 'Serve', { keys: ['Enter'], mouse: 'Double-click', pad: ['RT'] }),
      act('garnish', 'Reef garnish', { keys: ['KeyG'], pad: ['Up'] }), act('juicer', 'Juicer', { keys: ['KeyJ'], pad: ['View'] }), WALL, PAUSE, CLOSE_UP, ...CAT,
    ],
  },
  'grill.fillet': {
    title: 'Cutting board', scenes: ['Cooking'], actions: [stick('Move the knife'), ...around('Move the knife'), act('cut', 'Hold to cut', { keys: ['Space'], mouse: 'Swipe', pad: ['RT'] }), act('pause', 'Pause', { keys: ['Escape', 'KeyP'], pad: ['Menu'] })],
  },
  'grill.juicer': {
    title: 'Juicer', scenes: ['Cooking'], actions: [
      ...fruits, stick('Move the knife'), act('press', 'Cut, then press', { keys: ['Space'], mouse: 'Swipe, then click', pad: ['RT'] }),
      act('back', 'Back to the grill', { keys: ['Escape', 'KeyP', 'KeyJ'], pad: ['B', 'View'] }),
    ],
  },
  'truck.bake': {
    title: 'Batch Bake', scenes: ['FoodTruck'], actions: [
      act('bake', 'Fold, cut, brush and bake', { keys: ['Space'], mouse: 'Click, or hold to brush', pad: ['A'] }), act('quickBake', 'Quick bake', { mouse: 'Click Quick bake', pad: ['X'] }), PAUSE, CLOSE_UP, TREAT, ...LASER,
    ],
  },
  'truck.window': {
    title: 'Food Truck', scenes: ['FoodTruck'], actions: [
      ...GUESTS, act('nextDish', 'Next dish on a platter', { keys: ['KeyQ'], alias: 'guestNext' }),
      act('fill', 'Add filling', { keys: ['KeyF'], pad: ['X'] }), act('sauce', 'Next sauce', { mouse: 'Click a sauce', pad: ['LB'] }), act('garnish', 'Next garnish', { mouse: 'Click a garnish', pad: ['RB'] }),
      act('serve', 'Serve', { keys: ['Enter'], pad: ['RT'] }), act('smoothies', 'Smoothies', { keys: ['KeyS'], pad: ['View'] }), WALL, PAUSE, CLOSE_UP, ...CAT,
    ],
  },
  'truck.smoothie': {
    title: 'Smoothie Station', scenes: ['FoodTruck'], actions: [
      ...fruits, act('fruitUp', 'Pick a fruit', { keys: ['ArrowUp'], pad: ['Up'], row: 'Pick a fruit' }), act('fruitDown', 'Pick a fruit', { keys: ['ArrowDown'], pad: ['Down'], row: 'Pick a fruit' }),
      act('fruit', 'Add or take out', { keys: ['Enter'], mouse: 'Click a fruit', pad: ['A'] }), act('blend', 'Hold to blend', { keys: ['Space'], mouse: 'Hold Blend', pad: ['RT'] }),
      act('back', 'Back to the window', { keys: ['Escape', 'KeyP', 'KeyS'], pad: ['B', 'View'] }),
    ],
  },
  'sushi.counter': {
    title: 'Sushi: the counter', scenes: ['Sushi'], actions: [
      // No arrows here: with the keyboard they always belong to the board and the tray.
      act('guestPrev', 'Pick a guest or a dish', { mouse: 'Click it', pad: ['Left'], row: 'Pick a guest or a dish' }), act('guestNext', 'Pick a guest or a dish', { mouse: 'Click it', pad: ['Right'], row: 'Pick a guest or a dish' }),
      act('seat', 'Pick a seat', { keys: SEAT_KEYS, keyText: '1-3', indexed: true, alias: 'guestNext' }), act('nextDish', 'Next dish on a platter', { keys: ['KeyQ'], alias: 'guestNext' }),
      act('start', 'Start their plate', { keys: ['Space'], mouse: 'Click the guest', pad: ['A'] }), act('serve', 'Serve', { keys: ['Enter'], pad: ['RT'] }),
      act('bar', 'The bar', { keys: ['KeyD'], pad: ['View'] }), act('trophies', 'Look at the Trophy Wall', { mouse: 'Click a frame', pad: ['Up'] }), WALL, PAUSE, CLOSE_UP, ...CAT,
    ],
  },
  'sushi.slice': {
    title: 'Sushi: slicing', scenes: ['Sushi'], actions: [
      stick('Move the knife'), act('left', 'Knife left', { keys: ['ArrowLeft'], pad: ['Left'], row: 'Move the knife' }), act('right', 'Knife right', { keys: ['ArrowRight'], pad: ['Right'], row: 'Move the knife' }),
      act('tilt', 'Turn the knife', { mouse: 'Slant the stroke', pad: ['R'], row: 'Turn the knife' }), act('tiltUp', 'Turn the knife', { keys: ['ArrowUp'], pad: ['Up'], row: 'Turn the knife' }), act('tiltDown', 'Turn the knife', { keys: ['ArrowDown'], pad: ['Down'], row: 'Turn the knife' }),
      act('cut', 'Cut', { keys: ['Space'], mouse: 'Drag along the line', pad: ['RT'] }), act('wipe', 'Wipe the board', { keys: ['KeyF'], pad: ['X'] }),
      act('serve', 'Serve', { keys: ['Enter'], alias: 'done' }), act('done', 'Done', { mouse: 'Click a guest', pad: ['A', 'B'] }), act('seat', 'Pick a seat', { keys: SEAT_KEYS, keyText: '1-3', indexed: true, alias: 'done' }),
      act('nextDish', 'Next dish on a platter', { keys: ['KeyQ'], alias: 'done' }), act('bar', 'The bar', { keys: ['KeyD'], pad: ['View'] }), act('laser', 'Laser pointer on or off', { keys: ['KeyV'], alias: 'done' }),
      act('wall', 'Read your wall', { keys: ['KeyN'], alias: 'done' }), PAUSE,
    ],
  },
  'sushi.build': {
    title: 'Sushi: assembling', scenes: ['Sushi'], actions: [
      act('partPrev', 'Pick a part', { keys: ['ArrowLeft'], pad: ['Left'], row: 'Pick a part' }), act('partNext', 'Pick a part', { keys: ['ArrowRight'], pad: ['Right'], row: 'Pick a part' }),
      act('part', 'Add it', { keys: ['Space'], mouse: 'Click it', pad: ['A'] }), act('finishPrev', 'Finish', { mouse: 'Click a finish', pad: ['LB'], row: 'Finish' }), act('finishNext', 'Finish', { mouse: 'Click a finish', pad: ['RB'], row: 'Finish' }),
      act('wipe', 'Wipe the board', { keys: ['KeyF'], pad: ['X'] }), act('serve', 'Serve', { keys: ['Enter'], pad: ['RT'] }), act('back', 'Back to the guests', { mouse: 'Click a guest', pad: ['B'] }),
      act('seat', 'Pick a seat', { keys: SEAT_KEYS, keyText: '1-3', indexed: true, alias: 'back' }), act('nextDish', 'Next dish on a platter', { keys: ['KeyQ'], alias: 'back' }),
      act('bar', 'The bar', { keys: ['KeyD'], pad: ['View'] }), act('laser', 'Laser pointer on or off', { keys: ['KeyV'], alias: 'back' }), act('wall', 'Read your wall', { keys: ['KeyN'], alias: 'back' }), PAUSE,
    ],
  },
  'sushi.bar': {
    title: 'Full Bar', scenes: ['Sushi'], actions: [
      act('pour', 'Hold to pour', { keys: ['Space', 'Enter'], mouse: 'Hold Pour', pad: ['RT'] }), act('shake', 'Shake', { mouse: 'Click Shake', pad: ['X'] }), act('stir', 'Stir', { mouse: 'Click Stir', pad: ['Y'] }),
      act('garnishPrev', 'Pick the garnish', { mouse: 'Click a garnish', pad: ['LB'], row: 'Pick the garnish' }), act('garnishNext', 'Pick the garnish', { mouse: 'Click a garnish', pad: ['RB'], row: 'Pick the garnish' }),
      act('hand', 'Add it, or hand it over', { mouse: 'Click a garnish, then Done', pad: ['A'] }), act('back', 'Back to the counter', { keys: ['Escape'], pad: ['B', 'View'] }),
    ],
  },

  // ---------- the Harbor ----------
  'harbor.shop': {
    title: 'The Harbor', scenes: ['UpgradeShop'], focus: true, actions: [...MENU, ...PARTS, act('logbook', COPY.journal, { mouse: `Click ${COPY.journal}`, pad: ['View'] }), BARE, PAUSE, ...LASER],
  },
  'harbor.cat': {
    title: 'The cat, at the Harbor', scenes: ['UpgradeShop'], focus: true, actions: [
      ...FOCUS, act('petCat', 'Pet him', { keyText: 'Enter', mouse: 'Click him', pad: ['A'] }), act('rubCat', 'Belly rub', { mouse: 'Hold on him', pad: ['A'], hold: true }),
      act('treat', 'Treat or leftover fish', { mouse: 'Click the jar', pad: ['X'] }), act('yarn', 'Take the yarn out', { mouse: 'Click the yarn', pad: ['Y'] }), ...PARTS,
      act('logbook', COPY.journal, { mouse: `Click ${COPY.journal}`, pad: ['View'] }), BARE, PAUSE, ...LASER,
    ],
  },
  'harbor.yarn': {
    title: 'Fetch, at the Harbor', scenes: ['UpgradeShop'], actions: [
      act('lob', 'Throw the yarn', { keys: ['Space', 'Enter'], mouse: 'Click the pier, or drag and flick', pad: ['A', 'Y'] }), ...sideways('Aim'), act('lobAim', 'Aim', { mouse: 'Move the mouse', pad: ['R'], row: 'Aim' }),
      act('stow', 'Put the yarn away', { keys: ['Escape'], mouse: 'Click the yarn again', pad: ['B'] }), act('pause', 'Pause', { keys: ['KeyP'], pad: ['Menu'] }), LASER[0],
    ],
  },
  'harbor.view': {
    title: 'The open view', scenes: ['UpgradeShop'], actions: [act('bare', 'Bring the buttons back', { keys: ['KeyH', 'Escape'], mouse: 'Click Show', pad: ['B', 'A', 'Menu'] }), ...LASER],
  },
  'logbook.pages': {
    title: COPY.journal, scenes: ['FishJournal'], actions: [
      ...around('Look around'), ...TABS, act('tab', 'Open a tab', { keys: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7'], keyText: '1-7', indexed: true, alias: 'tabNext' }),
      act('swap', 'Your records or your regulars', { mouse: 'Click the link', pad: ['Y'] }), act('replays', 'Replay cutscenes', { mouse: 'Click the link', pad: ['X'] }),
      act('back', 'Close', { keys: ['Escape', 'KeyJ'], pad: ['B', 'View'] }),
    ],
  },
  'logbook.album': {
    title: 'Photo album', scenes: ['FishJournal'], focus: true, actions: [
      ...MENU, ...TABS, act('left', 'Turn the page', { keys: LEFT_KEYS, alias: 'focusLeft', row: 'Turn the page' }), act('right', 'Turn the page', { keys: RIGHT_KEYS, alias: 'focusRight', row: 'Turn the page' }),
      act('tab', 'Open a tab', { keys: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7'], keyText: '1-7', indexed: true, alias: 'tabNext' }),
      act('savePng', 'Save as PNG', { mouse: 'Click Save as PNG', pad: ['X'] }), act('caption', 'Write a caption', { mouse: 'Click the words', pad: ['Y'] }), act('deletePhoto', 'Delete', { mouse: 'Click Delete', pad: ['View'] }),
      act('back', 'Close', { keys: ['Escape', 'KeyJ'], pad: ['B'] }),
    ],
  },
  'logbook.photo': {
    title: 'A photo from the album', scenes: ['FishJournal'], focus: true, actions: [
      ...MENU, act('left', 'Turn to the next photo', { keys: LEFT_KEYS, pad: ['LB'], row: 'Turn to the next photo' }), act('right', 'Turn to the next photo', { keys: RIGHT_KEYS, pad: ['RB'], row: 'Turn to the next photo' }),
      act('savePng', 'Save as PNG', { mouse: 'Click Save as PNG', pad: ['X'] }), act('caption', 'Write a caption', { mouse: 'Click the words', pad: ['Y'] }), act('deletePhoto', 'Delete', { mouse: 'Click Delete', pad: ['View'] }), BACK,
    ],
  },
  'avatar.look': {
    title: 'Your fisher', scenes: ['AvatarCustomize'], actions: [
      act('up', 'Pick a look', { keys: ['ArrowUp'], pad: ['Up'], repeat: true, row: 'Pick a look' }), act('down', 'Pick a look', { keys: ['ArrowDown'], pad: ['Down'], repeat: true, row: 'Pick a look' }),
      act('left', 'Pick a look', { keys: ['ArrowLeft'], pad: ['Left'], repeat: true, row: 'Pick a look' }), act('right', 'Pick a look', { keys: ['ArrowRight'], pad: ['Right'], repeat: true, row: 'Pick a look' }),
      act('tabPrev', 'Switch tabs', { mouse: 'Click a tab', pad: ['LB'], row: 'Switch tabs' }), act('tabNext', 'Switch tabs', { keys: ['Tab'], mouse: 'Click a tab', pad: ['RB'], row: 'Switch tabs' }),
      act('tab', 'Open a tab', { keys: ['Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3'], keyText: '1-3', indexed: true, alias: 'tabNext' }),
      act('bottom', 'Next color for the bottom half', { mouse: 'Click a color', pad: ['Y'], repeat: true }),
      act('random', 'Randomize', { keys: ['KeyR'], pad: ['X'] }), act('done', 'Done', { keys: ['Enter', 'NumpadEnter'], mouse: 'Click the button', pad: ['A'] }), act('back', 'Back', { keys: ['Escape'], pad: ['B'] }),
    ],
  },
  'cat.look': { title: 'Your cat', scenes: ['CatCustomize'], focus: true, actions: [...MENU, ...TABS, act('petCat', 'Pet him', { mouse: 'Click him', pad: ['X'] }), BACK] },
  'boat.look': { title: 'Your boat', scenes: ['BoatCustomize'], focus: true, actions: [...MENU, ...TABS, BACK] },
  'studio.paint': {
    title: 'Paint studios', scenes: ['SurfboardShop', 'TruckStudio', 'BoatCustomize'], actions: [
      stick('Move the brush'), act('up', 'Brush up', { keys: UP_KEYS, alias: 'stick', row: 'Move the brush' }), act('down', 'Brush down', { keys: DOWN_KEYS, alias: 'stick', row: 'Move the brush' }),
      act('left', 'Brush left', { keys: LEFT_KEYS, alias: 'stick', row: 'Move the brush' }), act('right', 'Brush right', { keys: RIGHT_KEYS, alias: 'stick', row: 'Move the brush' }),
      act('paint', 'Paint, harder is thicker', { keys: ['Space'], mouse: 'Drag', pad: ['RT'] }),
      act('toolPrev', 'Pick a tool', { mouse: 'Click a tool', pad: ['LB'], row: 'Pick a tool' }), act('toolNext', 'Pick a tool', { mouse: 'Click a tool', pad: ['RB'], row: 'Pick a tool' }),
      act('brush', 'Pick a brush', { keys: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Numpad1', 'Numpad2', 'Numpad3', 'Numpad4'], keyText: '1-4', indexed: true, alias: 'toolNext' }),
      act('eraser', 'Eraser', { keys: ['KeyE'], alias: 'toolNext' }), act('sand', 'Sanding, on the truck', { keys: ['KeyQ'], alias: 'toolNext' }),
      act('thinner', 'Thinner or thicker paint', { keys: ['BracketLeft'], alias: 'usePaint', row: 'Thinner or thicker paint' }), act('thicker', 'Thinner or thicker paint', { keys: ['BracketRight'], alias: 'usePaint', row: 'Thinner or thicker paint' }),
      act('swatchUp', 'Pick a paint or decal', { mouse: 'Click one', pad: ['Up'], repeat: true, row: 'Pick a paint or decal' }), act('swatchDown', 'Pick a paint or decal', { mouse: 'Click one', pad: ['Down'], repeat: true, row: 'Pick a paint or decal' }),
      act('swatchLeft', 'Pick a paint or decal', { mouse: 'Click one', pad: ['Left'], repeat: true, row: 'Pick a paint or decal' }), act('swatchRight', 'Pick a paint or decal', { mouse: 'Click one', pad: ['Right'], repeat: true, row: 'Pick a paint or decal' }),
      act('usePaint', 'Use it, or stamp a decal', { mouse: 'Click', pad: ['A'] }),
      act('undo', 'Undo', { keys: ['KeyZ'], pad: ['X'] }), act('clear', 'Clear', { mouse: 'Click Clear', pad: ['X'], hold: true }), act('restore', 'Restore all, or Match', { mouse: 'Click the button', pad: ['Y'] }),
      act('hullOrFlag', 'Hull or flag', { mouse: 'Click a tab', pad: ['View'] }), act('leave', 'Save or leave', { keys: ['Escape'], pad: ['Menu', 'B'] }),
    ],
  },

  // ---------- pier side games ----------
  'pier.card': { title: 'Side game cards', scenes: PIER_GAMES, focus: true, actions: [...MENU, act('main', 'The gold button', { keys: ['Space'], alias: 'choose' }), LEAVE] },
  'pots.place': { title: 'Placing crab pots', scenes: ['TrapHaul'], actions: [stick('Steer the boat'), ...around('Steer the boat'), act('dropPot', 'Drop a pot', { keys: ['Space'], mouse: 'Click', pad: ['A', 'RT'] }), act('undo', 'Take back the last pot', { keys: ['KeyZ', 'Backspace'], mouse: 'Click Take back', pad: ['X'] }), LEAVE] },
  'pots.haul': { title: 'Hauling crab pots', scenes: ['TrapHaul'], actions: [act('crank', 'Hold to crank', { keys: ['Space'], mouse: 'Hold the button', pad: ['A', 'RT'] }), LEAVE] },
  'beach.sweep': { title: 'Metal detector', scenes: ['MetalDetector'], actions: [stick('Walk', 'Click the sand'), ...around('Walk'), act('dig', 'Dig', { keys: ['Space'], mouse: 'Click Dig', pad: ['A', 'RT'] }), LEAVE] },
  'reef.dive': { title: 'Reef dive', scenes: ['ReefDive'], actions: [stick('Swim'), ...around('Swim'), act('pry', 'Hold, let go on the gold', { keys: ['Space'], mouse: 'Hold the button', pad: ['A', 'RT'] }), act('swimUp', 'Swim up for air', { mouse: 'Click Swim up', pad: ['Y'] }), LEAVE] },
  'derby.cast': {
    title: 'Casting Derby', scenes: ['CastingDerby'], actions: [
      act('cast', 'Hold for power, press again for the angle', { keys: ['Space'], mouse: 'Hold the button', pad: ['A', 'RT'] }),
      act('ringPrev', 'Pick a ring in Practice', { keys: [...LEFT_KEYS, ...DOWN_KEYS], pad: ['Left', 'Down'], row: 'Pick a ring in Practice' }), act('ringNext', 'Pick a ring in Practice', { keys: [...RIGHT_KEYS, ...UP_KEYS], pad: ['Right', 'Up'], row: 'Pick a ring in Practice' }),
      act('ring', 'Pick a ring', { keys: ['Digit1', 'Digit2', 'Digit3'], keyText: '1-3', indexed: true, alias: 'ringNext' }), act('newWind', 'New wind in Practice', { mouse: 'Click New wind', pad: ['X'] }), LEAVE,
    ],
  },
  'volley.play': { title: 'Beach volleyball', scenes: ['Volleyball'], actions: [stick('Move and aim', 'Point'), ...sideways('Move and aim'), act('hit', 'Hit and serve', { keys: ['Space'], mouse: 'Click', pad: ['A'] }), LEAVE] },

  // ---------- Photo Mode ----------
  'photo.frame': {
    title: 'Photo Mode', scenes: 'any', actions: [
      stick('Move the frame', 'Drag'), act('up', 'Frame up', { keys: ['ArrowUp'], pad: ['Up'], repeat: true, row: 'Move the frame' }), act('down', 'Frame down', { keys: ['ArrowDown'], pad: ['Down'], repeat: true, row: 'Move the frame' }),
      act('left', 'Frame left', { keys: ['ArrowLeft'], pad: ['Left'], repeat: true, row: 'Move the frame' }), act('right', 'Frame right', { keys: ['ArrowRight'], pad: ['Right'], repeat: true, row: 'Move the frame' }),
      act('swing', 'Swing the 3D camera', { mouse: 'Drag the dial', pad: ['R'], row: 'Swing the 3D camera' }), act('swingLeft', 'Swing left', { keys: ['KeyQ'], alias: 'swing', repeat: true, row: 'Swing the 3D camera' }), act('swingRight', 'Swing right', { keys: ['KeyE'], alias: 'swing', repeat: true, row: 'Swing the 3D camera' }),
      act('zoomOut', 'Zoom', { keys: ['Minus', 'NumpadSubtract'], chars: ['-', '_'], mouse: 'Scroll', pad: ['LT'], repeat: true, row: 'Zoom' }), act('zoomIn', 'Zoom', { keys: ['Equal', 'NumpadAdd'], chars: ['+', '='], mouse: 'Scroll', pad: ['RT'], repeat: true, row: 'Zoom' }),
      act('lookPrev', 'Pick a look', { mouse: 'Click a look', pad: ['LB'], row: 'Pick a look' }), act('lookNext', 'Pick a look', { mouse: 'Click a look', pad: ['RB'], row: 'Pick a look' }),
      act('look', 'Pick a look', { keys: ['Digit1', 'Digit2', 'Digit3', 'Digit4'], keyText: '1-4', indexed: true, alias: 'lookNext' }),
      act('take', 'Take it', { keys: ['Space'], mouse: 'Click', pad: ['A'] }), act('back', 'Leave', { keys: ['Escape', 'KeyC'], pad: ['B'] }),
    ],
  },
  'photo.print': {
    title: 'A new photo', scenes: 'any', focus: true, actions: [
      ...MENU, act('savePng', 'Save as PNG', { mouse: 'Click Save as PNG', pad: ['X'] }), act('caption', 'Write a caption', { mouse: 'Click the words', pad: ['Y'] }), act('back', 'Done', { keys: ['Escape', 'KeyC'], pad: ['B'] }),
    ],
  },
  'pad.lost': { title: 'Controller unplugged', scenes: 'any', actions: [act('resume', 'Resume', { mouse: 'Click', pad: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS', 'Up', 'Down', 'Left', 'Right'] })] },

  // ---------- later ----------
  'far.crossing': { title: 'The crossing', scenes: ['Voyage', 'Cove'], later: true, actions: [act('skip', 'Hold to skip', { keys: ['Space', 'Enter', 'NumpadEnter'], mouse: 'Hold the button', pad: ['A'] }), PAUSE] },
  'far.shore': {
    title: 'The shore', scenes: ['Cove'], later: true, actions: [
      stick('Walk', 'Click where to go'), ...sideways('Walk'), act('use', 'Sit, cast, or pet the cat', { keys: ['KeyE', 'Space', 'Enter', 'NumpadEnter'], mouse: 'Click', pad: ['A'] }), act('stand', 'Stand up', { mouse: 'Click away', pad: ['B'] }), PAUSE,
    ],
  },
  'far.choice': { title: 'Stay or go', scenes: ['Cove'], later: true, focus: true, actions: [...MENU, PAUSE] },
} satisfies Record<string, Step>;

export type StepId = keyof typeof TABLE;
export type ActionId = (typeof TABLE)[StepId]['actions'][number]['id'] | 'photo';

/** Photo Mode opens from every step of every scene that allows it. */
const PHOTO = act('photo', 'Photo Mode', { keys: ['KeyC'], pad: ['View'], hold: true });
/** Sheets that open over a scene but aren't a picture of it. */
const NO_PHOTO_STEPS: readonly string[] = ['photo.frame', 'photo.print', 'pad.lost', 'guide.pages'];
const photogenic = (id: string, s: Step): boolean => !NO_PHOTO_STEPS.includes(id) && (s.scenes === 'any' || s.scenes.some((k) => !NO_PHOTOS.includes(k)));

export const STEPS = Object.fromEntries(Object.entries(TABLE).map(([id, s]) => [id, photogenic(id, s) ? { ...s, actions: [...s.actions, PHOTO] } : s])) as unknown as Readonly<Record<StepId, Step>>;
export const STEP_IDS = Object.keys(STEPS) as StepId[];

const KEY_NAMES: Record<string, string> = {
  Space: 'Space', Enter: 'Enter', NumpadEnter: 'Enter', Escape: 'Esc', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', BracketLeft: '[', BracketRight: ']',
  Minus: '-', Equal: '+', NumpadSubtract: '-', NumpadAdd: '+', Tab: 'Tab',
};
export const keyName = (k: string): string => KEY_NAMES[k] ?? k.replace(/^(Key|Digit|Numpad)/, '');

export function bindingOf(step: StepId, id: ActionId): Binding {
  const b = STEPS[step]?.actions.find((a) => a.id === id);
  if (!b) throw new Error(`No control "${id}" in step "${step}". ROOT CAUSE: the prompt asks for something the table doesn't have. FIX: add it to src/config/controlsData.ts.`);
  return b;
}

/** The Controls guide's tabs. Steps that belong to every scene are under Menus. */
export const GUIDE: readonly { name: string; steps: readonly StepId[]; later?: true }[] = [
  { name: 'Menus', steps: ['title.menu', 'pause.menu', 'sheet.open', 'guide.pages', 'replays.list', 'transition.play', 'cutscene.play', 'night.receipt', 'pad.lost'] },
  { name: 'Fishing', steps: ['fishing.sea', 'fishing.fight', 'fishing.paper', 'orders.board', 'cooler.pack'] },
  { name: 'Beach Grill', steps: ['grill.cook', 'grill.fillet', 'grill.juicer', 'wall.notes', 'night.closed'] },
  { name: 'Food Truck', steps: ['truck.window', 'truck.bake', 'truck.smoothie'] },
  { name: 'Sushi', steps: ['sushi.counter', 'sushi.slice', 'sushi.build', 'sushi.bar', 'wall.trophies'] },
  { name: 'Harbor', steps: ['harbor.shop', 'harbor.cat', 'harbor.yarn', 'harbor.view', 'logbook.pages', 'logbook.album', 'logbook.photo', 'boat.look', 'cat.look', 'avatar.look'] },
  { name: 'Studios', steps: ['studio.paint'] },
  { name: 'Pier games', steps: ['pots.place', 'pots.haul', 'beach.sweep', 'reef.dive', 'derby.cast', 'volley.play', 'pier.card'] },
  { name: 'Photos', steps: ['photo.frame', 'photo.print'] },
  { name: 'The shore', steps: ['far.crossing', 'far.shore', 'far.choice'], later: true },
];
