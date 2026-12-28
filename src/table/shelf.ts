// The List's picture: a shelf on the wall of the same room, in the light that comes in through the
// window. The next things on the person's list stand on it, the next one drawn in blue. What waits
// for someone else (applied, sent) is painted: their part is done. With an empty list it holds the
// jug and the plant. Where it leads as you scroll: the light goes off the wall, then the paint off the things
// from left to right, and the shelf itself last.

import type { Brush, Uniforms } from './engine';
import { BRUSH, card, clamp, HALF_W, SMALL, smooth, TOP, TURN } from './hand';
import { lampOn, lightAt } from './light';
import { OBJECT } from './objects';
import type { At, Plan, Scene, Spec } from './scene';
import { stillLife, THING } from './shaders';
import { P } from './studio';

export interface Standing {
  id: string;
  title: string;
  object: number;
  hue: number;
  done: boolean;
}
export interface Shelf {
  things: readonly Standing[]; // in the order they stand, the next one first
  next: string | null;
}

const WALL_Z = -0.2, FRONT = 0.13, THICK = 0.036;

// The sun through a window behind you: three panes by two, slanted, on the wall and on the things.
const PATCH = `
uniform vec4 uPatch; /* middle, foot, half width, height */ uniform float uSlant; uniform vec4 uHold; /* what holds the shelf up */
float glass(vec2 w){vec2 q=vec2((w.x-uPatch.x-(w.y-uPatch.y)*uSlant)/uPatch.z,(w.y-uPatch.y)/uPatch.w);float m=smoothstep(1.,.985,abs(q.x))*smoothstep(0.,.02,q.y)*smoothstep(1.,.98,q.y);vec2 b=abs(fract(vec2(q.x*1.5+.5,q.y*2.))-.5);return m*smoothstep(.5,.485,b.x+.022)*smoothstep(.5,.485,b.y+.02);}
float pane(vec3 p){float g=glass((p-uSun*((p.z-uWin.w)/uSun.z)).xy);return uKind==5&&uObj==8?max(g,.82):g;}
#define WORDS .45 /* faint here: the pencil writes them, and no brush drags their ink about */
/* nothing falls across the words on a card, neither the bars nor another's shadow */
#define shadow(p,l,k,m) max(shadow(p,l,k,m),uKind==5&&uObj==8?.75:0.)
`;
const SHELF = `
  if(uKind==6){ /* the wall */
    float D=uCam.y-uWin.w;vec2 w=vec2(s.x*D/uCam.z,(s.y-uCam.w)*D/uCam.z+uCam.x);vec3 p=vec3(w,uWin.w);float n=fbm(w*vec2(3.,2.2));
    vec3 al=mix(S(166,194,172),S(196,214,186),n)*mix(vec3(1),vec3(.44,.59,.92),uNight);float id=1.;vec2 dir=normalize(vec2(.55,1.)*(vn(w*2.6)>.5?vec2(1):vec2(-1,1)));
    float under=w.y<0.?smoothstep(-.34,0.,w.y):0.;vec3 L=(uRoom*1.25+uSkyA*.66+(.105+.12*uWide)*(1.-uNight))*(1.-.34*under);
    if(uSunC.r>.02){float g=glass(w);if(w.y<.0){float t=(-w.y)/uSun.y;if(uWin.w+uSun.z*t<${FRONT})g=0.;}if(g>.01)g*=shadow(p+vec3(0,0,.003),uSun,26.,1.2);L+=uSunC*g*mix(.62,.52,uNight);if(g>.5)id=2.;}
    if(uLampC.r>.01){vec3 q=uLamp.xyz-p;float d=length(q);float sh=w.y<0.&&uLamp.y>0.?smoothstep(0.,.03,-w.y)*.8:0.;L+=uLampC*(q.z/d)/(d*d)*(1.-sh)*shadow(p+vec3(0,0,.003),q/d,9.,min(d,1.));}
    vec3 c=tone(al*L);if(id>1.5)dir=normalize(vec2(uSlant,1.));if(w.y<-.05)dir=normalize(vec2(1.,.12*sin(w.x*5.)));out2(flat3(c,9.,.45),1.,dir,id);return;}
  if(uKind==7){ /* the shelf: its top, its edge, and what holds it up */
    float yT=(0.-uCam.x)*uCam.z/(uCam.y-${FRONT})+uCam.w,yB=(-${THICK}-uCam.x)*uCam.z/(uCam.y-${FRONT})+uCam.w,yW=(0.-uCam.x)*uCam.z/(uCam.y-uWin.w)+uCam.w;vec3 c;float id;
    if(s.y>yW){oC=vec4(0);oG=vec4(0);return;}
    if(s.y>yT){float D=uCam.z*uCam.x/(uCam.w-s.y);vec3 p=vec3(s.x*D/uCam.z,0,uCam.y-D);vec3 v=normalize(vec3(0,uCam.xy)-p);float n=fbm(vec2(p.x*3.,p.z*22.));vec3 al=mix(S(150,58,46),S(176,78,56),n);
      float ao=clamp(every(p+vec3(0,.04,0))/.04,0.,1.)*.5+.5;ao*=clamp(every(p+vec3(0,.014,0))/.014,0.,1.)*.5+.5;c=lit(p,vec3(0,1,0),v,al,ao,0.,.05)+al*(uSkyA*.5+uRoom*.6)*ao*(1.-.6*uNight);id=3.;}
    else if(s.y>yB){float x=s.x*(uCam.y-${FRONT})/uCam.z;vec3 p=vec3(x,-.01,${FRONT});float n=fbm(vec2(x*5.,s.y*60.));vec3 al=mix(S(126,42,38),S(150,54,42),n);c=lit(p,vec3(0,0,1),vec3(0,0,1),al,1.,0.,.05)*1.25;id=4.;}
    else{float D=uCam.y-${FRONT}+.05,x=s.x*D/uCam.z,y=(s.y-uCam.w)*D/uCam.z+uCam.x;float bx=1e3;for(int i=0;i<4;i++)bx=min(bx,abs(x-uHold[i]));float h=(-y-${THICK})/.05;if(h>1.||h<0.||bx>.024*sqrt(1.-h*h*h)){oC=vec4(0);oG=vec4(0);return;}vec3 al=S(120,40,36);c=al*(uRoom*1.2+uSkyA*.5+uSunC*.14+uLampC*.5);id=5.;}
    out2(flat3(tone(c),7.,.5),1.,id>4.5?vec2(0,1):vec2(1.,.02),id);return;}
`;

// Where the light of the hour falls. The window is behind you here, so it's the same sun turned round;
// at night it's the moon that comes in, and the lamp stands by the things.
function light(at: At, middle: number): Uniforms {
  const { wide } = at;
  const l = lightAt(at.hour), [x, y] = l.uSun, side = Math.sign(x) || 1, n = Math.hypot(x * 0.8, y + 0.25, 0.75);
  return {
    ...l,
    uSun: [(x * 0.8) / n, (y + 0.25) / n, 0.75 / n],
    ...(at.night && { uSunC: wide ? [0.15, 0.25, 0.42] : [0.09, 0.16, 0.29] }),
    uPatch: [middle - side * 0.05, -0.02, wide ? 0.62 : 0.4, 0.6],
    uSlant: side * (0.25 + 0.5 * clamp(1.25 - y, 0.3, 1)), // low in the morning and the evening, so it reaches further along the wall
    uLampC: lampOn(at.hour) ? [1.05, 0.62, 0.27].map((v) => v * (wide ? 0.24 : 0.14)) : [0, 0, 0],
    uLamp: [middle + (wide ? 0.1 : 0.2), wide ? 0.62 : 0.42, wide ? 0.72 : 0.6, 1],
  };
}

const TALL: readonly number[] = [OBJECT.plant, OBJECT.bag, OBJECT.jug];
// The person's things from left to right, the tall ones where there's no title over them, and the
// room's own at the end where there's space left.
export function line(things: readonly Standing[], seats: number): { o: number; x?: Standing }[] {
  const mine = things.slice(0, seats).map((x) => ({ o: x.object, x })), short = mine.filter((t) => !TALL.includes(t.o)), tall = mine.filter((t) => TALL.includes(t.o));
  const room: { o: number; x?: Standing }[] = mine.length ? [{ o: OBJECT.jug }] : [{ o: OBJECT.lemons }, { o: OBJECT.jug }, { o: OBJECT.plant }];
  return [...short, ...tall, ...room.filter((r) => !tall.some((t) => t.o === r.o))].slice(0, Math.max(mine.length, seats));
}

function compose(at: At, { things, next }: Shelf): Plan {
  const { W, H, unit, A, wide, y } = at, cz = 2.4, cy = 0.34;
  const k = wide ? clamp(W / 2.4, 400, 620) : clamp(W / 1.03, 290, 520); // page pixels to one of the room's measures
  const f = (k * (cz - 0.02)) / unit, seen = (unit * f * cy) / (cz - FRONT) - (unit * f * cy) / (cz - WALL_Z); // how much of its top you see
  const foot = wide && at.base > H * 0.5 ? at.base + 5 + seen : H - 74;
  const sh = y(foot) + (cy * f) / (cz - FRONT);
  const world = (px: number) => ((px / unit - A) * cz) / f;
  // From the title's end (on a laptop it stands on the shelf too) to the edge of the page.
  const edge = clamp(W * 0.044, 20, 64), from = wide ? at.right + 54 : edge, to = W - edge;
  const seats = wide ? clamp(Math.floor((to - from) / 205), 2, 5) : 3;
  const set = line(things, seats), wide2 = (o: number) => HALF_W[o] * 1.62, all = set.reduce((a, t) => a + wide2(t.o), 0), gap = (world(to) - world(from) - all) / (set.length + (wide ? 0 : -1) || 1);
  let x = world(from);
  const put = set.map(({ o, x: t }, i) => {
    const w = wide2(o), at4 = [x + w / 2, i % 2 ? -0.035 : 0.015, (TURN[o] ?? 0) * (i % 2 ? -0.7 : 1), o];
    x += w + clamp(gap, 0.01, 0.34);
    return { o, t, at4 };
  });
  const uAt = new Float32Array(24);
  put.slice(0, 6).forEach((q, i) => uAt.set(q.at4, i * 4));
  const middle = put.length ? (put[0].at4[0] + put.at(-1)!.at4[0]) / 2 : 0, S = wide ? 0.72 : 0.62, dim = at.night ? 0.45 : 1;
  const env: Uniforms = { uCam: [cy, cz, f, sh], uWin: [0, 0, 0, WALL_Z], uAsp: A, uNight: at.night ? 1 : 0, uWide: wide ? 1 : 0, uHor: [0, 1, 0, 0], uMoonR: 0, uAt: { arr: uAt }, uHold: (wide ? [0.1, 0.37, 0.64, 0.91] : [0.18, 0.82, 9, 9]).map((v) => world(W * v)), ...light(at, middle) };
  const who = put.map((q) => q.at4.join()).join('|'), big = (n: number, ...rest: number[]): Brush => [n * S, ...rest], X = A * 1.12;
  const top = sh - (cy * f) / (cz - WALL_Z), below = y(foot) - 0.21 * (f / cz);
  const layers: Spec[] = [
    { name: 'plaster', kind: 6, key: who, z: WALL_Z, rect: [-X, -1.02, X, 1.04], hatch: 0.12 * dim, rel: 0.14, cal: 0.55, over: 0.2, hold: true, under: true, brush: [big(52, 2.4, 2.8, 0, 0.45), big(34, 2.6, 3, 0, 0.4), big(14, 3.2, 2.6, 0.03, 0.2), big(5, 3.4, 2.4, 0.07, 0.12)], leaves: [0.04, 0.64], comes: 0, thin: 0.8 },
    { name: 'board', kind: 7, key: who, z: 0, rect: [-X, below, X, top + 0.01], hatch: 0.5 * dim, rel: 0.16, cal: 0.6, over: 0.3, hold: true, brush: [big(16, 3.6, 3.2, 0, 0.12), big(8, 3.8, 2.8, 0.03, 0.1), big(4, 3.4, 2.4, 0.06, 0.08)], leaves: [0.5, 0.95], comes: 0.35 },
  ];
  for (const [i, { o, t, at4 }] of put.entries()) {
    const D = cz - at4[1], cx = (at4[0] * f) / D, r = (HALF_W[o] * f) / D, yy = (v: number) => ((v - cy) * f) / D + sh, late = i / Math.max(1, put.length - 1);
    layers.push({
      name: t ? t.id : `room${o}`, kind: 5, key: `${o}|${t && o === OBJECT.card ? t.title : ''}`, o, put: at4, hue: t && o === OBJECT.card ? 0.34 + 0.66 * t.hue : t?.hue, /* never a yellow card: yellow is now */ note: t && o === OBJECT.card ? () => P!.words(card(t.title)) : undefined,
      rect: [cx - r, yy(0) - (0.12 * f) / 2.5, cx + r, yy(TOP[o]) + 0.02], z: at4[1], hold: true, hatch: (o === OBJECT.plant ? 0.35 : 0.9) * dim, rel: 0.18, faint: 0.32, over: o === OBJECT.card ? (at.night ? 1.7 : 0.85) : 0.42,
      brush: (BRUSH[o] || SMALL).map((b) => [b[0] * (k / 560), ...b.slice(1)]), done: t ? t.done : undefined, next: !!t && t.id === next, leaves: [0.2 + 0.24 * late, 0.52 + 0.3 * late], comes: 0.45 + 0.5 * late,
    });
  }
  return { env, cam: [cy, cz, f, sh], layers };
}

// The shelf goes up over your head: you see less of its top, then its foot.
function view(p: number, [cy, cz, f, sh]: Plan['cam']) {
  const up = 0.62 * smooth(0, 1, p), at = cz - FRONT;
  return { cam: [cy - up, cz, f, sh - (up * f) / at], x: 0 };
}

const shelf: Scene<Shelf> = { look: stillLife(PATCH, SHELF, THING), where: 1, compose, view };
export default shelf;
