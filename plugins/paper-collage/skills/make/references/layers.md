# Layers: depth, light and the two looks

A scene looks deep because its layers move by different amounts when the camera moves. This guide lists every layer, from the sky to the grain on the lens, and shows how to add light, air and small animations. Read it when a clip should have more depth than the five basic layers in [storyboard.md](storyboard.md#depth), or when it uses the anime look.

Contents: [Two looks](#two-looks), [The stack](#the-stack), [Light and air](#light-and-air), [A hit](#a-hit), [Pieces that move on their own](#pieces-that-move-on-their-own), [Lines drawn by hand](#lines-drawn-by-hand), [Making a clip in the anime look](#making-a-clip-in-the-anime-look), [Check the depth](#check-the-depth)

## Two looks

`FILM` in `src/data/storyboard.ts` sets the look of the whole clip.

| | `look: 'paper'` | `look: 'anime'` |
|---|---|---|
| Pictures | Cut paper with white edges, like the library | Drawn characters in front of painted skies. The library doesn't fit in here |
| Movement | Everything moves in steps, 12 times a second | The camera glides on every frame. Characters, steam and lines still change every second frame, as if drawn by hand |
| Big word | Red paper letters | Glowing letters in a warm white |
| On top | Paper texture | Bright parts glow, with a little grain, dark bars at the top and bottom, and a thin line that fills while the clip plays |
| Example | The template itself | `--example evening-noodles` |

Use the paper look unless the user asks for the other one, or for a story with a character in it. `bars`, `progress` and `mark` (a name or channel, small, along the left edge) are settings of `FILM` too and work in both looks.

## The stack

Z0 is the farthest layer. Leave out what a scene doesn't need. Depth says how much of the camera's movement a layer follows: the sky hardly moves, the subject moves with the camera, and petals close to the lens rush past.

| | Layer | Setting | Depth on paper | Depth in anime |
|---|---|---|---|---|
| Z0 | Sky, or a sheet of paper | `bgSrc` | 0.35 | 0.08 |
| Z1 | Clouds, mountains, a city | `midgroundSrc` | 0.65 | 0.15 |
| Z2 | Far pieces: a skyline, birds | `props` with `layer: 'back'` and `depth` 0.3 or less | your `depth` | your `depth` |
| Z3 | Haze | `fx.haze` | 0.3 | 0.3 |
| Z4 | Nearer pieces behind the word: poles, a street | `props` with `layer: 'back'` | 0.75 | 0.45 |
| Z5 | Beams of light | `fx.beams` | 0.6 | 0.6 |
| Z6 | Speed lines | `fx.speedLines` | 0.7 | 0.7 |
| Z7 | Big word and top label | `heroWord`, `subtitleTop` | 0.85 | 0.85 |
| Z8 | Ground, a table, a wall | `props` with `layer: 'mid'` | 0.94 | 0.96 |
| Z9 | Shadow on the ground | `fgShadow`, or `shadow` on a prop | as its piece | as its piece |
| Z10 | The subject, or the newspaper page | `fgSrc`, `newspaper` | 1 | 1 |
| Z11 | Edge of light on the subject | `fx.rim` | paper has its white edge instead | 1 |
| Z12 | Steam | `fx.steam` | 1.02 | 1.02 |
| Z13 | Front pieces: a price tag, leaves in a corner | `props` without `layer` | 1.25 | 1.25 |
| Z14 | Stickers | `stickers` | 1.05 | 1.05 |
| Z15 | Lines drawn by hand | `marks` | as what they point at | as what they point at |
| Z16 | Flare | `fx.flare` | stays put | stays put |
| Z17 | Petals, dust, snow close to the lens | `fx.drift` | 1.65 | 1.65 |
| Z18 | Bottom label and captions | `subtitleBottom`, `npm run voice` | stays put | stays put |
| Z19 | Grain, dark edge, glow, bars | `FILM` | stays put | stays put |

Any prop can have its own `depth`. Give two things that stand side by side the same number, or they slide apart when the camera moves: the cat's tail in the example has `depth: 1`, like the cat.

Most scenes in the template have 13 to 15 layers at 6 to 9 different depths, and those in the anime example have 21 or 22 layers at 10 to 12 depths. More depths help more than more pieces: ten flowers at the same depth still look flat. After `npm run storyboard`, `layerStack` in `storyboard.json` lists the layers of every scene with their depths. A flash scene needs only a background, a word and a subject.

Sound has layers too. [motion-sound.md](motion-sound.md#sound) explains how to change them:

| | Layer | Where it comes from |
|---|---|---|
| A1 | Voice, about −16 LUFS | `npm run voice` |
| A2 | Sound effects | What happens in the scene, plus your own `sfx` |
| A3 | Music, which gets quieter while the voice speaks | `AUDIO.musicSrc` |
| A4 | The sound of the place: crickets, rain, old film | `AUDIO.bedSrc` |

## Light and air

A scene has one light. `fx.light` is its color and `fx.lightFrom` the side it comes from (`'right'` if you leave it out). The haze, the beams, the edge of light, the flare and the glow around the words all follow it. The code draws every effect here, so they need no picture and no credit.

| Setting in `fx` | What it does | Try first |
|---|---|---|
| `haze`, `hazeColor` | Puts air in front of the far layers, so they look far away. Take the color from the sky just above the horizon | 0.35 to 0.5 |
| `beams` | Parallel shafts of light behind the big word | 0.3 to 0.5 |
| `rim` | A thin edge of light on the subject, only in the anime look. Add `rim: true` to a prop that stands in the same light | 0.6 to 1 |
| `steam` | Rises from hot food: `[{ xPercent: 50, yPercent: 57, widthPercent: 26 }]`. The place is the middle of its lower end. When the dish bounces in, give the steam a `delayFrames` a little later than the dish, or it rises from nothing | as wide as the dish |
| `drift` | `{ kind: 'petals' }`, or `leaves`, `dust`, `embers`, `snow`, `rain`, `scraps` | without `amount` |
| `flare` | One streak of light that swells and is gone: `{ atFrame: 70, xPercent: 80, yPercent: 34 }` | once or twice per clip |

On paper, one or two of these per scene are enough. With more, it stops looking like paper. `scraps` and `dust` suit it best.

## A hit

When something lands hard, `fx.impactAt` marks the frame: three frames of high contrast, a short shake and a boom. Speed lines can lead up to it. Write that frame once and let everything else start from it, so they never drift apart:

```ts
const HIT = 33;
// in the scene
heroWordDelay: HIT,
fx: { speedLines: { xPercent: 50, yPercent: 55, from: 6 }, impactAt: HIT, flare: { atFrame: HIT + 2, xPercent: 50, yPercent: 56 } },
```

- Keep the moment before it quiet and still. The hit should be the loudest sound in the clip, so one per clip is usually right.
- Never more than one hit a second. Fast flashes can cause seizures in people with photosensitive epilepsy. The check after the render stops at more than three flashes in a second.

## Pieces that move on their own

These work on every prop, and on the subject inside `fgLife: { … }`. Give the piece `entry: 'NONE'` if it's there from the start.

| Setting | What it does |
|---|---|
| `drawings: { count: 16 }` | Plays a series of drawings. `src` names the first one, such as `assets/tail_01.webp`, and the others count up from there. `hold: 3` slows it down. `after: 'gone'` plays it once and takes it away, as for a splash. `after: 'stay'` stops on the last one |
| `moves: [{ frame: 6, y: -1400 }, { frame: 33, y: 0, ease: 'in' }]` | A path of its own, in pixels from the place where the piece rests. This one falls from above the screen and lands on frame 33 |
| `breath: 0.5` | Breathes, for people and animals. The number is % of its height |
| `sway: 1.4` | Swings by that many degrees, for leaves and lamps |
| `driftX`, `driftY` (props only) | Drifts by that many pixels during the scene, for clouds and birds |

Let one idea move at a time, and let what has landed stay still. Two large things and a few small ones moving at once are the most a viewer can follow. A clip can be a layer as well: see [Clips as layers](pictures.md#clips-as-layers).

## Lines drawn by hand

`marks` draws a line over the picture as if with a marker, along with the sound of a pen:

```ts
marks: [
  { id: 'ring', kind: 'circle', xPercent: 62, yPercent: 58, widthPercent: 34 },
  { id: 'look', kind: 'arrow', from: [20, 72], to: [44, 62], delayFrames: 24 },
],
```

`kind` is `arrow`, `underline`, `circle`, `tick` or `cross`. All places are in % of the screen. One or two in a scene are enough. Save them for what the viewer should look at, such as a price or a step that's easy to get wrong.

## Making a clip in the anime look

Start from the example. It brings 53 drawings, crickets, a splash and music that you can use as freely as the library:

```
node "${CLAUDE_PLUGIN_ROOT}/scripts/new_project.mjs" folder-name --example evening-noodles
```

**The pictures** have to match each other, so choose one way for the whole clip.

- Draw them with code. Every drawing in `art/pieces.mjs` is an SVG picture. Change one or add one, run `node scripts/draw.mjs its_name`, and it lands in `public/assets/`. This suits objects, places and simple animals.
- Or have them generated. `npm run storyboard` writes the prompts to `assets_manifest.json` with the style of this look. Describe what should be seen: the light, the lines, the colors. Don't name a studio, a film, a director or a living artist, because that asks the tool to copy someone's work.

What makes it look right:

- Things in front have closed dark outlines and flat colors with one step of shadow. Skies and far places are soft paintings without outlines.
- One light, low and from the side. Shadows are blue or violet, never gray.
- The farther away something is, the paler it is and the less detail it has.
- Two main colors besides the sky are enough. In the example they're the warm orange of the light and the violet of the shadows.

**The story** needs a cause for every cut. In the example the cat is hungry, so the cart comes; the egg falls, so there's a splash; then the cat is full. The last picture is the first one, changed: the same wall, later that night. Use whip pans, the zoom and hard cuts. The flower wipe is made of paper and belongs to the other look.

## Check the depth

```
npm run strip
```

`out/strip.jpg` shows six moments of every scene, so you can see what comes in when. Look for these:

- Something shows up too early, such as steam before its bowl or a splash before the egg. Raise its `delayFrames`.
- A petal, a leaf or a beam makes the words hard to read. Move it or lower it.
- The farthest layer is as strong as the nearest one. Add `haze`.
- The subject looks pasted on. In the anime look, give it `rim` and put some `haze` behind it. On paper, check that its shadow and its size match the ground it stands on.
- Two pieces that touch slide apart while the camera moves. Give them the same `depth`.

Then look at the hit at full size, one frame before it and one after: `npm run still -- --frame=225`.
