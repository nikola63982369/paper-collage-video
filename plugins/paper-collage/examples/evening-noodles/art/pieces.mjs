// Every picture of this clip, drawn with code. Each entry of "pieces" gives one drawing as SVG text
//   node scripts/draw.mjs          turns them into the files in public/assets/
// Drawn characters keep to three rules: one dark outline, one flat color per shape, and one shadow tone on the side away from the light (which comes from the right)
import { cumulus, curve, rng } from './lib.mjs';

const stops = (list) => list.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('');
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

/** Tones of the evening clouds: shadow, body, light, brightest, and the haze at their foot */
const DUSK = ['#8A5FAE', '#C274AE', '#FFA79C', '#FFE8CF', '#F48DA2'];

const sky = (list, extra = '') => svg(1080, 1920, `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">${stops(list)}</linearGradient></defs><rect width="1080" height="1920" fill="url(#g)"/>${extra}`);
const streaks = (seed, color, y0, y1, count) => {
  const r = rng(seed);
  return `<defs><filter id="s" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.004 0.03" numOctaves="4" seed="${seed}" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="90" result="d"/><feGaussianBlur in="d" stdDeviation="6 2"/></filter></defs><g filter="url(#s)" fill="${color}">${Array.from({ length: count }, () => {
    const [x, y, w, h] = [r() * 1080, y0 + r() * (y1 - y0), 180 + r() * 520, 4 + r() * 16];
    return `<ellipse cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" rx="${w.toFixed(0)}" ry="${h.toFixed(0)}" opacity="${(0.12 + r() * 0.3).toFixed(2)}" transform="rotate(-7 ${x.toFixed(0)} ${y.toFixed(0)})"/>`;
  }).join('')}</g>`;
};
const stars = (seed, count, low) => {
  const r = rng(seed);
  return Array.from({ length: count }, () => `<circle cx="${(r() * 1080).toFixed(0)}" cy="${(r() ** 1.4 * low).toFixed(0)}" r="${(0.8 + r() ** 3 * 2.6).toFixed(1)}" fill="#fff" opacity="${(0.35 + r() * 0.6).toFixed(2)}"/>`).join('');
};

export const pieces = {
  sky_dusk: () => sky(
    [[0, '#1C2560'], [0.18, '#37398A'], [0.36, '#7B4FA3'], [0.52, '#D9669B'], [0.64, '#FF9084'], [0.76, '#FFC48A'], [0.86, '#FFE7B4'], [1, '#FFF3D2']],
    `${stars(4, 110, 620)}${streaks(7, '#FFD0B0', 560, 1250, 12)}<defs><radialGradient id="sun" cx="0.82" cy="0.72" r="0.55">${stops([[0, '#FFF9E2', 0.95], [0.08, '#FFF1C4', 0.8], [0.3, '#FFC98F', 0.35], [1, '#FF9F98', 0]])}</radialGradient></defs><rect width="1080" height="1920" fill="url(#sun)"/>`),
  clouds_dusk: () => svg(1500, 1500, cumulus({ id: 'c', w: 1500, h: 1500, seed: 23, towers: [[0.08, 0.36, 0.4], [0.33, 0.16, 0.3], [0.5, 0.27, 0.32], [0.8, 0.7, 0.5], [1.03, 0.34, 0.3]], tones: DUSK, base: 0.94 })),
  skyline_dusk: () => {
    const r = rng(8);
    const [w, h] = [1500, 620];
    let blocks = '', lights = '';
    for (let x = -20; x < w; ) {
      const bw = 34 + r() * 84;
      const tall = (0.18 + r() ** 2 * 0.55 + 0.22 * Math.exp(-(((x - 1050) / 260) ** 2))) * h;
      const y = h - tall;
      const kind = r();
      blocks += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${bw.toFixed(0)}" height="${tall.toFixed(0)}"/>`;
      if (kind > 0.72) blocks += `<rect x="${(x + bw * 0.44).toFixed(0)}" y="${(y - 46).toFixed(0)}" width="4" height="48"/>`;
      else if (kind > 0.5) blocks += `<rect x="${(x + bw * 0.2).toFixed(0)}" y="${(y - 20).toFixed(0)}" width="${(bw * 0.6).toFixed(0)}" height="22"/>`;
      for (let ly = y + 16; ly < h - 60; ly += 17) for (let lx = x + 8; lx < x + bw - 8; lx += 12) if (r() > 0.8) lights += `<rect x="${lx.toFixed(0)}" y="${ly.toFixed(0)}" width="5" height="7" opacity="${(0.35 + r() * 0.65).toFixed(2)}"/>`;
      x += bw - 2 + (r() > 0.8 ? 16 : 0);
    }
    // A temple spire: bell, rings and a long needle
    const spire = (cx, s) => `<path d="${curve([[cx - 88 * s, h, 1], [cx - 88 * s, h - 60 * s, 1], [cx - 70 * s, h - 62 * s, 1], [cx - 62 * s, h - 120 * s], [cx - 40 * s, h - 176 * s], [cx - 20 * s, h - 200 * s, 1], [cx - 22 * s, h - 218 * s, 1], [cx - 13 * s, h - 222 * s, 1], [cx - 4 * s, h - 330 * s], [cx, h - 420 * s, 1], [cx + 4 * s, h - 330 * s], [cx + 13 * s, h - 222 * s, 1], [cx + 22 * s, h - 218 * s, 1], [cx + 20 * s, h - 200 * s, 1], [cx + 40 * s, h - 176 * s], [cx + 62 * s, h - 120 * s], [cx + 70 * s, h - 62 * s, 1], [cx + 88 * s, h - 60 * s, 1], [cx + 88 * s, h, 1]])}"/>`;
    return svg(w, h, `<defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#5D3F8C'], [0.55, '#A25893'], [1, '#F08F96']])}</linearGradient><linearGradient id="f" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#fff'], [0.72, '#fff'], [1, '#fff', 0]])}</linearGradient><mask id="m"><rect width="${w}" height="${h}" fill="url(#f)"/></mask></defs><g mask="url(#m)"><g fill="url(#b)">${blocks}</g><g fill="#FFD98F">${lights}</g><g fill="#5A3A86">${spire(330, 1.02)}${spire(215, 0.62)}${spire(452, 0.56)}</g></g>`);
  },
  wall: () => wall(),
  wall_night: () => atNight(wall()),
  poles: () => {
    const [w, h] = [1500, 1500];
    const ink = '#3A2762';
    const pole = (x, top, s) => `<path d="M${x - 17 * s} ${h} L${x - 11 * s} ${top} H${x + 11 * s} L${x + 17 * s} ${h}Z" fill="${ink}"/><path d="M${x + 6 * s} ${top} H${x + 11 * s} L${x + 17 * s} ${h} H${x + 11 * s}Z" fill="#FFB48C" opacity="0.75"/>
      ${[[40, 150], [150, 170], [262, 120]].map(([dy, half]) => `<rect x="${x - half * s}" y="${top + dy * s}" width="${half * 2 * s}" height="${15 * s}" fill="${ink}"/>${[-0.92, -0.5, 0.5, 0.92].map((k) => `<path d="M${x + half * k * s - 7 * s} ${top + dy * s} l${2 * s} ${-26 * s} h${10 * s} l${2 * s} ${26 * s}Z" fill="${ink}"/>`).join('')}`).join('')}
      <rect x="${x + 22 * s}" y="${top + 330 * s}" width="${74 * s}" height="${120 * s}" rx="${10 * s}" fill="${ink}"/><rect x="${x + 82 * s}" y="${top + 336 * s}" width="${10 * s}" height="${106 * s}" rx="${5 * s}" fill="#FFB48C" opacity="0.6"/>`;
    const wire = (x1, y1, x2, y2, sag, t = 3) => `<path d="M${x1} ${y1} Q${(x1 + x2) / 2} ${(y1 + y2) / 2 + sag} ${x2} ${y2}" stroke-width="${t}"/>`;
    const [a, b] = [[1180, 170, 1], [330, 520, 0.62]];
    let wires = '';
    for (const [dy, half] of [[40, 150], [150, 170], [262, 120]]) for (const k of [-0.92, -0.5, 0.5, 0.92]) {
      const [xa, ya, xb, yb] = [a[0] + half * k, a[1] + dy - 26, b[0] + half * k * b[2], b[1] + (dy - 26) * b[2]];
      wires += wire(xa, ya, 1560, ya - 260 + half * k * 0.3, 60) + wire(xa, ya, xb, yb, 120) + wire(xb, yb, -40, yb + 90, 40, 2);
    }
    for (let i = 0; i < 6; i++) wires += wire(a[0], a[1] + 440 + i * 9, b[0], b[1] + 270 + i * 6, 170 + i * 22, 6 - i * 0.6) + wire(a[0], a[1] + 440 + i * 9, 1560, a[1] + 330 + i * 26, 60, 6) + wire(b[0], b[1] + 270 + i * 6, -40, b[1] + 370 + i * 12, 40, 4);
    return svg(w, h, `<g fill="none" stroke="${ink}">${wires}</g>${pole(...b)}${pole(...a)}`);
  },
  cat_back: () => catBack(false),
  cat_sit: () => catBack(true),
  cat_full: () => catFull(),
  soup_bowl: () => bowl(true),
  soup_bowl_empty: () => bowl(false),
  egg: () => {
    const white = curve([[150, 24], [232, 60], [266, 140], [228, 214], [150, 236], [72, 214], [34, 140], [68, 60]]);
    return svg(300, 260, `<defs><clipPath id="w"><path d="${white}"/></clipPath><radialGradient id="y" cx="0.4" cy="0.34" r="0.75">${stops([[0, '#FFD45E'], [0.5, '#FFA62B'], [1, '#EE6F1E']])}</radialGradient></defs>
      <path d="${white}" fill="#FFF8E8" stroke="${LINE}" stroke-width="7"/><g clip-path="url(#w)"><path d="${curve([[20, 120, 1], [90, 190], [170, 212], [280, 170, 1], [280, 260, 1], [20, 260, 1]])}" fill="#D9B7D2" opacity="0.75"/></g>
      <ellipse cx="150" cy="128" rx="72" ry="66" fill="url(#y)" stroke="#D9601C" stroke-width="4"/><path d="M104 108q14 -34 46 -36" fill="none" stroke="#FFF3C9" stroke-width="11" stroke-linecap="round"/><circle cx="100" cy="130" r="6" fill="#FFF3C9"/>`);
  },
  leaves: () => {
    const r = rng(12);
    const leaf = (x, y, s, a, c) => `<path transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) rotate(${a.toFixed(0)}) scale(${s.toFixed(2)})" d="M0 0C46 -34 62 -104 0 -196C-62 -104 -46 -34 0 0Z" fill="${c}"/>`;
    let out = '';
    for (const [x0, y0, x1, y1, m] of [[940, -20, 300, 250, 13], [930, 60, 520, 470, 10], [900, -30, 640, 140, 7]]) {
      out += `<path d="M${x0} ${y0}Q${(x0 + x1) / 2 + 40} ${(y0 + y1) / 2 - 60} ${x1} ${y1}" fill="none" stroke="#120E2E" stroke-width="11"/>`;
      for (let i = 0; i <= m; i++) { const t = i / m; const x = (1 - t) ** 2 * x0 + 2 * t * (1 - t) * ((x0 + x1) / 2 + 40) + t * t * x1; const y = (1 - t) ** 2 * y0 + 2 * t * (1 - t) * ((y0 + y1) / 2 - 60) + t * t * y1; out += leaf(x, y, 0.5 + r() * 0.36, (i % 2 ? 205 : 292) + (r() - 0.5) * 44, ['#1B1742', '#15123A', '#231C50'][Math.floor(r() * 3)]); }
    }
    return svg(900, 620, `<defs><filter id="f" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="4.5"/></filter></defs><g filter="url(#f)">${out}</g>`);
  },
  sky_night: () => sky([[0, '#090D2C'], [0.2, '#121C4F'], [0.42, '#23357F'], [0.6, '#4355A8'], [0.74, '#7C74BE'], [0.86, '#C592BE'], [1, '#F0B7B4']],
    `${stars(9, 210, 1050)}${streaks(17, '#8FA0E6', 420, 1050, 9)}<defs><radialGradient id="ha" cx="0.5" cy="0.5" r="0.5">${stops([[0, '#F6F1D8', 0.9], [0.24, '#E9E6E0', 0.42], [0.55, '#A9B4EE', 0.16], [1, '#A9B4EE', 0]])}</radialGradient><radialGradient id="mo" cx="0.4" cy="0.36" r="0.75">${stops([[0, '#FFFDF1'], [0.6, '#FBF0CC'], [1, '#E8D3B6']])}</radialGradient></defs><g transform="translate(806 304) scale(0.76) translate(-800 -520)"><circle cx="800" cy="520" r="470" fill="url(#ha)"/><circle cx="800" cy="520" r="118" fill="url(#mo)"/><g fill="#E3CDB3" opacity="0.55"><circle cx="764" cy="488" r="22"/><circle cx="830" cy="556" r="30"/><circle cx="842" cy="474" r="12"/><circle cx="782" cy="566" r="10"/></g></g>`),
  clouds_night: () => svg(1500, 1500, cumulus({ id: 'c', w: 1500, h: 1500, seed: 41, light: [0.35, -0.9], towers: [[0.1, 0.5, 0.42], [0.36, 0.2, 0.34], [0.6, 0.14, 0.3], [0.88, 0.36, 0.42]], tones: ['#1F265C', '#37458F', '#7F8EDA', '#EEF1FF', '#5A5CA6'], base: 0.94 })),
  soi: () => soi(),
  cart: () => cart(),
  // The street in front of the cart, with a pool of light from its lamps
  street: () => {
    const r = rng(71);
    const [w, h] = [1600, 760];
    const shine = Array.from({ length: 26 }, () => `<ellipse cx="${(330 + r() * 940).toFixed(0)}" cy="${(60 + r() ** 1.3 * 420).toFixed(0)}" rx="${(40 + r() * 150).toFixed(0)}" ry="${(3 + r() * 6).toFixed(0)}" opacity="${(0.14 + r() * 0.3).toFixed(2)}"/>`).join('');
    return svg(w, h, `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#A85C7D'], [0.3, '#5B3A7E'], [1, '#1F1747']])}</linearGradient><radialGradient id="l">${stops([[0, '#FFD48A', 0.95], [0.45, '#FFB067', 0.45], [1, '#FF9C5B', 0]])}</radialGradient></defs>
      <rect y="10" width="${w}" height="${h - 10}" fill="url(#g)"/><rect width="${w}" height="16" fill="#2A1D55"/><rect y="16" width="${w}" height="7" fill="#E39AA0" opacity="0.6"/>
      <ellipse cx="800" cy="112" rx="690" ry="150" fill="url(#l)"/><g fill="#FFE3B0">${shine}</g>`);
  },
  // Behind the falling egg: only color, so nothing competes with the hit
  burst: () => svg(1080, 1920, `<defs><radialGradient id="g" cx="0.5" cy="0.54" r="0.62">${stops([[0, '#FFC27A'], [0.3, '#F58A5E'], [0.6, '#C8436A'], [1, '#43206B']])}</radialGradient></defs><rect width="1080" height="1920" fill="url(#g)"/>`),
  table: () => {
    const r = rng(83);
    const [w, h] = [1600, 760];
    const planks = [0, 1, 2, 3, 4, 5, 6].map((i) => `<path d="M${800 + (i - 3) * 190} 26L${800 + (i - 3) * 330} ${h}" stroke="#5A2347" stroke-width="7" opacity="0.7"/>`).join('');
    const grain = Array.from({ length: 34 }, () => { const x = r() * w, y = 60 + r() * 640, len = 60 + r() * 190; return `<path d="M${x.toFixed(0)} ${y.toFixed(0)}q${(len / 2).toFixed(0)} ${(r() * 8 - 4).toFixed(0)} ${len.toFixed(0)} 0" stroke="#7E3B45" stroke-width="${(2 + r() * 3).toFixed(1)}" fill="none" opacity="0.5" stroke-linecap="round"/>`; }).join('');
    return svg(w, h, `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#D77A55'], [0.4, '#A94D50'], [1, '#4E2150']])}</linearGradient></defs><rect y="8" width="${w}" height="${h - 8}" fill="url(#g)"/>${planks}${grain}<path d="M0 12H${w}" stroke="${LINE}" stroke-width="12"/><path d="M0 26H${w}" stroke="#FFC08A" stroke-width="8" opacity="0.8"/>`);
  },
  skyline_night: () => atNight(pieces.skyline_dusk()),
  poles_night: () => atNight(pieces.poles()),
  jars: () => jars(),
  // A woven mat for the bowl, seen from the side of the table
  mat: () => svg(1200, 300, `<defs><clipPath id="m"><path d="M130 14H1070L1186 262Q1190 284 1166 284H34Q10 284 14 262Z"/></clipPath></defs><g clip-path="url(#m)"><rect width="1200" height="300" fill="#2C9AA0"/>${Array.from({ length: 13 }, (_, i) => `<path d="M0 ${20 + i * 22}H1200" stroke="${i % 2 ? '#227C8C' : '#4DB9B4'}" stroke-width="9"/>`).join('')}<path d="M0 0H700L380 300H0Z" fill="${SHADE}" opacity="0.38"/><path d="M130 40H1070M60 236H1140" stroke="#FFE3B4" stroke-width="12"/></g><path d="M130 14H1070L1186 262Q1190 284 1166 284H34Q10 284 14 262Z" fill="none" stroke="${LINE}" stroke-width="9" stroke-linejoin="round"/>`),
  lime: () => svg(320, 240, `<path d="M22 70Q160 -14 298 70Q276 214 160 222Q44 214 22 70Z" fill="#4E9A3F" stroke="${LINE}" stroke-width="8" stroke-linejoin="round"/><path d="M44 78Q160 12 276 78Q254 188 160 196Q66 188 44 78Z" fill="#EAF7B8"/>${[[72, 88, 118, 70, 142, 172], [128, 68, 192, 68, 160, 182], [202, 70, 248, 88, 178, 172]].map(([a, b, c, d, e, f]) => `<path d="M${a} ${b}L${c} ${d}L${e} ${f}Z" fill="#B5DE6A" stroke="#B5DE6A" stroke-width="12" stroke-linejoin="round"/>`).join('')}<path d="M44 78Q90 44 120 40Q70 120 110 190Q60 170 44 78Z" fill="${SHADE}" opacity="0.3"/>`),
  spoon: () => svg(760, 260, `<path d="M284 122Q520 60 706 26Q736 24 738 46Q738 64 712 72Q520 120 300 196Z" fill="#FFF8EA" stroke="${LINE}" stroke-width="9" stroke-linejoin="round"/><path d="M24 142Q40 70 168 74Q300 78 316 142Q312 236 172 238Q36 236 24 142Z" fill="#FFF8EA" stroke="${LINE}" stroke-width="9"/><path d="M54 142Q70 98 168 100Q272 102 286 142Q276 206 172 208Q66 206 54 142Z" fill="#E08A44" stroke="${LINE}" stroke-width="6"/><path d="M96 132Q150 112 220 122" fill="none" stroke="#FFD08A" stroke-width="10" stroke-linecap="round"/><path d="M700 40L720 46" stroke="#E8475A" stroke-width="16" stroke-linecap="round"/>`),
  chopsticks: () => {
    const stick = (y, tilt) => `<g transform="rotate(${tilt} 450 ${y})"><path d="M30 ${y - 15}L860 ${y - 6}V${y + 6}L30 ${y + 15}Z" fill="#E9A25F" stroke="${LINE}" stroke-width="8" stroke-linejoin="round"/><path d="M30 ${y - 15}L250 ${y - 12}V${y + 12}L30 ${y + 15}Z" fill="#E8475A" stroke="${LINE}" stroke-width="8" stroke-linejoin="round"/><path d="M270 ${y - 5}L820 ${y - 1}" stroke="#FFE1B0" stroke-width="5" stroke-linecap="round"/></g>`;
    return svg(900, 200, stick(70, 2) + stick(128, -3));
  },
};

const n1 = (v) => v.toFixed(1);
/** The same drawing an hour later: every color darker and bluer */
const atNight = (drawing) => drawing
  .replace(/^<svg[^>]*>/, (open) => `${open}<defs><filter id="night" color-interpolation-filters="sRGB"><feColorMatrix values="0.52 0 0 0 0.03  0 0.58 0 0 0.03  0 0 0.86 0 0.08  0 0 0 1 0"/></filter></defs><g filter="url(#night)">`)
  .replace(/<\/svg>$/, '</g></svg>');
const LINE = '#33184A';
const cel = (d, fill, w = 7) => `<path d="${d}" fill="${fill}" stroke="${LINE}" stroke-width="${w}" stroke-linejoin="round"/>`;
const M = (m, cx = 410) => (x) => cx + m * x;
const both = (make) => make(1) + make(-1);
/** The same outline on the left and on the right: points from the top to the bottom of the right side, x counted from the middle */
const mirrored = (cx, side) => curve([...side.map(([x, y, c]) => [cx + x, y, c]), ...[...side].reverse().filter(([x]) => x !== 0).map(([x, y, c]) => [cx - x, y, c])]);
const FUR = `<linearGradient id="fur" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#FFAE6B'], [1, '#F0824F']])}</linearGradient>`;
const SHADE = '#7B3488';
const headShape = (cx, y) => mirrored(cx, [[0, y], [66, y + 4], [120, y + 40], [150, y + 98], [172, y + 122, 1], [150, y + 134], [164, y + 164, 1], [132, y + 170], [84, y + 208], [0, y + 222]]);
const ear = (cx, y, m, fill) => { const x = M(m, cx); return cel(curve([[x(34), y + 22, 1], [x(118), y - 92], [x(134), y - 96, 1], [x(148), y + 20], [x(146), y + 92, 1]], true, 0.14), fill); };

function wall() {
  const r = rng(33);
  const [w, h] = [1500, 1000];
  const top = curve([[0, 10, 1], [380, 2], [900, 12], [1500, 4, 1], [1500, 62, 1], [1100, 56], [600, 66], [0, 62, 1]], true, 0.08);
  const crack = (x, y, len) => { let p = [[x, y]]; for (let i = 0; i < 6; i++) p.push([p[i][0] + (r() - 0.5) * 54, p[i][1] + len / 6]); return `<path d="M${p.map((q) => q.map((v) => v.toFixed(0)).join(' ')).join('L')}" fill="none" stroke="#2C1D52" stroke-width="${(2 + r() * 2).toFixed(1)}" opacity="0.5" stroke-linejoin="round"/>`; };
  // Bricks show where the plaster has come off
  const bricks = (x, y, bw, bh) => { let out = ''; for (let row = 0; row * 30 < bh; row++) for (let c = -1; c * 74 < bw; c++) out += `<rect x="${(x + c * 74 + (row % 2) * 37 + r() * 3).toFixed(0)}" y="${(y + row * 30).toFixed(0)}" width="69" height="25" rx="3" fill="${['#7A4577', '#8A4F7C', '#6B3C72', '#94587F'][Math.floor(r() * 4)]}"/>`; return out; };
  const hole = (id, x, y, sx, sy) => { const d = curve(Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; const q = 0.72 + r() * 0.42; return [x + Math.cos(a) * q * sx, y + Math.sin(a) * q * sy, i % 3 === 0 ? 1 : 0]; }), true, 0.12); return `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})"><rect x="${x - sx * 1.3}" y="${y - sy * 1.3}" width="${sx * 2.6}" height="${sy * 2.6}" fill="#452A66"/>${bricks(x - sx * 1.3, y - sy * 1.3, sx * 2.6, sy * 2.6)}</g><path d="${d}" fill="none" stroke="#A375AC" stroke-width="4" opacity="0.55"/>`; };
  // Ivy hanging over the top
  const leaf = (x, y, s, a, c) => `<path transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) rotate(${a.toFixed(0)}) scale(${s.toFixed(2)})" d="M0 0C-18 -6 -26 -24 -16 -42C-8 -38 -4 -40 0 -54C4 -40 8 -38 16 -42C26 -24 18 -6 0 0Z" fill="${c}"/>`;
  const vine = (x, len) => { let out = `<path d="M${x} 20q-14 ${len * 0.5} 4 ${len}" fill="none" stroke="#24335A" stroke-width="5"/>`; for (let i = 0; i < len / 17; i++) out += leaf(x - 6 + (r() - 0.5) * 60, 26 + i * 17 + r() * 10, 0.72 + r() * 0.5, 120 + r() * 120, ['#2B4A6B', '#376A78', '#23395F', '#4E8A80', '#2F5872'][Math.floor(r() * 5)]); return out; };
  return svg(w, h, `<defs><linearGradient id="fr" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#80568F'], [0.25, '#674A8C'], [1, '#33245F']])}</linearGradient><linearGradient id="tp" x1="0" y1="0" x2="1" y2="0">${stops([[0, '#B97FA4'], [0.55, '#FFBE96'], [1, '#FFE3B4']])}</linearGradient>
    <filter id="pl" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.011 0.02" numOctaves="5" seed="5"/><feColorMatrix values="0 0 0 0 0.16  0 0 0 0 0.09  0 0 0 0 0.32  0 0 0 2.6 -1.18"/></filter></defs>
    <rect y="40" width="${w}" height="${h - 40}" fill="url(#fr)"/><rect y="40" width="${w}" height="${h - 40}" filter="url(#pl)" opacity="0.5"/>
    ${hole('h1', 1130, 330, 170, 92)}${hole('h2', 300, 520, 130, 76)}
    <path d="${top}" fill="url(#tp)"/><path d="M0 62Q600 74 1500 60V92Q700 108 0 92Z" fill="#33215C" opacity="0.72"/>
    ${crack(700, 96, 250)}${crack(1330, 94, 200)}${vine(212, 250)}${vine(286, 150)}${vine(168, 330)}${vine(1262, 190)}${vine(1322, 300)}`);
}

/** Seen from behind. On the wall its tail hangs down and is drawn apart, so it can swing. On the street the tail lies on the ground */
function catBack(onGround) {
  const body = mirrored(410, [[0, 300], [64, 318], [112, 372], [134, 470], [158, 580], [214, 690], [232, 800], [196, 868], [96, 884], [0, 886]]);
  const head = headShape(410, 128);
  const chevron = (y, half, drop, t) => `<path d="${curve([[410 - half, y + drop, 1], [410 - half * 0.45, y + drop * 0.35], [410, y], [410 + half * 0.45, y + drop * 0.35], [410 + half, y + drop, 1], [410 + half * 0.45, y + drop * 0.35 + t], [410, y + t], [410 - half * 0.45, y + drop * 0.35 + t]])}"/>`;
  const side = (y, m, reach, len) => { const x = M(m); return `<path d="${curve([[x(reach), y, 1], [x(reach - len * 0.5), y + 8], [x(reach - len), y + 32, 1], [x(reach - len * 0.5), y + 34], [x(reach), y + 40, 1]])}"/>`; };
  const floor = curve([[560, 852], [650, 884], [742, 868], [778, 806], [752, 764]], false);
  const lying = `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${floor}" stroke="${LINE}" stroke-width="66"/><path d="${floor}" stroke="#F48C54" stroke-width="52"/><path d="${floor}" stroke="#C4513B" stroke-width="52" stroke-dasharray="24 44" stroke-dashoffset="-40" stroke-linecap="butt"/><path d="${floor}" stroke="${SHADE}" stroke-width="17" transform="translate(-3 16)" opacity="0.45"/></g>`;
  const haunch = (m) => { const x = M(m); return `<path d="M${x(126)} 640C${x(70)} 690 ${x(74)} 800 ${x(132)} 876" fill="none" stroke="${LINE}" stroke-width="6" stroke-linecap="round" opacity="0.8"/>`; };
  return svg(820, 940, `<defs>${FUR}<clipPath id="b"><path d="${body}"/></clipPath><clipPath id="hd"><path d="${head}"/></clipPath></defs>${onGround ? lying : ''}
    ${cel(body, 'url(#fur)', 8)}
    <g clip-path="url(#b)"><g fill="#C4513B">${chevron(440, 60, 22, 20)}${chevron(506, 76, 28, 22)}${chevron(576, 84, 32, 24)}${chevron(650, 78, 32, 24)}${chevron(722, 62, 28, 22)}${both((m) => side(520, m, 156, 62))}${both((m) => side(600, m, 176, 66))}${both((m) => side(690, m, 226, 86))}${both((m) => side(766, m, 240, 88))}</g>
      <path d="${curve([[120, 280, 1], [344, 300], [326, 430], [300, 600], [262, 730], [300, 900, 1], [120, 920, 1]])}" fill="${SHADE}" opacity="0.55"/>
      <path d="${curve([[270, 330, 1], [410, 384], [540, 336, 1], [560, 396, 1], [410, 440], [250, 396, 1]])}" fill="${SHADE}" opacity="0.42"/></g>
    ${both(haunch)}
    <g transform="rotate(6 410 330)">${ear(410, 128, -1, '#D9683F')}${ear(410, 128, 1, '#FA9A5C')}
      ${cel(head, 'url(#fur)', 8)}
      <g clip-path="url(#hd)"><g fill="#C4513B"><path d="${curve([[398, 110, 1], [394, 190], [410, 246, 1], [426, 190], [422, 110, 1]])}"/><path d="${curve([[346, 110, 1], [340, 176], [364, 220, 1], [376, 170], [374, 110, 1]])}"/><path d="${curve([[446, 110, 1], [444, 170], [456, 220, 1], [480, 176], [474, 110, 1]])}"/></g>
        <path d="${curve([[210, 100, 1], [352, 116], [322, 220], [362, 380, 1], [210, 390, 1]])}" fill="${SHADE}" opacity="0.5"/></g></g>
    <path d="${curve([[312, 330, 1], [410, 376], [510, 328, 1], [518, 356, 1], [410, 406], [304, 358, 1]])}" fill="#F03A55" stroke="${LINE}" stroke-width="6" stroke-linejoin="round"/><path d="${curve([[312, 334, 1], [362, 358], [400, 370, 1], [398, 400, 1], [350, 386], [306, 357, 1]])}" fill="#8E1A4B" opacity="0.6"/>`);
}

/** The tail alone, one drawing of a swing. k goes from 0 to 1 */
const tail = (k) => {
  const a = Math.sin(k * Math.PI * 2), lag = Math.sin(k * Math.PI * 2 - 1.1), tip = Math.sin(k * Math.PI * 2 - 2);
  const pts = [[150, 40], [214, 84], [246 + a * 8, 158], [236 + a * 34, 240], [238 + lag * 78, 314], [268 + tip * 132, 372 - Math.abs(tip) * 34]];
  const d = curve(pts, false);
  return svg(480, 440, `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${d}" stroke="${LINE}" stroke-width="72"/><path d="${d}" stroke="#F48C54" stroke-width="57"/><path d="${d}" stroke="#C4513B" stroke-width="57" stroke-dasharray="24 46" stroke-dashoffset="-46" stroke-linecap="butt"/><path d="${d}" stroke="${SHADE}" stroke-width="20" transform="translate(-17 5)" opacity="0.5"/></g>`);
};
for (let i = 0; i < 16; i++) pieces[`tail_${String(i + 1).padStart(2, '0')}`] = () => tail(i / 16);

function catFull() {
  const body = mirrored(410, [[0, 330], [84, 344], [150, 410], [196, 520], [226, 640], [222, 742], [170, 800], [70, 812], [0, 812]]);
  const head = headShape(410, 130);
  const paw = (m) => { const x = M(m); return cel(curve([[x(14), 640], [x(60), 622], [x(98), 660], [x(108), 760], [x(96), 806], [x(20), 808], [x(8), 760]]), '#FFF0DC', 7) + `<path d="M${x(44)} 806v-26M${x(72)} 806v-26" stroke="${LINE}" stroke-width="5" stroke-linecap="round"/>`; };
  const eye = (m) => { const x = M(m); return `<path d="M${x(38)} 256Q${x(70)} 224 ${x(104)} 254" fill="none" stroke="${LINE}" stroke-width="10" stroke-linecap="round"/>`; };
  const whisker = (m) => { const x = M(m); return `<path d="M${x(98)} 286L${x(186)} 270M${x(98)} 300L${x(190)} 304" stroke="${LINE}" stroke-width="4" stroke-linecap="round" opacity="0.75"/>`; };
  const curl = curve([[600, 742], [664, 700], [706, 742], [676, 806], [560, 836], [430, 838]], false);
  return svg(820, 880, `<defs>${FUR}<clipPath id="b"><path d="${body}"/></clipPath><clipPath id="hd"><path d="${head}"/></clipPath></defs>
    ${cel(body, 'url(#fur)', 8)}
    <g clip-path="url(#b)"><path d="${mirrored(410, [[0, 380], [66, 420], [104, 560], [96, 700], [0, 760]])}" fill="#FFF0DC"/><g fill="#C4513B">${both((m) => { const x = M(m); return [470, 550, 630, 706].map((y) => `<path d="${curve([[x(240), y, 1], [x(170), y + 8], [x(116), y + 28, 1], [x(170), y + 34], [x(240), y + 40, 1]])}"/>`).join(''); })}</g>
      <path d="${curve([[120, 320, 1], [330, 340], [300, 520], [250, 700], [300, 830, 1], [120, 840, 1]])}" fill="${SHADE}" opacity="0.5"/><path d="${curve([[250, 330, 1], [410, 396], [570, 330, 1], [570, 404, 1], [410, 446], [250, 404, 1]])}" fill="${SHADE}" opacity="0.4"/></g>
    ${both(paw)}
    <g fill="none" stroke-linecap="round"><path d="${curl}" stroke="${LINE}" stroke-width="70"/><path d="${curl}" stroke="#F48C54" stroke-width="55"/><path d="${curl}" stroke="#C4513B" stroke-width="55" stroke-dasharray="24 44" stroke-dashoffset="-30" stroke-linecap="butt"/><path d="${curl}" stroke="${SHADE}" stroke-width="18" transform="translate(-2 17)" opacity="0.45"/></g>
    ${ear(410, 130, -1, '#E37646')}${ear(410, 130, 1, '#FA9A5C')}${both((m) => { const x = M(m); return `<path d="${curve([[x(66), 142, 1], [x(116), 66], [x(128), 72, 1], [x(132), 176, 1]], true, 0.14)}" fill="#F58E9B"/>`; })}
    ${cel(head, 'url(#fur)', 8)}
    <g clip-path="url(#hd)"><g fill="#C4513B"><path d="${curve([[398, 112, 1], [396, 168], [410, 206, 1], [424, 168], [422, 112, 1]])}"/><path d="${curve([[346, 112, 1], [348, 164], [370, 194, 1], [378, 156], [374, 112, 1]])}"/><path d="${curve([[446, 112, 1], [442, 156], [450, 194, 1], [472, 164], [474, 112, 1]])}"/>${both((m) => { const x = M(m); return `<path d="${curve([[x(190), 240, 1], [x(140), 246], [x(112), 258, 1], [x(140), 262], [x(190), 262, 1]])}"/>`; })}</g>
      <path d="${mirrored(410, [[0, 262], [40, 270], [88, 300], [78, 346], [0, 362]])}" fill="#FFF0DC"/><path d="${curve([[210, 100, 1], [318, 130], [290, 240], [330, 380, 1], [210, 390, 1]])}" fill="${SHADE}" opacity="0.4"/>${both((m) => `<ellipse cx="${M(m)(98)}" cy="292" rx="30" ry="17" fill="#F2606F" opacity="0.5"/>`)}</g>
    ${both(eye)}${both(whisker)}
    <path d="M394 278Q410 268 426 278Q424 296 410 300Q396 296 394 278Z" fill="#E8505F" stroke="${LINE}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M410 300V312M364 306Q386 338 410 312Q434 338 456 306" fill="none" stroke="${LINE}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="${curve([[312, 344, 1], [410, 382], [508, 344, 1], [514, 372, 1], [410, 414], [306, 372, 1]])}" fill="#F03A55" stroke="${LINE}" stroke-width="6" stroke-linejoin="round"/><circle cx="410" cy="414" r="22" fill="#FFC93C" stroke="${LINE}" stroke-width="6"/><path d="M398 418h24" stroke="${LINE}" stroke-width="5"/>`);
}

function bowl(full) {
  const r = rng(77);
  const [cx, cy, rx, ry] = [500, 250, 440, 128];
  const out = `M${cx - rx} ${cy}C${cx - rx + 6} ${cy + 210} ${cx - 250} ${cy + 390} ${cx - 150} ${cy + 414}L${cx - 160} ${cy + 462}Q${cx} ${cy + 486} ${cx + 160} ${cy + 462}L${cx + 150} ${cy + 414}C${cx + 250} ${cy + 390} ${cx + rx - 6} ${cy + 210} ${cx + rx} ${cy}Z`;
  const [sx, sy, sry] = [392, 92, cy + 14];
  let food = '';
  if (full) {
    const strand = (x0, y0, x1, y1, bend, w) => { const d = `M${x0} ${y0}Q${(x0 + x1) / 2 + bend} ${(y0 + y1) / 2 - Math.abs(bend) * 0.5 - 14} ${x1} ${y1}`; return `<path d="${d}" stroke="#B98A5A" stroke-width="${w + 5}"/><path d="${d}" stroke="#FFF1CF" stroke-width="${w}"/>`; };
    let noodles = '';
    for (let i = 0; i < 26; i++) { const x = 190 + r() * 210, y = 222 + r() * 78; noodles += strand(x - 60 - r() * 50, y + (r() - 0.5) * 26, x + 60 + r() * 70, y + (r() - 0.5) * 34, (r() - 0.5) * 90, 9); }
    const slice = (x, y, a, s) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})"><path d="${curve([[-74, -14], [-30, -36], [40, -34], [78, -6], [58, 26], [-10, 34], [-66, 20]])}" fill="#A6503F" stroke="${LINE}" stroke-width="6"/><path d="M-52 -4Q0 -26 56 -8" fill="none" stroke="#E9A08A" stroke-width="8" stroke-linecap="round"/><path d="M-44 14Q4 0 44 12" fill="none" stroke="#7C3338" stroke-width="6" stroke-linecap="round"/></g>`;
    const ball = (x, y, s) => `<circle cx="${x}" cy="${y}" r="${s}" fill="#C98A62" stroke="${LINE}" stroke-width="6"/><path d="M${x - s * 0.9} ${y + s * 0.1}A${s * 0.9} ${s * 0.9} 0 0 0 ${x + s * 0.7} ${y + s * 0.55}A${s} ${s * 0.8} 0 0 1 ${x - s * 0.9} ${y + s * 0.1}Z" fill="#8B4A56" opacity="0.8"/><circle cx="${x + s * 0.3}" cy="${y - s * 0.38}" r="${s * 0.2}" fill="#F3CBA2"/>`;
    const basil = (x, y, a, s) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})"><path d="M0 0C30 -30 34 -74 0 -112C-34 -74 -30 -30 0 0Z" fill="#3E9A5B" stroke="${LINE}" stroke-width="6"/><path d="M0 -6V-92" stroke="#8FD98A" stroke-width="5" stroke-linecap="round"/></g>`;
    let bits = '';
    for (let i = 0; i < 26; i++) { const a = r() * Math.PI * 2, q = Math.sqrt(r()) * 0.9; bits += `<ellipse cx="${(500 + Math.cos(a) * q * sx).toFixed(0)}" cy="${(sry + Math.sin(a) * q * sy).toFixed(0)}" rx="${(6 + r() * 5).toFixed(1)}" ry="${(4 + r() * 3).toFixed(1)}" fill="${['#7CC66A', '#A6E07F', '#E23B34', '#FFE7A0'][Math.floor(r() * 4)]}"/>`; }
    food = `<ellipse cx="500" cy="${sry}" rx="${sx}" ry="${sy}" fill="url(#so)"/><g fill="#FFE1A0" opacity="0.5"><ellipse cx="640" cy="308" rx="60" ry="10"/><ellipse cx="760" cy="282" rx="34" ry="7"/><ellipse cx="560" cy="332" rx="26" ry="5"/></g>
      <g fill="none" stroke-linecap="round">${noodles}</g>${slice(560, 206, -8, 1)}${slice(676, 222, 14, 1)}${slice(452, 190, -20, 0.86)}${ball(790, 256, 38)}${ball(726, 296, 40)}${bits}${basil(330, 236, -38, 0.9)}${basil(352, 226, 8, 1)}${basil(376, 238, 48, 0.82)}`;
  } else food = `<ellipse cx="500" cy="${sry + 6}" rx="${sx}" ry="${sy}" fill="url(#in)"/><ellipse cx="500" cy="324" rx="196" ry="30" fill="#D88B4A" opacity="0.85"/><ellipse cx="520" cy="320" rx="120" ry="14" fill="#F7BE77" opacity="0.8"/><circle cx="380" cy="292" r="6" fill="#7CC66A"/><circle cx="640" cy="300" r="5" fill="#E23B34"/>`;
  return svg(1000, 760, `<defs><clipPath id="o"><path d="${out}"/></clipPath><clipPath id="s"><ellipse cx="${cx}" cy="${cy}" rx="${rx - 26}" ry="${ry - 18}"/></clipPath>
    <radialGradient id="so" cx="0.62" cy="0.3" r="0.85">${stops([[0, '#F6A64E'], [0.5, '#D9722F'], [1, '#9A3C2C']])}</radialGradient><linearGradient id="in" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#B99AC6'], [1, '#EBD6DC']])}</linearGradient><linearGradient id="gl" x1="0" y1="0" x2="1" y2="0">${stops([[0, '#C9A9CF'], [0.45, '#FBEFE4'], [1, '#FFF8EA']])}</linearGradient></defs>
    <path d="${out}" fill="url(#gl)" stroke="${LINE}" stroke-width="9" stroke-linejoin="round"/>
    <g clip-path="url(#o)"><path d="M40 330Q500 520 960 330V384Q500 576 40 384Z" fill="#E8475A"/><path d="M40 402Q500 594 960 402V416Q500 608 40 416Z" fill="#2F6FB4"/>${Array.from({ length: 11 }, (_, i) => { const t = (i + 0.5) / 11, x = 60 + t * 880, y = 357 + 95 * (1 - (2 * t - 1) ** 2); return `<path d="M${x} ${y - 19}l19 19l-19 19l-19 -19Z" fill="#FFE9B0"/>`; }).join('')}
      <path d="${curve([[40, 230, 1], [250, 330], [330, 520], [420, 740, 1], [40, 760, 1]])}" fill="${SHADE}" opacity="0.42"/><path d="M40 250Q500 470 960 250V300Q500 512 40 300Z" fill="${SHADE}" opacity="0.28"/></g>
    <ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#FFF8EA" stroke="${LINE}" stroke-width="9"/>
    <g clip-path="url(#s)"><rect x="40" y="100" width="920" height="300" fill="#A5788F"/>${food}</g><ellipse cx="${cx}" cy="${cy}" rx="${rx - 26}" ry="${ry - 18}" fill="none" stroke="${LINE}" stroke-width="6"/>`);
}

function soi() {
  const r = rng(51);
  const [w, h] = [1300, 1500];
  let out = '';
  const house = (x, y, bw, floors, base, lit) => {
    const fh = 190;
    out += `<rect x="${x}" y="${y}" width="${bw}" height="${h - y}" fill="${base}"/><rect x="${x - 10}" y="${y - 18}" width="${bw + 20}" height="26" fill="#1B2050"/>`;
    for (let f = 0; f < floors; f++) {
      const fy = y + 40 + f * fh;
      const n = Math.max(2, Math.round(bw / 120));
      for (let i = 0; i < n; i++) {
        const ww = bw / n - 34, wx = x + 17 + i * (bw / n), on = r() < lit;
        out += `<rect x="${wx.toFixed(0)}" y="${fy}" width="${ww.toFixed(0)}" height="106" fill="${on ? '#FFC873' : '#20285C'}"/><path d="M${(wx + ww / 2).toFixed(0)} ${fy}v106M${wx.toFixed(0)} ${fy + 36}h${ww.toFixed(0)}" stroke="#171C47" stroke-width="7"/>`;
        if (on) out += `<rect x="${wx.toFixed(0)}" y="${fy}" width="${ww.toFixed(0)}" height="106" fill="url(#wl)"/>${r() > 0.5 ? `<path d="M${wx.toFixed(0)} ${fy}h${(ww * 0.36).toFixed(0)}q-12 60 -${(ww * 0.3).toFixed(0)} 106h-6Z" fill="#E4755F" opacity="0.7"/>` : ''}`;
      }
      out += `<rect x="${x - 6}" y="${fy + 128}" width="${bw + 12}" height="13" fill="#1B2050"/>`;
      if (r() > 0.4) { const ax = x + 20 + r() * (bw - 110); out += `<rect x="${ax.toFixed(0)}" y="${fy + 84}" width="76" height="46" rx="5" fill="#5A66A8" stroke="#171C47" stroke-width="5"/><circle cx="${(ax + 28).toFixed(0)}" cy="${fy + 107}" r="15" fill="#2A336F"/>`; }
    }
  };
  house(-40, 330, 330, 6, '#2B3576', 0.45); house(250, 520, 180, 5, '#333E86', 0.35);
  house(1010, 240, 340, 7, '#2B3576', 0.5); house(880, 560, 170, 5, '#38448E', 0.3);
  // Sun shades over the shops and round shop signs without any lettering
  const awn = (x, y, bw, c1, c2) => { const n = 7; let s = ''; for (let i = 0; i < n; i++) s += `<path d="M${x + (i * bw) / n} ${y}h${bw / n}l${(i - 3) * 2} 70q-${bw / n / 2} 26 -${bw / n} 0Z" fill="${i % 2 ? c1 : c2}"/>`; return s + `<rect x="${x}" y="${y - 8}" width="${bw}" height="12" fill="#171C47"/>`; };
  out += awn(-40, 1130, 330, '#2F8F96', '#C8E3D6') + awn(1000, 1090, 330, '#D8495F', '#FFE3C4');
  const sign = (x, y, c) => `<circle cx="${x}" cy="${y}" r="120" fill="${c}" opacity="0.16"/><circle cx="${x}" cy="${y}" r="46" fill="${c}" stroke="#171C47" stroke-width="8"/><circle cx="${x}" cy="${y}" r="30" fill="#FFF6E0" opacity="0.85"/>`;
  out += sign(336, 900, '#FF6F7D') + sign(964, 820, '#5FD0E6');
  return svg(w, h, `<defs><linearGradient id="wl" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#FFF0B8', 0.75], [1, '#FF9C5B', 0.15]])}</linearGradient><linearGradient id="fl" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#F0A7A8', 0], [0.72, '#F0A7A8', 0.1], [1, '#F6B08E', 0.55]])}</linearGradient></defs>${out}<g style="mix-blend-mode:normal"><rect x="-40" y="330" width="470" height="1200" fill="url(#fl)"/><rect x="880" y="240" width="460" height="1300" fill="url(#fl)"/></g>`);
}

/** The four jars on every noodle table: sugar and dried chili at the back, chili in vinegar and fish sauce at the front */
function jars() {
  const jar = (x, y, s, fill, top, bits) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-66 -150H66L58 -10Q56 6 40 6H-40Q-56 6 -58 -10Z" fill="#F3ECF6" fill-opacity="0.92" stroke="${LINE}" stroke-width="8" stroke-linejoin="round"/>
    <path d="M-61 -96H61L55 -12Q54 0 40 0H-40Q-54 0 -55 -12Z" fill="${fill}"/><path d="M-61 -96H61L60 -78H-60Z" fill="${top}"/>${bits}<path d="M-58 -140L-50 -14" stroke="${SHADE}" stroke-width="18" opacity="0.4"/><path d="M44 -132L38 -30" stroke="#FFFFFF" stroke-width="10" opacity="0.8" stroke-linecap="round"/>
    <path d="M-74 -176H74V-146H-74Z" fill="#E8475A" stroke="${LINE}" stroke-width="8" stroke-linejoin="round"/><path d="M-10 -176L14 -262" stroke="${LINE}" stroke-width="18" stroke-linecap="round"/><path d="M-10 -176L14 -262" stroke="#D9D9EA" stroke-width="8" stroke-linecap="round"/></g>`;
  const r = rng(64);
  const dots = (colors, count) => Array.from({ length: count }, () => `<circle cx="${(-46 + r() * 92).toFixed(0)}" cy="${(-84 + r() * 74).toFixed(0)}" r="${(3 + r() * 4).toFixed(1)}" fill="${colors[Math.floor(r() * colors.length)]}"/>`).join('');
  return svg(560, 560, `<path d="M150 330V96Q280 20 410 96V330" fill="none" stroke="${LINE}" stroke-width="24" stroke-linecap="round"/><path d="M150 330V96Q280 20 410 96V330" fill="none" stroke="#C9C6E0" stroke-width="11" stroke-linecap="round"/>
    ${jar(176, 372, 0.94, '#FFF6EA', '#FFFFFF', '')}${jar(384, 372, 0.94, '#B5442F', '#D9653C', dots(['#F2A23B', '#7E1F2B'], 22))}
    <path d="M52 356H508L486 470H74Z" fill="#8C88B8" stroke="${LINE}" stroke-width="9" stroke-linejoin="round"/><path d="M70 372H490" stroke="#EDEBFA" stroke-width="8"/><path d="M52 356H214L190 470H74Z" fill="${SHADE}" opacity="0.35"/>
    ${jar(190, 506, 1.12, '#E9B25C', '#F7CE82', dots(['#58A05A', '#D8372F'], 14))}${jar(372, 506, 1.12, '#8A4526', '#B56A35', '')}`);
}

/** Five birds on their way home, one drawing of four. k is the position of the wings */
const birds = (k) => {
  const one = (x, y, s, late) => { const up = [1, 0.35, -0.5, 0.35][(k + late) % 4]; return `<path d="M${x - 30 * s} ${n1(y - 17 * s * up)}Q${x - 13 * s} ${n1(y - 14 * s * up - 3 * s)} ${x} ${y}Q${x + 13 * s} ${n1(y - 14 * s * up - 3 * s)} ${x + 30 * s} ${n1(y - 17 * s * up)}Q${x + 12 * s} ${n1(y - 4 * s * up)} ${x} ${y + 7 * s}Q${x - 12 * s} ${n1(y - 4 * s * up)} ${x - 30 * s} ${n1(y - 17 * s * up)}Z"/>`; };
  return svg(420, 240, `<g fill="#43265F" opacity="0.9">${one(74, 150, 1.05, 0)}${one(170, 96, 0.86, 1)}${one(236, 158, 0.74, 2)}${one(306, 74, 0.92, 3)}${one(372, 128, 0.62, 1)}</g>`);
};

function cart() {
  const wood = '#B8653F', dark = '#7E3B45';
  let awning = '';
  for (let i = 0; i < 9; i++) { const [t0, t1, b0, b1] = [130 + i * 82.2, 130 + (i + 1) * 82.2, 50 + i * 100, 50 + (i + 1) * 100]; awning += `<path d="M${t0} 90H${t1}L${b1} 268q-50 44 -100 0Z" fill="${i % 2 ? '#FFF1DA' : '#EE4257'}" stroke="${LINE}" stroke-width="6" stroke-linejoin="round"/>`; }
  const bulb = (x) => `<circle cx="${x}" cy="392" r="150" fill="url(#gw)"/><path d="M${x} 290v58" stroke="${LINE}" stroke-width="6"/><path d="M${x - 13} 346h26v18h-26Z" fill="#5B3A5E" stroke="${LINE}" stroke-width="5"/><circle cx="${x}" cy="390" r="29" fill="#FFF3B8" stroke="${LINE}" stroke-width="6"/>`;
  const bundle = (x, y) => `<g fill="none" stroke-linecap="round">${[0, 1, 2, 3].map((k) => `<ellipse cx="${x}" cy="${y}" rx="${36 - k * 8}" ry="${21 - k * 5}" stroke="#B98A5A" stroke-width="11"/><ellipse cx="${x}" cy="${y}" rx="${36 - k * 8}" ry="${21 - k * 5}" stroke="#FFF1CF" stroke-width="7"/>`).join('')}</g>`;
  const mini = (x, y, s) => `<path d="M${x - 48 * s} ${y}h${96 * s}q-6 ${44 * s} -${30 * s} ${50 * s}h-${36 * s}q-${24 * s} -6 -${30 * s} -${50 * s}Z" fill="#FFF6E6" stroke="${LINE}" stroke-width="6" stroke-linejoin="round"/><path d="M${x - 42 * s} ${y + 18 * s}h${84 * s}" stroke="#E8475A" stroke-width="${8 * s}"/>`;
  const wheel = (x) => `<circle cx="${x}" cy="960" r="88" fill="#3B2350" stroke="${LINE}" stroke-width="9"/><circle cx="${x}" cy="960" r="64" fill="#C98A62" stroke="${LINE}" stroke-width="6"/>${[0, 1, 2, 3].map((k) => `<path d="M${x - 62 * Math.cos((k * Math.PI) / 4)} ${960 - 62 * Math.sin((k * Math.PI) / 4)}L${x + 62 * Math.cos((k * Math.PI) / 4)} ${960 + 62 * Math.sin((k * Math.PI) / 4)}" stroke="${LINE}" stroke-width="8"/>`).join('')}<circle cx="${x}" cy="960" r="17" fill="#3B2350"/>`;
  const stool = (x, s) => `<g transform="translate(${x} 1060) scale(${s})"><path d="M-62 -128L-84 0H-56L-42 -128ZM62 -128L84 0H56L42 -128Z" fill="#C52A49" stroke="${LINE}" stroke-width="7" stroke-linejoin="round"/><path d="M-60 -70H60" stroke="${LINE}" stroke-width="16"/><path d="M-60 -70H60" stroke="#C52A49" stroke-width="7"/><path d="M-78 -160H78L70 -118H-70Z" fill="#F2495E" stroke="${LINE}" stroke-width="7" stroke-linejoin="round"/><path d="M-70 -152H70" stroke="#FFA6A6" stroke-width="7" stroke-linecap="round"/></g>`;
  return svg(1000, 1080, `<defs><radialGradient id="gw">${stops([[0, '#FFE9A0', 0.95], [0.3, '#FFC765', 0.45], [1, '#FF9C4F', 0]])}</radialGradient><linearGradient id="ba" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#51265A'], [1, '#C76A4E']])}</linearGradient><linearGradient id="pt" x1="0" y1="0" x2="1" y2="0">${stops([[0, '#6E6A98'], [0.5, '#D9D9EA'], [0.72, '#FFF7E8'], [1, '#A09BC0']])}</linearGradient><linearGradient id="fp" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#2C9AA0'], [1, '#1C5F7E']])}</linearGradient></defs>
    <rect x="110" y="250" width="780" height="420" fill="url(#ba)" stroke="${LINE}" stroke-width="8"/>
    <g fill="#8E4A4E" stroke="${LINE}" stroke-width="6"><rect x="130" y="440" width="380" height="16"/></g>${mini(196, 390, 0.86)}${mini(196, 362, 0.86)}${mini(300, 390, 0.86)}${mini(404, 390, 0.86)}${mini(404, 362, 0.86)}${mini(404, 334, 0.86)}
    ${bulb(330)}${bulb(690)}
    <path d="M610 470H860V640Q735 668 610 640Z" fill="url(#pt)" stroke="${LINE}" stroke-width="8" stroke-linejoin="round"/><ellipse cx="735" cy="470" rx="125" ry="27" fill="#8A4A3E" stroke="${LINE}" stroke-width="8"/><ellipse cx="735" cy="474" rx="100" ry="17" fill="#E08A44"/><path d="M800 468L880 330" stroke="${LINE}" stroke-width="20" stroke-linecap="round"/><path d="M800 468L880 330" stroke="#D9D9EA" stroke-width="9" stroke-linecap="round"/><path d="M596 520h22M852 520h22" stroke="${LINE}" stroke-width="18" stroke-linecap="round"/>
    <rect x="140" y="482" width="430" height="180" fill="#FFE2B0" opacity="0.28"/>${bundle(210, 612)}${bundle(296, 616)}${bundle(252, 580)}<g stroke="${LINE}" stroke-width="5">${[[390, 612], [428, 618], [466, 610], [410, 586], [448, 588]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="21" fill="#C98A62"/><circle cx="${x + 7}" cy="${y - 7}" r="4" fill="#F3CBA2" stroke="none"/>`).join('')}</g><path d="M510 640q-10 -60 6 -92M528 640q4 -56 22 -84M518 640q0 -60 -22 -76" stroke="#3E9A5B" stroke-width="13" stroke-linecap="round" fill="none"/>
    <rect x="140" y="482" width="430" height="180" fill="none" stroke="${LINE}" stroke-width="8"/><path d="M355 482v180" stroke="${LINE}" stroke-width="6"/><path d="M172 640L262 500M200 640L270 530" stroke="#FFFFFF" stroke-width="9" opacity="0.4" stroke-linecap="round"/>
    <path d="M110 250v420M890 250v420" stroke="${LINE}" stroke-width="34"/><path d="M110 250v420M890 250v420" stroke="${wood}" stroke-width="20"/>
    <path d="M130 90H870L950 268H50Z" fill="#EE4257"/>${awning}<path d="M130 90H400L330 300H50V268Z" fill="${SHADE}" opacity="0.35"/><path d="M112 72H888V104H112Z" fill="${dark}" stroke="${LINE}" stroke-width="7"/>
    ${wheel(250)}${wheel(750)}<rect x="120" y="700" width="760" height="210" fill="url(#fp)" stroke="${LINE}" stroke-width="9"/><g fill="none" stroke="#7FD8CF" stroke-width="5" opacity="0.7"><path d="M146 726H854V884H146Z"/></g>
    <rect x="262" y="738" width="476" height="136" rx="12" fill="#FFF3DC" stroke="${LINE}" stroke-width="8"/><path d="M262 852H738V862Q738 874 726 874H274Q262 874 262 862Z" fill="#D9B7C4"/>
    <path d="M60 654H940V704H60Z" fill="${wood}" stroke="${LINE}" stroke-width="9" stroke-linejoin="round"/><path d="M70 666H930" stroke="#F0A46C" stroke-width="8"/><path d="M120 708H400L330 906H120Z" fill="${SHADE}" opacity="0.3"/>
    ${stool(96, 0.98)}${stool(904, 0.98)}`);
}

/** Soup jumping out of the bowl, one drawing of six. A crown rises, its tips let go of round drops, and all of it falls back */
const splash = (k) => {
  const r = rng(300);
  const [w, h, cx, y0] = [900, 620, 450, 520];
  const grow = [0.5, 0.9, 1, 0.74, 0.34, 0][k], wide = [0.66, 0.82, 0.94, 1.02, 1.1, 1.16][k], fly = [0, 0.16, 0.46, 0.78, 1.08, 1.34][k];
  /** One row of fingers along the rim of the crown. bow = how far the middle of the rim lies below its ends (the far side bows upward) */
  const row = (count, reach, bow, tall, fat, fill) => {
    const pts = [];
    for (let i = 0; i < count; i++) {
      const side = (i / (count - 1)) * 2 - 1;
      const x = cx + side * reach * wide, y = y0 + bow * (1 - side * side);
      const high = tall * (1 - 0.42 * side * side) * (0.72 + r() * 0.5) * grow, lean = side * high * 0.62, tip = fat * (0.5 + r() * 0.16);
      pts.push([x - fat, y], [x - fat * 0.44 + lean * 0.55, y - high * 0.56], [x - tip * 0.5 + lean * 0.86, y - high * 0.84], [x - tip + lean, y - high], [x + lean, y - high - tip], [x + tip + lean, y - high], [x + tip * 0.5 + lean * 0.86, y - high * 0.84], [x + fat * 0.44 + lean * 0.55, y - high * 0.56], [x + fat, y]);
    }
    return `<path d="${curve([...pts, [cx + reach * wide + fat * 1.3, y0 + 26, 1], [cx, y0 + 62 + Math.max(0, bow)], [cx - reach * wide - fat * 1.3, y0 + 26, 1]], true, 0.17)}" fill="${fill}" stroke="${LINE}" stroke-width="7" stroke-linejoin="round"/>`;
  };
  const crown = grow ? `${row(6, 210, -34, 250, 30, '#C25A30')}<ellipse cx="${cx}" cy="${y0 - 2}" rx="${n1(236 * wide)}" ry="34" fill="#8F3B2A"/>${row(7, 250, 26, 215, 32, 'url(#sp)')}` : '';
  const ripples = k > 2 ? `<g fill="none" stroke="#FFE1A6" stroke-width="7" opacity="0.75"><ellipse cx="${cx}" cy="${y0 + 14}" rx="${n1(150 * wide + (k - 3) * 60)}" ry="${n1(24 + (k - 3) * 10)}"/></g>` : '';
  let drops = '';
  for (let i = 0; i < 15; i++) {
    const a = -Math.PI / 2 + (r() - 0.5) * 1.8, v = 250 + r() * 330, s = (11 + r() * 17) * (k > 4 ? 0.8 : 1);
    if (k === 0 || (k === 1 && i % 3)) continue;
    const x = cx + Math.cos(a) * v * (0.4 + fly * 0.9), y = y0 - 150 + Math.sin(a) * v * fly + 330 * fly * fly;
    if (y < 40 || y > y0 - 20 || x < 40 || x > w - 40) continue;
    drops += `<path d="M${n1(x)} ${n1(y - s * 1.5)}C${n1(x + s * 0.5)} ${n1(y - s * 0.6)} ${n1(x + s)} ${n1(y - s * 0.1)} ${n1(x + s)} ${n1(y + s * 0.35)}A${n1(s)} ${n1(s)} 0 1 1 ${n1(x - s)} ${n1(y + s * 0.35)}C${n1(x - s)} ${n1(y - s * 0.1)} ${n1(x - s * 0.5)} ${n1(y - s * 0.6)} ${n1(x)} ${n1(y - s * 1.5)}Z" fill="#F29A45" stroke="${LINE}" stroke-width="5"/><circle cx="${n1(x + s * 0.3)}" cy="${n1(y)}" r="${n1(s * 0.24)}" fill="#FFF0CB"/>`;
  }
  return svg(w, h, `<defs><linearGradient id="sp" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#FFC878'], [0.55, '#EE9145'], [1, '#D06A34']])}</linearGradient></defs>${ripples}${crown}${drops}`);
};
for (let i = 0; i < 6; i++) pieces[`splash_${i + 1}`] = () => splash(i);
for (let i = 0; i < 4; i++) pieces[`birds_${i + 1}`] = () => birds(i);
