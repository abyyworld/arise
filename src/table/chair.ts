// Me's picture: your own chair, with the lamp and the plant beside it, in the same room as Today's
// table. The light of the hour falls on the wall behind it, and in the evening the lamp is on. As you
// scroll you come up to it and sit down: the light goes off the wall, then the paint off the things.

import type { Uniforms } from './engine';
import { BRUSH, clamp, smooth } from './hand';
import { lampOn } from './light';
import { OBJECT } from './objects';
import { big, furniture, FURNITURE, LAMP_HIGH, PATCH, plaster, type Put, roomEnv, standing, thingLayer, under, wallLayer } from './room';
import type { At, Plan, Scene } from './scene';
import { stillLife, THING, withThings } from './shaders';

const WALL_Z = -0.75;

const FLOOR = `
  if(uKind==7){ /* the floor: tiles of red clay, and the board along the wall */
    float yW=(0.-uCam.x)*uCam.z/(uCam.y-uWin.w)+uCam.w,yB=(.09-uCam.x)*uCam.z/(uCam.y-uWin.w)+uCam.w;if(s.y>yB){oC=vec4(0);oG=vec4(0);return;}
    if(s.y>yW){float x=s.x*(uCam.y-uWin.w)/uCam.z;vec3 p=vec3(x,.05,uWin.w);vec3 c=lit(p,vec3(0,0,1),vec3(0,0,1),S(222,214,198),1.,0.,0.)+S(222,214,198)*uRoom*.5;out2(flat3(tone(c),7.,.5),1.,vec2(1,.01),3.);return;}
    float D=uCam.z*uCam.x/(uCam.w-s.y);vec3 p=vec3(s.x*D/uCam.z,0,uCam.y-D);vec3 v=normalize(vec3(0,uCam.xy)-p);
    vec2 g=rot(.32)*p.xz*4.4;g.x+=.5*mod(floor(g.y),2.);vec2 i=floor(g),q=fract(g);float h=h2(i+3.),n=fbm(p.xz*vec2(5.,9.));vec3 al=mix(S(158,62,48),S(190,92,66),h);al=mix(al,S(140,66,74),step(.82,h2(i+9.)));al*=.86+.28*n;bool gap=min(q.x,q.y)<.045;if(gap)al=S(118,60,54);
    float ao=clamp(every(p+vec3(0,.06,0))/.06,0.,1.)*.5+.5;ao*=clamp(every(p+vec3(0,.02,0))/.02,0.,1.)*.4+.6;ao*=.72+.28*smoothstep(0.,.3,p.z-uWin.w);
    vec3 c=lit(p,vec3(0,1,0),v,al,ao,0.,.05)+al*(uSkyA*.55+uRoom*.8)*ao*(1.-.6*uNight);out2(flat3(tone(c),6.,.55),1.,normalize(vec2(1.,.1+.1*sin(p.x*7.))),gap?4.:10.+floor(h*30.));return;}
`;

function compose(at: At): Plan {
  const { W, H, unit, A, wide, y } = at, cz = 4, cy = 1.0;
  const tall = wide ? clamp(Math.min(H * 0.62, (H - 62 - 86) / 1.2), 200, 330) : clamp(Math.min(W * 0.5, (H - 66 - at.words) / 1.2), 84, 214); // the chair on the page, px: the lamp clears the bar, and on a phone it stands under the words
  const f = (tall * cz) / unit, sh = y(H - (wide ? 62 : 58)) + (cy * f) / cz, world = (px: number) => ((px / unit - A) * cz) / f, cam = [cy, cz, f, sh] as const;
  const middle = world(wide ? W * 0.72 : W * 0.56), gap = wide ? 0.62 : 0.47, b = big(wide ? 0.74 : 0.62);
  const put: Put[] = [
    { o: FURNITURE.lamp, at: [middle + gap * 0.98, -0.32, 0], half: 0.22, top: 1.2, leaves: [0.3, 0.74], comes: 0.5 },
    { o: FURNITURE.chair, at: [middle, 0, -0.42], half: 0.42, top: 1.1, leaves: [0.55, 0.96], comes: 0.7 },
    { o: OBJECT.plant, at: [middle - gap * 1.04, 0.12, 0.3], half: 0.26, top: 0.62, brush: BRUSH[3], leaves: [0.42, 0.86], comes: 0.9 },
  ];
  const lit = lampOn(at.hour);
  const env: Uniforms = { ...roomEnv(at, cam, WALL_Z, middle), ...standing(lit ? put.slice(1) : put) }; // (lit, its own shade doesn't hold its light back)
  env.uPatch = [middle - (wide ? 0.25 : 0.05), 0.36, wide ? 0.86 : 0.52, under(at, cam, WALL_Z, 0.36, wide ? 1.15 : 0.98)];
  env.uLamp = [put[0].at[0], LAMP_HIGH, put[0].at[1], 1];
  env.uLampC = (env.uLampC as number[]).map((v) => v * (wide ? 2.6 : 1.65));
  const wall = sh + ((0.09 - cy) * f) / (cz - WALL_Z), X = A * 1.12;
  return {
    env,
    cam,
    layers: [
      wallLayer(at, WALL_Z, wall - 0.06, wide ? 0.74 : 0.62),
      { name: 'floor', kind: 7, z: WALL_Z, rect: [-X, -1.06, X, wall + 0.02], hatch: at.night ? 0.18 : 0.4, rel: 0.16, cal: 0.6, over: 0.3, hold: true, brush: [b(18, 2.6, 3.2, 0, 0.3), b(8, 3, 2.8, 0.03, 0.2), b(3.6, 3, 2.4, 0.06, 0.12)], leaves: [0.3, 0.8], comes: 0.3 },
      ...put.map((q) => thingLayer(q, cam, at.night, wide ? 0.9 : 0.72)),
    ],
  };
}

// Up to the chair, and down to where you'd sit.
function view(p: number, [cy, cz, f, sh]: Plan['cam']) {
  const k = smooth(0, 1, p);
  return { cam: [cy - 0.34 * k, cz - 0.95 * k, f, sh - 0.3 * k], x: 0 };
}

const chair: Scene<null> = { look: withThings(stillLife(PATCH, plaster(), FLOOR, THING), furniture()), where: 4, compose, view };
export default chair;
