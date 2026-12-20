import type { GlazeId } from '../glaze/glazes';
import { pick } from '../lib/random';
import type { Curse, KilnEvent } from './events';

/**
 * Everything the crow says, as data. Snarky, occasionally sweet.
 * Verdicts are picked by what happened in the kiln, most remarkable first.
 */

/** While the kiln heats up, in order: loading, climbing, at full heat. */
export const KILN_CHATTER = {
  loading: [
    'In it goes. No take-backs.',
    'Mind the door. It bites.',
    'Shelf three. My favourite shelf.',
    'Into the fire with you, little pot.',
  ],
  climbing: [
    'Hotter. Hotter. Oh, that’s hot.',
    'Don’t open it. I can see you thinking about it.',
    'Smells like a volcano’s armpit in here.',
    'The glazes are melting. That’s the point. Relax.',
    'I’ve seen a thousand firings. This one’s… a firing.',
  ],
  peak: [
    'Cone ten. The sky goes white in there.',
    'Something is happening. Something always is.',
    'Listen. That ticking is the glass deciding things.',
    'Nearly. The kiln is a slow little god.',
  ],
};

export const VERDICTS = {
  curse: {
    glow: [
      'Ah. I may have got in. It glows now. That’s… fine. Probably.',
      'It’s warm. The kiln is cold. Don’t think about it.',
      'Put it by your bed. Or don’t. I wouldn’t.',
    ],
    whispering: [
      'Hold it to your ear. No, actually, don’t.',
      'It said your name. Twice. I said nothing, for once.',
      'I left a little of myself in there. Sorry. Not sorry.',
    ],
    cold: [
      'Cold as a winter grave. I sat on it. Regret.',
      'Frost from nowhere. I was in there. Make of that what you will.',
      'Keeps your tea cold forever. That’s a curse, not a feature.',
    ],
  } satisfies Record<Curse, readonly string[]>,

  oxblood: [
    'Oxblood. You lucky, lucky creature. I’m not jealous. I’m a crow.',
    'Deep as a heartbeat. Don’t you dare sell it.',
    'That red is rarer than my compliments. Treasure both.',
  ],

  combo: {
    midnightOil: ['Midnight Oil. Blue-black, like my better feathers.', 'Streaks like rain on a dark window. Nice.'],
    bonfire: ['Bonfire! Now THAT’S a pot. Mind your fingers.', 'Flames that stayed. Even I’m impressed, and I don’t do impressed.'],
    peachBloom: ['Peach Bloom. Soft. Annoyingly soft. I love it.', 'That blush. Potters chase that for decades.'],
    bruisedPlum: ['Bruised Plum. Like a sunset that lost a fight.'],
    rustAndHoney: ['Rust and honey. Smells like autumn and bad decisions.'],
    moonstoneOver: ['The shimmer on top? Moonlight. Don’t ask me how.'],
  } satisfies Record<string, readonly string[]>,

  events: {
    crackle: [
      'Crackled all over. Fancy people pay extra for that.',
      'Hairline cracks in the glass. It’s character. Probably.',
    ],
    drips: [
      'It ran. Glaze does that. Like you, at the first sign of a spider.',
      'Drips! A little melting moment. Very dramatic. Very you.',
    ],
    speckle: ['Freckles. Iron coming up for air.', 'Speckled like an egg. I approve, professionally.'],
    pinholes: [
      'Tiny holes. The glaze sneezed. It’s still charming.',
      'Pinholes. Flaws are just stories you haven’t told yet.',
    ],
  } satisfies Record<KilnEvent, readonly string[]>,

  glaze: {
    ashBlue: ['Cobalt. Reliable. Like me, but blue.', 'Blue as a deep well. Don’t fall in.'],
    chalkPink: ['Copper red. Look at it blush.', 'Red as a bad idea. I like it.'],
    mud: ['Tenmoku. Glossy and brooding, rust at the edges. Relatable.', 'Black-brown, like strong tea and stronger opinions.'],
    paleSage: ['Celadon. You can see the throwing rings through it. Honest pot.', 'Jade green and clear as pond water. Pretty. Don’t tell anyone I said that.'],
    oatmeal: ['Shino. Orange where it’s thin. Like toast.', 'Warm as a hearth. Put soup in it.'],
    duskLilac: ['Moonstone. Turn it. Go on. See?', 'It shimmers. I want to steal it. I won’t. Probably.'],
    soot: ['Ember. It’s glowing. That’s my favourite.', 'Black glass, burning seams. Finally, a pot with a soul.'],
  } satisfies Record<GlazeId, readonly string[]>,

  bare: [
    'You fired it naked. Bold. Honest, even.',
    'No glaze? Just clay and nerve. I respect it.',
  ],

  generic: [
    'Well. It holds things. Probably.',
    'Not bad. Not bad at all. Don’t let it go to your head.',
    'I’ve seen worse. I’ve made worse, and I don’t have thumbs.',
    'You made a thing. Out of mud. With fire. That’s magic, little potter.',
  ],
};

export interface VerdictInput {
  curse: Curse | null;
  oxblood: boolean;
  combos: string[];
  events: KilnEvent[];
  dominant: GlazeId | null;
}

/** Picks the crow's one-line verdict: the most remarkable thing wins most of the time. */
export function crowVerdict(v: VerdictInput, rng: () => number): string {
  if (v.curse) return pick(rng, VERDICTS.curse[v.curse]);
  if (v.oxblood) return pick(rng, VERDICTS.oxblood);
  const combos = v.combos.filter((c): c is keyof typeof VERDICTS.combo => c in VERDICTS.combo);
  if (combos.length && rng() < 0.75) return pick(rng, VERDICTS.combo[pick(rng, combos)]);
  if (v.events.length && rng() < 0.6) return pick(rng, VERDICTS.events[pick(rng, v.events)]);
  if (!v.dominant) return pick(rng, VERDICTS.bare);
  if (rng() < 0.8) return pick(rng, VERDICTS.glaze[v.dominant]);
  return pick(rng, VERDICTS.generic);
}
