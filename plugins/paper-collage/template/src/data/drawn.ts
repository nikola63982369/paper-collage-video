import type { Piece } from '../types';

/**
 * The library of ready-made paper pieces, all drawn by scripts/draw_pieces.py. Nothing here belongs to anyone else, so no credit is needed.
 * The files are public/assets/<name>.webp. To see them all, open skills/make/references/pieces.jpg in the plugin.
 * The descriptions work as prompts if you want to generate a similar picture to replace one
 */
export const DRAWN = {
  // ---------------------------------------------------------------- Full-screen backgrounds
  bg_morning: { kind: 'bg', prompt: 'Soft blue morning sky fading to warm cream near the horizon, thin gouache clouds' },
  bg_day: { kind: 'bg', prompt: 'Bright cerulean midday sky with small cream gouache clouds' },
  bg_sunset: { kind: 'bg', wordColor: '#FAF6EE', prompt: 'Vermilion to golden-amber sunset sky with a few peach clouds' },
  bg_night: { kind: 'bg', wordColor: '#F4C430', prompt: 'Deep indigo night sky with small stars, purple and coral glow at the horizon' },
  bg_rays: { kind: 'bg', prompt: 'Aged parchment with wide retro sun rays in cream and warm ochre' },
  bg_red: { kind: 'bg', wordColor: '#FAF6EE', prompt: 'Flat vermilion red poster paper with darker halftone dots toward the edges' },
  bg_kraft: { kind: 'bg', prompt: 'Creased brown kraft paper table surface seen from directly above, warm lamp light' },

  // ---------------------------------------------------------------- Middle layer
  hills_blue: { kind: 'fg', solid: [0.296, 0.93], prompt: 'Three layers of hazy blue mountain ridges torn from paper' },
  hills_green: { kind: 'fg', solid: [0.226, 0.93], prompt: 'Three layers of rolling green hills torn from paper, a few small pine trees' },
  sea: { kind: 'fg', solid: [0.083, 0.922], prompt: 'Four layers of teal paper waves with white torn crests' },
  city_day: { kind: 'fg', solid: [0.254, 0.929], prompt: 'Row of simple colorful cut-paper city buildings with small windows, pale towers behind' },
  city_night: { kind: 'fg', solid: [0.252, 0.931], prompt: 'Row of dark indigo cut-paper city buildings with glowing yellow windows' },
  ground: { kind: 'fg', solid: [0.068, 0.908], prompt: 'Horizontal strips of green grass, tan sidewalk and gray road with a dashed line, torn paper' },
  cloth_red: { kind: 'fg', solid: [0.034, 1], prompt: 'Red and white gingham tablecloth filling the lower part, frayed top edge' },
  cloth_blue: { kind: 'fg', solid: [0.037, 1], prompt: 'Blue and white gingham tablecloth filling the lower part, frayed top edge' },

  // ---------------------------------------------------------------- Sky and light
  cloud_a: { kind: 'prop', prompt: 'Puffy layered white paper cloud with a flat base' },
  cloud_b: { kind: 'prop', prompt: 'Long low white paper cloud with a flat base' },
  cloud_c: { kind: 'prop', prompt: 'Small puffy white paper cloud with a flat base' },
  cloud_night: { kind: 'prop', prompt: 'Puffy lavender paper cloud for a night sky' },
  sun: { kind: 'prop', prompt: 'Large round paper sun, red at the top fading to orange, halftone dots at the rim' },
  moon: { kind: 'prop', prompt: 'Round cream paper full moon with a few soft craters' },
  lights: { kind: 'prop', prompt: 'Three strings of warm glowing round light bulbs hanging across the top' },
  birds: { kind: 'prop', prompt: 'Three small black paper birds flying' },
  steam_a: { kind: 'prop', prompt: 'Tall thin curl of cream paper steam' },
  steam_b: { kind: 'prop', prompt: 'Short thin curl of cream paper steam' },

  // ---------------------------------------------------------------- Blank paper to put text on
  badge: { kind: 'prop', room: [48, 46, 50, 46], prompt: 'Round golden-yellow paper seal with a scalloped edge and one thin dark ring, blank in the middle' },
  tag: { kind: 'prop', room: [56, 46, 78, 64], prompt: 'Blank aged cream paper price tag with a brass eyelet on the left' },
  note: { kind: 'prop', room: [48, 53, 80, 70], prompt: 'Blank pale yellow lined note paper held by a strip of masking tape' },
  bubble: { kind: 'prop', room: [48, 37, 74, 56], prompt: 'Blank white paper speech bubble with its tail at the lower left' },
  newsprint: { kind: 'prop', prompt: 'One blank sheet of yellowed old newsprint folded across the middle, seen from above' },
  newsphoto: { kind: 'photo', prompt: 'Black-and-white halftone newspaper picture of a hot air balloon over layered hills' },
  stamp: { kind: 'prop', prompt: 'Vintage postage stamp with perforated edges, a balloon over hills in brick-red ink, no lettering' },

  // ---------------------------------------------------------------- Leaves and flowers
  flower_red: { kind: 'prop', prompt: 'Red and coral layered paper flower with a yellow center and three green leaves' },
  flower_blue: { kind: 'prop', prompt: 'Slate and pale blue layered paper flower with a yellow center and two green leaves' },
  leaf_big: { kind: 'prop', prompt: 'One large lobed green paper leaf with pale veins' },
  fern: { kind: 'prop', prompt: 'Green paper fern frond with paired leaflets' },
  wipe: { kind: 'wipe', prompt: 'Dense band of colorful layered paper flowers and dark green leaves filling the frame edge to edge' },

  // ---------------------------------------------------------------- Subjects and props
  balloon: { kind: 'fg', prompt: 'Red and cream striped hot air balloon with a gold band and a wicker basket' },
  camera: { kind: 'fg', prompt: 'Vintage teal and cream film camera, front view, large round lens' },
  notebook: { kind: 'fg', prompt: 'Open spiral notebook with blank lined pages and a red cover' },
  clapper: { kind: 'fg', room: [50, 62, 84, 32], prompt: 'Black film clapperboard with striped top arm raised, blank board' },
  phone: { kind: 'fg', room: [48, 49, 70, 76], prompt: 'Upright smartphone with a blank cream screen, front view' },
  scissors: { kind: 'fg', prompt: 'Open scissors with steel blades and red handles, blades pointing up' },
  megaphone: { kind: 'fg', prompt: 'Red and cream megaphone with a navy handle, opening to the right' },
  cup: { kind: 'prop', prompt: 'Red coffee cup on a cream saucer, side view' },
  pencil: { kind: 'prop', prompt: 'Yellow pencil with a pink eraser, lying horizontally, tip to the left' },
  paper_plane: { kind: 'prop', prompt: 'Folded white paper plane flying to the upper right' },
  heart: { kind: 'prop', prompt: 'Red paper heart with a small highlight and halftone shading' },
  star: { kind: 'prop', prompt: 'Golden five-pointed paper star with halftone shading' },

  // ---------------------------------------------------------------- Food and coffee
  bowl: { kind: 'fg', prompt: 'White bowl with blue rings holding noodle soup, half a boiled egg and green herbs, chopsticks resting on the rim, side view' },
  noodle_lift: { kind: 'fg', prompt: 'Two chopsticks lifting a bundle of rice noodles' },
  dripper: { kind: 'fg', prompt: 'Teal ceramic cone coffee dripper with a paper filter inside, side view' },
  drip_set: { kind: 'fg', prompt: 'Teal cone dripper sitting on a glass coffee server half full of coffee, side view' },
  kettle: { kind: 'fg', prompt: 'Red gooseneck kettle with a black handle, spout pointing left' },
  scale: { kind: 'fg', room: [49, 80, 39, 14.8], prompt: 'Cream bowl heaped with ground coffee on a black digital kitchen scale, blank display' },
  bloom: { kind: 'fg', prompt: 'Coffee dripper seen from directly above, wet grounds puffed up with bubbles' },
  bean: { kind: 'prop', prompt: 'Single roasted coffee bean' },
  water: { kind: 'prop', prompt: 'Thin falling stream of water cut from blue paper' },

  // ---------------------------------------------------------------- Shops, time and places
  shop: { kind: 'fg', room: [49, 10, 67, 11.6], prompt: 'Small shop front with a red and cream striped awning, a red door, jars in the window and a blank sign board on top' },
  noodle_boat: { kind: 'fg', prompt: 'Small wooden Thai noodle boat with a red and white awning, a soup pot and stacked bowls, side view' },
  clock: { kind: 'fg', prompt: 'Round red wall clock showing ten past ten, tick marks only' },
  calendar: { kind: 'fg', room: [48, 61, 84, 56], prompt: 'Blank tear-off calendar page with a red header' },
  map_pin: { kind: 'fg', prompt: 'Red map location pin with a cream center' },

  // ---------------------------------------------------------------- BEFORE / AFTER frame
  wrapper_backdrop: { kind: 'bg', prompt: 'Strongly blurred dark night city with soft round bokeh from hanging light bulbs' },
  before_sketch: { kind: 'photo', prompt: 'Rough graphite pencil storyboard sketch of the first scene on white paper' },
} satisfies Record<string, Piece>;
