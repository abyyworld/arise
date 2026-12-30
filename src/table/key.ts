// Settings' picture, a small one so the settings themselves are close: the rail by the door of the
// same room, with the key, a bag and an umbrella on its pegs, and a hat where there's room. As you scroll it goes up and away.

import type { Uniforms } from './engine';
import { clamp, smooth } from './hand';
import { PATCH, plaster, type Put, roomEnv, standing, thingLayer, wallLayer } from './room';
import type { At, Plan, Scene } from './scene';
import { stillLife, THING, type Things, withThings } from './shaders';

const WALL_Z = -0.07, PEG = 0.5; // how high the pegs are over the lowest thing
const KEY = 16, BAG = 17, UMBRELLA = 18, HAT = 19;

const HUNG: Things = {
  shape: `
  if(o==16){ /* the key, on a ring with a tag */ vec3 q=p-vec3(0,.452,0);float d=length(vec2(length(q.xy)-.044,q.z))-.005;if(part)gS=0;
    q=p-vec3(-.012,0,.006);q.xy=rot(-.07)*q.xy;vec3 b=q-vec3(0,.355,0);float k=length(vec2(length(b.xy*vec2(.9,1.))-.047,max(abs(b.z)-.004,0.)))-.0115;k=min(k,cap(q,vec3(0,.3,0),vec3(0,.1,0),.0115));k=min(k,min(box(q-vec3(.032,.115,0),vec3(.03,.012,.006),.003),box(q-vec3(.026,.158,0),vec3(.024,.011,.006),.003)));k=min(k,length((q-vec3(0,.297,0))*vec3(1,1.6,1))-.019);if(k<d){d=k;if(part)gS=1;}
    q=p-vec3(.034,.41,.016);q.xy=rot(.32)*q.xy;float t=box(q-vec3(.0,-.09,0),vec3(.036,.062,.004),.004);t=max(t,.008-length(q.xy+vec2(0,.045)));t=min(t,cap(q,vec3(0,.012,0),vec3(0,-.045,0),.0025));if(t<d){d=t;if(part)gS=2;}return d*.85; }
  if(o==17){ /* a bag */ vec3 q=vec3(abs(p.x),p.yz);float d=cap(q,vec3(.012,.5,.01),vec3(.112,.2,.0),.0085);if(part)gS=0;float b=box(p-vec3(0,.112,.015),vec3(.138-.05*p.y,.108,.04),.026);if(b<d){d=b;if(part)gS=1;}
    vec3 z=p-vec3(0,.158,.052);z.y+=.9*z.x*z.x;b=box(z,vec3(.13,.056,.011),.01);if(b<d){d=b;if(part)gS=2;}b=box(p-vec3(0,.093,.064),vec3(.014,.022,.007),.004);if(b<d){d=b;if(part)gS=3;}return d*.85; }
  if(o==18){ /* an umbrella, rolled */ float a=atan(p.z,p.x),R=mix(.012,.047,smoothstep(.03,.33,p.y))*(1.+.09*sin(a*6.+p.y*9.))*mix(1.,.55,smoothstep(.33,.37,p.y));float d=max((length(p.xz)-R)*.8,max(.03-p.y,p.y-.37));if(part)gS=0;float s=min(cap(p,vec3(0,0,0),vec3(0,.05,0),.005),cap(p,vec3(0,.36,0),vec3(0,.47,0),.007));vec3 q=p-vec3(-.03,.47,0);float h=max(length(vec2(length(q.xy)-.03,q.z))-.009,-q.y);s=min(s,min(h,cap(p,vec3(-.06,.47,0),vec3(-.06,.45,0),.009)));if(s<d){d=s;if(part)gS=1;}return d*.8; }
  if(o==19){ /* a hat, hung by its crown */ vec3 q=p-vec3(0,.385,.03);q.yz=rot(.16)*q.yz;q.z+=.9*q.y*q.y+.35*q.x*q.x;float d=max(abs(q.z)-.006,length(q.xy*vec2(1.,1.06))-.15)*.75;if(part)gS=0;float c=ell(q-vec3(0,.004,.03),vec3(.088,.08,.062));c=max(c,.035-length(q-vec3(0,.012,.118)));if(c<d){d=c;if(part)gS=q.z<.034?2:1;}return d*.8; }
  `,
  round: 'o==16?.25:o==17?.3:o==18?.28:o==19?.2:',
  middle: 'o==16?.28:o==17?.27:o==18?.25:o==19?.385:',
  tint: `
  if(o==16){al=sub==0?S(92,104,116):sub==1?S(196,116,74):S(188,58,46);if(sub==2&&abs(q.x-.055)<.018&&abs(q.y-.315)<.028)al=S(244,232,208);gloss=sub==2?.05:.6;dir=vec2(.1,1);}
  if(o==17){al=sub==0?S(110,66,46):sub==3?S(232,214,180):S(48,116,118);if(sub==2){al=S(60,134,132);id+=2.;}gloss=.08;dir=sub==0?vec2(.3,1):sub==1?vec2(.05,1):vec2(1,.12);}
  if(o==18){float a=atan(q.z,q.x);al=sub==0?S(166,52,52):S(150,98,60);if(sub==0&&sin(a*6.+q.y*9.)<-.3){al*=.72;id+=3.;}if(sub==0&&abs(q.y-.22)<.012){al=S(236,214,188);id+=5.;}gloss=.1;dir=vec2(.08,1);}
  if(o==19){al=sub==2?S(236,214,180):sub==1?S(110,128,82):S(94,114,74);dir=vec2(-q.y+.385,q.x);if(sub>0)dir=vec2(1,.1);gloss=.04;}
  `,
};
// The rail: a painted board, from uHor.z on, and its pegs.
const RAIL = `
  if(uKind==7){ float D=uCam.y-uWin.w-.02;vec3 p=vec3(s.x*D/uCam.z,(s.y-uCam.w)*D/uCam.z+uCam.x,uWin.w+.02);float h=abs(p.y-${(PEG + 0.018).toFixed(3)});vec3 al=vec3(0);float id=0.;vec2 dir=vec2(1,.01);float n=fbm(vec2(p.x*4.,p.y*50.)),b=9.;
    for(int i=0;i<4;i++)b=min(b,length(p.xy-vec2(uHold[i],${PEG.toFixed(3)}))-.018);
    if(b<0.){al=S(236,206,160);id=5.;dir=vec2(0,1);}else if(h<.058&&p.x>uHor.z){al=mix(S(150,62,48),S(176,82,58),n);id=3.;if(h>.05){al*=1.18;id=4.;}}else{oC=vec4(0);oG=vec4(0);return;}
    vec3 c=lit(p,vec3(0,0,1),vec3(0,0,1),al,1.,0.,.05);out2(flat3(tone(c),7.,.5),1.,dir,id);return;}
`;

function compose(at: At): Plan {
  const { W, H, unit, A, wide, y } = at, cz = 2.4, cy = 0.3;
  // On a phone the rail is under the title, on a laptop over it, from side to side.
  const foot = H - (wide ? 52 : 58), k = clamp(wide ? (foot - 104) / PEG : (foot - at.words - 34) / (PEG + 0.07), 200, 520); // page pixels to one of the room's measures
  const f = (k * cz) / unit, sh = y(foot) + (cy * f) / cz, world = (px: number) => ((px / unit - A) * cz) / f, cam = [cy, cz, f, sh] as const;
  const all = wide && W >= 1240 ? [KEY, BAG, HAT, UMBRELLA] : [KEY, BAG, UMBRELLA];
  const step = wide ? clamp((W * 0.135) / k, 0.3, 0.52) : clamp((W * 0.29) / k, 0.3, 0.46), first = world(W * (!wide ? 0.2 : all.length > 3 ? 0.53 : 0.58));
  const put: Put[] = all.map((o, i) => ({ o, at: [first + step * i + (o === UMBRELLA ? 0.03 : 0), 0, o === KEY ? 0.3 : 0.12] as const, half: 0.2, top: PEG + 0.05, low: -0.03, leaves: [0.34 + 0.12 * i, 0.72 + 0.1 * i] as const, comes: 0.6 + 0.15 * i }));
  const env: Uniforms = { ...roomEnv(at, cam, WALL_Z, first + step), ...standing(put), uHold: [0, 1, 2, 3].map((i) => first + step * (all[i] === UMBRELLA ? i + 0.03 / step : i)), uHor: [0, 1, -9, 0] };
  env.uPatch = [first + step * (wide ? 1.4 : 1), -0.12, wide ? 0.72 : 0.5, 0.95];
  env.uLamp = [first + step * 1.6, 0.8, 0.8, 1];
  env.uLampC = (env.uLampC as number[]).map((v) => v * 2);
  const X = A * 1.12, yy = (v: number) => ((v - cy) * f) / (cz - WALL_Z) + sh, S = wide ? 0.8 : 0.62;
  return {
    env,
    cam,
    layers: [
      wallLayer(at, WALL_Z, -1.02, S),
      { name: 'rail', kind: 7, z: WALL_Z + 0.01, rect: [-X, yy(PEG - 0.06), X, yy(PEG + 0.1)], hatch: at.night ? 0.2 : 0.4, rel: 0.16, cal: 0.6, over: 0.3, hold: true, brush: [[8 * S, 3.6, 3.2, 0, 0.08], [4 * S, 3.6, 2.8, 0.03, 0.06], [2.2 * S, 3, 2.4, 0.06, 0.06]], leaves: [0.5, 0.95], comes: 0.35 },
      ...put.map((q) => thingLayer(q, cam, at.night, wide ? 0.8 : 0.6)),
    ],
  };
}

function view(p: number, [cy, cz, f, sh]: Plan['cam']) {
  return { cam: [cy - 0.16 * smooth(0, 1, p), cz, f, sh], x: 0 };
}

const key: Scene<null> = { look: withThings(stillLife(PATCH, plaster(), RAIL, THING), HUNG), where: 5, compose, view };
export default key;
