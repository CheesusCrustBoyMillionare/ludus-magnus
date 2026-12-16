'use strict';
// The graphics card's part in the pictures (WebGL). A picture is painted in square dots on an ordinary canvas by its own
// script, and when it is done it is handed here (sceneShade) with what was said of it while it was painted: where its
// words are (shadeWord), where there is fire and water in it (shadeHeat, shadeWater; shadeWash for a map that keeps a
// sheet of its water), what blows have just landed (shadeRing), and what hour and weather it stands in (shadeMood).
// The card then goes over the finished picture, and what it makes of it is laid back on the canvas it came from:
//   smooth   the corners are taken off the stairs of a slope (off until it is asked for)
//   bend     the picture itself bends: hot air swims over a fire, water slides in its bed, and a heavy blow pushes a ring out through the air
//   glow     what is bright in the picture, a flame above all, spills its light on what is round it, most of all after dark
//   mood     the colours are turned a little to the hour, the season and the weather, the corners darkened, and a little grain laid on
//   mirror   still water shows what stands in it and over it, upside down
// Each has a switch in Settings (shadeFlip), kept on this browser for every campaign. The last four are on until they are
// switched off. Where there is no card to do it the pictures stay as they are painted; and where the "card" is only a
// program standing in for one, which is slow, it is put to nothing the player has not asked for himself.
const SHADES = ['smooth', 'glow', 'bend', 'mood', 'mirror'];
const shadeOn = { smooth: false, glow: true, bend: true, mood: true, mirror: true, asked: {} };
let shadeGL = null;      // the card's side of it, once it has been wanted: false when it cannot be had
// What was chosen on this browser before (main.js asks, as the page is made). Whoever has asked the browser for less
// movement has no bending until he switches it on.
function shadeRead() {
  for (const k of SHADES) { const v = localStorage.getItem('ludus-magnus-' + k); if (v === '1' || v === '0') { shadeOn[k] = v === '1'; shadeOn.asked[k] = true; } }
  if (!shadeOn.asked.bend && typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) shadeOn.bend = false;
}
// A switch in Settings is turned.
function shadeFlip(k) {
  shadeOn[k] = !shadeOn[k]; shadeOn.asked[k] = true;
  try { localStorage.setItem('ludus-magnus-' + k, shadeOn[k] ? '1' : '0'); } catch (e) { /* storage unavailable */ }
}

// ---------- what a picture says of itself as it is painted ----------
// Words are left as they are written, since a letter is all corners and is not to swim or to shine: whatever writes on a
// picture says where (shadeWord, from provText in province.js), and no pass touches the first 32 of those places.
const shadeWords = [];      // where words were written since the card last went over their canvas: [canvas, left, top, right, bottom] in its own pixels
function shadeWord(ctx, x, y, w, h) {
  if (shadeGL === false || !(shadeOn.smooth || shadeOn.glow || shadeOn.bend || shadeOn.mirror) || !ctx.getTransform) return;
  if (shadeWords.length > 400) shadeWords.length = 0;      // (words on a canvas the card never goes over: forgotten)
  const m = ctx.getTransform();
  shadeWords.push([ctx.canvas, m.a * (x - 1) + m.e, m.d * (y - 1) + m.f, m.a * (x + w + 1) + m.e, m.d * (y + h + 1) + m.f]);
}
// The air of the picture that is being painted, in the pixels of its canvas: taken up, and forgotten, when it is handed over.
const shadeAir = { heat: [], water: [], rings: [], pool: null, wash: null };
const shadeBends = ctx => shadeOn.bend && shadeGL !== false && !!ctx.getTransform;
// A fire: the air over it swims. x is its middle and y its foot, in the painter's own measure; the hot air stands w wide
// and h high over that, and k is how hot (a flame that is half alight, painted half clear, is half as hot).
function shadeHeat(ctx, x, y, w, h, k) {
  k = Math.min(1, (k === undefined ? 1 : k) * ctx.globalAlpha);
  if (!shadeBends(ctx) || shadeAir.heat.length >= 24 || !(k > 0.02)) return;
  const m = ctx.getTransform();
  shadeAir.heat.push([m.a * x + m.e, m.d * y + m.f, m.a * w, m.d * h, k]);
}
// Water lying there, from x, y, w wide and h high: it slides in its bed, a row one way and the next the other. round: a
// pond, as wide and as high as that. Whatever stands in the water, of another colour, is left standing still.
function shadeWater(ctx, x, y, w, h, round, k) {
  if (!shadeBends(ctx) || shadeAir.water.length >= 2400) return;
  const m = ctx.getTransform();
  shadeAir.water.push([m.a * x + m.e, m.d * y + m.f, m.a * (x + w) + m.e, m.d * (y + h) + m.f, !!round, k === undefined ? 1 : k]);
}
// The map of the province does not say its water a piece at a time. It keeps a sheet of all of it, made when the land
// was painted, and hands over what of that sheet is in view (province.js, provWash): wet, w dots to a row and h rows
// from the top of the picture, a dot of it to a dot of the picture, and at each how freely the water moves there (0:
// no water; 255: as the water of a place does). ox, oy: where the top left dot of the picture is on the land, so that
// each reach of water keeps its own motion while the view goes over it.
function shadeWash(ctx, wet, w, h, ox, oy) {
  if (!shadeBends(ctx)) return;
  shadeAir.wash = { cv: ctx.canvas, wet, w, h, ox: ox || 0, oy: oy || 0 };
}
// Still water mirrors what stands over it, where a picture keeps a sheet of what stands in it (a place: places.js). It
// hands over two sheets, w dots to a row and h rows from the top of the picture, a dot of each to a dot of the picture:
// feet, the row on which whatever is painted at the dot stands (0 for the ground and for what is far off), and pool,
// which is 0 where there was never water; where something has been painted over the water or has come to stand in
// it, 1 and as many more as the thing goes on down under that dot, to where it stands in the water, up to 126; 127
// at a dot that was never water but is of a thing nearer than the water's far shore; and at a dot of
// water 128, with 64 more where it moves freely (the sea, a stream), and, where the water goes back to the end of the
// ground so that the far shore is seen in it, one more than the rows the dot lies under where that water begins, up
// to 62. (The sheets are read when the picture is handed over.)
function shadeMirror(ctx, feet, pool, w, h) {
  if (!shadeOn.mirror || shadeGL === false || !ctx.getTransform) return;
  const m = ctx.getTransform();
  shadeAir.pool = { cv: ctx.canvas, feet, pool, w, h, x: m.e, y: m.f, unit: m.a };
}
// A blow has landed at x, y: a ring in the air, r from there just now, pushes what is seen through it outward by k dots.
function shadeRing(ctx, x, y, r, k) {
  if (!shadeBends(ctx) || shadeAir.rings.length >= 4 || !(k > 0)) return;
  const m = ctx.getTransform();
  shadeAir.rings.push([m.a * x + m.e, m.d * y + m.f, m.a * r, k]);
}
// The hour and the weather the picture stands in: how dark it is (0 to 1), how much cloud is over it, how hard it rains,
// how white the day is with snow, the season (0 spring to 3 winter), and whether it is under a roof, where no weather comes.
const shadeHour = { night: 0, over: 0, rain: 0, snow: 0, season: 0, indoor: 0 };
function shadeMood(night, over, rain, snow, season, indoor) {
  const u = v => Math.max(0, Math.min(1, +v || 0));
  shadeHour.night = u(night); shadeHour.over = u(over); shadeHour.rain = u(rain); shadeHour.snow = u(snow); shadeHour.season = season | 0; shadeHour.indoor = indoor ? 1 : 0;
}
// What the mood makes of that: the colour laid on the shadows and the one laid on the lights, how much colour is left in
// the picture, how far dark and light are drawn apart, how much of a haze is laid over all of it and of what colour,
// how dark the corners go, and how much grain.
function shadeLook(h) {
  const out = 1 - h.indoor, n = h.night, o = h.over * out, r = h.rain * out, w = h.snow * out, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  // by day the shadows are a little cold and the lights a little warm, as the sun leaves them; after dark the shadows are
  // blue and the lights are whatever lamp is lit; under a roof both are warm
  const dark = mix(mix([0.96, 0.985, 1.045], [0.89, 0.95, 1.11], n), [1.02, 0.975, 0.94], h.indoor);
  let light = mix(mix([1.035, 1.012, 0.965], [1.02, 1.0, 0.97], n), [1.04, 1.0, 0.945], h.indoor);
  // the season, out of doors and by day: summer is gold, autumn amber, winter cold, and spring as it is painted
  const se = [[1, 1, 1], [1.02, 1.008, 0.965], [1.035, 0.995, 0.94], [0.96, 0.99, 1.045]][h.season] || [1, 1, 1], sk = out * (1 - 0.6 * n);
  light = light.map((v, i) => v * (1 + (se[i] - 1) * sk));
  return {
    dark, light,
    sat: 1.07 - 0.04 * n + ([0.02, 0.06, 0.04, -0.08][h.season] || 0) * out - 0.2 * o - 0.1 * r - 0.06 * w,      // cloud and rain take the colour out of a day
    curve: 0.2 * (1 - 0.7 * o),                                                                                // and its depth
    lift: 0.03 * o + 0.05 * r + 0.03 * w, fog: mix([0.62, 0.66, 0.72], [0.16, 0.2, 0.3], n),                    // rain and snow stand in the air between
    vig: 0.16 + 0.1 * Math.max(n, h.indoor * 0.6), grain: 0.006 + 0.005 * n,
  };
}

// ---------- the card's programs ----------
const SHADE_HEAD = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;
// Smoothed edges. A picture is painted in square dots, each a whole number of the canvas's own pixels wide (unit), and a
// slope in it is a stair. Where the dot beside a dot and the dot over or under it are of one colour that is not its own,
// and the stair goes on past either of them, that colour is carried half way across the corner between them, so that a
// stair of one dot a step comes out a straight line. A dot standing alone, the end of a line and the square corner of a
// wall are left as they are, and so is anything painted smaller than the dots.
const SMOOTH_FRAG = SHADE_HEAD + `uniform sampler2D tex; uniform vec2 res; uniform float unit; uniform vec4 keep[32]; uniform int kept;
vec3 at(vec2 p) { return texture2D(tex, p / res).rgb; }
bool same(vec3 a, vec3 b) { return distance(a, b) < 0.07; }
void main() {
  vec2 p = gl_FragCoord.xy, cell = floor(p / unit), f = fract(p / unit), mid = (cell + 0.5) * unit;
  vec3 src = at(p), E = at(mid);
  gl_FragColor = vec4(src, 1.0);
  if (!same(src, E)) return;
  for (int i = 0; i < 32; i++) { if (i >= kept) break; vec4 k = keep[i]; if (p.x >= k.x && p.x <= k.z && p.y >= k.y && p.y <= k.w) return; }
  vec2 s = vec2(f.x < 0.5 ? -1.0 : 1.0, f.y < 0.5 ? -1.0 : 1.0), d = vec2(f.x < 0.5 ? f.x : 1.0 - f.x, f.y < 0.5 ? f.y : 1.0 - f.y);
  if (d.x + d.y > 0.5 + 1.0 / unit) return;
  vec3 H = at(mid + vec2(s.x, 0.0) * unit), V = at(mid + vec2(0.0, s.y) * unit);
  if (!same(H, V) || same(H, E)) return;
  vec2 corner = mid + 0.5 * s * unit;
  if (!same(H, at(corner + vec2(0.25 * s.x, -0.25 * s.y) * unit)) || !same(V, at(corner + vec2(-0.25 * s.x, 0.25 * s.y) * unit))) return;
  if (same(H, at(mid + vec2(s.x, -s.y) * unit)) && same(H, at(mid + vec2(-s.x, s.y) * unit))) return;
  gl_FragColor = vec4(mix(src, H, clamp((0.5 - d.x - d.y) * unit * 0.7 + 0.5, 0.0, 1.0)), 1.0);
}`;
// Glow, first: the light there is in the picture, a dot of this sheet to a dot of the picture. A dot gives light by how
// bright it is over thr, and a warm one (a flame, a lit window) more than a white one (a wall in the sun, snow).
const BRIGHT_FRAG = SHADE_HEAD + `uniform sampler2D tex; uniform vec2 res; uniform float unit, thr; uniform vec4 keep[32]; uniform int kept;
void main() {
  vec2 p = (floor(gl_FragCoord.xy) + 0.5) * unit;
  gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
  for (int i = 0; i < 32; i++) { if (i >= kept) break; vec4 k = keep[i]; if (p.x >= k.x && p.x <= k.z && p.y >= k.y && p.y <= k.w) return; }
  vec3 c = texture2D(tex, p / res).rgb;
  float l = dot(c, vec3(0.299, 0.587, 0.114)), warm = clamp((c.r - c.b) * 1.8, 0.0, 1.0);
  gl_FragColor = vec4(c * smoothstep(thr, thr + 0.24, l) * (0.35 + 0.65 * warm), 1.0);
}`;
// Then that light is spread, along the rows and then down the columns (by: one step that way, in the sheet's own measure).
const BLUR_FRAG = SHADE_HEAD + `uniform sampler2D tex; uniform vec2 low, by;
void main() {
  vec2 uv = gl_FragCoord.xy / low;
  vec3 s = texture2D(tex, uv).rgb * 0.227027;
  s += (texture2D(tex, uv + by * 1.384615).rgb + texture2D(tex, uv - by * 1.384615).rgb) * 0.316216;
  s += (texture2D(tex, uv + by * 3.230769).rgb + texture2D(tex, uv - by * 3.230769).rgb) * 0.070270;
  gl_FragColor = vec4(s, 1.0);
}`;
// The water's looking-glass. This pass goes over the two sheets a place has handed in (shadeMirror: tex is its pool),
// a dot of its own sheet to a dot of the picture and the top row first, and says of each dot of water how many dots
// it lies under the edge of what is seen in it (red: that and one more, nothing where nothing is seen) and how plainly
// it is seen there (green: less the further down, and less in water that moves freely). It looks up the picture from
// the dot, and the nearest thing is the one that is seen. Somebody, or a thing that has said its foot, is turned over
// about his foot: the dot of him j dots and one over it lies in the water j dots under it (not one whose foot is
// beyond the far shore, where the ground has ended: he is up on something, a man at the door of a hut on stilts). A thing that stands in the
// water with no foot said (it was painted over the water: a pillar, a boat, a duck) is turned over about the lowest
// of it, which its lower edge knows (pool), with whoever stands on it; a line one dot deep, a rope or the white of a
// wave, is too slight to be seen. Where none of these is, the far shore is seen with all that is over it, if the
// water has one; and where a nearer thing stands before that part of the shore, a mast or a rib, the shore beside it
// is seen in its stead (blue: how many dots to one side, from 128). The ground beyond a pond lies flat and is not
// seen in the pond; water that shows under a thing, between its legs, has none of the thing in it and none of the
// shore, and is left as it is painted, dark under a hut; and what stands nearer than a dot of water hides what is
// behind it.
const MIRROR_FRAG = SHADE_HEAD + `uniform sampler2D tex, feet; uniform vec2 dots;
float pool(vec2 g) { return floor(texture2D(tex, (g + 0.5) / dots).r * 255.0 + 0.5); }
float foot(vec2 g) { return floor(texture2D(feet, (g + 0.5) / dots).r * 255.0 + 0.5); }
void main() {
  vec2 g = floor(gl_FragCoord.xy);
  gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
  float me = pool(g), j = -1.0, side = 0.0, shore = mod(me, 64.0);
  if (me < 128.0) return;
  bool wet = true, hid = false;      // (wet: the dot under the one that is looked at is water; hid: this dot shows under a thing that stands nearer)
  for (int i = 1; i <= 72; i++) {
    vec2 a = vec2(g.x, g.y - float(i));
    if (a.y < 0.0) break;
    float s = pool(a);
    if (s >= 128.0) { wet = true; continue; }
    float f = foot(a);
    if (f > 0.0) { if (2.0 * f == g.y + a.y + 1.0 && (shore == 0.0 || g.y - f < shore)) { j = g.y - f; break; } wet = false; continue; }
    if (wet && s > 0.0 && s < 127.0) {
      float n = float(i) - s;      // (so far under where the thing stands in the water)
      vec2 b = vec2(g.x, g.y - 2.0 * n - 1.0);
      if (n < 0.0) hid = true;
      else if (a.y >= 1.0 && pool(a - vec2(0.0, 1.0)) < 128.0 && b.y >= 0.0 && pool(b) < 128.0 && foot(b) <= g.y) { j = n; break; }
    }
    wet = false;
  }
  if (j < 0.0 && !hid && shore > 0.0) {      // the far shore, n rows over where the water begins: there, or as near to one side of there as it shows
    float n = shore - 1.0;
    vec2 b = vec2(g.x, g.y - 2.0 * n - 1.0);
    if (b.y >= 0.0) for (int i = 0; i <= 24; i++) {
      float t = float((i + 1) / 2) * (mod(float(i), 2.0) < 1.0 ? 1.0 : -1.0);
      if (b.x + t < 0.0 || b.x + t >= dots.x) continue;
      if (pool(b + vec2(t, 0.0)) == 0.0 && foot(b + vec2(t, 0.0)) <= g.y) { j = n; side = t; break; }
    }
  }
  if (j >= 0.0) gl_FragColor = vec4((j + 1.0) / 255.0, clamp(1.0 - j / 40.0, 0.0, 1.0) * (mod(me, 128.0) >= 64.0 ? 0.4 : 0.56), (side + 128.0) / 255.0, 1.0);
}`;
// And the picture is put together: each dot is looked for where the air has carried it (air: red where water lies, green
// by how hot the air is; wash: the water of a map, as its own sheet has it, which begins at `from` on the land it is a
// view of; ring: a blow's ring, its middle, how far out it is and how hard it pushes), what is seen in the
// water is laid on the water (mir: the sheet of the pass above, for a picture of `dots` dots that begins at org), the
// spread light is laid over it, and the mood on that (see shadeLook).
const LAST_FRAG = SHADE_HEAD + `uniform sampler2D tex, glow, air, mir, wash; uniform vec2 res, dots, org, from; uniform float unit, time, glowK, airOn, washOn, ringOn, mirOn, moodOn, grain;
uniform vec4 ring[4]; uniform vec4 keep[32]; uniform int kept; uniform vec3 dark, light, fog; uniform vec4 look;
const vec3 LUMA = vec3(0.299, 0.587, 0.114);
vec3 at(vec2 q) { return texture2D(tex, q / res).rgb; }
void main() {
  vec2 p = gl_FragCoord.xy, q = p, d = p / unit;
  float wet = 0.0;
  bool word = false;
  if (airOn + washOn + ringOn + mirOn > 0.0) {
    for (int i = 0; i < 32; i++) { if (i >= kept) break; vec4 k = keep[i]; if (p.x >= k.x && p.x <= k.z && p.y >= k.y && p.y <= k.w) { word = true; break; } }
    if (!word && airOn > 0.0) {
      vec4 a = texture2D(air, p / res);
      wet = a.r;
      q.x += unit * a.g * 0.8 * sin(d.y * 0.95 - time * 6.5 + 1.7 * sin(d.x * 0.31 + time * 1.3));
      q.y += unit * a.g * 0.3 * sin(d.x * 0.8 + time * 4.3);
    }
    if (!word && washOn > 0.0) wet = max(wet, texture2D(wash, p / res).r);
    if (wet > 0.0) {
      vec2 w = d + from;      // (where the dot is on the land, on a map; in a place, in the picture)
      q.x += unit * wet * (0.6 * sin(w.y * 1.9 + time * 1.6) + 0.35 * sin(w.y * 0.83 - time * 1.05 + w.x * 0.07));
      q.y += unit * wet * (0.45 * sin(w.x * 0.42 + time * 1.4 + w.y * 0.6) + 0.25 * sin(w.x * 0.17 - time * 0.9));
    }
    if (!word && ringOn > 0.0) for (int i = 0; i < 4; i++) {
      vec4 g = ring[i]; if (g.w <= 0.0) continue;
      vec2 v = p - g.xy; float r = length(v) + 0.001, e = (r - g.z) / (unit * 4.0);
      q -= v / r * unit * g.w * exp(-e * e);
    }
  }
  vec3 c = at(q);
  if (wet > 0.02) { vec3 own = at(p); if (distance(own, c) > 0.28) c = own; }
  if (mirOn > 0.0 && !word) {      // (t: where this is among the dots of the picture, from its top, a row of the water a little to one side of the next as it moves)
    vec2 t = vec2(p.x + unit * wet * (0.9 * sin(d.y * 1.7 + time * 1.9) + 0.5 * sin(d.y * 0.61 - time * 1.3)) - org.x, res.y - p.y - org.y) / unit, g = floor(t);
    if (g.x >= 0.0 && g.y >= 0.0 && g.x < dots.x && g.y < dots.y) {
      vec4 m = texture2D(mir, (g + 0.5) / dots);
      if (m.r > 0.0) {
        vec2 s = vec2(t.x + floor(m.b * 255.0 + 0.5) - 128.0, g.y + 2.0 - 2.0 * floor(m.r * 255.0 + 0.5) - fract(t.y)) * unit + org;
        c = mix(c, at(vec2(s.x, res.y - s.y)) * vec3(0.82, 0.88, 0.92), m.g * mirOn);
      }
    }
  }
  if (glowK > 0.0) { vec3 g = min(texture2D(glow, p / res).rgb * glowK, 1.0); c = 1.0 - (1.0 - c) * (1.0 - g); }
  if (moodOn > 0.0) {
    c *= mix(dark, light, smoothstep(0.1, 0.8, dot(c, LUMA)));
    c = mix(vec3(dot(c, LUMA)), c, look.x);
    c = clamp(c, 0.0, 1.0);
    c = mix(c, c * c * (3.0 - 2.0 * c), look.y);
    c = mix(c, fog, look.z);
    vec2 v = (p / res - 0.5) * vec2(1.0, 0.86);
    c *= 1.0 - look.w * smoothstep(0.3, 0.76, length(v));
    vec2 cell = floor(d) + floor(time * 11.0) * vec2(17.0, 29.0);
    c += (fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * grain;
  }
  gl_FragColor = vec4(c, 1.0);
}`;
function shadeStart() {
  const want = { alpha: false, antialias: false, depth: false, stencil: false };
  let cv = document.createElement('canvas'), gl = cv.getContext('webgl', Object.assign({ failIfMajorPerformanceCaveat: true }, want)), soft = false;
  if (!gl) { cv = document.createElement('canvas'); gl = cv.getContext('webgl', want); soft = true; }      // (no card, but a program that does a card's work, slowly)
  if (!gl || typeof gl.getParameter !== 'function' || !gl.getParameter(gl.VERSION)) return null;
  const sh =(kind, src) => { const s = gl.createShader(kind); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const vs = sh(gl.VERTEX_SHADER, 'attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }');
  // a program, with the places of whatever it is told (u)
  const prog = frag => {
    const pr = gl.createProgram(), u = {};
    gl.attachShader(pr, vs); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, frag)); gl.bindAttribLocation(pr, 0, 'a'); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    for (let i = 0, n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS); i < n; i++) { const name = gl.getActiveUniform(pr, i).name; u[name.split('[')[0]] = gl.getUniformLocation(pr, name); }
    return { pr, u };
  };
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);      // one triangle that covers the picture
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const tex = soft2 => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, soft2 ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_MAG_FILTER, soft2 ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  const sheet = soft2 => ({ tex: tex(soft2), fb: gl.createFramebuffer(), w: 0, h: 0 });      // a sheet the card paints on, to be read from in the next pass
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  const air = document.createElement('canvas');
  let mirror = null; try { mirror = prog(MIRROR_FRAG); } catch (e) { console.error(e); }      // (the one program with long loops in it: a card that will not have it keeps the rest, and its water is as it is painted)
  cv.addEventListener('webglcontextlost', () => { if (shadeGL && shadeGL.cv === cv) shadeGL = null; });      // (the card was taken away: it is asked for afresh at the next picture)
  return { cv, gl, soft, smooth: prog(SMOOTH_FRAG), bright: prog(BRIGHT_FRAG), blur: prog(BLUR_FRAG), last: prog(LAST_FRAG), mirror, src: tex(false), airTex: tex(true), wash: tex(false), feet: tex(false), pool: tex(false), full: sheet(false), lowA: sheet(true), lowB: sheet(true), map: sheet(false),
    air, airCtx: air.getContext('2d', { willReadFrequently: true }), rects: new Float32Array(128), rings: new Float32Array(16) };
}
// The air of the picture as a sheet for the card, a dot of it to a dot of the picture: red where water lies, green by how hot the air is.
function shadeAirSheet(S, unit, lw, lh) {
  const a = S.air, c = S.airCtx;
  if (a.width !== lw || a.height !== lh) { a.width = lw; a.height = lh; }
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.fillStyle = '#000'; c.fillRect(0, 0, lw, lh);
  c.setTransform(1 / unit, 0, 0, 1 / unit, 0, 0); c.globalCompositeOperation = 'lighter';
  for (const [x0, y0, x1, y1, round, k] of shadeAir.water) {
    c.fillStyle = 'rgba(255,0,0,' + k.toFixed(3) + ')';
    if (round) { c.beginPath(); c.ellipse((x0 + x1) / 2, (y0 + y1) / 2, Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, 0, 0, 7); c.fill(); } else c.fillRect(x0, y0, x1 - x0, y1 - y0);
  }
  for (const [x, y, w, h, k] of shadeAir.heat) {      // hottest a little over the fire, and gone at the top of the column and at its sides
    c.save(); c.translate(x, y - h * 0.42); c.scale(w * 0.5, h * 0.58);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, 'rgba(0,255,0,' + k.toFixed(3) + ')'); g.addColorStop(0.55, 'rgba(0,255,0,' + (k * 0.45).toFixed(3) + ')'); g.addColorStop(1, 'rgba(0,255,0,0)');
    c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore();
  }
}
// The pass itself, over a canvas whose picture has just been painted with `unit` of its pixels to a dot. smooth: it is a
// picture all of square dots, and the corners may be taken off its stairs where that has been asked for.
function sceneShade(cv, unit, smooth) {
  const A = shadeAir, done = () => { A.heat.length = A.water.length = A.rings.length = 0; A.pool = A.wash = null; };
  smooth = !!smooth && shadeOn.smooth && unit >= 2;
  if (shadeGL === false || typeof document === 'undefined' || !(unit >= 1) || !(smooth || shadeOn.glow || shadeOn.bend || shadeOn.mood || shadeOn.mirror)) return done();
  try {
    if (!shadeGL) {
      shadeGL = shadeStart() || false;
      if (!shadeGL) return done();
      if (shadeGL.soft) for (const k of SHADES) if (!shadeOn.asked[k]) shadeOn[k] = false;
    }
    const S = shadeGL, gl = S.gl, out = S.cv, W = cv.width, H = cv.height, glow = shadeOn.glow, mood = shadeOn.mood;
    const airOn = shadeOn.bend && (A.heat.length || A.water.length) ? 1 : 0, ringOn = shadeOn.bend && A.rings.length ? 1 : 0;
    const P = shadeOn.mirror && S.mirror && A.pool && Math.abs(A.pool.unit - unit) < 0.01 && (A.pool.cv === cv || (A.pool.cv.width === W && A.pool.cv.height === H)) ? A.pool : null;      // (the sheets of this picture, and of no other)
    const Q = shadeOn.bend && A.wash && A.wash.cv === cv && A.wash.w * unit === W && A.wash.h * unit === H ? A.wash : null;      // (a map's sheet of its water, likewise)
    if (gl.isContextLost() || !(smooth || glow || mood || airOn || ringOn || P || Q)) return done();
    if (out.width !== W || out.height !== H) { out.width = W; out.height = H; }
    const size = (t, w, h) => { if (t.w === w && t.h === h) return; t.w = w; t.h = h; gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0); };
    const bind = (n, t) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, t); };
    // one pass: with program P, reading the sheet `from`, onto the sheet `to` (or, with none, onto the card's own canvas)
    const run = (P, from, to, w, h, tell) => { gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fb : null); gl.viewport(0, 0, w, h); gl.useProgram(P.pr); bind(0, from); gl.uniform1i(P.u.tex, 0); tell(P.u); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    let n = 0;      // the words on this canvas, in the card's own reckoning (from the foot of the picture up)
    for (let i = shadeWords.length - 1; i >= 0; i--) { const w = shadeWords[i]; if (w[0] !== cv && (w[0].width !== W || w[0].height !== H)) continue; shadeWords.splice(i, 1);      // (its own, or the sheet of its size that it was painted on before it was shown)
      if (n < 32) { S.rects.set([w[1], H - w[4], w[3], H - w[2]], n * 4); n++; } }
    const words = u => { gl.uniform4fv(u.keep, S.rects); gl.uniform1i(u.kept, n); };
    bind(0, S.src); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, cv);
    let pic = S.src;
    const only = smooth && !(glow || mood || airOn || ringOn || P || Q);      // (nothing but the smoothing is wanted: it goes straight to the card's canvas)
    if (smooth) { if (!only) size(S.full, W, H); run(S.smooth, pic, only ? null : S.full, W, H, u => { gl.uniform2f(u.res, W, H); gl.uniform1f(u.unit, unit); words(u); }); pic = S.full.tex; }
    if (!only) {
      const lw = Math.ceil(W / unit), lh = Math.ceil(H / unit), dim = Math.max(shadeHour.night, shadeHour.indoor * 0.6);
      if (glow) {      // the light of the picture, and that spread twice: close about what is bright, and then wide
        size(S.lowA, lw, lh); size(S.lowB, lw, lh);
        run(S.bright, pic, S.lowA, lw, lh, u => { gl.uniform2f(u.res, W, H); gl.uniform1f(u.unit, unit); gl.uniform1f(u.thr, 0.74 - 0.24 * dim); words(u); });
        for (const far of [1, 2.4]) {
          run(S.blur, S.lowA.tex, S.lowB, lw, lh, u => { gl.uniform2f(u.low, lw, lh); gl.uniform2f(u.by, far / lw, 0); });
          run(S.blur, S.lowB.tex, S.lowA, lw, lh, u => { gl.uniform2f(u.low, lw, lh); gl.uniform2f(u.by, 0, far / lh); });
        }
      }
      if (airOn) { shadeAirSheet(S, unit, lw, lh); bind(2, S.airTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, S.air); }
      if (Q) { bind(4, S.wash); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, Q.w, Q.h, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, Q.wet); }      // (as it is kept, the top row first: the card turns it over as it takes it, like a picture)
      if (ringOn) { S.rings.fill(0); A.rings.forEach((r, i) => S.rings.set([r[0], H - r[1], r[2], r[3]], i * 4)); }
      if (P) {      // the water's looking-glass: the two sheets as they are kept, the top row first, and what each dot of water shows
        size(S.map, P.w, P.h); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        bind(0, S.pool); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, P.w, P.h, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, P.pool);
        bind(3, S.feet); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, P.w, P.h, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, P.feet);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        run(S.mirror, S.pool, S.map, P.w, P.h, u => { gl.uniform2f(u.dots, P.w, P.h); gl.uniform1i(u.feet, 3); });
      }
      const L = mood ? shadeLook(shadeHour) : null;
      run(S.last, pic, null, W, H, u => {
        gl.uniform2f(u.res, W, H); gl.uniform1f(u.unit, unit); gl.uniform1f(u.time, (performance.now() / 1000) % 3600); words(u);
        gl.uniform1f(u.glowK, glow ? 0.5 + 0.4 * dim : 0); if (glow) { bind(1, S.lowA.tex); gl.uniform1i(u.glow, 1); }
        gl.uniform1f(u.airOn, airOn); if (airOn) { bind(2, S.airTex); gl.uniform1i(u.air, 2); }
        gl.uniform1f(u.washOn, Q ? 1 : 0); gl.uniform2f(u.from, Q ? Q.ox : 0, Q ? -Q.oy : 0); if (Q) { bind(4, S.wash); gl.uniform1i(u.wash, 4); }
        gl.uniform1f(u.ringOn, ringOn); if (ringOn) gl.uniform4fv(u.ring, S.rings);
        gl.uniform1f(u.mirOn, P ? 1 - 0.6 * shadeHour.rain * (1 - shadeHour.indoor) : 0); if (P) { bind(3, S.map.tex); gl.uniform1i(u.mir, 3); gl.uniform2f(u.dots, P.w, P.h); gl.uniform2f(u.org, P.x, P.y); }      // (rain breaks the glass)
        gl.uniform1f(u.moodOn, L ? 1 : 0);
        if (L) { gl.uniform3fv(u.dark, L.dark); gl.uniform3fv(u.light, L.light); gl.uniform3fv(u.fog, L.fog); gl.uniform4f(u.look, L.sat, L.curve, L.lift, L.vig); gl.uniform1f(u.grain, L.grain); }
      });
    }
    const ctx = cv.getContext('2d');
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'copy'; ctx.drawImage(out, 0, 0); ctx.restore();
  } catch (e) { console.error(e); shadeGL = false; }      // (a card that will not do it: the pictures stay as they are painted)
  done();
}
