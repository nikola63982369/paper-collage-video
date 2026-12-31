import type { Piece } from '../types';
import { DRAWN } from './drawn';

/**
 * Where every picture in the clip comes from. assets_manifest.json and CREDITS.md are made from this.
 * All of these are drawn with code (art/pieces.mjs), so nobody needs a credit. node scripts/draw.mjs draws them again.
 * A series of drawings is listed once, under the name of its first file
 */
export const PIECES: Record<string, Piece> = {
  ...DRAWN,

  // ---------------------------------------------------------------- Far away
  sky_dusk: { kind: 'bg', wordColor: '#FFF3DE', prompt: 'Evening sky from deep violet at the top through magenta to warm peach at the horizon, first small stars' },
  sky_night: { kind: 'bg', wordColor: '#FFF3DE', prompt: 'Deep blue night sky with stars and a large pale full moon in the upper right' },
  burst: { kind: 'bg', wordColor: '#FFF3DE', prompt: 'Glowing background that goes from orange in the middle to crimson and violet at the edges' },
  clouds_dusk: { kind: 'fg', prompt: 'Towering cumulus clouds lit pink and peach by the evening sun, violet on their shadow side' },
  clouds_night: { kind: 'fg', prompt: 'Towering cumulus clouds at night, blue-violet with a pale edge of moonlight' },
  skyline_dusk: { kind: 'fg', prompt: 'Far Bangkok skyline in dusky violet, towers, a temple spire, a few lit windows' },
  skyline_night: { kind: 'fg', prompt: 'Far Bangkok skyline at night in dark blue, towers, a temple spire, a few lit windows' },
  birds_1: { kind: 'prop', prompt: 'Three small dark birds in flight, wings up' },

  // ---------------------------------------------------------------- The street
  poles: { kind: 'fg', prompt: 'Two concrete power poles with a thick tangle of cables between them, dark violet against the evening' },
  poles_night: { kind: 'fg', prompt: 'Two concrete power poles with a thick tangle of cables between them, dark blue at night' },
  wall: { kind: 'fg', solid: [0.012, 1], prompt: 'Old plastered garden wall seen from the front, a lit ledge along the top, bare bricks in two places, ivy at both ends' },
  wall_night: { kind: 'fg', solid: [0.012, 1], prompt: 'Old plastered garden wall seen from the front at night, a ledge along the top, bare bricks in two places, ivy at both ends' },
  soi: { kind: 'fg', prompt: 'Row of old Bangkok shophouses at night with warm light in some of the windows' },
  street: { kind: 'fg', solid: [0, 1], prompt: 'Wet street at night seen from the front, puddles that mirror a warm lamp' },
  cart: { kind: 'fg', prompt: 'Street noodle cart with a red and white striped awning, two hanging bulbs, stacked bowls, a glass case with noodles and meatballs, a steaming steel pot, a blank sign and two red stools' },
  leaves: { kind: 'prop', prompt: 'Dark twig with a few leaves hanging into the picture from the top right' },

  // ---------------------------------------------------------------- The cat
  cat_back: { kind: 'fg', prompt: 'Orange tabby cat with a red collar, sitting, seen from behind, no tail' },
  cat_sit: { kind: 'fg', prompt: 'Orange tabby cat with a red collar, sitting, seen from behind, its tail on the ground' },
  cat_full: { kind: 'fg', prompt: 'Happy orange tabby cat with a red collar and a small bell, sitting, seen from the front, eyes closed, its tail around its feet' },
  tail_01: { kind: 'prop', prompt: 'Hanging tail of an orange tabby cat, the first of 16 drawings of one slow swing' },

  // ---------------------------------------------------------------- The table
  table: { kind: 'fg', solid: [0.008, 1], prompt: 'Red-brown wooden table top seen from the front, a few long joints between the boards' },
  mat: { kind: 'fg', prompt: 'Teal woven place mat lying on a table, light stripes near its edges' },
  jars: { kind: 'prop', prompt: 'Two small jars with red lids and spoons, one with chili in vinegar, one with fish sauce' },
  soup_bowl: { kind: 'fg', prompt: 'White rooster-style noodle bowl with a red band, full of noodles in dark broth with braised beef, meatballs and basil' },
  soup_bowl_empty: { kind: 'fg', prompt: 'White rooster-style noodle bowl with a red band, empty except for a little broth at the bottom' },
  egg: { kind: 'prop', prompt: 'Half of a soft-boiled egg with a runny orange yolk' },
  splash_1: { kind: 'prop', prompt: 'Crown of broth splashing up, the first of 6 drawings' },
  lime: { kind: 'prop', prompt: 'Wedge of lime' },
  spoon: { kind: 'prop', prompt: 'White porcelain soup spoon with a little broth in it' },
  chopsticks: { kind: 'prop', prompt: 'Pair of wooden chopsticks with red ends' },
};
