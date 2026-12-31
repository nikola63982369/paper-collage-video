// Small helpers to draw with code: a random number that is the same every time, soft curves through points, and clouds
export const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const n = (v) => Number(v.toFixed(1));
/** A soft curve through points. A point written as [x, y, 1] is a corner */
export const curve = (points, closed = true, k = 1 / 6) => {
  const at = (i) => points[closed ? (i + points.length) % points.length : Math.min(points.length - 1, Math.max(0, i))];
  let d = `M${n(at(0)[0])} ${n(at(0)[1])}`;
  for (let i = 0; i < points.length - (closed ? 0 : 1); i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const c1 = p1[2] ? p1 : [p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k];
    const c2 = p2[2] ? p2 : [p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k];
    d += `C${n(c1[0])} ${n(c1[1])} ${n(c2[0])} ${n(c2[1])} ${n(p2[0])} ${n(p2[1])}`;
  }
  return d + (closed ? 'Z' : '');
};
const circles = (list) => list.map(([x, y, r]) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}"/>`).join('');

/** A towering cloud. Every lump is bright and sharp on the side of the light, and melts into the cloud on the other side.
 *  towers = [x, height, width] in parts of the picture. tones = [shadow, body, light, brightest, haze at the foot] */
export const cumulus = ({ id, w, h, seed, towers, tones, light = [0.72, -0.7], base = 0.9, size = 1 }) => {
  const r = rng(seed);
  const lumps = [];
  for (const [tx, th, tw] of towers) {
    const lean = (r() - 0.5) * 0.1 * w;
    for (let y = 0; y < th * h; ) {
      const up = y / (th * h);
      const half = ((tw * w) / 2) * Math.sqrt(1 - up ** 1.6 * 0.88) * (0.84 + r() * 0.32);
      const rad = tw * w * (0.25 - up * 0.08) * (0.8 + r() * 0.4) * size;
      const count = Math.max(2, Math.round((half * 2) / (rad * 1.25)));
      for (let i = 0; i < count; i++) {
        const side = (i / (count - 1)) * 2 - 1;
        lumps.push([tx * w + lean * up + side * Math.max(0, half - rad * 0.4) + (r() - 0.5) * rad * 0.6, base * h - y + side ** 2 * rad * 0.7 + (r() - 0.5) * rad * 0.6, rad * (1 - Math.abs(side) * 0.3) * (0.85 + r() * 0.35), up]);
      }
      y += rad * 0.7;
    }
  }
  lumps.sort((p, q) => p[1] - q[1]);
  let body = '', paint = '';
  for (const [x, y, rad, up] of lumps) {
    body += `<circle cx="${n(x)}" cy="${n(y)}" r="${n(rad * 1.02)}"/>`;
    paint += `<circle cx="${n(x)}" cy="${n(y)}" r="${n(rad)}" fill="url(#${id}-big)"/>`;
    // Small lumps along the edge that faces the light
    const facing = Math.atan2(light[1], light[0]);
    const many = 5 + Math.round(r() * 3);
    for (let i = 0; i < many; i++) {
      const a = facing + ((i / (many - 1)) * 2 - 1) * 1.75 + (r() - 0.5) * 0.35;
      const s = rad * (0.24 + r() * 0.24);
      const [cx, cy] = [x + Math.cos(a) * rad * 0.8, y + Math.sin(a) * rad * 0.8];
      body += `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(s)}"/>`;
      paint += `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(s)}" fill="url(#${id}-small)" opacity="${(0.55 + up * 0.45).toFixed(2)}"/>`;
    }
  }
  const [gx, gy] = [0.5 + light[0] * 0.42, 0.5 + light[1] * 0.42];
  const grad = (name, list) => `<radialGradient id="${id}-${name}" cx="${gx}" cy="${gy}" r="0.98">${list.map(([o, c, op]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${op}"/>`).join('')}</radialGradient>`;
  return `
  <defs>
    ${grad('big', [[0, tones[3], 1], [0.2, tones[3], 1], [0.42, tones[2], 1], [0.7, tones[1], 0.85], [1, tones[1], 0]])}
    ${grad('small', [[0, tones[3], 1], [0.34, tones[3], 1], [0.62, tones[2], 0.8], [1, tones[2], 0]])}
    <filter id="${id}-paint" x="-3%" y="-3%" width="106%" height="106%"><feTurbulence type="fractalNoise" baseFrequency="0.013" numOctaves="4" seed="${seed}" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="54" result="d"/><feGaussianBlur in="d" stdDeviation="0.8"/></filter>
    <linearGradient id="${id}-fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="${base - 0.16}" stop-color="#fff"/><stop offset="${Math.min(0.995, base + 0.06)}" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <linearGradient id="${id}-low" x1="0" y1="0" x2="0" y2="1"><stop offset="0.1" stop-color="${tones[4]}" stop-opacity="0"/><stop offset="${base - 0.05}" stop-color="${tones[4]}" stop-opacity="0.92"/></linearGradient>
    <mask id="${id}-mask"><rect width="${w}" height="${h}" fill="url(#${id}-fade)"/></mask>
    <mask id="${id}-shape"><g filter="url(#${id}-paint)" fill="#fff">${body}</g></mask>
  </defs>
  <g mask="url(#${id}-mask)"><g filter="url(#${id}-paint)"><g fill="${tones[0]}">${body}</g>${paint}</g><g mask="url(#${id}-shape)"><rect width="${w}" height="${h}" fill="url(#${id}-low)"/></g></g>`;
};
