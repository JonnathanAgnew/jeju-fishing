// Everything the six regulars say, write and leave behind. Who they are is in regularsData.ts.
// Spoken lines go in a small speech bubble, so each stays within 88 characters.
import type { FavoriteKind, PaintFamily, RegularId } from './regularsData';

export interface RegularWords {
  hello: string[];
  /** After an ordinary plate. */
  thanks: string[];
  /** After their favorite fish. */
  favorite: string[];
  perfect: string[];
  burnt: string;
  /** `none`: no truck yet. `rust`: still weathered. Paint lines take a color name at {paint}. */
  truck: { none: string; rust: string; paint: Record<PaintFamily, string> };
  /** By breed id. */
  cat: Record<string, string>;
  /** Each hints at a favorite without naming it. */
  hints: Record<FavoriteKind, string>;
  /** Sora on the player's surfboard, Captain Moon on the boat (named at {boat}). */
  special: string[];
  note: string;
  /** Written on the back of the Polaroid. */
  story: { title: string; text: string };
  /** Caption under the Polaroid. */
  photo: string;
  keepsake: { name: string; text: string };
}

export const REGULAR_WORDS: Record<RegularId, RegularWords> = {
  moon: {
    hello: [
      'Evening. Permission to come alongside? My stomach has been plotting a course.',
      'Tide is turning and so am I, straight toward supper.',
      'Good evening, skipper. What did the sea send up today?',
      'I followed the smell. Better than any lighthouse.',
    ],
    thanks: [
      'Shipshape. That will hold me until morning.',
      'A sound meal. No complaints in the ship\'s log.',
      'Thank you, skipper. Steady work on a busy deck.',
    ],
    favorite: [
      'Red tilefish. Thirty years of crossings, and I still sit up straight for it.',
      'Now that is a red tilefish. You read my charts.',
    ],
    perfect: [
      'Dead on course. Not one degree off.',
      'I have docked in gales with less precision than this plate.',
    ],
    burnt: 'Ah. A little smoke signal. Message received, and I will eat around it.',
    truck: {
      none: 'When you get a truck, park it where a ferry captain can find it.',
      rust: 'Your truck has some rust. So do I. We both still float, in a manner of speaking.',
      paint: {
        warm: 'That {paint} paint would show up well in a fog. Sensible.',
        sunny: 'That {paint} paint is brighter than a life ring. I approve.',
        cool: 'That {paint} paint has the look of deep water on a calm day.',
        light: 'That {paint} paint is as clean as a new sail. Good luck with the sauce.',
        dark: 'That {paint} paint reminds me of a night crossing. Very dignified.',
      },
    },
    cat: {
      tabby: 'Your tabby has the stripes of a first mate. Acts like a captain.',
      tuxedo: 'The cat is in full dress uniform. I feel underdressed.',
      calico: 'A calico aboard is good luck. Sailors will tell you so.',
      siamese: 'That Siamese gives more orders than I ever did.',
      'maine-coon': 'With a tail like that, your cat could steer a small vessel.',
      'scottish-fold': 'Ears folded down like a hatch before weather. Fine cat.',
      sphynx: 'No coat at all, that one. Somebody knit the poor sailor a jersey.',
      ragdoll: 'Your cat flops like a coiled line on a warm deck.',
      persian: 'That cat looks like a harbor master who has seen my paperwork.',
      'british-shorthair': 'Round as a buoy and twice as calm. A steady hand, that cat.',
    },
    hints: {
      fish: 'There is a red fellow with a blunt forehead I never tired of between ports.',
      fruit: 'Small, orange, peels in one go. I kept a pocketful on the bridge.',
      drink: 'Something tall and fizzy, with a whiff of our island citrus. And a stiff keel.',
    },
    special: [
      'I saw your {boat} come in. Tidy approach. You barely kissed the dock.',
      'That {boat} of yours sits well in the water. Mind her and she will mind you.',
    ],
    note: 'Skipper, a good harbor is one you are glad to come back to. I have seen a great many. This one now smells of supper. Keep your fire steady. Captain Moon',
    story: {
      title: 'The last crossing',
      text: 'On my last day I took the ferry out and back, same as ever. I expected a band. I got a seagull and a flat thermos. For weeks after, I woke at five with nowhere to steer. Then I found a lamp lit by the pier and someone asking how I liked my fish. Turns out I only needed somewhere to dock.',
    },
    photo: 'Safe in port',
    keepsake: {
      name: 'Brass ferry bell',
      text: 'The bell from my old ferry. I rang it for every arrival and polished it on slow days. Hang it by your fire. Someone ought to be welcomed in properly.',
    },
  },
  bora: {
    hello: [
      'Heyyy! I still have sea salt in my ears and I am starving.',
      'Caught my last wave, now I am catching dinner.',
      'Yo, chef! What is rolling in tonight?',
      'Paddled all day. My arms are noodles. Feed me, please.',
    ],
    thanks: [
      'Mmm, that hit the spot. You are a lifesaver.',
      'Super tasty. I can feel my arms coming back.',
      'Thanks, chef! Easy, breezy, delicious.',
    ],
    favorite: [
      'FLYING FISH! I race these little guys past the breakwater!',
      'Flying fish! Okay, you totally get me.',
    ],
    perfect: [
      'Whoa. That was a clean barrel of a plate.',
      'Ten out of ten. I would paddle back out just to paddle in to this.',
    ],
    burnt: 'Ooh, extra crispy! Total wipeout. Happens to the best of us, chef.',
    truck: {
      none: 'You should totally get a truck someday. I would surf to it. Somehow.',
      rust: 'That rust has character! Like my first board. It only leaked a little.',
      paint: {
        warm: 'That {paint} paint is pure end-of-day glow. Love it!',
        sunny: 'That {paint} paint is so happy. I can spot it from the lineup!',
        cool: 'That {paint} paint looks like the water right before a good set.',
        light: 'That {paint} paint is fresh as sea foam. So clean!',
        dark: 'That {paint} paint is sleek. Very night surf, very cool.',
      },
    },
    cat: {
      tabby: 'Your tabby has racing stripes! Fastest nap on the beach.',
      tuxedo: 'Look at your cat all dressed up! I showed up in a wetsuit.',
      calico: 'Three colors? Your cat is basically a custom board.',
      siamese: 'Your cat is yelling and honestly? I agree with all of it.',
      'maine-coon': 'That is not a cat, that is a whole fluffy longboard.',
      'scottish-fold': 'Those little folded ears! I cannot. Too cute.',
      sphynx: 'Your cat is always ready to swim. Respect. Maybe a towel though.',
      ragdoll: 'Your cat goes floppy just like me after a long session.',
      persian: 'So much fluff! That cat would take a week to dry.',
      'british-shorthair': 'Look at those cheeks! Your cat is so round and so chill.',
    },
    hints: {
      fish: 'My favorite one does not just swim. It glides over the water like a show-off.',
      fruit: 'Golden, juicy, big flat pit. I always get it all over my chin.',
      drink: 'Something with a ginger kick, the color of the sky when the surf winds down.',
    },
    special: [],
    note: 'Chef!! Best post-surf food on the whole coast, no contest. I told the waves about you. They did not answer, but they splashed. Save me a seat! Bo-ra',
    story: {
      title: 'The wave I missed',
      text: 'My first summer here I fell off every single wave. One evening I sat on the sand, sore and soggy, ready to sell the board. An old diver handed me half a grilled fish and said the sea was there tomorrow too. I still surf. Now when I wipe out, I come sit by your fire, and tomorrow looks fine again.',
    },
    photo: 'Salt hair, full belly',
    keepsake: {
      name: 'Surf wax tin',
      text: 'My lucky wax tin, dented from a thousand beach bags. There is a tiny bit left inside. It is for grip, so you hang on to the good stuff, like I hang on to this place.',
    },
  },
  baek: {
    hello: [
      'I have eaten in forty harbors. Impress me. Or at least try.',
      'Good evening. I am not here to enjoy myself. Probably.',
      'My pen is ready. So, unfortunately, is my appetite.',
      'I was merely passing. For the third time.',
    ],
    thanks: [
      'Acceptable. By which I mean I cleaned the plate.',
      'Not bad. Do not let it go to your head.',
      'Competent. I may have hummed. Do not quote me.',
    ],
    favorite: [
      'Longtooth grouper. How dare you make me this happy.',
      'Grouper. I had prepared criticisms. I have misplaced them.',
    ],
    perfect: [
      'Annoyingly flawless. I have nothing to underline.',
      'I searched for a fault. I searched twice. Well done, I suppose.',
    ],
    burnt: 'Charcoal. A bold ingredient. I admire the courage, if not the crunch.',
    truck: {
      none: 'No truck? Good. Master standing still before you attempt wheels.',
      rust: 'The rust is dreadful. Somehow the food escaped it entirely.',
      paint: {
        warm: 'That {paint} paint is loud. It does, regrettably, make me hungry.',
        sunny: 'That {paint} paint is cheerful. I will try not to hold it against you.',
        cool: 'That {paint} paint shows restraint. I did not expect restraint.',
        light: 'That {paint} paint hides nothing. Brave. You keep it spotless, too.',
        dark: 'That {paint} paint is rather elegant. There, I said it.',
      },
    },
    cat: {
      tabby: 'Your tabby is judging my posture. A fellow critic.',
      tuxedo: 'At least someone here dresses for dinner.',
      calico: 'A calico. Three colors, and all of them opinionated.',
      siamese: 'The Siamese has sent back its own meal, I assume. Kindred spirit.',
      'maine-coon': 'That cat is excessively magnificent. Portion control, somebody.',
      'scottish-fold': 'Those ears are absurd. I have looked at them for ten minutes.',
      sphynx: 'A cat without garnish. I respect the minimalism.',
      ragdoll: 'The cat has collapsed. I hope it was not the cooking.',
      persian: 'A face of pure disapproval. I have been practicing that for years.',
      'british-shorthair': 'Stout, composed, unimpressed. An excellent dining companion.',
    },
    hints: {
      fish: 'A serious fish. Heavy, long in the tooth, lurks by the rocks. Nothing flashy.',
      fruit: 'Green, small, sharp. It wakes a dish up. Most cooks are too timid with it.',
      drink: 'A tart one, named for the women who dive these waters. Properly sour.',
    },
    special: [],
    note: 'To the cook: I have revised my opinion of this harbor upward. Slightly. This is not praise, merely accuracy. The second helping was for research. Baek',
    story: {
      title: 'Off the record',
      text: 'I once wrote four hundred words about a single overcooked fish. The column was very popular. The cook was not. I have since learned that somebody stands over the heat for every plate, minding it. You mind yours. I notice, though I would prefer you did not know how much I look forward to it.',
    },
    photo: 'Not smiling. Chewing.',
    keepsake: {
      name: 'The critic\'s fountain pen',
      text: 'The pen behind every verdict I have ever given. I find I have no wish to write anything sharp about this place, so it may as well live on your wall.',
    },
  },
  haneul: {
    hello: [
      'Hi. The night is quiet. I like it here.',
      'I was tuning up and got hungry halfway through.',
      'Is there still room for one more?',
      'The waves are playing in three-four time tonight. Listen.',
    ],
    thanks: [
      'That was warm. Thank you.',
      'Mm. I could write a small song about that.',
      'Thank you. My fingers feel awake now.',
    ],
    favorite: [
      'Mackerel. This tastes like coming home late with the lights still on.',
      'Jeju mackerel. You remembered. That is a lovely chord.',
    ],
    perfect: [
      'Oh. Every note in the right place.',
      'That was so gentle and exact. Like a clean harmonic.',
    ],
    burnt: 'Smoky. Like a song in a minor key. It is all right, I like those too.',
    truck: {
      none: 'Maybe a truck someday. A little window of light that moves.',
      rust: 'The rust looks like old wood on a guitar. It has been places.',
      paint: {
        warm: 'That {paint} paint feels like a major chord.',
        sunny: 'That {paint} paint sounds like a morning song, even at night.',
        cool: 'That {paint} paint is slow and soft. Like a lullaby.',
        light: 'That {paint} paint catches the moon. Pretty.',
        dark: 'That {paint} paint melts into the night. The window glows more.',
      },
    },
    cat: {
      tabby: 'Your tabby purrs in a low E. I checked.',
      tuxedo: 'Your cat looks ready for a recital.',
      calico: 'Your calico is like a song with three verses, all different.',
      siamese: 'Your cat sings. Loudly. I will not compete.',
      'maine-coon': 'That tail sweeps like a slow brush on a drum.',
      'scottish-fold': 'Little folded ears. Maybe I play too loud. I will be soft.',
      sphynx: 'Your cat is so warm. I think it wants my sweater.',
      ragdoll: 'Your cat melted into my guitar case. I will wait.',
      persian: 'So fluffy. Like the sound of rain on a soft roof.',
      'british-shorthair': 'Your cat blinks on the beat. A very steady cat.',
    },
    hints: {
      fish: 'There is a silver one with wavy stripes. Simple, and from right here.',
      fruit: 'Soft, fuzzy, pink at the cheek. It tastes like late summer.',
      drink: 'Something bubbly and ruby, from the berry that has five flavors at once.',
    },
    special: [],
    note: 'I play better after eating here. I don\'t know why. Maybe it is the light by the fire, or that nobody rushes me. Thank you for the quiet. Ha-neul',
    story: {
      title: 'The song without an end',
      text: 'I had half a song for two years. I played it on rooftops and buses and it always stopped in the same place. One night I ate slowly while you cleaned up, the pan hissing, the tide coming in, and the rest of it just arrived. It ends quietly. It is about somebody keeping a light on.',
    },
    photo: 'After the last chord',
    keepsake: {
      name: 'Guitar pick on a cord',
      text: 'I wrote my first whole song with this pick, then wore it so I would not lose it. You gave me somewhere to finish the others. It should hang here.',
    },
  },
  sora: {
    hello: [
      'Oh, the light on your counter is all amber right now. Hello!',
      'I have paint on my elbow and a hole in my stomach.',
      'Hi! The sea went lilac and I forgot lunch again.',
      'I came to look at the steam. And to eat, mostly to eat.',
    ],
    thanks: [
      'Lovely. Those browned edges are a color I can never mix.',
      'Thank you, I feel a whole shade brighter.',
      'So good. I almost sketched it before eating it. Almost.',
    ],
    favorite: [
      'Yellowtail! Silver, then gold, then that one yellow line. Gorgeous.',
      'My yellowtail! You have made my whole palette happy.',
    ],
    perfect: [
      'Look at that color. I want to frame it, but I want to eat it more.',
      'Perfect. Not one brushstroke I would change.',
    ],
    burnt: 'Ooh, charcoal! Very good for sketching. Less good with sauce.',
    truck: {
      none: 'If you ever get a truck, please let me stare at the blank side of it.',
      rust: 'That rust is burnt sienna and apricot. I could paint it all day.',
      paint: {
        warm: 'That {paint} paint glows like the last ten minutes of sunset.',
        sunny: 'That {paint} paint makes the whole street look awake.',
        cool: 'That {paint} paint sits so nicely against the sand.',
        light: 'That {paint} paint picks up every color of the evening.',
        dark: 'That {paint} paint makes your window light look like gold.',
      },
    },
    cat: {
      tabby: 'Your tabby is all brushstrokes. Somebody painted it with care.',
      tuxedo: 'Black and white with such confidence. Your cat is an ink drawing.',
      calico: 'A calico! Your cat is a palette that walks around.',
      siamese: 'Those sapphire eyes. I do not own a blue that good.',
      'maine-coon': 'That plume of a tail deserves a very wide brush.',
      'scottish-fold': 'Round face, round eyes. Your cat is drawn all in circles.',
      sphynx: 'So many lovely wrinkles. A dream for life drawing.',
      ragdoll: 'Your cat holds a pose as long as you like. Perfect model.',
      persian: 'Your cat is a cloud with a face. I want to paint it in chalk.',
      'british-shorthair': 'Copper eyes on blue-gray. Your cat was color matched by an expert.',
    },
    hints: {
      fish: 'A sleek swimmer with a sunny stripe from nose to tail. I adore painting it.',
      fruit: 'Red, heart-shaped, freckled all over. Impossible to paint only one.',
      drink: 'Something sparkling and rose red, made from a berry with five tastes.',
    },
    special: [
      'Your surfboard! Nobody else would have put those colors together. I love it.',
      'I saw your board drying in the sun. It looked like a painting that can swim.',
    ],
    note: 'I drew your counter from memory and got the light wrong, so I will have to come back. Several times. For art. Also for the fish. Love the steam! Sora',
    story: {
      title: 'The color I was missing',
      text: 'I came to the island to paint the sea and kept making it too blue. For a month everything looked like a postcard. Then one evening I saw your window from the path, one warm square in all that dusk, and I understood. The blue only looks right beside something glowing. I paint you in every harbor now.',
    },
    photo: 'Dusk, with steam',
    keepsake: {
      name: 'Harbor at dusk, small canvas',
      text: 'It is only as big as your hand. There is the pier, the boats, and one little orange window. That is you. I did not want to sell this one.',
    },
  },
  elder: {
    hello: [
      'Sit? Yes, I will sit. Getting up is tomorrow\'s problem, child.',
      'I smelled cooking. My nose is the youngest part of me.',
      'Good evening, child. Feed your elders and you get to be one.',
      'I have walked all this way. Twenty whole steps.',
    ],
    thanks: [
      'Good, child. I will tell no one, so the line stays short for me.',
      'A fine supper. My teeth send their regards, both of them.',
      'Thank you, child. You cook like someone who was raised to share.',
    ],
    favorite: [
      'Yellow croaker! Child, who told you? Was it me? I forget.',
      'Croaker, crisp as it should be. I am ten years younger. Maybe eleven.',
    ],
    perfect: [
      'Just right. I have waited a long time to be this pleased.',
      'My mother cooked like that. Do not let it swell your head, child.',
    ],
    burnt: 'Nicely charred, child. I once burnt water, so I am in no place to talk.',
    truck: {
      none: 'A truck? In my day we carried the grill. Uphill. Get the truck, child.',
      rust: 'Your truck is rusty and creaky. Be kind to it. Creaky things remember.',
      paint: {
        warm: 'That {paint} paint woke me from a perfectly good nap.',
        sunny: 'That {paint} paint is so bright even my old eyes found you.',
        cool: 'That {paint} paint is restful. I may doze against it.',
        light: 'That {paint} paint is very clean, child. Give it a week.',
        dark: 'That {paint} paint is serious. Like me, when somebody is watching.',
      },
    },
    cat: {
      tabby: 'That tabby steals like one I had as a child. Or was that a goat?',
      tuxedo: 'Your cat is dressed for a wedding. Was I not invited?',
      calico: 'A calico brings luck, child. Also hair in the soup.',
      siamese: 'Your cat talks more than I do. I did not think it could be done.',
      'maine-coon': 'Child, that is a small tiger. Feed it first and me second.',
      'scottish-fold': 'Its ears are folded so it cannot hear you say no.',
      sphynx: 'No fur, many wrinkles. Finally, someone my own age.',
      ragdoll: 'Your cat sleeps like a sack of barley. A true master.',
      persian: 'That cat has the face of my old schoolteacher. I will behave.',
      'british-shorthair': 'A round, quiet cat. It knows where the food is. Wise.',
    },
    hints: {
      fish: 'A golden-bellied fish for holiday tables, child. It croaks. So do I.',
      fruit: 'Wears a crown and a prickly coat. Sweeter inside than it lets on.',
      drink: 'Fizzy island citrus in a tall glass, child, with no spirits in mine.',
    },
    special: [],
    note: 'Child, you feed people and you do not hurry them. That is most of what I know about living, and it took me a very long time. Eat something yourself. Elder Go',
    story: {
      title: 'When the harbor was small',
      text: 'When I was young there were five boats here and one lamp. Whoever got home late was fed by whoever was still up. Nobody kept count. The lamps multiplied, child, and people forgot a little. Then you lit a fire and started asking how hungry we were. I have seen this harbor before. It is good to see it again.',
    },
    photo: 'Still the best seat',
    keepsake: {
      name: 'Carved stone dol hareubang',
      text: 'My father carved this little grandfather to watch our door. It has watched mine a long while. Let it watch your fire now, child. You are family.',
    },
  },
};
