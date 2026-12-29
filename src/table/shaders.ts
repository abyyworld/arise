// The painting on Today and on the other pages, as programs for the graphics chip. Nothing here is
// a picture file: a small still life (a table, a window, the things on it) is worked out in 3D,
// then painted once with thousands of brush strokes, layer by layer, with a pencil drawing under
// the paint. After that only the finished layers move. Used by engine.ts; the numbers of the things are in objects.ts.

const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform vec3 uSun,uSunC,uSkyA,uRoom,uSkyT,uSkyL,uHaze; uniform vec4 uLamp; uniform vec3 uLampC;
uniform vec4 uCam; /* cy, cz, focal, shift */ uniform vec4 uWin; /* window x0 x1 y1, wall z */
uniform float uAsp,uNight,uWide; uniform vec4 uAt[6]; /* x z turn kind */ uniform vec4 uHor; /* sill, stretch, moon x y */ uniform float uMoonR;
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.;a*=.5;}return s;}
vec3 S(int r,int g,int b){return pow(vec3(r,g,b)/255.,vec3(2.2));}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
`;
export const QUAD = `#version 300 es
in vec2 a; uniform vec4 uRect; out vec2 s; out vec2 uv; void main(){uv=a;s=mix(uRect.xy,uRect.zw,a);gl_Position=vec4(a*2.-1.,0,1);}`;

/* 1. The still life itself: colour, direction and edges for one layer. It's kept in parts, so each
   painted page (scene.ts) takes only what it shows and adds its own (uKind 6 and up). `pane` says
   where the sun falls, `kinds` are the layers. */
const HEAD = `
in vec2 s; in vec2 uv; uniform int uKind; uniform int uSolo,uObj; uniform vec4 uPut; uniform float uHue; uniform sampler2D tNote; /* uSolo: a thing on its own, for the list */
layout(location=0) out vec4 oC; layout(location=1) out vec4 oG;
float box(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float cap(vec3 p,vec3 a,vec3 b,float r){vec3 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.))-r;}
float ell(vec3 p,vec3 r){float k0=length(p/r),k1=length(p/(r*r));return k0*(k0-1.)/k1;}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
int gS; /* which part was hit */
vec3 leafP(vec3 p,int i){float n=float(i),a=n*2.399+.5,y=.19+n*.024;p-=vec3(.012*sin(n),y,.012*cos(n));p.yz=rot(.62)*p.yz;p.xz=rot(a)*p.xz;float t=1.02-n*.05;p.xy=rot(t*.55)*p.xy;p.y+=p.x*p.x*1.7;return p-vec3(.092-.002*n,0,0);}
float dObj(int o,vec3 p,bool part){
  if(o==1){ /* parcel */ return box(p-vec3(0,.085,0),vec3(.155,.085,.105),.007); }
  if(o==2){ /* jug */ float y=p.y,r=length(p.xz);
    float R=mix(.062,.112,smoothstep(0.,.1,y)); R=mix(R,.052,smoothstep(.13,.25,y)); R+=.016*smoothstep(.29,.345,y)+.004*smoothstep(.02,.0,y);
    float b=max((r-R)*.72,max(-y,y-.345)); b=max(b,-max((r-R+.011)*.72,.3-y));
    vec3 q=p-vec3(.098,.2,0);q.xy=rot(.12)*q.xy;float e=length(vec2(length(q.xy*vec2(1.05,.72))-.055,q.z))-.0105;e=max(e*.8,-(r-R+.006));
    float d=min(b,e); if(part)gS=e<b?1:(y>.29&&r<R-.006?2:0); return d; }
  if(o==3){ /* plant */ float r=length(p.xz); float pot=max((r-mix(.062,.088,clamp(p.y/.15,0.,1.)))*.9,max(-p.y,p.y-.15)); float rim=max(r-.096,abs(p.y-.142)-.018); pot=min(pot,rim); pot=max(pot,-max(r-.078,.14-p.y));
    float d=pot; if(part)gS=0; float soil=max(r-.08,abs(p.y-.13)-.006); if(soil<d){d=soil;if(part)gS=1;}
    float st=cap(p,vec3(0,.12,0),vec3(.012,.5,.0),.007); if(st<d){d=st;if(part)gS=2;}
    for(int i=0;i<12;i++){vec3 q=leafP(p,i);float w=1.-.42*smoothstep(-.02,.1,q.x);float L=.098-.0032*float(i);float l=ell(q*vec3(1,1,1./w),vec3(L,.0075,.05))*.6; if(l<d){d=l;if(part)gS=3+i;}} return d; }
  if(o==4){ /* lemons */ vec3 q=p-vec3(-.05,.041,.0);q.xz=rot(.5)*q.xz;float a=smin(ell(q,vec3(.056,.041,.041)),length(q-vec3(.056,.002,0))-.009,.02);
    q=p-vec3(.055,.041,.035);q.xz=rot(-.9)*q.xz;float b=smin(ell(q,vec3(.056,.042,.041)),length(q-vec3(.056,.002,0))-.009,.02); if(part)gS=a<b?0:1; return min(a,b); }
  if(o==5){ /* headphones, lying on the table */ float d=9.;vec3 q=p-vec3(0,.05,-.035);
    float r=length(q.xz*vec2(1.,.86));float ring=max(length(vec2(r-.112,q.y*.5))-.0095,q.z-.045);d=ring*.8;if(part)gS=0;
    vec3 k=vec3(abs(q.x)-.112,q.y-.004,q.z-.066);k.xz=rot(-.28)*k.xz;
    float c=length(vec2(max(length(k.yz)-.040,0.),max(abs(k.x-.012)-.010,0.)))-.010;if(c<d){d=c;if(part)gS=2;}
    float f=length(vec2(max(length(k.yz)-.036,0.),max(abs(k.x+.016)-.007,0.)))-.013;if(f<d){d=f;if(part)gS=3;}
    float m=length(k.yz)-.018;m=max(m,abs(k.x-.026)-.003);if(m<d){d=m;if(part)gS=1;}return d; }
  if(o==6){ /* ball */ if(part)gS=0; return length(p-vec3(0,.11,0))-.11; }
  if(o==7){ /* books */ vec3 q=p-vec3(0,.026,0);float a=box(q,vec3(.14,.026,.1),.004);float ai=box(q-vec3(.012,0,.008),vec3(.14,.019,.1),.002); q=p-vec3(.012,.076,0);q.xz=rot(.28)*q.xz;float b=box(q,vec3(.125,.023,.088),.004); if(part)gS=a<b?0:1; return min(a,b); }
  if(o==8){ /* a folded card with your words on it */ vec3 q=p-vec3(0,.098,.030);q.yz=rot(.24)*q.yz;float a=box(q,vec3(.135,.1,.0028),.0015);vec3 z=p-vec3(0,.098,-.030);z.yz=rot(-.24)*z.yz;float b=box(z,vec3(.135,.1,.0028),.0015);if(part)gS=a<b?0:1;return min(a,b)*.9; }
  if(o==9){ /* a letter, leaning on a cup of pencils: just the letter */ vec3 q=p-vec3(0,.092,0);q.yz=rot(.30)*q.yz;if(part)gS=0;return box(q,vec3(.14,.092,.004),.003); }
  if(o==10){ /* a phone, standing */ vec3 q=p-vec3(0,.105,0);q.yz=rot(.26)*q.yz;float a=box(q,vec3(.056,.108,.0075),.0075);if(part)gS=q.z>.0035&&abs(q.x)<.0485&&abs(q.y)<.099?1:0;return a; }
  if(o==11){ /* a bag of shopping */ float y=p.y;vec3 q=p-vec3(0,.105,0);q.x+=.006*sin(y*40.);float a=box(q,vec3(.088-.012*y,.105,.056),.006);a=max(a,-box(q-vec3(0,.05,0),vec3(.079,.09,.047),.004));a=max(a,y-.2+.006*abs(fract(p.x*36.)-.5)*2.);if(part)gS=0;
    float b=cap(p,vec3(-.035,.1,0),vec3(-.085,.335,-.01),.024);if(b<a){a=b;if(part)gS=1;} vec3 z=p-vec3(.035,.215,0);float c=ell(z,vec3(.036,.042,.034));if(c<a){a=c;if(part)gS=2;} for(int i=0;i<3;i++){float n=float(i)-1.;float l=cap(p,vec3(.008,.17,-.01),vec3(.012+n*.028,.31-abs(n)*.02,-.02),.009);if(l<a){a=l;if(part)gS=3;}}return a*.9; }
  if(o==12){ /* a cup */ float r=length(p.xz);float y=p.y;float sa=max(r-.098,abs(y-.008-.10*max(r-.06,0.))-.005);float R=mix(.042,.07,smoothstep(.01,.1,y));float a=max((r-R)*.85,max(.012-y,y-.115));a=max(a,-max((r-R+.007)*.85,.1-y));vec3 q=p-vec3(.075,.068,0);float h=length(vec2(length(q.xy*vec2(1.1,.9))-.026,q.z))-.0075;h=max(h,-(r-R+.003));if(part)gS=sa<min(a,h)?2:(a<h?(y>.095&&r<R-.004?1:0):0);return min(sa,min(a,h))*.9; }
  if(o==13){ /* a dab of paint */ if(part)gS=0;return box(p-vec3(0,.1,0),vec3(.1,.1,.02),.01); }
  /*SHAPES*/return 9.; }
vec3 toL(vec4 a,vec3 p){p-=vec3(a.x,0,a.y);p.xz=rot(a.z)*p.xz;return p;}
float bound(int o){return /*ROUND*/o==3?.36:o==11?.25:.22;} float boundY(int o){return /*MIDDLE*/o==3?.3:o==5?.05:o==2||o==11?.17:o==12?.07:.1;}
float every(vec3 p){float d=9.;for(int i=0;i<6;i++){int o=int(uAt[i].w+.5);if(o==0)continue;vec3 q=toL(uAt[i],p);float b=length(q-vec3(0,boundY(o),0))-bound(o);if(b>.08)d=min(d,b);else d=min(d,dObj(o,q,false));}return d;}
float shadow(vec3 p,vec3 l,float k,float mx){if(uSolo==1)return 1.;float t=.012,r=1.;for(int i=0;i<34;i++){float d=every(p+l*t);if(d<.0008)return 0.;r=min(r,k*d/t);t+=clamp(d,.006,.09);if(t>mx)break;}return r;}
`;
export const WINDOW = `
#define WORDS 1. /* how dark the words on a card are in the still life *//* sunlight only comes in through the window, past its bars */
float pane(vec3 p){if(uSolo==1)return 1.;float t=(uWin.w-p.z)/uSun.z;vec3 q=p+uSun*t;float w=1.;float x=q.x*.62+(uWide>.5?-.05:.20);float b=abs(fract(x)-.5);w*=smoothstep(.40,.385,b);w*=smoothstep(0.,.03,q.y+.0);w*=smoothstep(3.4,3.3,q.y);return w;}
`;
const LIT = `vec3 lit(vec3 p,vec3 n,vec3 v,vec3 al,float ao,float glow,float gloss){
  float nl=max(dot(n,uSun),0.); float sh=(uSunC.r+uSunC.g>.02)?pane(p)*shadow(p+n*.003,uSun,14.,1.3):0.;
  float back=max(dot(-n,uSun),0.);
  vec3 c=al*uSunC*(nl*sh+glow*(back*.85+.15)*mix(.35,1.,sh));
  float win=clamp(.42-.58*n.z+.12*n.y,0.,1.); c+=al*uSkyA*win*ao; c+=al*uRoom*(1.05+.4*n.y+.35*n.z)*mix(.5,1.,ao); c+=al*S(150,60,58)*uSunC*max(-n.y*.6+.25,0.)*.10*ao*(1.-abs(n.y));
  c+=al*al*vec3(.5,.18,.16)*max(-n.y,0.)*.5*(1.-uNight);
  if(uLampC.r>.01){vec3 L=uLamp.xyz-p;float d=length(L);L/=d;float s2=shadow(p+n*.003,L,7.,min(d,1.1));c+=al*uLampC*(max(dot(n,L),0.)*s2)/(d*d);vec3 h=normalize(L+v);c+=uLampC*gloss*pow(max(dot(n,h),0.),50.)*s2*.8/(d*d);}
  vec3 h=normalize(uSun+v);c+=uSunC*gloss*pow(max(dot(n,h),0.),60.)*sh; vec3 r=reflect(-v,n);float fr=pow(1.-max(dot(n,v),0.),3.);c+=uSkyL*gloss*fr*smoothstep(.1,-.6,r.z)*.7;
  return c; }
vec3 tone(vec3 c){float l=dot(c,vec3(.3,.6,.1));c=max(mix(vec3(l),c,1.16),0.);c=c/(1.+c*.24);return pow(clamp(c,0.,1.),vec3(1./2.2));}
vec3 flat3(vec3 c,float k,float m){float l=dot(c,vec3(.3,.6,.1)),q=l*k,f=floor(q)+smoothstep(.3,.7,fract(q));return c*(mix(l,(f+.12)/k,m)/max(l,.004));}
vec3 V(int r,int g,int b){return vec3(r,g,b)/255.;}
void out2(vec3 c,float a,vec2 dir,float id){oC=vec4(c*a,a);oG=vec4(dir*.5+.5,id/255.,a);}
float ridge(float x,float f,float sd){return fbm(vec2(x*f+sd,sd*1.7));}
float puff(vec2 p,vec2 c,float w,float sd){float d=9.;for(int i=0;i<8;i++){float t=float(i)/7.-.5;float r=w*(.075+.17*(1.-3.6*t*t))*(.72+.6*h1(float(i)*1.7+sd));d=min(d,length(p-vec2(c.x+t*w,c.y+r*.55))-r);}return max(d,c.y-p.y-.012*sin(p.x*9.+sd)-w*.03);}
float clouds(vec2 p){float n=(vn(p*9.)-.5)*.045+(vn(p*3.)-.5)*.06;float u=1.-uHor.x,b=uHor.x;float d;
  if(uWide>.5){d=puff(p,vec2(.62,b+u*.40),1.25,3.);d=min(d,puff(p,vec2(-1.02,b+u*.50),1.05,8.));d=min(d,puff(p,vec2(-.25,b+u*.22),.7,5.));d=min(d,puff(p,vec2(1.5,b+u*.8),.8,1.));if(uAsp>2.6){d=min(d,puff(p,vec2(2.35,b+u*.34),1.1,2.));d=min(d,puff(p,vec2(-2.45,b+u*.24),1.15,6.));}}
  else{d=puff(p,vec2(-.12,b+u*.63),.86,3.);d=min(d,puff(p,vec2(.27,b+u*.40),.62,8.));d=min(d,puff(p,vec2(-.40,b+u*.31),.44,5.));}return d+n;}
`;
const DAYL = `void main(){
  vec3 dayl=uSunC*.55+uSkyA*.62+uRoom*.25; /* light out of doors */
`;
export const SKY = `  if(uKind==0){ /* sky: a few big clouds with a light side and a shaded side */
    float y=clamp((s.y-uHor.x)/(1.-uHor.x),0.,1.); vec3 c=mix(uSkyL,uSkyT,smoothstep(.0,1.05,y)); c=mix(c,mix(uSkyL,uSkyT,floor(y*4.+vn(s*3.)*.8)/4.),.45);
    float id=1.; float a=.10+.35*sin(s.x*1.6+s.y*2.3+1.); vec2 dir=vec2(cos(a),sin(a)); float up=.5*(1.-uHor.x);
    float d=clouds(s),e=.012; if(d<0.){ vec2 g=vec2(clouds(s+vec2(e,0))-d,clouds(s+vec2(0,e))-d); dir=normalize(vec2(-g.y,g.x)+vec2(.004,0)); vec2 sn=normalize(vec2(uSun.x*.8,.9)); float l=clouds(s+sn*.075*(uWide>.5?1.5:1.)); float l2=clouds(s+sn*.19*(uWide>.5?1.4:1.));
      vec3 hi=mix(uSkyL,vec3(1.,.992,.965),uNight>.5?.10:.86),mi=mix(uSkyL,mix(vec3(1),uSkyT,.22),uNight>.5?.06:.62),lo=mix(uSkyL,mix(uSkyT,vec3(.86,.85,.94),.6),uNight>.5?.3:.55);
      if(uNight>.5){hi=mix(uSkyT,uSkyL,.95);mi=mix(uSkyT,uSkyL,.62);lo=mix(uSkyT,uSkyL,.4);} c=l>0.?hi:l2>0.?mi:lo; id=l>0.?2.:l2>0.?3.:4.; }
    if(uNight>.5){float k=uMoonR/.063;vec2 mp=uHor.zw;float r=length(s-mp)/k;float mo=smoothstep(.066,.060,r);c+=vec3(.2,.27,.36)*.7*exp(-r*8.);c=mix(c,vec3(.97,.95,.84)-.10*smoothstep(.5,.7,fbm(s*34.)),mo);if(r<.063){out2(c,1.,normalize(vec2(-(s-mp).y,(s-mp).x)+.001),6.);return;}
      vec2 g=s*11.;vec2 q=floor(g);float h=h2(q);if(h>.87&&d>.02&&y>.25&&(uWide>.5?s.x>-.45:(s.y>.82&&s.x>-.12))){vec2 o=fract(g)-.5-(vec2(h2(q+3.),h2(q+7.))-.5)*.6;if(length(o)<.05+.05*h2(q+1.)){out2(mix(c,vec3(.86,.9,.95),.62),1.,vec2(.8,.6),7.);return;}}}
    out2(c,1.,dir,id); return; }
`;
export const FAR = `  if(uKind==1){ /* far hills across the water */ vec2 s=vec2(s.x,(s.y-uHor.x)/uHor.y+(uWide>.5?-.44:-.11));
    float b=uWide>.5?-.10:.05; float r1=b+.17*ridge(s.x,1.5,2.)+(uWide>.5?.12*exp(-pow((s.x-.1)*1.7,2.)):.07*exp(-pow((s.x+.22)*3.2,2.))); float r2=b-.045+.16*ridge(s.x,2.1,9.);
    float sea=b-.03; vec3 fog=uSkyL; float a=0.;vec3 c=vec3(0);float id=0.;vec2 dir=vec2(1,.1);
    if(s.y<r1){float sl=ridge(s.x+.02,1.5,2.)-ridge(s.x-.02,1.5,2.);vec3 al=V(104,132,176);c=al*al*(dayl*(.80+sl*8.*sign(uSun.x)));c=pow(c*1.1,vec3(.4545));c=mix(c,fog,.24+.3*smoothstep(r1,b-.02,s.y));a=1.;id=2.;dir=normalize(vec2(1,sl*14.));}
    if(s.y<r2){float n=fbm(s*vec2(9,16));vec3 al=mix(V(98,142,112),V(156,164,104),n);c=pow(al*al*dayl*1.3,vec3(.4545));c=mix(c,fog,.12);a=1.;id=3.;dir=normalize(vec2(1,.3));}
    if(s.y<sea-.03){float k=fbm(s*vec2(5,60));c=mix(uSkyL,uSkyT,.35+.4*k);c=mix(c,vec3(1.),.35*smoothstep(.62,.75,k)*(1.-uNight));a=1.;id=4.;dir=vec2(1,0);}
    if(uWide>.5&&uNight<.5)c=mix(c,mix(uSkyL,vec3(1),.2),.62*smoothstep(-.35,-1.,s.x));out2(c,a,dir,id);return; }
`;
export const HILL = `  if(uKind==2){ /* the near hill, with a road that climbs it */ vec2 s=vec2(s.x,(s.y-uHor.x)/uHor.y+(uWide>.5?-.44:-.11));
    float A=uWide>.5?1.:.62; float x=s.x/A; float cx=uWide>.5?.55:.36; float by0=uWide>.5?-.44:-.26; float hill=by0+(uWide>.5?.40:.36)*exp(-pow((x-cx)*1.35,2.))+.05*ridge(s.x,3.,5.)-.06*x*step(x,0.);
    float a=0.;vec3 c=vec3(0);float id=0.;vec2 dir=vec2(1,0); float top=hill;
    if(s.y<hill){a=1.;id=5.;float dep=hill-s.y;float n=fbm(vec2(s.x*3.+dep*3.,dep*14.));float band=floor((dep*13.+s.x*1.2+.5*fbm(s*3.)));float k=h1(band+3.);vec3 al=mix(V(104,150,72),V(196,186,84),smoothstep(.35,.75,k));al=mix(al,V(70,120,82),smoothstep(.72,.95,k));al*=.86+.28*n;
      float sl=clamp((x-cx)*uSun.x*1.6+.75,.35,1.25);c=pow(al*al*dayl*1.5*sl,vec3(.4545));dir=normalize(vec2(1.,-(x-cx)*.75));
      float rx=cx+.02+.34*sin(dep*17.+.4)*(.25+dep*2.2)*exp(-dep*.4);float w=.012+.05*dep;if(abs(x-rx)<w){c=pow(S(236,214,178)*dayl*1.15,vec3(.4545));id=6.;dir=normalize(vec2(cos(dep*17.),.5));}
      c=mix(c,uSkyL,.08*(1.-uNight)); }
    for(int i=0;i<9;i++){float n=float(i);float px=(cx-.62+n*.135+.05*h1(n+2.));float by=by0+(uWide>.5?.40:.36)*exp(-pow((px-cx)*1.35,2.))-.02-.05*h1(n+9.);vec2 q=vec2(x-px,s.y-by);float t=mod(n,3.);
      if(t<1.){ /* a house */ vec2 z=vec2(.036,.03);if(abs(q.x)<z.x&&q.y>-.012&&q.y<z.y){float sd=step(q.x,z.x*.2);bool wi=(abs(q.x+.013)<.0045&&abs(q.y-.012)<.007);c=pow(S(240,232,220)*dayl*mix(.6,1.2,uSun.x<0.?sd:1.-sd),vec3(.4545));if(wi)c=uNight>.5?vec3(1.,.8,.42):c*.45;a=1.;id=20.+n;dir=vec2(0,1);}
        float ro=z.y+.022-abs(q.x)*.52;if(q.y>=z.y&&q.y<ro&&abs(q.x)<z.x+.006){c=pow(S(186,84,62)*dayl*1.1,vec3(.4545));a=1.;id=40.+n;dir=vec2(1,.4);}}
      else{ /* a cypress */ float hh=.1+.05*h1(n);float hv=clamp((q.y+.015)/(hh+.015),0.,1.);float w=.019*pow(1.-hv,.62)*smoothstep(-.05,.22,hv);if(abs(q.x)<w&&q.y>-.015&&q.y<hh){float l=smoothstep(-.6,.8,q.x/.017*uSun.x);c=pow(mix(S(32,70,58),S(92,128,62),l)*dayl*1.2,vec3(.4545));a=1.;id=60.+n;dir=vec2(.12,1);}}}
    out2(c,a,dir,id);return; }
`;
export const WALL = `  if(uKind==3){ /* the wall, the window frame, the curtain */
    float D=uCam.y-uWin.w; vec2 w=vec2(s.x*D/uCam.z,(s.y-uCam.w)*D/uCam.z+uCam.x); float fr=.055; bool in1=w.x>uWin.x&&w.x<uWin.y&&w.y>.03&&w.y<uWin.z; bool in2=w.x>uWin.x-fr&&w.x<uWin.y+fr&&w.y>-.05&&w.y<uWin.z+fr;
    vec3 c=vec3(0);float a=0.;float id=0.;vec2 dir=vec2(0,1);
    if(!in1){a=1.; vec3 L=uRoom*1.05+uSkyA*.16; if(uLampC.r>.01){vec3 q=uLamp.xyz-vec3(w,uWin.w);float d=length(q);L+=uLampC*q.z/d/(d*d)*1.1;}
      if(in2){float side=w.x<uWin.x?1.:w.x>uWin.y?-1.:0.;float k=w.y<.03?1.:side*sign(uSun.x)>0.?.95:.62;float e=side>0.?(uWin.x-w.x)/fr:side<0.?(w.x-uWin.y)/fr:.5;c=S(238,240,232)*(L*1.0+uSkyA*.35*k+uSunC*.16*k*step(e,.35));id=7.+step(.35,e);if(w.y<.03)c+=S(238,240,232)*uSunC*.35;}
      else{float n=fbm(w*vec2(3,2.2));vec3 al=mix(S(104,146,128),S(134,170,140),n);float g=smoothstep(.55,.0,min(abs(w.x-uWin.x),abs(w.x-uWin.y)));c=al*(L*1.15+uSkyA*.12*g);id=9.;dir=normalize(vec2(.5,1.)*(vn(w*3.)>.5?vec2(1):vec2(-1,1)));}
      c=tone(c); }
    /* curtain, moved a little by the air */
    float cx=uWin.y+(uWide>.5?.2:.12); float cw=(uWide>.5?.40:.17); float edge=cx-cw+.05*sin(w.y*3.2+.6)+.07*smoothstep(1.4,.1,w.y)*(uWide>.5?1.4:.4); 
    if(w.x>edge&&w.x<cx+.25&&w.y>-.02+.012*sin(w.x*40.)){float u=(w.x-edge)/cw;float f=sin(u*13.+sin(u*5.+1.)*1.6+sin(w.y*2.)*.9+w.y*.7);float g=sin(u*41.+w.y);float th=.5+.5*f;vec3 al=mix(S(234,222,220),S(255,240,206),smoothstep(.2,.7,th)*(1.-uNight)+uNight);float thr=smoothstep(uWin.y+.03,uWin.y-.05,w.x);vec3 l=al*(uRoom*(1.05+1.05*th)*(uNight>.5?1.:1.75)+uSkyA*(.12+.40*thr*th)+uSunC*thr*(.2+.38*th));if(uLampC.r>.01){vec3 q=uLamp.xyz-vec3(w,uWin.w+.1);float d=length(q);l+=al*uLampC*(.5+.5*th)/(d*d)*.8;}l*=(1.-.10*g*g)*(1.-.5*uNight*(1.-uWide));c=flat3(tone(l),7.,.75);a=1.;id=10.+step(.25,f);dir=normalize(vec2(.07*cos(w.y*3.2),1));}
    out2(c,a,dir,id);return; }
`;
export const CLOTH = `
#ifndef EDGE
#define EDGE uWin.w /* where the table ends */
#endif
  if(uKind==4){ /* the table */
    if(s.y>uCam.w-.02){oC=vec4(0);oG=vec4(0);return;}
    float D=uCam.z*uCam.x/(uCam.w-s.y); vec3 p=vec3(s.x*D/uCam.z,0,uCam.y-D); if(p.z<EDGE){oC=vec4(0);oG=vec4(0);return;}
    vec3 v=normalize(vec3(0,uCam.x,uCam.y)-p); float n=fbm(vec2(p.x*2.2,p.z*6.)); vec2 lc=rot(.10)*p.xz; vec3 al=mix(S(138,44,44),S(158,58,48),n); float st=abs(fract(lc.x/.31+.18)-.5)*.31; float sid=0.; if(st<.017||abs(st-.040)<.0055){al=S(206,166,136);sid=1.;}
    float cr=lc.x*.6+.02*sin(p.z*3.); al*=1.+.10*(smoothstep(-.02,.02,lc.y+.02)-.5)+.08*(smoothstep(-.03,.03,lc.x-.06)-.5);
    float ao=clamp(every(p+vec3(0,.05,0))/.05,0.,1.)*.5+.5; ao*=clamp(every(p+vec3(0,.016,0))/.016,0.,1.)*.45+.55; vec3 c=lit(p,vec3(0,1,0),v,al,ao,0.,.0)*mix(.74,1.,uNight)+al*(uSkyA+uRoom)*vec3(.85,.72,.9)*ao*(1.-uNight*.6);
    /* polish: the things and the sky stand in it, softly */
    float fr=.10+.5*pow(1.-v.y,2.); vec3 r=vec3(-v.x,v.y,-v.z); float t=.01,hit=0.;for(int i=0;i<24;i++){float d=every(p+r*t);if(d<.003){hit=1.;break;}t+=max(d,.006);if(t>.7)break;} vec3 rf=mix(uSkyL*uSkyL*vec3(.60,.42,.62),vec3(.10,.03,.05),hit); c=mix(c,c*.55+rf*.55,fr*.62*(1.-.35*n));
    float lu=dot(c,vec3(.3,.6,.1)); vec3 tc=tone(c);tc=mix(vec3(dot(tc,vec3(.3,.6,.1))),tc,mix(.86,1.,uNight));tc=flat3(tc,6.,.6); out2(tc,1.,sid>.5?normalize(vec2(-(s.x*.9)-.10,1.)):vec2(1.,.05+.12*sin(p.x*5.+p.z*9.)),12.+sid);return; }
`;
export const THING = `  /* things on the table */
  int o=uObj; vec4 at=uPut; vec3 ro,rd;
  if(uSolo==1){ro=vec3(0,o==5?1.35:.62,o==5?1.6:2.);rd=normalize(vec3(s.x,s.y+boundY(o)-.0,0)-ro+vec3(0,0,0));}
  else{ro=vec3(0,uCam.x,uCam.y);rd=normalize(vec3(s.x/uCam.z,(s.y-uCam.w)/uCam.z,-1.));}
  vec3 cen=uSolo==1?vec3(0,boundY(o),0):vec3(at.x,boundY(o),at.y);float t=max(0.,length(cen-ro)-bound(o)-.06),far=t+bound(o)*2.+.14;bool hit=false;vec3 p,q;
  for(int i=0;i<90;i++){p=ro+rd*t;q=uSolo==1?vec3(rot(at.z)*p.xz,p.y).xzy:toL(at,p);float d=dObj(o,q,false);if(d<.0006){hit=true;break;}t+=d*.9;if(t>far)break;}
  if(!hit){oC=vec4(0);oG=vec4(0);return;}
  dObj(o,q,true);int sub=gS;vec2 e=vec2(.0008,0);vec3 n=normalize(vec3(dObj(o,q+e.xyy,false)-dObj(o,q-e.xyy,false),dObj(o,q+e.yxy,false)-dObj(o,q-e.yxy,false),dObj(o,q+e.yyx,false)-dObj(o,q-e.yyx,false)));vec3 nl=n;n.xz=n.xz*rot(at.z);
  vec3 al=vec3(.5),shine=vec3(0);float glow=0.,gloss=.12;float id=float(o)*16.+float(sub);vec2 dir=vec2(-n.y,n.x);
  if(o==1){al=S(196,148,92)*(.88+.24*fbm(q.xy*30.+q.z*20.));if(abs(q.x+.02)<.026){al=S(232,206,150);id+=1.;gloss=.35;} if(nl.z>.7&&abs(q.x-.075)<.05&&abs(q.y-.09)<.032){al=S(244,243,238);id+=2.;if(abs(fract((q.y-.06)*62.)-.5)<.16&&q.x<.075+.036*h1(floor((q.y-.06)*62.)+4.)&&q.x>.036)al*=.45;} if(nl.y>.7&&abs(q.z-.0)<.0022){al*=.6;id+=1.;} dir=nl.y>.7?vec2(1,.05):abs(nl.x)>.7?vec2(.35,1):vec2(1,.02);gloss=.03;}
  if(o==2){al=S(246,244,236);if(sub==0&&q.y>.085&&q.y<.128){al=S(222,150,40);id+=5.;dir=normalize(vec2(1.,-n.x*.35));}else if(sub==0&&q.y>.128&&q.y<.142){al=S(150,58,44);id+=6.;dir=normalize(vec2(1.,-n.x*.35));}if(sub==2)al*=.35;gloss=.5;}
  if(o==3){if(sub==0){al=S(222,164,46);gloss=.3;if(q.y>.124)id=float(o)*16.+15.;}else if(sub==1)al=S(60,42,34);else if(sub==2)al=S(98,112,52);else{vec3 l=leafP(q,sub-3);float vein=smoothstep(.004,.0015,abs(l.z));al=mix(S(44,104,62),S(98,142,58),h1(float(sub)));al=mix(al,S(170,186,96),vein*.6);if(abs(l.z)<.0022)id+=0.;glow=.75;gloss=.22;dir=normalize(vec2(cos(.62)*1.,.45)+n.xy*vec2(-.4,.4));}}
  if(o==4){al=S(255,208,46)*(.92+.16*vn(q.xy*140.));gloss=.25;glow=.22;}
  if(o==5){al=sub==3?S(52,58,74):sub==1?S(236,226,206):S(40,120,128);gloss=.4;if(sub==0)dir=normalize(vec2(-n.y-.2,.35));}
  if(o==6){vec3 d=normalize(q-vec3(0,.11,0));float best=-1.,b2=-1.;float g=1.618;int bi=0;for(int i=0;i<12;i++){int k=i/4;float s1=(i&1)==0?1.:-1.,s3=(i&2)==0?1.:-1.;vec3 f=k==0?vec3(0,s1,s3*g):k==1?vec3(s1,s3*g,0):vec3(s3*g,0,s1);float z=dot(d,normalize(f));if(z>best){b2=best;best=z;bi=i;}else if(z>b2)b2=z;}
    if(best>.935){al=S(44,52,58);id+=1.+float(bi);}else{al=S(240,240,232);if(best-b2<.022){al*=.5;id+=13.;}}gloss=.2;}
  if(o==7){if(sub==0){al=S(38,112,108);if(nl.z>.6&&abs(q.y-.026)<.018&&abs(q.x)<.134){al=S(238,232,214)*(.8+.3*fract(q.y*260.));id+=2.;}}else{al=S(204,92,60);if(nl.y>.6&&false)al*=.8;vec3 z=q-vec3(.012,.076,0);z.xz=rot(.28)*z.xz;if(abs(z.y)<.015&&abs(z.x)<.119&&z.z>.08){al=S(238,232,214)*(.8+.3*fract(q.y*260.));id+=2.;}if(z.y>.018&&abs(z.x)<.06&&abs(z.z)<.03){al=S(244,222,170);id+=3.;}}dir=vec2(1,.05);}
  if(o==8){al=uHue<.34?S(250,226,150):uHue<.67?S(246,206,196):S(206,226,236);if(sub==0){vec3 z=q-vec3(0,.098,.030);z.yz=rot(.24)*z.yz;if(z.z>.001){float k=texture(tNote,vec2(z.x/.27+.5,.5-z.y/.2)).r;al=mix(al,S(34,44,72)*.6,k*WORDS);}}else al*=.7;dir=vec2(1,.12);gloss=.02;glow=1.1;}
  if(o==9){vec3 z=q-vec3(0,.092,0);z.yz=rot(.30)*z.yz;al=S(248,238,212);float fl=.02-(.092+.02)*(1.-abs(z.x)/.14)*0.;float v=z.y-(.092-.108*(1.-abs(z.x)/.14));if(z.z>.002){if(v>0.){id+=1.;al*=.93;}else if(abs(z.x)/.14>(.092-.016-z.y)/.17+.0&&z.y<-.016+0.*fl){id+=2.;al*=.97;}if(length(z.xy-vec2(0,-.014))<.021){al=S(196,62,48);id+=3.;}}dir=vec2(1,.2);gloss=.03;}
  if(o==10){al=sub==1?S(120,186,204):S(44,52,72);if(sub==1){vec3 z=q-vec3(0,.105,0);z.yz=rot(.26)*z.yz;if(length(z.xy-vec2(0,.03))<.022){al=S(250,206,120);id+=1.;}if(length(z.xy-vec2(0,-.062))<.014){al=S(236,240,236);id+=2.;}}gloss=.3;dir=vec2(.3,1);}
  if(o==11){al=sub==0?S(206,160,104):sub==1?S(222,160,78):sub==2?S(208,66,48):S(84,146,74);if(sub==1&&fract((q.y+q.x*.6)*16.)<.22){al*=1.35;id+=4.;}dir=sub==0?vec2(.1,1):normalize(vec2(-.2,1.));gloss=.06;}
  if(o==12){al=sub==1?S(92,54,36):sub==2?S(240,226,196):S(58,112,150);if(sub==0&&q.y>.088){al=S(244,238,222);id+=4.;}gloss=.4;dir=vec2(1,.05);}
  if(o==13){al=uHue<.25?S(214,84,58):uHue<.5?S(232,176,62):uHue<.75?S(64,136,124):S(92,122,186);dir=vec2(.86,.5);gloss=0.;}
  /*TINTS*/float ao=uSolo==1?clamp(.55+q.y*2.4,0.,1.):clamp(.5+every(p+n*.05)/.05*.5,0.,1.)*clamp(.45+p.y*5.,0.,1.); vec3 c=lit(p,n,-rd,al,ao,glow,gloss)+shine;if(uSolo==1&&o==13){out2(sqrt(al)*1.02,1.,dir,id);return;}
  if(length(dir)<.05)dir=vec2(1,.2); out2(flat3(tone(c),o==3?7.:6.,.62),1.,normalize(dir),id);
`;
// The one in yellow, from behind: now. On the Calendar's road and on today's ridge.
export const WALKER = `  if(uKind==9){ /* the one in yellow, from behind: now */
    vec2 z=vec2(s.x+.02*sin(s.y*9.),s.y);float sx=sign(uSun.x),a=0.,id=0.;vec3 al=vec3(0);vec2 dir=vec2(0,1);float l=smoothstep(-.16,.16,z.x*sx)*.5+.62;
    if(z.y>.0&&z.y<.34&&(abs(z.x+.062)<.04||(abs(z.x-.06)<.04&&z.y>.045))){al=mix(S(40,58,92),S(104,126,168),uNight);id=2.;a=1.;}
    float w=mix(.215,.115,smoothstep(.24,.72,z.y));if(z.y>.24&&z.y<.74&&abs(z.x)<w-.09*smoothstep(.66,.74,z.y)){al=S(255,196,46);id=3.;a=1.;dir=vec2(.1,1);if(abs(z.x+.03)<.07&&z.y>.36&&z.y<.6){al=S(188,64,48);id=5.;}}
    float arm=abs(z.x)-mix(.225,.125,smoothstep(.36,.7,z.y));if(z.y>.36&&z.y<.7&&abs(arm)<.035){al=S(250,184,36);id=4.;a=1.;}
    vec2 e=(z-vec2(0,.83))/vec2(.092,.115);if(dot(e,e)<1.){al=S(84,52,40);id=6.;a=1.;dir=vec2(1,.2);}
    vec3 li=max(dayl*1.35*l,vec3(.42,.40,.42)*uNight);out2(pow(al*li,vec3(.4545)),a,dir,id);return;}
`;
export const stillLife = (pane: string, ...kinds: readonly string[]): string => COMMON + HEAD + pane + LIT + DAYL + kinds.join('') + '}';
// A page's own things, beside the ones above: how far a point is from one (`shape`, by its number
// `o`), its round bound and the middle of it, and its colours.
export interface Things {
  shape: string;
  round: string;
  middle: string;
  tint: string;
}
export const withThings = (src: string, t: Things): string => src.replace('/*SHAPES*/', t.shape).replace('/*ROUND*/', t.round).replace('/*MIDDLE*/', t.middle).replace('/*TINTS*/', t.tint);
export const LOOK = stillLife(WINDOW, SKY, FAR, HILL, WALL, CLOTH, THING);

/* 2. One brush stroke, many times. It takes its colour from the still life under it. */
export const BRUSH_V = COMMON + `
uniform sampler2D tC,tG; uniform vec4 uRect; uniform vec2 uGrid; uniform float uSize,uLong,uPass,uNeed,uSeed,uPx; uniform int uKind; uniform float uJit,uCal; uniform vec2 uEdge;
out vec2 q; flat out vec3 col; flat out vec4 r; flat out float ord; flat out float sid; out vec2 vuv;
void main(){int n=int(uGrid.x*uGrid.y);int i=int((uint(gl_InstanceID)*7919u+uint(uSeed*97.))%uint(n));vec2 g=vec2(i%int(uGrid.x),i/int(uGrid.x));
  r=vec4(h2(g+uSeed),h2(g+uSeed+31.7),h2(g*1.3+uSeed+5.1),h2(g*.7+uSeed+77.));vec2 c=(g+.5+(r.xy-.5)*1.1)/uGrid;vec2 sz=uRect.zw-uRect.xy;float cy=mix(uRect.y,uRect.w,c.y);
  vec4 G=textureLod(tG,c,0.);float lod=max(0.,log2(uSize*uPx*.5));vec4 C=textureLod(tC,c,uKind==0?lod+.6:lod*.75);gl_Position=vec4(3,3,3,1);q=vec2(0);vuv=vec2(0);col=vec3(0);ord=0.;sid=0.;
  if(G.a<.5||C.a<.02||cy<uEdge.x+r.z*.05+.06*vn(vec2(c.x*7.,3.))||cy>uEdge.y-r.z*.06)return;col=C.rgb/C.a; if(uNeed>0.){vec4 B=textureLod(tC,c,lod+2.2);vec4 N=textureLod(tC,c,max(lod-1.,0.));if(distance(N.rgb/max(N.a,.02),B.rgb/max(B.a,.02))+(1.-B.a)*.3<uNeed)return;col=N.rgb/max(N.a,.02);}
  vec2 d=G.xy*2.-1.;float a=atan(d.y,d.x)+(r.z-.5)*uJit;float L=uSize*uLong*(.65+.7*r.w),W=uSize*(.75+.5*r.x);vec2 v=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;q=v;vec2 o=vec2(v.x*L,v.y*W+(r.y-.5)*v.x*v.x*W*.9);o=rot(-a)*o;vec2 s=mix(uRect.xy,uRect.zw,c)+o;vuv=(s-uRect.xy)/sz;gl_Position=vec4(vuv*2.-1.,0,1);
  float cal=uCal;float j=(r.x-.5)*cal;float lum=dot(col,vec3(.3,.6,.1));col*=1.+j*.13;col+=vec3(r.y-.5,(r.z-.5)*.55,r.w-.5)*.055*cal*(.5+lum);
  ord=clamp(uPass*.22+r.w*.62,.02,.98);sid=G.z;}`;
export const BRUSH_F = `#version 300 es
precision highp float;in vec2 q;flat in vec3 col;flat in vec4 r;flat in float ord;flat in float sid;in vec2 vuv;uniform sampler2D tG;uniform float uHold;uniform vec2 uWob;layout(location=0) out vec4 o;layout(location=1) out vec4 d;
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
void main(){float br=vn(vec2(q.y*7.+r.x*40.,q.x*1.3+r.y*30.)),b2=vn(vec2(q.y*17.+r.z*40.,q.x*2.2+r.w*30.));float b=.6*br+.4*b2;
  float m=smoothstep(0.,.1,.8+.3*(b-.4)-abs(q.x))*smoothstep(1.,.84,abs(q.y)+.16*vn(vec2(q.x*2.5+r.x*9.,r.y*50.)));m*=mix(1.,smoothstep(.2,.36,b),smoothstep(.15,.95,q.x));
  if(uHold>.5){vec2 w=vec2(vn(vuv*uWob*.11),vn(vuv*uWob*.11+40.))-.5;vec4 G=texture(tG,vuv+w*3.2/uWob);if(abs(G.z-sid)>.002||G.a<.5)m=0.;}
  if(m<.02)discard;vec3 c=col*(1.+(b-.5)*.16);o=vec4(c,1.)*m;d=vec4(ord,b*.8+.2*(1.-abs(q.y)),0.,1.)*m;}`;

/* 3. The pencil drawing under the paint. Goes into the third channel. */
export const PENCIL = COMMON + `
in vec2 s;in vec2 uv;uniform sampler2D tC,tG;uniform vec2 uRes;uniform float uPx,uHatch,uWords;layout(location=0) out vec4 z;layout(location=1) out vec4 o;
float ed(vec2 p,float w){vec2 e=w/uRes;vec4 a=texture(tG,p+vec2(e.x,e.y)),b=texture(tG,p-vec2(e.x,e.y)),c=texture(tG,p+vec2(e.x,-e.y)),d=texture(tG,p-vec2(e.x,-e.y));float k=step(.002,abs(a.z-b.z))+step(.002,abs(c.z-d.z))+step(.5,abs(a.a-b.a))+step(.5,abs(c.a-d.a));return min(k,1.);}
void main(){vec2 px=uv*uRes/uPx;vec2 w1=(vec2(vn(px*.021),vn(px*.021+50.))-.5)*4.6+(vec2(vn(px*.09),vn(px*.09+9.))-.5)*1.5,w2=(vec2(vn(px*.017+80.),vn(px*.017+20.))-.5)*7.;
  float g=vn(px*1.5)*.5+vn(px*3.1)*.5;float a=ed(uv+w1*uPx/uRes,.85*uPx)*(.62+.6*vn(px*.03+3.));float b=ed(uv+w2*uPx/uRes,.55*uPx)*.55*smoothstep(.35,.7,vn(px*.024+7.));float l=max(a,b)*smoothstep(.12,.55,g+.18);
  vec4 C=texture(tC,uv);vec4 C3=textureLod(tC,uv,log2(uPx)+3.6);float lum=dot(C3.rgb,vec3(.3,.6,.1))/max(C3.a,.01);float t=(px.x*.72+px.y)*.2+vn(px*.02)*1.4;float hh=smoothstep(.34,.12,abs(fract(t)-.5))*smoothstep(.15,.6,vn(px*.05+30.)+.22);l=max(l,C.a*uHatch*hh*smoothstep(.5,.2,lum)*smoothstep(.2,.6,g+.1)*.55);
  if(uWords>.0){vec4 B=textureLod(tC,uv,log2(uPx)+4.2);float bl=dot(B.rgb,vec3(.3,.6,.1))/max(B.a,.01),sl=dot(C.rgb,vec3(.3,.6,.1))/max(C.a,.01);l=max(l,C.a*smoothstep(.05,.16,(bl-sl)/uWords));}
  z=vec4(0);o=vec4(0,0,clamp(l,0.,1.),texture(tG,uv).a);}`;

/* 4. What you see: flat painted layers standing at their real distance */
export const SHOW_V = COMMON + `
in vec2 a;uniform vec4 uRect;uniform vec4 uNow;uniform float uX;uniform float uZ;uniform vec4 uTile;out vec3 w;out float dd;void main(){
  if(uZ<-900.){w=vec3(mix(uRect.xy,uRect.zw,a),0);dd=9.;gl_Position=vec4(mix(uTile.xy,uTile.zw,a),0,1);return;}
  float z=uZ;float y;float x;if(uZ>900.){z=mix(uWin.w,min(uCam.y-.8,uNow.y-.07),a.y);y=0.;x=mix(-5.,5.,a.x);}else{float D=uCam.y-z;vec2 s=mix(uRect.xy,uRect.zw,a);x=s.x*D/uCam.z;y=(s.y-uCam.w)*D/uCam.z+uCam.x;}
  w=vec3(x,y,z);float D=uNow.y-z;dd=D;gl_Position=vec4(uNow.z*(x-uX)/uAsp,uNow.z*(y-uNow.x)+uNow.w*D,0,max(D,.0001));if(D<.02)gl_Position=vec4(3,3,3,1);}`;
export const SHOW_F = COMMON + `
in vec3 w;in float dd;uniform sampler2D tC,tD;uniform vec4 uRect;uniform float uPaint,uLine,uZ,uBody,uRel,uOver,uMist;uniform vec3 uPaper,uInk;uniform vec2 uRes;uniform vec2 uEdge;uniform vec2 uFoot;out vec4 o;
void main(){vec2 s=w.xy;if(uZ>-900.){float D=uCam.y-w.z;s=vec2(w.x*uCam.z/D,(w.y-uCam.x)*uCam.z/D+uCam.w);}vec2 uv=(s-uRect.xy)/(uRect.zw-uRect.xy);if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.)discard;
  vec4 C=texture(tC,uv),D=texture(tD,uv);vec2 e=1.3/uRes;float hx=texture(tD,uv+vec2(e.x,0)).g-texture(tD,uv-vec2(e.x,0)).g,hy=texture(tD,uv+vec2(0,e.y)).g-texture(tD,uv-vec2(0,e.y)).g;
  float am=uPaint;float od=D.r/max(C.a,.05);float v=smoothstep(od*.8-.02,od*.8+.05,am)*step(.001,uPaint);
  float body=D.a*uBody;vec3 pc=mix(C.rgb*(1.+(hx*.6-hy)*uRel),uHaze*C.a,uMist);float ln=min(D.b*uLine,1.)*smoothstep(uEdge.x,uEdge.x+.12,s.y);vec3 base=mix(uPaper,uInk,ln);body=max(body,ln);float pa=C.a*v;
  /* thin paint lets the drawing through */
  pc*=1.-uOver*D.b;vec3 c=pc*v+base*body*(1.-pa);float a=pa+body*(1.-pa);float f=smoothstep(.22,.6,dd);
  /* the foot of the picture: the last strokes of a dry brush */
  if(uFoot.x>0.){vec2 g=gl_FragCoord.xy/uFoot.y;float y=g.y/uFoot.x+.22*(vn(vec2(g.x*.011,2.))-.5);if(y<1.3)f*=smoothstep(.0,.1,y*1.05-.12-.75*vn(vec2(g.x*.012+4.*floor(g.y/9.),g.y*.21))-.12*vn(g*vec2(.05,.8)));}
  o=vec4(c,a)*f;}`;
