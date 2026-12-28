// The Calendar's picture: the view straight out of the same window, at the real hour. The road goes
// from here to the hills, and it's the days ahead: the one in yellow is now, and there's a house by
// the road for each of the next days with something on it. As you scroll you go out through the window
// and along the road, the one in yellow in front of you.

import type { Brush, Uniforms } from './engine';
import { mix, smooth } from './hand';
import { lampOn, lightAt } from './light';
import type { At, Plan, Scene, Spec } from './scene';
import { FAR, SKY, stillLife, WALL, WINDOW } from './shaders';

export interface Road {
  days: readonly boolean[]; // whether each of the next seven days has something on it, today first
}

// The road, the same sums in LAND below: from the foot of the picture (0) to the top of the hill (1).
export interface Hill {
  x: number; // where the top of the hill is
  top: number;
  side: number; // how high the land is away from it
  low: number; // the foot of the picture
  wide: number; // of the hill
  sway: number; // how far the road goes from side to side
  way: number; // how wide it is here
  turn: number; // which way it sets off
  size: number; // of what stands beside it
}
const near = (t: number) => mix(1, 0.13, t ** 0.7);
const ground = (h: Hill, x: number) => h.side + (h.top - h.side) * Math.exp(-(((x - h.x) / h.wide) ** 2)) + 0.05 * (Math.sin(x * 1.9 + 0.6) * 0.5 + Math.sin(x * 4.3 + 2) * 0.25);
export function roadAt(h: Hill, t: number): { x: number; y: number; w: number; near: number } {
  const x = h.x + h.sway * (1 - t) ** 1.25 * Math.sin(6.8 * t ** 0.75 - h.turn);
  return { x, y: h.low + (ground(h, x) - h.low) * t, w: h.way * near(t), near: near(t) };
}

const LAND = `
  if(uKind==8){ /* the hill, its fields, and the road over it */
    float x=s.x,g=ground(x),t=clamp((s.y-uRoad.x)/(g-uRoad.x),0.,1.),a=0.,id=0.;vec3 c=vec3(0);vec2 dir=vec2(1,0);float sx=sign(uSun.x);
    if(s.y<g){a=1.;vec2 r=road(t);float nr=near(t),n=fbm(vec2(x*4.,s.y*9.)),k=pow(t,.72)*(1.5+3.1*(g-uRoad.x)/(uLand.y-uRoad.x))+.4*sin(x*1.4+2.);float b=floor(k),l=floor((x-r.x)/(.34+.66*nr)*1.25+.7*h1(b+2.)),h=h1(b*3.7+l*1.9+2.);
      vec3 al=h<.27?V(100,144,104):h<.5?V(138,172,142):h<.72?V(68,116,96):h<.86?V(186,146,134):V(150,180,172);id=10.+mod(b*7.+l*3.+40.,30.);
      float rise=(ground(x+.02)-g)/.02*t;dir=normalize(vec2(1.,rise));if(h>.72&&h<.86){float rows=fract((x-r.x)/nr*3.4);al*=.84+.24*smoothstep(.3,.55,rows)*smoothstep(1.,.8,rows);dir=normalize(vec2((x-r.x)*.5+.05,-(g-uRoad.x)*.7));}
      al*=.9+.22*n;if(fract(k)<.075&&h1(b*5.+1.)>.35&&t<.94){al=V(50,98,72);id=9.;}
      float sl=clamp(.95+(x-uLand.x)/uRoad.y*sx*.3,.6,1.25);c=pow(al*al*dayl*1.36*sl,vec3(.4545));
      float w=nr*uRoad.w,q=abs(x-r.x)/w;if(q<1.){c=pow(V(240,216,212)*V(240,216,212)*dayl*1.3*(.92+.16*n)*mix(1.,.86,smoothstep(.75,1.,q)),vec3(.4545));id=6.;dir=normalize(vec2(road(min(t+.03,1.)).x-r.x,.03*(g-uRoad.x)));}
      /* what stands on it throws its shadow */
      for(int i=0;i<12;i++){vec3 q=stand(i);float z=q.z*(i<7?1.:.7);if(i<7&&day(i)<.5)continue;vec2 e=vec2(s.x-q.x+sx*z*.55,s.y-q.y+z*.02)/vec2(z*.62,z*.075);if(dot(e,e)<1.&&uNight<.5)c*=vec3(.62,.7,.82);}
      c=mix(c,uSkyL,.18*t*(1.-uNight));}
    /* the far ones first */
    for(int o=0;o<12;o++){int i=ORDER[o];if(i<7&&day(i)<.5)continue;vec3 q=stand(i);vec2 z=(s-q.xy)/q.z;if(abs(z.x)>.8||z.y<-.05||z.y>1.7)continue;
      if(i<7){ /* a house */ float ro=.98-max(abs(z.x+.12)-.12,0.)*.95;bool body=abs(z.x)<.42&&z.y>-.03&&z.y<.56,roof=z.y>=.52&&z.y<ro&&abs(z.x)<.5;if(body){float sd=z.x>.10?1.:0.;float li=sx>0.?mix(.62,1.2,sd):mix(1.2,.66,sd);c=pow(S(246,238,226)*dayl*li,vec3(.4545));id=100.+float(i)*3.+sd;dir=vec2(0,1);
          bool wi=(abs(z.x+.24)<.075||abs(z.x+.02)<.075)&&abs(z.y-.32)<.095;if(wi){c=uNight>.5?vec3(1.,.82,.46):c*.42;id=150.+float(i);}a=1.;}
        if(roof){c=pow(S(190,84,62)*dayl*(z.x>.10?(sx>0.?1.3:.8):1.05),vec3(.4545));id=124.+float(i);dir=vec2(1,.1);a=1.;}}
      else if(i%2==1){ /* a cypress */ float hv=clamp(z.y/1.55,0.,1.),w=.17*pow(1.-hv,.6)*smoothstep(-.06,.2,hv);if(abs(z.x)<w&&z.y<1.55){float l=smoothstep(-.7,.8,z.x/.16*sx);c=pow(mix(S(30,72,60),S(96,140,76),l)*dayl*1.2,vec3(.4545));a=1.;id=60.+float(i);dir=vec2(.1,1);}}
      else{ /* a round tree */ vec2 e=(z-vec2(0,.62))/vec2(.46,.44);float d=dot(e,e)+.28*(vn(z*7.+float(i))-.5);if(abs(z.x)<.045&&z.y<.4&&z.y>-.02){c=pow(S(96,66,56)*dayl,vec3(.4545));a=1.;id=80.+float(i);dir=vec2(0,1);}if(d<1.){float l=smoothstep(-.8,.7,e.x*sx*.7+e.y);c=pow(mix(S(40,92,66),S(142,182,92),l)*dayl*1.15,vec3(.4545));a=1.;id=90.+float(i);dir=normalize(vec2(-e.y,e.x)+.01);}}}
    out2(c,a,dir,id);return;}
  if(uKind==9){ /* the one in yellow, from behind: now */
    vec2 z=vec2(s.x+.02*sin(s.y*9.),s.y);float sx=sign(uSun.x),a=0.,id=0.;vec3 al=vec3(0);vec2 dir=vec2(0,1);float l=smoothstep(-.16,.16,z.x*sx)*.5+.62;
    if(z.y>.0&&z.y<.34&&(abs(z.x+.062)<.04||(abs(z.x-.06)<.04&&z.y>.045))){al=S(40,58,92);id=2.;a=1.;}
    float w=mix(.215,.115,smoothstep(.24,.72,z.y));if(z.y>.24&&z.y<.74&&abs(z.x)<w-.09*smoothstep(.66,.74,z.y)){al=S(255,196,46);id=3.;a=1.;dir=vec2(.1,1);if(abs(z.x+.03)<.07&&z.y>.36&&z.y<.6){al=S(188,64,48);id=5.;}}
    float arm=abs(z.x)-mix(.225,.125,smoothstep(.36,.7,z.y));if(z.y>.36&&z.y<.7&&abs(arm)<.035){al=S(250,184,36);id=4.;a=1.;}
    vec2 e=(z-vec2(0,.83))/vec2(.092,.115);if(dot(e,e)<1.){al=S(84,52,40);id=6.;a=1.;dir=vec2(1,.2);}
    vec3 li=max(dayl*1.35*l,vec3(.42,.40,.42)*uNight);out2(pow(al*li,vec3(.4545)),a,dir,id);return;}
`;
// Where things stand: seven houses, one for each day (0 to 6), and five trees (7 to 11).
const STAND = `
uniform vec4 uLand; /* the hill: x, top, side; and how big what stands on it is */ uniform vec4 uRoad; /* foot, how wide the hill is, sway, width of the road */ uniform vec4 uDays[2]; /* whether there's something on each day, then the road's turn */
const int ORDER[12]=int[12](6,11,5,10,4,9,3,8,2,1,7,0);
float day(int i){return uDays[i/4][i%4];}
float near(float t){return mix(1.,.13,pow(t,.7));}
float ground(float x){float q=(x-uLand.x)/uRoad.y;return uLand.z+(uLand.y-uLand.z)*exp(-q*q)+.05*(sin(x*1.9+.6)*.5+sin(x*4.3+2.)*.25);}
vec2 road(float t){float x=uLand.x+uRoad.z*pow(1.-t,1.25)*sin(6.8*pow(t,.75)-uDays[1].w);return vec2(x,uRoad.x+(ground(x)-uRoad.x)*t);}
vec3 stand(int i){bool h=i<7;float n=float(h?i:i-7),t=h?.15+.118*n:.09+.185*n;float e=(i%2==0?1.:-1.)*(h?1.:-1.);vec2 r=road(t);float k=near(t),x=r.x+e*k*(uRoad.w+uLand.w*(h?.75:1.2+.8*h1(n+3.)));return vec3(x,uRoad.x+(ground(x)-uRoad.x)*t,k*uLand.w*(h?1.:1.1));}
`;

const D = 2.67; // from the eye to the window
let hillNow: Hill | null = null; // the hill in the picture now

function compose(at: At, { days }: Road): Plan {
  const { H, A, unit, wide, y } = at, cz = 2.05, back = cz - D;
  const k = wide ? 500 : 330, f = (k * D) / unit, foot = y(H + 40);
  // The hill stands under the words on a phone and beside them on a laptop.
  const under = y(at.words + 16), top = wide ? y(Math.min(at.words - 60, H * 0.42)) : under - 0.05, side = wide ? Math.min(under, y(H * 0.76)) : top - 0.2, low = -1.06;
  const hill: Hill = (hillNow = wide ? { x: A * 0.37, top, side, low, wide: 1.25, sway: 0.95, way: 0.2, turn: 0.55, size: 0.22 } : { x: A * 0.12, top, side, low, wide: 0.85, sway: Math.min(0.52, A * 0.62), way: 0.14, turn: 0.4, size: 0.17 });
  const sh = top, cy = 0.03 + ((sh - foot) * D) / f, curtain = (A * D) / f;
  const env: Uniforms = {
    uCam: [cy, cz, f, sh], uWin: [wide ? -curtain * 0.985 : -9, curtain - (wide ? 0.2 : 0.03), 9, back], uAsp: A, uNight: at.night ? 1 : 0, uWide: wide ? 1 : 0,
    uHor: wide ? [side - 0.12, 0.95, A * 0.56, y(H * 0.3)] : [top - 0.22, 0.8, -A * 0.6, side + 0.12], uMoonR: wide ? 0.13 : 0.08, uLamp: [-0.35, 0.8, 0.75, 1],
    uLampC: lampOn(at.hour) ? [0.5, 0.3, 0.13] : [0, 0, 0], uAt: { arr: new Float32Array(24) }, uLand: [hill.x, top, side, hill.size], uRoad: [hill.low, hill.wide, hill.sway, hill.way],
    uDays: { arr: Float32Array.from({ length: 8 }, (_, i) => (i === 7 ? hill.turn : days[i] ? 1 : 0)) }, ...lightAt(at.hour),
  };
  const S = wide ? 0.72 : 0.66, X = A * 1.1, dim = at.night ? 0.45 : 1, big = (n: number, ...rest: number[]): Brush => [n * S, ...rest];
  const layers: Spec[] = [
    { name: 'sky', kind: 0, z: -60, res: 0.5, rect: [-X, Math.min(side, top) - 0.2, X, 1.08], hatch: 0, rel: 0.1, cal: 0.35, under: true, hold: true, bare: true, thin: 0.4, brush: [big(92, 2, 2.6, 0, 0.5), big(92, 2, 3.4, 0, 0.5), big(40, 2.4, 2.6, 0.05, 0.4), big(12, 2.2, 2.8, 0.12, 0.25), ...(at.night ? [big(4.5, 2, 2.6, 0.16, 0.2)] : [])], leaves: [0.02, 0.5], comes: 0, pencil: [0.4, 0.8] },
    { name: 'far', kind: 1, z: -40, res: 0.75, rect: [-X, side - 0.5, X, top + (wide ? 0.4 : 0.32)], hatch: 0.2 * dim, rel: 0.12, cal: 0.5, hold: true, thin: 0.6, brush: [big(26, 2.6, 2.8, 0, 0.3), big(9, 3, 2.4, 0.05, 0.3)], leaves: [0.1, 0.5], comes: 0.15, pencil: [0.2, 0.5] },
    { name: 'land', key: days.map(Number).join(''), kind: 8, z: -4, rect: [-X, -1.02, X, top + 0.36], hatch: 0.35 * dim, rel: 0.16, hold: true, thin: 0.8, brush: [big(24, 2.4, 3, 0, 0.4), big(10, 2.8, 2.8, 0.035, 0.25), big(4, 2.6, 2.6, 0.06, 0.15), big(2.2, 2.4, 2.2, 0.12, 0.12)], leaves: [0.28, 0.82], comes: 0.35, pencil: [0.8, 1] },
    { name: 'window', kind: 3, z: back, rect: [-X, -1.02, X, 1.08], hatch: 0.4 * dim, rel: 0.14, cal: 0.5, over: 0.2, hold: true, brush: [big(30, 2.8, 3, 0, 0.3), big(14, 3.6, 2.6, 0.035, 0.16), big(5, 4, 2.2, 0.09, 0.1)], leaves: [0.1, 0.5], comes: 0.6, pencil: [0.3, 0.6] },
    {
      name: 'now', kind: 9, z: -1000, rect: [-0.36, -0.02, 0.36, 1], hatch: 0.3 * dim, rel: 0.18, hold: true, comes: 0.8, leaves: [0.92, 1], pencil: [0.92, 1], brush: [[7, 2.2, 3.4, 0, 0.3], [3.4, 2.4, 3, 0.03, 0.2], [1.8, 2.4, 2.6, 0.06, 0.15]],
      move(p, see) {
        const r = roadAt(hill, mix(wide ? 0.13 : 0.2, 0.62, smooth(0, 1, p))), tall = r.near * hill.size * 2.3;
        const [x, foot2] = see(r.x, r.y, -4), [x2, head] = see(r.x + tall * 0.36, r.y + tall, -4);
        return { tile: [2 * x - x2, foot2 - (head - foot2) * 0.02, x2, head] };
      },
    },
  ];
  return { env, cam: [cy, cz, f, sh], layers };
}

// Out through the window and on, towards the top of the hill.
function view(p: number, [cy, cz, f, sh]: Plan['cam']) {
  const at = cz - D + D * (0.3 / D) ** (p ** 1.6);
  return { cam: [cy, at, f, sh], x: ((hillNow?.x ?? 0) * (cz - at)) / f };
}

const road: Scene<Road> = { look: stillLife(STAND + WINDOW, SKY, FAR, LAND, WALL), where: 2, compose, view };
export default road;
