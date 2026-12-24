import type { Piece } from '../types';
import { DRAWN } from './drawn';

/** Where every picture in the clip comes from. assets_manifest.json and CREDITS.md are made from this (from = source photos in credits.ts) */
const WIPE_PLANTS = ['fern_b', 'fern_c', 'fern_e', 'ti_b', 'cal_a', 'ti_a', 'hib', 'boug', 'orc_b', 'lotus', 'fran_b'];

export const PIECES: Record<string, Piece> = {
  ...DRAWN,
  // ---------------------------------------------------------------- Backgrounds
  bg_morning: { kind: 'bg', prompt: 'Pale teal-blue tropical morning sky fading to warm cream near the horizon, a few soft low clouds', from: ['sky_d', 'old_a'] },
  bg_parch: { kind: 'bg', prompt: 'Aged parchment paper with broad pale golden sunburst rays spreading up from the lower center', from: ['old_a'] },
  bg_cerulean: { kind: 'bg', prompt: 'Soft cerulean-blue daytime sky fading to cream, thin scattered cumulus clouds', from: ['sky_c', 'old_a'] },
  bg_night: { kind: 'bg', prompt: 'Deep indigo and violet city night sky with a faint warm glow along the horizon and tiny scattered stars', from: ['dusk_b', 'old_a'] },
  bg_verm: { kind: 'bg', prompt: 'Flat vermilion-red poster paper with a halftone dot gradient growing denser toward the edges', from: ['old_a'] },
  bg_amber: { kind: 'bg', prompt: 'Warm amber late-afternoon sky with thin golden clouds, fading to pale honey near the horizon', from: ['sky_h', 'old_a'] },
  bg_kraft: { kind: 'bg', prompt: 'Overhead 90-degree view of plain wrinkled brown kraft paper filling the frame, gentle creases', from: ['kraft_a', 'kraft_b'] },

  // ---------------------------------------------------------------- Subjects
  tuk_m: { kind: 'fg', prompt: 'Blue and yellow Bangkok tuk-tuk parked at a slight three-quarter angle facing left, empty blank yellow license plate, no driver', from: ['tuk_b'] },
  tuk_l: { kind: 'fg', prompt: 'Blue Bangkok tuk-tuk with a yellow frame, front three-quarter view, empty blank yellow license plate, no driver', from: ['tuk_b'] },
  tuk_r: { kind: 'fg', prompt: 'Green and white Bangkok tuk-tuk, front view, empty blank yellow license plate, no driver', from: ['tuk_b'] },
  padthai: { kind: 'fg', prompt: 'Pad thai wrapped in a thin golden egg crepe, topped with two large orange river prawns, fresh cilantro and red chili, low three-quarter view, no plate', from: ['pad_b'] },
  omelette: { kind: 'fg', prompt: 'Fluffy crispy Thai crab omelette, golden brown with lacy edges and visible lumps of crab meat, on an oval white plate, high three-quarter view', from: ['omel'], standIn: 'a fluffy Thai omelette photographed by @iannnnn, in place of the crab omelette at Krua Apsorn' },
  tomyum: { kind: 'fg', prompt: 'Large white bowl of creamy orange tom yum instant noodles with river prawns, minced pork, a soft-boiled egg and green onion, high three-quarter view', from: ['tomyum'], standIn: 'tom yum noodles photographed by Yusuke Kawasaki, in place of the Mama Oh Ho at Jeh O' },
  lift: { kind: 'fg', prompt: 'Extreme close-up of wooden chopsticks lifting a glossy chunk of braised beef out of a bowl of dark noodle soup with celery leaves', from: ['lift_b'] },
  beef: { kind: 'fg', prompt: 'White bowl of Thai braised beef noodle soup in dark herbal broth with sliced beef, beef balls, rice noodles and celery leaves, high three-quarter view', from: ['beef_b'] },
  city: { kind: 'fg', prompt: 'Wide strip of Bangkok rooftops and distant skyline spanning horizontally, trees and orange temple roofs in front, black-and-white halftone with faint color', from: ['city_a'] },
  night: { kind: 'fg', prompt: 'Wide strip of Bangkok skyline at dusk spanning horizontally, dark towers with small warm lit windows', from: ['dusk_b'] },
  sun: { kind: 'fg', prompt: 'Large flat paper disc of a setting sun, vermilion at the top fading to orange, fine halftone dots' },

  // ---------------------------------------------------------------- Places and vehicles
  arun: { kind: 'prop', prompt: 'The central prang of Wat Arun in Bangkok with its smaller towers and riverside trees, eye-level view', from: ['arun'] },
  mount: { kind: 'prop', prompt: 'The golden chedi of the Golden Mount temple in Bangkok, low angle, tall slender spire', from: ['mount_b'] },
  swing: { kind: 'prop', prompt: 'The tall red teak pillars and carved crossbeam of the Giant Swing in Bangkok, low angle, slate-blue halftone print', from: ['swing_a'] },
  train: { kind: 'prop', prompt: 'White and blue elevated city train seen at an angle from the front, windows reflecting the sky, no logos', from: ['bts_b'] },
  viaduct: { kind: 'prop', prompt: 'Long straight gray concrete elevated-rail viaduct beam spanning edge to edge, side view' },
  road: { kind: 'prop', solid: [0.17, 0.88], prompt: 'Strip of dark asphalt road with white dashes and a red-and-white painted curb, spanning edge to edge' },
  plane: { kind: 'prop', prompt: 'Vintage twin-propeller airliner in flight, side view, silver-gray archival photograph', from: ['plane'] },
  boat: { kind: 'prop', prompt: 'Small Thai long-tail river boat with a canopy, side view', from: ['arun'] },

  // ---------------------------------------------------------------- Sky and light
  cloud_a: { kind: 'prop', prompt: 'Large fluffy cream-white cumulus cloud', from: ['sky_e'] },
  cloud_b: { kind: 'fg', prompt: 'Low flat cream-white cloud bank spanning horizontally', from: ['sky_c'] },
  cloud_c: { kind: 'prop', prompt: 'Small wispy cream-white cloud', from: ['sky_d'] },
  cloud_d: { kind: 'fg', prompt: 'Puffy cream-white cumulus cloud with soft gray underside', from: ['sky_a'] },
  cloud_e: { kind: 'prop', prompt: 'Tall towering cream-white cumulus cloud', from: ['sky_a'] },
  cloud_n: { kind: 'prop', prompt: 'Low flat lavender night cloud bank spanning horizontally', from: ['sky_c'] },
  moon: { kind: 'prop', prompt: 'Round cream full moon with faint craters' },
  lights: { kind: 'prop', prompt: 'Strings of warm glowing round light bulbs hanging in shallow curves from edge to edge' },
  steam_b: { kind: 'prop', prompt: 'Curling white paper-cut steam wisp leaning right' },
  steam_c: { kind: 'prop', prompt: 'Short curling white paper-cut steam wisp' },

  // ---------------------------------------------------------------- Table and ingredients
  cloth_red: { kind: 'prop', solid: [0.145, 0.905], prompt: 'Red and cream checked Thai cotton cloth laid flat in perspective like a table top' },
  cloth_blue: { kind: 'prop', solid: [0.13, 0.91], prompt: 'Blue and cream checked Thai cotton cloth laid flat in perspective like a table top' },
  cloth_night: { kind: 'prop', solid: [0.125, 0.91], prompt: 'Maroon and tan checked Thai cotton cloth in evening light, laid flat in perspective like a table top' },
  cloth_green: { kind: 'prop', solid: [0.14, 0.91], prompt: 'Green and cream checked Thai cotton cloth laid flat in perspective like a table top' },
  banana: { kind: 'prop', prompt: 'Piece of fresh glossy green banana leaf with fine parallel veins, laid flat', from: ['leaf_a'] },
  crab: { kind: 'prop', prompt: 'Whole steamed bright orange-red mud crab seen from above', from: ['crab_s'] },
  egg: { kind: 'prop', prompt: 'One brown hen egg' },
  lime: { kind: 'prop', prompt: 'Whole green limes and one lime cut in half', from: ['lime_a'] },
  limecut: { kind: 'prop', prompt: 'Round cross-section slice of a green lime', from: ['lime_c'] },
  chilli: { kind: 'prop', prompt: 'One fresh red and green chili lying horizontally', from: ['chil'] },
  chilli2: { kind: 'prop', prompt: 'One long glossy red chili standing vertically', from: ['chil'] },
  anise: { kind: 'prop', prompt: 'Three brown star anise pods', from: ['anise_b'] },
  anise2: { kind: 'prop', prompt: 'Two brown star anise pods seen from above', from: ['anise_a'] },
  sticks: { kind: 'prop', prompt: 'Pair of plain wooden chopsticks lying diagonally', from: ['chop_c'] },
  sticks2: { kind: 'prop', prompt: 'Pair of pale lacquered chopsticks standing diagonally', from: ['chop_a'] },
  padthai_s: { kind: 'prop', prompt: 'Pad thai wrapped in a thin golden egg crepe with prawns and cilantro, high three-quarter view', from: ['pad_b'] },
  omelette_s: { kind: 'prop', prompt: 'Fluffy crispy Thai crab omelette on an oval white plate, high three-quarter view', from: ['omel'], standIn: 'a fluffy Thai omelette photographed by @iannnnn, in place of the crab omelette at Krua Apsorn' },
  tomyum_o: { kind: 'prop', prompt: 'White bowl of tom yum noodles with prawns, seen from above', from: ['tomyum'], standIn: 'tom yum noodles photographed by Yusuke Kawasaki, in place of the Mama Oh Ho at Jeh O' },
  beef_s: { kind: 'prop', prompt: 'White bowl of Thai braised beef noodle soup, high three-quarter view', from: ['beef_b'] },

  // ---------------------------------------------------------------- Leaves and flowers near the camera
  hib: { kind: 'prop', prompt: 'Red hibiscus flower with serrated green leaves, botanical plate', from: ['hib'] },
  fran: { kind: 'prop', prompt: 'Cluster of pale yellow frangipani flowers with long dark green leaves, botanical plate', from: ['fran_b'] },
  boug: { kind: 'prop', prompt: 'Hanging cluster of red bougainvillea with small green leaves, botanical plate', from: ['boug'] },
  orc_b: { kind: 'prop', prompt: 'Spray of white and pink dendrobium orchids with green leaves, botanical plate', from: ['orc_b'] },
  lotus: { kind: 'prop', prompt: 'Open pink lotus flower with a green seed head, botanical plate', from: ['lotus'] },
  cal_a: { kind: 'prop', prompt: 'One heart-shaped caladium leaf, pink center and green edge, botanical plate', from: ['cal_a'] },
  ti_a: { kind: 'prop', prompt: 'Ti plant with narrow red and green striped leaves, botanical plate', from: ['ti_a'] },
  ti_b: { kind: 'prop', prompt: 'Ti plant with broad dark crimson leaves, botanical plate', from: ['ti_b'] },
  fern_b: { kind: 'prop', prompt: 'One green fern frond with broad leaflets, botanical plate', from: ['fern_b'] },
  wipe: { kind: 'wipe', prompt: 'Dense tall cluster of red hibiscus, bougainvillea, white orchids, pink lotus and green fern leaves', from: WIPE_PLANTS },

  // ---------------------------------------------------------------- Paper, labels and pictures on the desk
  badge: { kind: 'prop', prompt: 'Round golden-yellow paper seal with a scalloped edge and one thin dark ring, blank in the middle' },
  tag: { kind: 'prop', prompt: 'Blank aged cream paper price tag with a brass eyelet on the left', from: ['old_b'] },
  newsprint: { kind: 'prop', prompt: 'One blank sheet of yellowed old newsprint with torn edges and a fold across the middle, seen from above', from: ['old_a'] },
  newsphoto: { kind: 'photo', prompt: 'Black-and-white halftone newspaper photograph of pad thai wrapped in egg with prawns', from: ['pad_b'] },
  stamp: { kind: 'prop', prompt: 'Vintage postage stamp with perforated edges showing the Wat Arun prang in blue ink, no lettering', from: ['arun'] },
  snap_city: { kind: 'prop', prompt: 'Small white-bordered print photograph of Bangkok rooftops', from: ['city_a'] },
  snap_beef: { kind: 'prop', prompt: 'Small white-bordered print photograph of a bowl of beef noodle soup', from: ['beef_b'] },

  // ---------------------------------------------------------------- BEFORE / AFTER frame
  wrapper_backdrop: { kind: 'bg', prompt: 'Strongly blurred dark night city with soft round bokeh from hanging light bulbs', from: ['dusk_b', 'sky_c', 'old_a'] },
  before_sketch: {
    kind: 'photo',
    prompt: 'Rough graphite pencil storyboard sketch of three tuk-tuks in front of a riverside temple on white paper',
    from: ['tuk_b', 'arun', 'plane', 'city_a', 'sky_d', 'sky_e', 'hib', 'fran_b', 'old_a'],
  },
};
