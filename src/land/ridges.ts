// The picture on Days: your last two weeks as painted hills in the same hand and light as Today
// (table/scene.ts). One ridge a day, the same hour in the same place on each, higher and warmer
// where more happened; the nearest is the day you're at. What's still to come today is only drawn,
// and the one in yellow stands at now. Each ridge is painted once, as it is when you stand before
// it; walking to another day only moves them. The heights are the land's own (terrain.ts).

import type { Brush, Uniforms } from '../table/engine';
import { clamp, mix, smooth, still } from '../table/hand';
import { again, ask, shown, type At, type Plan, type Scene, type Spec } from '../table/scene';
import { lightAt } from '../table/light';
import { SKY, stillLife, WALKER } from '../table/shaders';
import { NEAR, STEP } from './draw';
import { makeTerrain, ridge } from './terrain';

export interface Days {
  hours: readonly number[]; // 24 a day, oldest first
  now: number; // the hour now, 24 when the last day is over
  from: number; // the hours from side to side
  to: number;
  end: string; // the last day
  today: boolean; // and it's today
}
// Where things stand, for what's put on the ridge by the page (land-ui.js).
export interface Standing {
  width: number;
  height: number;
  day: number; // the ridge you're at
  end: string;
  from: number;
  to: number;
  crest: (hour: number, day?: number) => number; // how far down that day's ridge is there, in page pixels
}

const SIDE = 0.17; // how far a ridge goes on past its day, on both sides, as a part of its width
const POINTS = 96; // along one ridge
const REACH = 1.02; // how far below its foot it's painted, in half-heights
const FEW = 7; // ridges at once on a phone; the ones further back come out of the air as you walk

// ---------- where a ridge is

// `r`: how many days further than the one you're at (parts of a day while you walk). How big it is,
// where its foot is between the nearest one (1) and the skyline (0), and how much air is before it.
// `apart`: how much further apart than on a laptop they stand.
export function placed(r: number, apart = 1): { wide: number; tall: number; foot: number; mist: number } {
  // Behind you: over the top of it, and it's gone.
  if (r < 0) return { wide: 1 - r * 0.5, tall: 1 - r * 0.5, foot: 1 - r * 2.4, mist: 0 };
  const q = r * apart, near = NEAR / (NEAR + STEP * q);
  return { wide: near ** 0.14, tall: near * (1 + 0.26 * q), foot: near, mist: 0.86 * (1 - Math.exp(-0.2 * q)) };
}

// A day's ridge as points from side to side, 0 to about 1, a little rounder than the land itself so
// it can be painted. `soft`: how many points to each side it's made from; a narrow page needs more,
// or its slopes stand upright.
export function lineOf(land: ReturnType<typeof makeTerrain>, day: number, soft = 2): number[] {
  const u = (i: number) => -SIDE + ((1 + 2 * SIDE) * i) / (POINTS - 1), h = Array.from({ length: POINTS }, (_, i) => ridge(land, day, u(i)));
  const part = Array.from({ length: 2 * soft + 1 }, (_, j) => 1 + Math.cos((Math.PI * (j - soft)) / (soft + 1))), all = part.reduce((a, k) => a + k, 0);
  return h.map((_, i) => part.reduce((a, k, j) => a + k * h[clamp(i + j - soft, 0, POINTS - 1)], 0) / all);
}
// How full its hours were, as 24 numbers from the first hour shown to the last: the fields are only
// warm where something happened.
export const heatOf = (hours: readonly number[], from: number, to: number): number[] =>
  Array.from({ length: 24 }, (_, i) => {
    const h = from + ((i + 0.5) / 24) * (to - from) - 0.5, a = Math.floor(h);
    return mix(hours[clamp(a, 0, 23)] || 0, hours[clamp(a + 1, 0, 23)] || 0, h - a);
  });

interface Land {
  key: string;
  days: number;
  lines: number[][];
  high: number; // the highest point of all, so the tallest day always fits
}
let land: Land | null = null;
function landOf(m: Days, soft: number): Land {
  const key = JSON.stringify([m.hours, m.now, m.from, m.to, soft]);
  if (land?.key === key) return land;
  const made = makeTerrain({ hours: m.hours, now: m.now, from: m.from, to: m.to, cols: 240, rows: 176 });
  const lines = Array.from({ length: made.days }, (_, d) => lineOf(made, d, soft));
  return (land = { key, days: made.days, lines, high: Math.max(0.7, ...lines.flat()) }); // (days with little in them stay low)
}

// ---------- the still life

const HILLS = `
  if(uKind==10){ /* one day's ridge, as it is when you stand before it */
    float x=s.x,g=crest(x),a=0.,id=0.;vec3 c=vec3(0);vec2 dir=vec2(1,0);float sx=sign(uSun.x),e=.02,rise=(crest(x+e)-crest(x-e))/(2.*e),sd=uDay.y;
    if(s.y<g&&x<uDay.x+.05*(vn(vec2(s.y*26.,3.))-.5)+.03*(vn(vec2(s.y*90.,7.))-.5)){a=1.;
      float t=clamp((g-s.y)/(g-uFoot+.55),0.,1.),busy=heat(x),n=fbm(vec2(x*4.,s.y*9.));
      /* fields: warm where the hour was full, green where it was quiet */
      float k=pow(t,.8)*5.2+.45*sin(x*1.7+sd*5.)+sd*3.,b=floor(k),l=floor((x+(h1(b*2.3+sd)-.5)*1.5*fract(k)/5.)*(1.3+.6*h1(b+sd))/(.62+.55*t)+3.*h1(b*1.7+sd)),h=h1(b*3.7+l*1.9+sd*11.);
      vec3 al=h<.28?V(94,138,104):h<.52?V(136,166,132):h<.76?V(62,110,98):V(140,168,122);
      vec3 hot=h<.3?V(190,112,92):h<.55?V(216,170,142):h<.8?V(142,88,110):V(204,146,128);
      al=mix(al,hot,smoothstep(.02,.14,busy)*smoothstep(.3,.62,busy*(1.15-t*.75)+.44*(h1(b+l*3.+sd)-.5)));id=10.+mod(b*7.+l*3.+40.,40.);
      float turn=rise*(1.-.75*t);dir=normalize(vec2(1.,turn));if(h>.86){dir=normalize(vec2(.25*(x>0.?1.:-1.)+turn*.2,-1.));al*=.86+.22*smoothstep(.3,.55,fract(x*9.+s.y*2.));}
      al*=.9+.22*n;if(uCalm<.5&&fract(k)<.07&&h1(b*5.+sd)>.35){al=V(52,96,78);id=9.;}
      /* the side that looks at the sun, and the one that doesn't */
      float sl=clamp(.96-turn*sx*.62,.5,1.3);if(turn*sx>.34)id+=60.;
      vec3 li=dayl*1.02*sl;li=mix(li,li*vec3(.86,.92,1.16),smoothstep(1.,.6,sl));
      /* by night the moon is on the tops, and the land goes dark down from them */
      if(uNight>.5)li=li*mix(1.25,.8,t)+vec3(.10,.15,.25)*(1.-smoothstep(0.,.5,t))*sl;c=pow(al*al*li,vec3(.4545));}
    /* a house where most happened (by night another, with its lights on), and a few trees */
    for(int i=0;i<6;i++){if(uCalm>.5&&i>1)break;float n=float(i),px=i==0?uDay.z:(h1(n*3.1+sd*7.)*2.-1.)*uDay.w,z=uBig*(i==0?1.:.75+.5*h1(n+sd*3.));if(px<-8.||px>uDay.x-.03||(i>0&&abs(px-uDay.z)<uBig*.9)||h1(n*7.7+sd)>.86)continue;vec2 q=(s-vec2(px,crest(px)-z*.12))/z;if(abs(q.x)>.8||q.y<-.1||q.y>1.7)continue;
      if(i==0||(uNight>.5&&i==2)){float ro=.98-max(abs(q.x+.12)-.12,0.)*.95;if(abs(q.x)<.42&&q.y>-.06&&q.y<.56){float d=q.x>.10?1.:0.;c=pow(S(246,238,226)*dayl*(sx>0.?mix(.62,1.1,d):mix(1.1,.66,d)),vec3(.4545));a=1.;id=150.+d;dir=vec2(0,1);if((abs(q.x+.24)<.075||abs(q.x+.02)<.075)&&abs(q.y-.32)<.095){c=uNight>.5?vec3(1.,.82,.46):c*.42;id=153.;}}
        if(q.y>=.52&&q.y<ro&&abs(q.x)<.5){c=pow(S(190,84,62)*dayl*(q.x>.10?(sx>0.?1.25:.8):1.05),vec3(.4545));a=1.;id=155.;dir=vec2(1,.1);}}
      else if(i%2==1){float hv=clamp(q.y/1.5,0.,1.),w=.17*pow(1.-hv,.6)*smoothstep(-.08,.2,hv);if(abs(q.x)<w&&q.y<1.5){c=pow(mix(S(30,72,60),S(96,140,76),smoothstep(-.7,.8,q.x/.16*sx))*dayl*1.15,vec3(.4545));a=1.;id=160.+n;dir=vec2(.1,1);}}
      else{vec2 v=(q-vec2(0,.55))/vec2(.46,.44);float d=dot(v,v)+.28*(vn(q*7.+n)-.5);if(abs(q.x)<.045&&q.y<.4){c=pow(S(96,66,56)*dayl,vec3(.4545));a=1.;id=170.+n;dir=vec2(0,1);}if(d<1.){c=pow(mix(S(40,92,66),S(142,182,92),smoothstep(-.8,.7,v.x*sx*.7+v.y))*dayl*1.1,vec3(.4545));a=1.;id=180.+n;dir=normalize(vec2(-v.y,v.x)+.01);}}}
    out2(c,a,dir,id);return;}
`;
const LINE = `
uniform vec4 uLine4[${POINTS / 4}]; /* the ridge, from uSpan.x on, uSpan.y apart */ uniform vec2 uSpan; uniform vec4 uDay; /* painted up to here, its own number, the house, how far the trees go */ uniform float uFoot,uBig,uCalm; /* uCalm: a far one on a phone, with next to nothing on it */ uniform vec4 uHeat[6];
float heat(float x){float q=clamp((((x-uSpan.x)/uSpan.y/${POINTS - 1}.)*${1 + 2 * SIDE}-${SIDE})*24.-.5,0.,22.999);int i=int(q);float a=uHeat[i/4][i%4];i++;return mix(a,uHeat[i/4][i%4],fract(q));}
float crest(float x){float q=clamp((x-uSpan.x)/uSpan.y,0.,${POINTS - 1.001});int i=int(q);float a=uLine4[i/4][i%4];i++;return mix(a,uLine4[i/4][i%4],fract(q))+(.006*sin(x*41.)+.004*sin(x*97.))*mix(.3,1.,uWide);}
float pane(vec3 p){return 1.;}
#define WORDS 1.
`;

// ---------- the picture

let at = 0; // the day you're at, days back from the last one
let to = 0;
let speed = 0;
let aside = 0;
let lean = 0;
let come = 0; // how far the one in yellow has walked to now, 0 to 1
let flying = false;
let m: Days | null = null;
let fine: number[] = []; // how sharp each ridge is painted
let L: { yFoot: number; ySky: number; tall: number; A: number; apart: number } | null = null;
let calm: boolean[] = []; // which are painted plain, being far off on a phone
const hooks: { stand?: (s: Standing, fresh: boolean) => void; moved?: (p: number) => void; flat?: (stage: HTMLElement) => void } = {};

const X = (u: number) => (2 * u - 1) * (L?.A ?? 1);
const up = (day: number, u: number) => {
  const q = clamp((u + SIDE) / (1 + 2 * SIDE)) * (POINTS - 1), i = Math.min(POINTS - 2, Math.floor(q)), h = land?.lines[day] ?? [0, 0];
  return mix(h[i], h[i + 1], q - i);
};
// From where it's painted to where it is on the page now.
function tile(r: number, rect: readonly number[]): number[] {
  const { yFoot, ySky, A, apart } = L!, k = placed(r, apart), foot = ySky + (yFoot - ySky) * k.foot, x = (-aside * 0.05 * k.foot) / A;
  return [x + (rect[0] * k.wide) / A, foot + (rect[1] - yFoot) * k.tall, x + (rect[2] * k.wide) / A, foot + (rect[3] - yFoot) * k.tall];
}
const spot = (day: number, u: number): [number, number] => {
  const [x, y] = tile(day - at, [X(u), L!.yFoot + up(day, u) * L!.tall]);
  return [x, y];
};

function compose(a: At, model: Days): Plan {
  m = model;
  const { H, A, wide, y, night } = a, phone = a.W < 700, { days, lines, high } = landOf(model, phone ? 12 : 2);
  const words = wide ? Math.max(H * 0.46, a.words - 40) : a.words + 14, size = Math.min(wide ? 210 : phone ? 92 : 128, (H - words) * (phone ? 0.3 : 0.34)); // how tall the tallest day is, px
  L = { yFoot: y(H - (wide ? 122 : Math.min(112, (H - words) * 0.44))), ySky: y(words + size * 0.82), tall: (2 * size) / H / high, A, apart: phone ? 1.7 : 1 };
  const { yFoot, ySky, tall } = L, big = (phone ? 25 : 34) / (H / 2);
  const l = lightAt(a.hour), low = l.uSkyL, blue = night ? [0.2, 0.3, 0.46] : [0.56, 0.68, 0.82], S = wide ? 0.8 : 0.66, dim = night ? 0.45 : 1;
  const env: Uniforms = {
    ...l, uCam: [0, 1, 1, 0], uWin: [-9, 9, 9, -1], uAsp: A, uNight: night ? 1 : 0, uWide: wide ? 1 : 0, uLampC: [0, 0, 0], uLamp: [0, 0, 1, 1], uAt: { arr: new Float32Array(24) },
    uHor: [ySky - 0.1, 1, wide ? A * 0.56 : A * 0.68, y(wide ? H * 0.3 : words + 6)], uMoonR: wide ? 0.13 : 0.07, uHaze: low.map((v, i) => mix(v, blue[i], 0.5)),
    uFoot: yFoot, uBig: big, uSpan: [X(-SIDE), (X(1 + SIDE) - X(-SIDE)) / (POINTS - 1)],
  };
  const brush = (n: number, ...rest: number[]): Brush => [n * S, ...rest], wideAll = 1.1 * A;
  const layers: Spec[] = [{ name: 'sky', kind: 0, z: -60, res: 0.5, rect: [-wideAll, ySky - 0.2, wideAll, 1.08], hatch: 0, rel: 0.1, cal: 0.35, under: true, hold: true, bare: true, thin: 0.4, brush: [brush(92, 2, 2.6, 0, 0.5), brush(92, 2, 3.4, 0, 0.5), brush(40, 2.4, 2.6, 0.05, 0.4), brush(12, 2.2, 2.8, 0.12, 0.25), ...(night ? [brush(4.5, 2, 2.6, 0.16, 0.2)] : [])], leaves: [0.02, 0.42], comes: 0, pencil: [0.3, 0.6] }];
  const dots = Math.min(2, window.devicePixelRatio || 1), sharp = (d: number) => (d < 2 ? 1 : Math.min(1, (d < 4 ? 1.2 : 0.9) / dots)), stands = Math.round(to);
  fine = Array.from({ length: days }, (_, d) => {
    const far = Math.abs(d - stands), want = sharp(far), had = fine[d] ?? 0;
    return far <= 4 ? Math.max(want, had) : want;
  });
  calm = Array.from({ length: days }, (_, d) => phone && Math.abs(d - stands) > (calm[d] === false ? 4 : 2));
  const hoursOn = (d: number) => model.hours.slice((days - 1 - d) * 24, (days - d) * 24), uOf = (h: number) => (h - model.from) / (model.to - model.from);
  for (let d = days - 1; d >= 0; d--) {
    const line = lines[d], hrs = hoursOn(d), most = Math.max(...hrs), busiest = most > 0.05 ? X(uOf(clamp(hrs.indexOf(most) + 0.5, model.from + 0.8, model.to - 0.8))) : -9;
    const top = yFoot + Math.max(...line) * tall + big * 1.5, rect = [X(-SIDE), Math.max(-1.06, yFoot - REACH), X(1 + SIDE), top] as const;
    const ends = d === 0 && model.today && model.now < model.to ? X(uOf(model.now)) : 99;
    const own: Uniforms = { uLine4: { arr: Float32Array.from(line, (v) => yFoot + v * tall) }, uDay: [ends, ((d * 7.31 + model.end.charCodeAt(9) * 1.7) % 10) / 10 + 0.05, busiest, A * 0.94], uCalm: calm[d] ? 1 : 0, uHeat: { arr: Float32Array.from(heatOf(hrs, model.from, model.to)) } };
    const late = 1 - Math.min(d, 7) / 7, res = fine[d], key = `${model.end}|${res}|${calm[d]}|${line.map((v) => v.toFixed(3)).join()}|${hrs.join()}`, leaves = [0.08 + 0.26 * late, 0.44 + 0.36 * late] as const;
    const one: Spec = {
      name: `day${d}`, key: `${key}|${ends.toFixed(2)}`, kind: 10, z: -1000, res, rect, own, hold: true, hatch: 0.3 * dim, rel: 0.16, thin: phone ? (d < 2 ? 0.7 : 0.45) : 0.9, over: 0.15,
      brush: [brush(24, 2.4, 3, 0, 0.4), brush(10, 2.8, 2.8, 0.035, 0.25), ...(res * dots > 1 || res === 1 ? [brush(4, 2.6, 2.6, 0.06, 0.15)] : []), ...(res === 1 ? [brush(2.2, 2.4, 2.2, 0.12, 0.12)] : [])],
      leaves, pencil: [0.5 + 0.3 * late, 0.72 + 0.27 * late], comes: 0.15 + 0.6 * late,
      move: (p) => {
        const r = d - at - 0.3 * smooth(0, 1, p);
        // By night its pale drawing waits until the paint leaves, or it lies over it like scratches.
        return { tile: tile(r, rect), mist: placed(r, L!.apart).mist, there: phone ? smooth(FEW, FEW - 0.9, r) : 1, drawn: night ? 0.2 + 0.8 * smooth(leaves[0], leaves[1], p) : 1 };
      },
    };
    if (ends < 99) layers.push({ ...one, name: 'ahead', move: (p) => ({ ...one.move!(p, null!), drawn: 1 }), key, own: { ...own, uDay: [99, ...(own.uDay as number[]).slice(1)] }, brush: [], done: false, thin: 0.7, hatch: 0 });
    layers.push(one);
  }
  if (model.today)
    layers.push({
      name: 'now', kind: 9, z: -1000, rect: [-0.36, -0.02, 0.36, 1], hatch: 0.3 * dim, rel: 0.18, hold: true, comes: 0.8, leaves: [0.86, 1], pencil: [0.86, 1], brush: [[7, 2.2, 3.4, 0, 0.3], [3.4, 2.4, 3, 0.03, 0.2], [1.8, 2.4, 2.6, 0.06, 0.15]],
      move(p) {
        const r = -at - 0.3 * smooth(0, 1, p), end = uOf(Math.min(model.now, model.to)), u = mix(Math.min(end, -0.04), end, still() ? 1 : come), k = placed(r, L!.apart), h = ((phone ? 50 : 66) / (H / 2)) * k.tall;
        const [x, foot] = tile(r, [X(u), yFoot + up(0, u) * tall]);
        return { tile: [x - (h * 0.36) / A, foot - h * 0.06, x + (h * 0.36) / A, foot + h * 0.96] };
      },
    });
  return { env, cam: [0, 1, 1, 0], layers };
}

function tell(fresh = false) {
  const on = shown(ridges as never);
  if (!on || !L || !m || flying) return;
  const { W, H } = on.at, { from, to: until, end } = m, day = Math.round(at);
  hooks.stand?.({ width: W, height: H, day, end, from, to: until, crest: (hour, d = day) => ((1 - spot(d, (hour - from) / (until - from))[1]) * H) / 2 }, fresh);
}

let landed = -1; // the day the page was last told about
export interface Ridges extends Scene<Days> {
  fly(day: number): void;
  lean(x: number): void;
  under(x: number, y: number): number | null;
  hooks: typeof hooks;
}
const ridges: Ridges = {
  look: stillLife(LINE, SKY, HILLS, WALKER),
  where: 3,
  compose,
  view: (_, cam) => ({ cam, x: 0 }),
  painted() {
    tell(landed < 0);
    landed = Math.round(at);
  },
  // From day to day with a soft start and a soft stop, from wherever it is now.
  step(dt, calm) {
    if (calm) [at, speed, aside, come] = [to, 0, lean, 1];
    else {
      speed += (15 * (to - at) - 7.75 * speed) * dt;
      at += speed * dt;
      if (Math.abs(to - at) < 2e-3 && Math.abs(speed) < 2e-2) [at, speed] = [to, 0];
      aside = Math.abs(lean - aside) < 1e-3 ? lean : aside + (lean - aside) * (1 - Math.exp(-5 * dt));
      come = Math.min(1, come + dt / 1.1);
    }
    if (flying && Number.isInteger(to) && Math.abs(to - at) < 0.02) {
      flying = false;
      landed = to;
      tell(true);
    }
    hooks.moved?.(shown(ridges as never)?.p ?? 0);
    return at !== to || aside !== lean || come < 1;
  },
  hooks,
  flat: (stage) => hooks.flat?.(stage),
  fly(day) {
    const was = to;
    to = clamp(day, 0, (land?.days ?? 14) - 1);
    if (!shown(ridges as never)) return void ([at, speed, flying] = [to, 0, false]);
    if (to === at && to === was) return;
    flying = true;
    if (Number.isInteger(to)) again(); // sharp by the time you're there
    ask();
  },
  lean(x) {
    const want = still() ? 0 : x;
    if (want === lean) return; // nothing to draw again
    lean = want;
    ask();
  },
  // The nearest ridge that covers a point of the page, as days back; null for the sky.
  under(x, y) {
    const on = shown(ridges as never);
    if (!on || !L || !land) return null;
    const { W, H } = on.at;
    for (let d = Math.max(0, Math.ceil(at - 0.3)); d < land.days && (W >= 700 || d - at < FEW - 0.5); d++) {
      const u = 0.5 + ((x / W - 0.5) * 1) / placed(d - at, L.apart).wide;
      if (y >= ((1 - spot(d, u)[1]) * H) / 2 - 4) return d;
    }
    return null;
  },
};
export default ridges;
