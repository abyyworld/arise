// The room the other pages look at (shelf.ts, chair.ts, key.ts): its sage wall, with the light of the
// hour that comes in through the window behind you, and the room's own chair and lamp.

import type { Brush, Uniforms } from './engine';
import { clamp } from './hand';
import { lampOn, lightAt } from './light';
import type { At, Plan, Spec } from './scene';
import type { Things } from './shaders';

// The sun through a window behind you: three panes by two, slanted, on the wall and on the things.
export const PATCH = `
uniform vec4 uPatch; /* middle, foot, half width, height */ uniform float uSlant; uniform vec4 uHold; /* what holds the shelf up */
float glass(vec2 w){vec2 q=vec2((w.x-uPatch.x-(w.y-uPatch.y)*uSlant)/uPatch.z,(w.y-uPatch.y)/uPatch.w);float m=smoothstep(1.,.985,abs(q.x))*smoothstep(0.,.02,q.y)*smoothstep(1.,.98,q.y);vec2 b=abs(fract(vec2(q.x*1.5+.5,q.y*2.))-.5);return m*smoothstep(.5,.485,b.x+.022)*smoothstep(.5,.485,b.y+.02);}
float pane(vec3 p){float g=glass((p-uSun*((p.z-uWin.w)/uSun.z)).xy);return uKind==5&&uObj==8?max(g,.82):g;}
#define WORDS .45 /* faint here: the pencil writes them, and no brush drags their ink about */
/* nothing falls across the words on a card, neither the bars nor another's shadow */
#define shadow(p,l,k,m) max(shadow(p,l,k,m),uKind==5&&uObj==8?.75:0.)
`;
// The wall, painted. `front`: how far a shelf at 0 comes out of it, to shade what's under it.
export const plaster = (front = 0): string => `
  if(uKind==6){ /* the wall */
    float D=uCam.y-uWin.w;vec2 w=vec2(s.x*D/uCam.z,(s.y-uCam.w)*D/uCam.z+uCam.x);vec3 p=vec3(w,uWin.w);float n=fbm(w*vec2(3.,2.2));
    vec3 al=mix(S(166,194,172),S(196,214,186),n)*mix(vec3(1),vec3(.44,.59,.92),uNight);float id=1.;vec2 dir=normalize(vec2(.55,1.)*(vn(w*2.6)>.5?vec2(1):vec2(-1,1)));
    float under=${front ? 'w.y<0.?smoothstep(-.34,0.,w.y):0.' : '0.'};vec3 L=(uRoom*1.25+uSkyA*.66+(.14+.085*uWide)*(1.-uNight))*(1.-.34*under);
    if(uSunC.r>.02){float g=glass(w);if(w.y<.0){float t=(-w.y)/uSun.y;if(uWin.w+uSun.z*t<${front.toFixed(3)})g=0.;}if(g>.01)g*=shadow(p+vec3(0,0,.003),uSun,26.,1.2);L+=uSunC*g*mix(.62,.52,uNight);if(g>.5)id=2.;}
    if(uLampC.r>.01){vec3 q=uLamp.xyz-p;float d=length(q);float sh=w.y<0.&&uLamp.y>0.?smoothstep(0.,.03,-w.y)*.8:0.;L+=uLampC*(q.z/d)/(d*d)*(1.-sh)*shadow(p+vec3(0,0,.003),q/d,9.,min(d,1.));}
    vec3 c=tone(al*L);if(id>1.5)dir=normalize(vec2(uSlant,1.));if(w.y<-.05)dir=normalize(vec2(1.,.12*sin(w.x*5.)));out2(flat3(c,9.,.45),1.,dir,id);return;}
`;

// Where the light of the hour falls. The window is behind you here, so it's the same sun turned round;
// at night it's the moon that comes in, and the lamp stands by the things.
export function light(at: At, middle: number): Uniforms {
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


// The room's own things, bigger than what stands on the table: a chair (14) with a cushion and a lamp
// on a pole (15). `floor`: how far under the table's top their feet are.
export const FURNITURE = { chair: 14, lamp: 15 } as const;
export const LAMP_HIGH = 1.03; // where its light is
export const furniture = (floor = 0): Things => ({
  shape: `
  if(o==14){ p.y+=${floor.toFixed(3)};vec3 q=vec3(abs(p.x),p.yz);float d=cap(q,vec3(.195,0,.19),vec3(.19,.45,.185),.021);if(part)gS=0;
    float b=cap(q,vec3(.18,0,-.2),vec3(.175,.5,-.185),.021);b=min(b,cap(q,vec3(.175,.5,-.185),vec3(.185,1.02,-.25),.02));d=min(d,b);
    float c=min(cap(q,vec3(0,.16,.19),vec3(.195,.16,.19),.013),cap(q,vec3(.19,.24,.19),vec3(.18,.24,-.2),.013));d=min(d,c);
    float s=box(p-vec3(0,.45,0),vec3(.215,.022,.21),.012);if(s<d){d=s;if(part)gS=1;}
    for(int i=0;i<3;i++){float y=.63+.14*float(i),z=-.187-.066*(y-.5)/.52-.02+.55*q.x*q.x;float l=max(abs(q.y-y+.25*q.x*q.x)-.036,max(abs(q.z-z)-.011,q.x-.18));if(l<d){d=l*.85;if(part)gS=2;}}
    float u=ell(p-vec3(0,.497,.005),vec3(.19,.045,.18));if(u<d){d=u*.8;if(part)gS=3;}return d*.92; }
  if(o==15){ p.y+=${floor.toFixed(3)};float r=length(p.xz);float d=max(r-.13+.35*p.y,max(-p.y,p.y-.03));d=min(d,cap(p,vec3(0,.02,0),vec3(0,1.12,0),.011));if(part)gS=0;
    float R=mix(.185,.105,clamp((p.y-.93)/.24,0.,1.)),s=max(abs(r-R)-.004,abs(p.y-1.05)-.12);if(s<d){d=s;if(part)gS=r<R?2:1;}return d*.85; }
  `,
  round: 'o==14?.66:o==15?.68:',
  middle: `o==14?${(0.51 - floor).toFixed(3)}:o==15?${(0.58 - floor).toFixed(3)}:`,
  tint: `
  if(o==14){al=sub==1?S(222,192,136):sub==3?S(58,116,120):S(186,130,88);if(sub==3&&fract((q.x+q.z*.4)*13.)<.22){al=S(228,214,188);id+=9.;}gloss=.1;dir=sub==1?vec2(1,.08):sub==2?vec2(1,.02):sub==3?vec2(1,.3):vec2(.05,1);}
  if(o==15){bool on=uLampC.r>.01;al=sub==0?S(54,62,74):S(238,222,190);if(sub>0&&on)shine=vec3(1.,.60,.24)*(sub==1?.62:1.1);dir=sub==0?vec2(.05,1):vec2(.12,1);gloss=.2;}
  `,
});

// ---------- the layers those pictures share

export const big = (S: number) => (n: number, ...rest: number[]): Brush => [n * S, ...rest];
// The wall, from `low` up.
export const wallLayer = (at: At, z: number, low: number, S: number, leaves: readonly [number, number] = [0.04, 0.6]): Spec => {
  const b = big(S), X = at.A * 1.12;
  return { name: 'plaster', kind: 6, z, rect: [-X, low, X, 1.04], hatch: at.night ? 0.05 : 0.12, rel: 0.14, cal: 0.55, over: 0.2, hold: true, under: true, brush: [b(52, 2.4, 2.8, 0, 0.45), b(34, 2.6, 3, 0, 0.4), b(14, 3.2, 2.6, 0.03, 0.2), b(5, 3.4, 2.4, 0.07, 0.12)], leaves, comes: 0, thin: 0.8 };
};
export interface Put {
  o: number;
  at: readonly [number, number, number]; // left to right, towards you, turned
  half: number; // half its width
  top: number;
  low?: number; // its foot, a little below where it stands
  brush?: readonly Brush[];
  leaves: readonly [number, number];
  comes?: number;
}
const FINE: readonly Brush[] = [[11, 2.2, 3.6, 0, 0.25], [5, 2.8, 3.2, 0.035, 0.16], [2.4, 3, 2.8, 0.07, 0.1]];
export function thingLayer({ o, at, half, top, low = -0.14, brush = FINE, leaves, comes = 0.7 }: Put, [cy, cz, f, sh]: Plan['cam'], night: boolean, S = 1): Spec {
  const [x, z, turn] = at, D = cz - z, cx = (x * f) / D, r = (half * f) / D, yy = (v: number) => ((v - cy) * f) / D + sh;
  return { name: `thing${o}`, kind: 5, o, put: [x, z, turn, o], rect: [cx - r, yy(0) + (low * f) / D, cx + r, yy(top)], z, hold: true, hatch: night ? 0.27 : 0.6, rel: 0.18, over: 0.42, brush: brush.map((b) => [b[0] * S, ...b.slice(1)]), leaves, comes };
}
// How high the light on the wall may come on a phone: under the words, so no edge of it runs through them.
export const under = (at: At, [cy, cz, f, sh]: Plan['cam'], wall: number, foot: number, high: number): number => (at.wide ? high : clamp(((at.y(at.words + 12) - sh) * (cz - wall)) / f + cy - foot, 0.3, high));
// What casts a shadow, for the shaders.
export const standing = (put: readonly Put[]): Uniforms => {
  const arr = new Float32Array(24);
  put.slice(0, 6).forEach((q, i) => arr.set([...q.at, q.o], i * 4));
  return { uAt: { arr } };
};
export const roomEnv = (at: At, cam: Plan['cam'], wall: number, middle: number): Uniforms => ({ uCam: [...cam], uWin: [0, 0, 0, wall], uAsp: at.A, uNight: at.night ? 1 : 0, uWide: at.wide ? 1 : 0, uHor: [0, 1, 0, 0], uMoonR: 0, uHold: [9, 9, 9, 9], ...light(at, middle) });
