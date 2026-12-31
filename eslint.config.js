// Lint rules for mistakes this project has already made. Each message says why it breaks and what to write
// instead, so whoever hits it can fix it without digging. Add one whenever a review catches a new kind of bug.
import parser from '@typescript-eslint/parser';

const storage = {
  selector: "Identifier[name=/^(localStorage|sessionStorage)$/], Literal[value=/^(localStorage|sessionStorage)$/]",
  message: 'Direct browser storage. ROOT CAUSE: storage throws when blocked, and progress written here skips migrate() and the clamps in GameState. FIX: put progress in GameState (toSave / fromSave) and call SaveSystem.save(); for a device setting use readPref() / writePref() from src/state/SaveSystem.ts.',
};
const photos = {
  selector: "Identifier[name='indexedDB'], Literal[value='indexedDB']",
  message: 'IndexedDB opened outside the photo album. ROOT CAUSE: a browser can refuse it at any step, and only PhotoStore turns that into a message instead of an error and keeps every photo when the album is full. FIX: go through photoStore from src/state/PhotoStore.ts.',
};
const three = {
  selector: "ImportDeclaration[importKind!='type'][source.value=/^three(\\u002F|$)/]",
  message: "Three.js imported at runtime. ROOT CAUSE: it lands in the main bundle, so 2D Lite players download the 3D engine. FIX: use `import type`, and keep runtime 3D code in a src/render3d/ set loaded through backdropModule(() => import(...)).",
};
const set3d = {
  selector: "ImportDeclaration[importKind!='type'][source.value=/render3d\\u002F(?!(backdrop|graphicsMode)$)/]",
  message: 'A 3D set imported at runtime. ROOT CAUSE: it pulls Three.js into the main bundle for 2D Lite players. FIX: `import type` for its types, and backdropModule(() => import(...)) for the code. Only render3d/backdrop and render3d/graphicsMode are safe to import directly.',
};
const secretSets = {
  selector: "ImportExpression[source.value=/render3d\\u002FExtras3D$/]",
  message: "The ending's 3D sets, loaded by another scene. ROOT CAUSE: they come in one file with the ending's words and pictures, so whoever plays that scene downloads the secret. FIX: load that scene's own set from src/render3d/. Only VoyageScene and CoveScene may load Extras3D.",
};
const CAMERA = 'callee.object.property.name=/^main$|cam(era)?$/i';
const camera = [
  {
    selector: `CallExpression[callee.property.name='setVisible'][arguments.0.value=false][${CAMERA}]`,
    message: 'Camera hidden with setVisible(false). ROOT CAUSE: a hidden camera stops running its fades, so goTo() waits forever and the game locks. FIX: hide the art with showArt(), or give the camera alpha 0 and a clear background.',
  },
  {
    selector: `CallExpression[callee.property.name='setBounds'][${CAMERA}]`,
    message: 'Camera setBounds(). ROOT CAUSE: it assumes a centered origin, but every camera here is zoomed 2x from the top-left (src/main.ts), so scrolling clamps in the wrong place. FIX: clamp scrollX / scrollY by hand, as FishingScene does.',
  },
];
const sceneStart = {
  selector: "CallExpression[callee.property.name='start'][callee.object.property.name='scene']",
  message: 'Direct scene.start(). ROOT CAUSE: it skips the double-navigation guard (two scenes can start and soft-lock), and without data Phaser reuses the previous start data. FIX: goTo(this, key, data) from src/ui/widgets.ts.',
};
const patience = {
  selector: 'Identifier[name=/patience|impatient|(guest|customer|order)(Timer|Countdown|Timeout)/i]',
  message: 'Looks like a customer patience timer. ROOT CAUSE: cooking is about precision, and guests never leave or lose satisfaction with time. FIX: remove the timer and put the challenge in doneness, seasoning or topping.',
};
const INTERACTIVE = "Property[key.name='class'] :matches(Literal[value=/\\bui-interactive\\b/], TemplateElement[value.raw=/\\bui-interactive\\b/])";
const deadClick = {
  selector: `CallExpression[callee.name='h'][arguments.0.value!='button'] > ObjectExpression:has(> Property[key.name='role'][value.value='button']):not(:has(${INTERACTIVE}))`,
  message: 'Clickable HTML that never gets the click. ROOT CAUSE: #ui-root has pointer-events: none so play passes through to the canvas, and only <button>, role="dialog" and .ui-interactive take clicks back, so a role="button" element is clicked through. FIX: add the ui-interactive class, or make it a <button>.',
};
const skipped = {
  selector: "MemberExpression[object.name=/^(it|test|describe)$/][property.name=/^(skip|only|todo|fails|skipIf|runIf)$/]",
  message: 'Test switched off. ROOT CAUSE: a skipped or focused test makes npm run verify pass without checking the rule. FIX: fix the code under test, or delete the test in a PR that says why the behavior is gone.',
};

const deadTint = {
  selector: "CallExpression[callee.property.name='setTint']",
  message: "Tint on art whose color means something. ROOT CAUSE: Phaser's Canvas renderer ignores tints, so without WebGL the bread stays raw and the lit guest turns white. FIX: setTexture(dyed(scene, key, color)) from src/ui/dye.ts.",
};

const flatTint = {
  selector: "CallExpression[callee.property.name='setTintFill']",
  message: "Silhouette made with setTintFill(). ROOT CAUSE: Phaser's Canvas renderer ignores tints, so without WebGL the hidden fish or face shows in full color. FIX: use the key from silhouette(scene, key, color) in src/ui/dye.ts.",
};

const idleBlob = {
  selector: "CallExpression[callee.property.name='toBlob']",
  message: "Canvas encoded with toBlob(). ROOT CAUSE: the browser runs it when it is idle, which takes seconds on a busy computer, so Photo Mode's Done waits and then gives up on the album. FIX: use toPng() from src/ui/photo/picture.ts.",
};

const rawPads = {
  selector: "MemberExpression[property.name='getGamepads']",
  message: 'Gamepads read outside GamepadInput. ROOT CAUSE: only its dead zones, trigger thresholds and tap-or-hold timing keep a resting stick or a fluttering trigger from pressing things. FIX: bind the button in src/config/controlsData.ts and hear it with onAction(), or read a stick with padStick(), from src/ui/actions.ts.',
};
const rawKeys = {
  selector: "MemberExpression[property.name='code'], ObjectPattern > Property[key.name='code'], CallExpression[callee.property.name=/^addKeys?$/]",
  message: 'A key read directly. ROOT CAUSE: whatever it does has no gamepad button, prompt or line in the Controls guide, and it still fires under open sheets. FIX: add an action to src/config/controlsData.ts and hear it with onAction() from src/ui/actions.ts.',
};
const rawKbd = {
  selector: "CallExpression[callee.name=/^(h|el)$/][arguments.0.value='kbd'], CallExpression[callee.property.name='createElement'][arguments.0.value='kbd']",
  message: "A hand-made <kbd>. ROOT CAUSE: it keeps showing a key to a player holding a gamepad, and nobody notices when the binding changes. FIX: prompt('step/action') from src/ui/dom/prompts.ts.",
};

const only = (files, ...rules) => ({ files, rules: { 'no-restricted-syntax': ['error', ...rules.flat(2)] } });
const everywhere = [camera, patience, flatTint, idleBlob];
const controls = [rawPads, rawKeys, rawKbd];

export default [
  { files: ['**/*.ts'], languageOptions: { parser }, linterOptions: { noInlineConfig: true } },
  // Later entries replace earlier ones for the same file, so each lists everything that applies to it.
  only(['src/**/*.ts'], photos, storage, three, set3d, secretSets, sceneStart, deadClick, everywhere, controls),
  only(['src/scenes/{Voyage,Cove}Scene.ts'], photos, storage, three, set3d, sceneStart, deadClick, everywhere, controls),
  only(['src/render3d/**/*.ts'], photos, storage, everywhere, controls),
  // The showcase is a page of its own, with none of the game's controls.
  only(['src/demo/**/*.ts'], photos, storage, everywhere, rawPads, rawKbd),
  only(['src/render3d/{backdrop,graphicsMode}.ts'], photos, storage, three, everywhere, controls),
  only(['src/state/PhotoStore.ts'], storage, three, set3d, sceneStart, everywhere, controls),
  only(['src/state/SaveSystem.ts'], photos, three, set3d, sceneStart, everywhere, controls),
  only(['src/ui/widgets.ts', 'src/scenes/BootScene.ts'], photos, storage, three, set3d, everywhere, controls),
  only(['src/ui/truck/**/*.ts', 'src/scenes/FoodTruckScene.ts', 'src/ui/sushi/**/*.ts', 'src/scenes/SushiScene.ts', 'src/ui/cooking/guestSpotlight.ts'], photos, storage, three, set3d, sceneStart, deadClick, deadTint, everywhere, controls),
  only(['src/systems/GamepadInput.ts'], photos, storage, three, set3d, sceneStart, everywhere, rawKeys, rawKbd),
  only(['src/ui/actions.ts'], photos, storage, three, set3d, sceneStart, everywhere, rawPads, rawKbd),
  only(['src/ui/dom/prompts.ts'], photos, storage, three, set3d, sceneStart, deadClick, everywhere, rawPads, rawKeys),
  only(['tests/**/*.ts'], skipped),
];
