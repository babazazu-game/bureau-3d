// Materials of the house, the ground, the plants and the sea.
import {COMMON} from './light.js?v=2';
export const VERT=/* glsl */`precision highp float;precision highp int;
 in vec4 position;in vec4 n;
 #if defined(HOUSE)||defined(TRI)
  in vec2 u;out vec2 U;
 #endif
 #ifdef HOUSE
  in vec2 l;in vec4 e;out vec2 L;out vec4 E;
 #endif
 #ifdef VC
  in vec4 c;out vec3 C;uniform float vcs;
 #endif
 #ifdef LEAF
  in vec4 l;out vec3 L;
 #endif
 #ifdef INST
  in vec4 at;in float extra;
 #endif
 #ifdef FLOORS
  in float lift;
 #endif
 uniform mat4 viewMatrix,projectionMatrix;uniform vec3 lo,span;uniform float rise,time,wind;
 out vec3 P,N;flat out int mt,pl,who;flat out float br,ex;
 void main(){
  int code=int(position.w+.5);mt=code&31;pl=(code>>5)&15;who=code>>9;br=n.w;ex=0.;
  P=lo+position.xyz*span/65535.;N=n.xyz;
  #ifdef INST
   float a=at.w,cs=cos(a),sn=sin(a);mat3 M=mat3(cs,0.,-sn,0.,1.,0.,sn,0.,cs);
   #ifdef LEAF
    P*=extra;
   #else
    ex=extra;
   #endif
   P=M*P+at.xyz;N=M*N;
   #ifdef LEAF
    {float q=max(P.y-at.y,0.);P.x+=wind*q*(.010*sin(time*1.3+at.x*.7+at.z)+.006*sin(time*3.1+P.z*2.+P.y));P.z+=wind*q*.008*sin(time*1.7+at.z*.9+P.x*1.6);}
   #endif
  #endif
  #ifdef FLOORS
   P.y+=lift;
  #endif
  P.y+=rise;
  #if defined(HOUSE)||defined(TRI)
   U=u*.002;
  #endif
  #ifdef HOUSE
   L=l;E=e*.001;
  #endif
  #ifdef VC
   C=c.rgb*c.rgb*vcs;
  #endif
  #ifdef LEAF
   L=l.xyz;
  #endif
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
 }`;
const HEAD=COMMON+/* glsl */`
 in vec3 P,N;flat in int mt,pl,who;flat in float br,ex;out vec4 frag;
 uniform sampler2DArray tx;uniform vec4 mats[19];uniform vec3 avg[19],pal[16];uniform float ghost,far1;
 #if defined(HOUSE)||defined(TRI)
  in vec2 U;
 #endif
 float ign(){return fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));}
 uniform sampler2D seaT;
 vec4 untile(vec2 q,float layer){   // two shifted copies, chosen by a slow noise
  vec2 dx=dFdx(q),dy=dFdy(q);float k=textureGrad(seaT,q*.031+layer*.17,dx*.031,dy*.031).b*9.;float i=floor(k),f=fract(k);vec2 a=sin(vec2(3.,7.)*i),b=sin(vec2(3.,7.)*(i+1.));
  vec4 s=textureGrad(tx,vec3(q+a,layer),dx,dy),t=textureGrad(tx,vec3(q+b,layer),dx,dy);return mix(s,t,smoothstep(.25,.75,f-.25*dot(s.rgb-t.rgb,vec3(1.))));}
 float wave(float x){return .5+.5*sin(x);}
 void surface(vec2 uv,vec3 n0,float dist,out vec3 a,out vec3 n,out float rough,out float f0){
  vec4 m=mats[mt];vec2 q=uv/m.x;vec4 t=mt==12||mt==13||mt==14?untile(q,float(mt)):texture(tx,vec3(q,float(mt)));a=t.rgb;rough=m.y;f0=m.z;n=n0;
  if(mt>9&&mt<15||mt==16){float m1=texture(seaT,uv/61.).b,m2=texture(seaT,uv.yx/19.+.3).b;a*=1.+(m1-.5)*(mt==12?.75:.40)+(m2-.5)*(mt==12?.50:.22);if(mt==12){a=mix(a,vec3(lum(a)),.16)*vec3(1.05,1.,.98);a=mix(a,a*vec3(1.35,1.08,.80),smoothstep(.46,.70,m1));}}   // breaks the repeat on wide ground
  if(pl>0){vec3 c=ex>.5?pal[int(ex+.5)]:pal[pl];a=mt==18?a*c/avg[18]*.96:c*mix(vec3(1.),a/avg[mt],.9);if(mt==18&&pl!=2&&pl!=5){rough=.36;}}
  else if(ex>.5&&mt==18&&pl==0){a=pal[int(ex+.5)]*.9;rough=.16;f0=.05;}
  if(dist<26.){vec2 dx=dFdx(q),dy=dFdy(q);float h=t.a,hx=texture(tx,vec3(q+dx,float(mt))).a-h,hy=texture(tx,vec3(q+dy,float(mt))).a-h;vec3 px=dFdx(P),py=dFdy(P),r1=cross(py,n0),r2=cross(n0,px);float d=dot(px,r1);
   vec3 g=sign(d)*(hx*r1+hy*r2)*m.w*smoothstep(26.,10.,dist);n=normalize(abs(d)*n0-g*1.6);}
 }`;
export const SOLID=HEAD+/* glsl */`
 #ifdef HOUSE
  in vec2 L;in vec4 E;uniform sampler2D lmT,s0T,s1T;uniform vec3 lmS,s0S,s1S,w0,w1;uniform float inside,doll,flatSel,xray;uniform sampler2D stT;uniform vec4 lampIn;uniform float gain;
  #ifdef ROOMS
   uniform sampler2D bulbT;
  #endif
 #endif
 #ifdef VC
  in vec3 C;
 #endif
 #if defined(GROUND)||defined(VC)
  uniform sampler2D poolT;
 #endif
 #ifdef GROUND
  uniform sampler2D lmT;uniform vec3 lmS;
 #endif
 void main(){
  vec3 V=cameraPosition-P;float dist=length(V);V/=dist;vec3 n0=normalize(N);
  #ifdef HOUSE
   #ifdef ROOMS
    if(doll>.5){if(P.y-far1>2.99&&n0.y<-.5)discard;}else if(who==9)discard;
    if(xray>.5){if(!(who==7||who==8)||n0.y<-.5)discard;}
   #endif
   #ifndef ROOMS
   if(ghost>0.&&ign()<ghost*1.02-.01)discard;
   #endif
  #endif
  vec3 a,n;float rough,f0;vec2 uw=U;
  #ifdef GROUND
   uw=abs(n0.y)>.5?vec2(P.x,-P.z):vec2(P.x+P.z,P.y);if(mt==16)uw=uw.yx;
  #endif
  #ifndef LAND
  surface(uw,n0,dist,a,n,rough,f0);
  #else
  n=n0;
  #endif
  #ifdef ROOMS
   if(dist<7.&&mt<19){vec3 g=texture(tx,vec3(U/mats[mt].x*vec2(4.7,5.3)+.37,float(mt))).rgb/avg[mt];a*=mix(vec3(1.),g,.55*smoothstep(7.,2.,dist));}
  #endif
  bool pane=false;
  #ifdef MODEL
   if(mt==18&&pl==11)pane=true;else{if(mt==2)a*=pal[int(ex+.5)]*1.18;a*=1.+br;a*=.90+.10*wave(P.y*.7+P.x*.05);}
  #else
   a*=1.+br;
  #endif
  vec3 lm=vec3(.5,.5,.10),bounce=vec3(0.);
  #ifdef MODEL
   lm*=mix(.42,1.,smoothstep(-1.,9.,P.y))*(n0.y<-.5?.35:1.);
  #endif
  #ifdef STREET
   {float k=1.-.35*smoothstep(4.,0.,abs(P.y-0.))*0.;lm*=k;}
  #endif
  float glow=0.;
  #ifdef HOUSE
   {vec3 t=texture(lmT,L).rgb;lm=t*t*t*lmS;t=texture(s0T,L).rgb;vec3 b0=t*t*t*s0S;t=texture(s1T,L).rgb;vec3 b1=t*t*t*s1S;bounce=(dot(b0,w0)+dot(b1,w1))*sunE;}
   #ifndef ROOMS
   if(mt<4||mt==18&&pl==1){ // joints between the panels
    float d=min(min(E.x,E.z),min(E.y,E.w)),px=max(fwidth(d),1e-4),w=mt==18?.004:.0045,j=max(min(w,d+px*.5)-max(-w,d-px*.5),0.)/px;if(d<30.)a*=1.-.72*min(j,1.);
   }
   #endif
  #endif
  #ifdef GROUND
   {vec2 q=vec2((P.x+46.)/132.,(P.z+64.)/128.);vec3 t=texture(lmT,q).rgb;t=t*t*t*lmS;vec2 b=smoothstep(vec2(0.),vec2(.03),q)*smoothstep(vec2(0.),vec2(.03),1.-q);b.x*=smoothstep(74.9,73.6,P.x);lm=mix(lm,t,b.x*b.y);}
  #endif
  #ifdef VC
   lm=C;
  #endif
  #ifdef LAND
   {vec2 q=P.xz,gx=dFdx(q),gy=dFdy(q);
    #define NZ(k,o) textureGrad(seaT,q*(k)+o,gx*(k),gy*(k))
    vec4 z1=NZ(1./310.,0.),z3=NZ(1./27.,.71);float n1=z1.b,n2=NZ(1./83.,.37).b,n3=z3.b,shoreY=P.y+(n3-.5)*1.2,w=smoothstep(-.35,-.95,shoreY)*step(P.x,-20.),cl=smoothstep(.93,.74,n0.y+.10*(n3-.5))*step(-.5,P.y),wet=0.;a=vec3(0.);
    if(w<1.&&cl<1.){float fd=smoothstep(90.,700.,dist),green=smoothstep(.50,.66,n2*.6+n1*.4),pale=smoothstep(.55,.70,n1*.65+n3*.35);vec3 s1=avg[14];if(fd<1.)s1=mix(untile(q/mats[14].x,14.).rgb,s1,fd*.8);
     s1*=mix(vec3(1.),vec3(.70,.76,.62),green*.75)*mix(vec3(1.),vec3(1.25,1.24,1.22),pale*.65)*(.82+.36*n3);
     if(dist>140.){float far3=smoothstep(140.,600.,dist),dots=smoothstep(.60,.72,NZ(1./11.3,0.).b)*(.35+.65*green);s1=mix(s1,vec3(.115,.12,.07),dots*far3*.55);}a=s1;}   // bushes too far to be modelled
    rough=.94;f0=.03;
    if(w>0.){vec3 sa=dist<500.?untile(q/mats[13].x,13.).rgb:avg[13];a=mix(a,sa*(.86+.28*n3),w);wet=smoothstep(-1.85,-2.35,P.y+.25*(n3-.5));a*=mix(vec3(1.),vec3(.46,.44,.42),wet);rough=mix(.94,.36,wet);f0=mix(.03,.045,wet);}
    if(cl>0.){float wob=n2*9.+n3*3.,band=textureLod(seaT,vec2(.31,(P.y+wob*.35)/47.),0.).b,b2=textureLod(seaT,vec2(.77,(P.y+wob*.2)/9.),1.).b;vec2 rq=vec2(q.x+q.y,P.y*1.6)/9.;vec3 rk=textureGrad(tx,vec3(rq,15.),(gx.xx+gx.yy)*vec2(.11,.11),(gy.xx+gy.yy)*vec2(.11,.11)).rgb/avg[15];
     vec3 cliff=mix(vec3(.66,.58,.46),vec3(.50,.30,.18),smoothstep(.46,.66,band));cliff=mix(cliff,vec3(.80,.76,.68),smoothstep(.55,.42,band)*.8)*(.72+.56*b2)*mix(vec3(1.),rk,.7);a=mix(a,cliff,cl);}
    vec2 g=((z3.rg*2.-1.)*.45+(z1.rg*2.-1.)*.9+(NZ(1./71.,.2).rg*2.-1.)*.6);n=normalize(n+vec3(-g.x,0.,-g.y)*(1.-wet)*smoothstep(-.6,.2,P.y+.8));}   // relief too small for the mesh
  #endif
    #ifdef ROOMS
   if(abs(n0.y)<.5&&doll<.5){float k=mix(.62,1.,smoothstep(.0,.14,P.y-far1));lm*=k;bounce*=k;}
  #endif
  float sh=shade(P,n0),nl=max(dot(n,sun),0.)*step(0.,dot(n0,sun)+.02);
  float nlSoft=mt==12?mix(nl,max(sun.y,0.),.4):nl;
  vec3 c=a*(lm.r*west+lm.g*east+lm.b*gnd+bounce+sunE*nlSoft*sh/3.14159);
  // reflections of the sky, gloss of the sun
  float nv=clamp(dot(n,V),0.,1.),F=f0+(1.-f0)*pow(1.-nv,5.)*(1.-rough)*(1.-rough*.6);vec3 r=reflect(-V,n);float open=clamp((lm.r+lm.g)*1.4,0.,1.);
  #ifdef ROOMS
   open*=.25;
  #endif
  vec3 env=r.y>0.?mix(sky(r),(west+east)*.5,rough):mix(gnd*.8,(west+east)*.25,smoothstep(0.,-.4,r.y)*.5);
  #if defined(HOUSE)&&!defined(ROOMS)
   if(inside>.5)env=mix((west+east)*.10,env,smoothstep(9.,12.,dist));   // seen from the room a frame mirrors the room, not the horizon
  #endif
  c+=env*F*open;
  vec3 h=normalize(V+sun);c+=sunE*nl*sh*F*ggx(clamp(dot(n,h),0.,1.),max(rough*rough,.05))*.25;
  #if defined(GROUND)||defined(VC)
   {vec2 q=vec2((P.x+46.)/132.,(P.z+64.)/128.);if(night>0.&&q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.)c+=a*vec3(1.,.66,.36)*texture(poolT,q).r*night*.85*(P.y<4.?1.-max(P.y,0.)*.16:0.)*(n0.y*.5+.5);}
  #endif
  #ifdef EMIT
   c+=vec3(1.,.78,.52)*night*2.5;
  #endif
  #ifdef HOUSE
   #ifdef ROOMS
    {vec3 bl=texture(bulbT,L).rgb;bl=bl*bl*bl;c+=a*vec3(1.,.83,.62)*(min(bl.r,.9)*lampIn.x+min(bl.g,.9)*lampIn.y)*4.;}
    if(doll>.5){vec3 top=sunE*max(sun.y,.12)*.10+(west+east)*.34;c+=a*top*(n0.y>.5?1.:.62+.18*n0.x-.10*n0.z);}
    if(doll>.5&&flatSel>.5){bool on=abs(float(who)-flatSel)<.5;if(who==9)c=vec3(.018,.024,.030)/expo*3.;else if(!on){float g=lum(c);c=mix(vec3(g),c,.45)*.60;}}
    if(xray>.5){float fr=pow(1.-nv,2.);vec3 k=who==8?vec3(1.,.62,.26):vec3(.36,.80,1.);if(n0.y>.5)c=k*(who==8?.90:.55)*(.75+.35*lum(a));else{if(ign()>.40+.5*fr)discard;c=k*(.34+.5*fr);}frag=vec4(c,1.);return;}
   #else
    if(who>0&&flatSel>.5){vec4 s=texelFetch(stT,ivec2(who,0),0);c=mix(c,(vec3(.95,.52,.16)*(.35+.75*lum(a)))*.62/expo,s.r*.42);c=mix(c,(vec3(.10,.62,.86)*(.4+.8*lum(a)))*.7/expo,s.g*.62);}
    if(night>0.&&P.y<4.6&&P.y>.2)c+=a*vec3(1.,.70,.42)*night*.16*smoothstep(4.6,1.,P.y);if(night>0.&&P.y>4.4)c+=a*vec3(1.,.66,.36)*night*.17*exp(-(P.y-4.4)/4.2)*(1.-abs(n0.y));
   #endif
  #endif
  #ifdef MODEL
   if(pane){vec3 r2=reflect(-V,n0);float up=smoothstep(-.02,.10,r2.y);r2.y=abs(r2.y)+.01;float fr=.10+.9*pow(1.-clamp(dot(n0,V),0.,1.),4.),hs=fract(sin(br*917.3+floor(P.x*.13)*3.1+floor(P.z*.11)*7.7)*43758.5);vec3 rc=mix(gnd*.5+(west+east)*.05,sky(r2),up);float sg=ggx(clamp(dot(normalize(V+sun),n0),0.,1.),.05);
    float cu=step(.62,fract(hs*5.3));c=mix(mix(vec3(.012,.015,.018),vec3(.16,.14,.12),cu)*(west+east)*.5,rc,fr)+sunE*sh*sg*.02;if(hs>.56)c+=night*mix(vec3(1.,.62,.30),vec3(1.,.82,.62),fract(hs*13.))*(.35+.75*fract(hs*7.7))*(.7+.3*cu);}
   if(mt==18&&pl==5)c+=vec3(1.,.74,.46)*night*3.2;
   if(P.y<5.)c+=a*vec3(1.,.70,.42)*night*.10*smoothstep(5.,0.,P.y);
  #endif
  #ifdef TOWN
   if(mt==2){vec2 g=vec2((P.x*n0.z+P.z*n0.x)/3.1,(P.y+.4)/3.),f=fract(g),px=fwidth(g);vec2 id=floor(g);float w=smoothstep(.22-px.x,.22+px.x,f.x)*smoothstep(.78+px.x,.78-px.x,f.x)*smoothstep(.28-px.y,.28+px.y,f.y)*smoothstep(.86+px.y,.86-px.y,f.y);w=mix(w,.32,clamp(max(px.x,px.y)*1.6-.3,0.,1.))*step(.5,P.y);float hs=fract(sin(dot(id+floor(br*91.),vec2(12.98,78.2)))*43758.5);
    vec3 tone=mix(vec3(1.),mix(vec3(.93,.80,.62),vec3(.62,.50,.40),step(.72,fract(br*7.3))),step(.35,fract(br*3.7)));if(fract(g.x*.25+br)>.62)tone*=vec3(.78,.66,.54);c*=tone;vec3 r2=reflect(-V,n0);r2.y=abs(r2.y);c=mix(c,sky(r2)*.32+vec3(.01),w)+w*night*step(.68,hs)*vec3(1.,.66,.34)*.9*fract(hs*7.);}
  #endif
  #ifdef ROOMS
   if(doll<.5&&shp.y>0.&&sun.y>.0){   // sunbeams in the air of the room
    float l=min(dist,9.),j=ign(),s=0.;const int NB=10;for(int i=0;i<NB;i++){vec3 q=cameraPosition-V*l*(float(i)+j)/float(NB);vec3 m=(nearM*vec4(q,1.)).xyz;s+=texture(near_,m-vec3(0.,0.,.0002));}
    float ph=.55+1.6*pow(max(dot(-V,sun),0.),4.);c+=sunE*s/float(NB)*l*.0024*ph;}
   if(doll<.5)c=mix(vec3(lum(c))*vec3(1.03,1.,.95),c,.55)*gain;
  #elif defined(HOUSE)
   if(inside>.5)c*=mix(1.,1.+(gain-1.)*.45,smoothstep(9.,5.,dist));
  #endif
  frag=vec4(film(air(c,P)),1.);
 }`;
export const GLASS=HEAD+/* glsl */`
 in vec2 L;in vec4 E;uniform sampler2D stT;uniform float flatSel,clear,envX;uniform samplerCube envW,envE;uniform sampler2D lmT;uniform vec3 lmS;
 float hash(float x){return fract(sin(x*91.17)*43758.5453);}
 void main(){
  vec3 V=cameraPosition-P;float dist=length(V);V/=dist;vec3 n=normalize(N);bool back=dot(n,V)<0.;if(back)n=-n;
  if(ghost>0.&&ign()<ghost*1.02-.01)discard;
  vec3 nn=n;{vec2 w=vec2(sin(P.y*1.7+P.z*.9+br*9.),cos(P.y*1.3-P.x*1.1+br*5.))*.004;nn=normalize(n+vec3(w.x*abs(n.z),w.y,w.x*abs(n.x)));}
  {float h1=hash(br*3.7+floor(P.y/3.3)*.31),h2=hash(br*8.3+floor(P.y/3.3)*.17);nn=normalize(nn+(vec3(h1,h2,h1)-.5)*vec3(abs(n.z),1.,abs(n.x))*.020);}   // every pane sits in its frame a little differently
  float nv=clamp(dot(nn,V),0.,1.),F=.20+.80*pow(1.-nv,4.);vec3 r=reflect(-V,nn);
  // the surroundings, filmed from in front of the facade; the ray is aimed at where it really lands
  vec3 pc=vec3(P.x<0.?-15.:15.,14.,0.),bx=vec3(110.,60.,110.),k0=(sign(r)*bx-(P-pc)*vec3(1.,0.,1.))/(r+vec3(1e-5)*sign(r+1e-9));float hit0=min(k0.x,k0.z);if(r.y<0.)hit0=min(hit0,(P.y+.5)/-r.y);vec3 dir=normalize(P+r*max(hit0,2.)-pc);
  vec3 rc;{float lod=clamp(log2(dist*.010),0.,2.5);rc=(P.x<0.?textureLod(envW,dir,lod).rgb:textureLod(envE,dir,lod).rgb)/envX;}
  float sh=shade(P,n);vec3 h=normalize(V+sun);float nh=clamp(dot(nn,h),0.,1.);rc+=sunE*sh*(ggx(nh,.030)*.030+ggx(nh,.10)*.05);
  if(clear>.5||pl==1){if(back)rc=(west+east)*.03;float al=clamp((.05+.95*pow(1.-nv,5.))*(back?.45:1.)+.015,0.,1.);frag=vec4(film(rc),al);return;}
  // a room behind the pane, drawn without geometry
  vec3 t=normalize(cross(vec3(0.,1.,0.),n));bool shop=pl==2,lobby=pl==3;float below=shop?.15:lobby?1.:.02,H=shop?4.:2.98,D=shop?9.:lobby?1.2:5.2,w=E.x+E.z,mg=shop?.4:.75;
  vec3 o=vec3(E.x+mg,E.y+below,0.),d=vec3(dot(-V,t),-V.y,dot(-V,-n)),W=vec3(w+2.*mg,H,D);
  float id=br*37.+float(who)*3.1,lit=0.;vec3 room;
  vec3 k=(mix(vec3(0.),W,step(0.,d))-o)/(d+vec3(1e-5));float q=min(k.x,min(k.y,k.z));vec3 hit=o+d*q;float dep=hit.z/D;
  vec3 al=k.y<k.x&&k.y<k.z?(d.y>0.?vec3(.62,.61,.58):shop?vec3(.40,.34,.28):vec3(.38,.35,.31)):vec3(.62,.59,.54)*(k.z<k.x?.9:1.);
  if(!shop&&!lobby&&k.z<=min(k.x,k.y)&&abs(hit.x-W.x*.35)<.45&&hit.y<2.1)al*=.35;
  if(shop){float s=fract(hit.x*.8+id);al*=.7+.5*step(.5,s);if(hit.y>2.9)al*=.5;}
  float fall=exp(-dep*(shop?1.6:2.3));room=al*(west+east)*.5*(.09+.62*fall);
  float wh=hash(floor(id)+floor(P.y/3.)*1.7);lit=night*(shop?1.:step(.42,wh));{vec3 warm=mix(vec3(1.,.46,.14),vec3(1.,.66,.34),fract(wh*5.));vec2 lp=vec2(W.x*.5-hit.x,H-.35-hit.y);float dl=length(vec3(lp,min(hit.z-D*.45,0.)));room+=al*warm*lit*(shop?1.35*(.5+.5*smoothstep(0.,2.8,hit.y)):(.45+.75*fract(wh*9.))*(.30+1.15/(1.+dl*dl*.8)));if(shop){float q2=abs(fract(hit.x*.45)-.5);room+=vec3(1.,.74,.44)*lit*2.4*smoothstep(.09,.03,q2)*step(2.6,hit.y)*step(hit.y,2.85);}}
  if(!shop&&!lobby){float cu=hash(floor(id)*1.3+4.);if(cu>.30){vec3 g=o+d*(.18/max(d.z,1e-3));float e=(cu-.30)*.62,m=smoothstep(0.,.04,e*w-(g.x-mg))+smoothstep(0.,.04,g.x-mg-w+e*w);float fold=.8+.2*sin(g.x*46.);vec3 cc=mix(vec3(.80,.77,.70),vec3(.50,.45,.38),step(.7,fract(cu*7.)))*fold;room=mix(room,cc*((west+east)*.22+lit*vec3(.66,.34,.13)*(.55+.5*smoothstep(0.,2.6,g.y))),clamp(m,0.,1.)*.92);}}
  vec3 c=room*vec3(.80,.90,.90)*(1.-F)+rc*F;
  if(who>0&&flatSel>.5){vec4 s=texelFetch(stT,ivec2(who,0),0);c=mix(c,vec3(1.,.60,.20)*.9/expo,s.r*.55);c=mix(c,vec3(.15,.75,1.)*1.0/expo,s.g*.7);}
  frag=vec4(film(air(c,P)),1.);
 }`;
export const GHOST=HEAD+/* glsl */`
 in vec2 L;in vec4 E;
 void main(){vec3 V=normalize(cameraPosition-P),n=normalize(N);float fr=1.-abs(dot(n,V)),d=min(min(E.x,E.z),min(E.y,E.w)),px=max(fwidth(d),1e-4),j=max(min(.012,d+px*.5)-max(-.012,d-px*.5),0.)/px;
  vec3 c=vec3(.40,.78,1.)*(.012+.10*pow(fr,4.)+.26*min(j,1.)*step(d,30.)*(mt<4?1.:.12));frag=vec4(c*ghost,1.);}`;
export const LEAF=HEAD+/* glsl */`
 in vec3 L;uniform sampler2D leafT;uniform sampler2D poolT;
 void main(){
  vec3 V=cameraPosition-P;float dist=length(V);V/=dist;vec3 n=normalize(N),a;float al=1.,tr=0.;
  if(mt==0){a=vec3(.17,.125,.09)*(.7+.6*fract(sin(floor(L.y*30.))*43.7));}
  else{vec4 t=texture(leafT,L.xy);float w=max(fwidth(t.a),1e-3);al=clamp((t.a-.36)/w+.5,0.,1.);if(al<.05)discard;a=t.rgb*1.25;tr=.55;}
  float house=1.-.38*exp(-max(abs(P.x)-8.,0.)/7.)*step(abs(P.z),36.);
  float sh=shade(P,sun),nl=dot(n,sun),dif=mt==0?max(nl,0.):clamp(nl*.62+.38,0.,1.);float ao=L.z;
  vec3 up=(west*(.5-.35*n.x)+east*(.5+.35*n.x))*house*(.55+.45*n.y);
  vec3 c=a*(up*ao+gnd*.10*ao+sunE*sh*dif*(.35+.65*ao)/3.14159);
  c+=a*vec3(1.05,1.15,.45)*sunE*sh*tr*pow(clamp(dot(-V,sun),0.,1.),3.)*.22;
  vec2 q=vec2((P.x+46.)/132.,(P.z+64.)/128.);c+=a*vec3(1.,.66,.36)*texture(poolT,q).r*night*.30*smoothstep(6.5,1.,P.y);
  frag=vec4(film(air(c,P)),al);
 }`;
export const DEPTH=/* glsl */`precision highp float;precision highp int;
 #ifdef LEAF
  in vec3 L;uniform sampler2D leafT;
 #endif
 flat in int mt,who;in vec3 P,N;out vec4 frag;uniform float doll,far1;
 void main(){
  #ifdef LEAF
   if(mt==1&&texture(leafT,L.xy).a<.4)discard;
  #endif
  #ifdef ROOMS
   if(doll>.5&&P.y-far1>2.99)discard;
  #endif
  frag=vec4(1.);}`;
export const SEAV=`precision highp float;in vec2 position;uniform mat4 viewMatrix,projectionMatrix;out vec3 P;void main(){P=vec3(position.x,-2.72,position.y);gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`;
export const SEA=COMMON+/* glsl */`
 in vec3 P;out vec4 frag;uniform sampler2D seaT;
 float shore(float y){float a=abs(y);return -66.+4.*sin(y/31.+.6)+2.2*sin(y/12.5)-max(a-150.,0.)*.10+34.*sin(max(a-140.,0.)/170.)*(1.+.3*sign(y))-520.*exp(-pow((y-1500.)/330.,2.))-380.*exp(-pow((y+1350.)/300.,2.));}
 vec2 S=vec2(0.),gx,gy;float VAR=0.,HT=0.;
 void oct(vec2 q,float l,float ang,float amp,float v){  // one band of waves, turned by its own angle, so nothing repeats
  float c=cos(ang),s=sin(ang);mat2 R=mat2(c,s,-s,c);vec2 uv=R*q/l+vec2(.86,.5)*time*v/l;vec2 ux=R*gx/l,uy=R*gy/l;vec4 t=textureGrad(seaT,uv,ux,uy);vec2 g=(t.rg*2.-1.)*7.;
  float px=max(length(ux),length(uy))*512.,keep=1./(1.+px*px*.02);VAR+=amp*amp*(1.-keep*keep)*1.0;S+=(g*R)*amp;HT+=(t.a-.5)*7.*amp*l*.02;}
 float N1(vec2 p){return texture(seaT,p).b;}
 void main(){
  vec3 V=cameraPosition-P;float dist=length(V);V/=dist;vec2 q=P.xz;float d=shore(-P.z)-P.x;gx=dFdx(q);gy=dFdy(q);if(d<-16.)discard;
  float off=smoothstep(-2.,55.,d),gust=N1(q/1130.+time*.0004)*.6+N1(q.yx/310.-time*.0009)*.4,wind=.55+1.5*smoothstep(.36,.66,gust);
  oct(q,149.,.0,.030*off,3.6);oct(q,61.,.55,.040*off*wind,2.6);oct(q,27.,-.42,.040*(.3+.7*off)*wind,1.9);oct(q,11.3,1.05,.036*(.4+.6*off)*wind,1.35);if(dist<900.)oct(q,4.7,-.95,.034*wind,.95);else VAR+=.0011;if(dist<260.)oct(q,1.9,.3,.030*wind,.6);else VAR+=.0009;
  // swell turning into rollers near the shore
  float al=N1(vec2(q.y/140.,.13))*5.+N1(q/43.)*3.4,ph=(d+al*1.6)*.46+time*.62,roll=smoothstep(34.,9.,d)*smoothstep(-1.,5.,d),cr=sin(ph),crest=pow(max(cr*.5+.5,0.),5.);S.x+=-cos(ph)*.17*roll*crest*2.;
  vec3 n=normalize(vec3(-S.x,1.,-S.y));float nv=dot(n,V);if(nv<.03){n=normalize(n+V*(.04-nv));nv=.03;}
  float rough=sqrt(clamp(.0016+VAR*2.2,0.,.16));
  float F=.02+.98*pow(1.-nv,5.);F=mix(F,F*.72,smoothstep(.1,.35,rough));vec3 r=reflect(-V,n);r.y=abs(r.y)+rough*.22;r=normalize(r);
  float dep=max(d,0.)*.065+max(d-55.,0.)*.035+(N1(q/67.)-.5)*1.6*smoothstep(4.,30.,d);dep=max(dep,0.);
  vec3 light=(west+east)*.5+sunE*max(sun.y,0.)/3.14159;
  float ca=0.;if(d<60.&&dist<320.){float u=textureLod(seaT,q/6.1+S*.9+time*.012,1.).b,w=textureLod(seaT,q.yx/4.7-S*.9-time*.010,1.).b;ca=pow(1.-min(abs(u-w)*7.,1.),3.)*exp(-dep*.35)*smoothstep(0.,.8,dep);}
  vec3 path=vec3(.62,.155,.115)*dep*(1.+.45/max(V.y+.25,.3));vec3 bed=vec3(.60,.50,.35)*(.80+.4*N1(q/23.))*(1.+1.5*ca*step(0.,sun.y))*exp(-path);
  vec3 deep=mix(vec3(.012,.112,.118),vec3(.004,.034,.060),smoothstep(2.5,13.,dep));deep=mix(deep,deep*vec3(.8,1.2,1.15),(gust-.5)*.8+.3);
  vec3 body=light*(bed*.60+deep*(1.-exp(-path*vec3(.6,1.6,1.8)))*1.25);
  body+=light*vec3(.010,.105,.085)*max(HT+.15,0.)*.55*(.4+pow(max(dot(-V,normalize(vec3(sun.x,0.,sun.z)+vec3(1e-4))),0.),2.));   // light through the crests
  vec3 h=normalize(V+sun);float nh=clamp(dot(n,h),0.,1.),a=max(rough*rough*3.2,.0035),spec=min(ggx(nh,a+.012),900.);float vis=.25/max(nv,.15);
  vec3 c=mix(body,sky(r),F)+sunE*smoothstep(-.01,.04,sun.y)*spec*(.02+.98*pow(1.-max(dot(V,h),0.),5.))*vis*max(sun.y,.06);
  // foam: lace behind the rollers, a lip on the sand, a few white horses far out
  float l1=N1(q/9.7+vec2(time*.012,0.)+S*.2),l2=N1(q.yx/3.9-vec2(time*.018,time*.01)),l3=N1(q/1.7+S*.4),lace=l1*.45+l2*.35+l3*.20,sw=1.5*sin(time*.5+q.y*.035+al)+1.1*(N1(q/17.)-.5)*4.;
  float tail=fract((ph-1.5708)/6.2832),band=exp(-tail*3.4)*roll,lip=smoothstep(2.6,.1,d+sw-.6)*smoothstep(-2.5,-.4,d+sw);float f=smoothstep(.60-.15*band,.72-.12*band,lace+.05*band)*band+smoothstep(.40,.56,lace)*lip+crest*crest*roll*.6*smoothstep(.46,.60,lace);
  f+=smoothstep(.60,.74,N1(q/21.+vec2(time*.02,time*.008))*.5+N1(q.yx/6.3+time*.01)*.5)*smoothstep(1.2,2.0,wind)*smoothstep(40.,120.,d)*smoothstep(1500.,200.,dist)*.55;f=clamp(f,0.,1.);
  float sd=shade(P,vec3(0.,1.,0.));c*=mix(.74,1.,sd);c=mix(c,((west+east)*.5+sunE*max(sun.y,0.)*sd/3.14159)*vec3(.86,.88,.88),f*.92);
  float edge=smoothstep(-1.3,.9,d+sw-.2);frag=vec4(film(air(c,P)),max(edge,f*step(-2.2,d+sw)));
 }`;
export const SKYV=`precision highp float;in vec2 position;uniform mat4 inv;out vec3 D;void main(){vec4 a=inv*vec4(position,1.,1.);D=a.xyz/a.w;gl_Position=vec4(position,.99999,1.);}`;
export const SKY=COMMON+/* glsl */`
 in vec3 D;out vec4 frag;uniform sampler2D seaT;
 void main(){vec3 d=normalize(D);vec3 c=sky(d);float m=dot(d,sun);
  if(d.y>0.){vec2 q=d.xz/(d.y+.12);vec2 w=vec2(time*.0007,0.);float a=texture(seaT,q*.045+w).b*.62+texture(seaT,q.yx*vec2(.17,.10)+w*2.).b*.28+texture(seaT,q*.55+w*3.).b*.10;float k=smoothstep(.545,.80,a)*smoothstep(.02,.20,d.y)*.62;
   vec3 cl=(west+east)*.62+sunE*(.045+.22*pow(max(m,0.),12.))*smoothstep(-.05,.15,sun.y+.05);c=mix(c,cl,k);}
  c+=sunE*smoothstep(.99994,.99998,m)*60.+sunE*.02*pow(max(m,0.),900.);
  if(sun.y<-.10){vec2 g=floor(d.xz/(1.+d.y)*420.);float s=fract(sin(dot(g,vec2(12.9,78.2)))*43758.5);c+=step(.9985,s)*smoothstep(-.10,-.2,sun.y)*.5/expo*step(.05,d.y);}
  frag=vec4(film(c),1.);}`;

export const POOLV=`precision highp float;in vec2 position;in vec4 at;uniform mat4 viewMatrix,projectionMatrix;uniform vec3 cameraPosition;out vec2 Q;out float K;void main(){Q=position;vec3 p=vec3(at.x+position.x*at.w,at.y,at.z+position.y*at.w);K=1.;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
export const POOL=COMMON+`in vec2 Q;in float K;out vec4 frag;void main(){float r=length(Q);if(r>1.)discard;float k=pow(1.-r,2.2);frag=vec4(vec3(1.,.66,.36)*k*.34*min(night*expo,1.4),1.);}`;
export const HALOV=`precision highp float;in vec2 position;in vec4 at;uniform mat4 viewMatrix,projectionMatrix;uniform vec3 cameraPosition;out vec2 Q;void main(){Q=position;vec4 v=viewMatrix*vec4(at.xyz,1.);float s=at.w*(1.+.0035*length(v.xyz));v.xy+=position*s;gl_Position=projectionMatrix*v;}`;
export const HALO=COMMON+`in vec2 Q;out vec4 frag;void main(){float r=length(Q);if(r>1.)discard;float k=pow(1.-r,3.)*.42+pow(max(1.-r*3.2,0.),2.)*.9;frag=vec4(vec3(1.,.72,.42)*k*min(night*expo,1.4)*.55,1.);}`;
export const FULL=`precision highp float;in vec2 position;out vec2 Q;void main(){Q=position*.5+.5;gl_Position=vec4(position,0.,1.);}`;
export const BRIGHT=`precision highp float;in vec2 Q;out vec4 frag;uniform sampler2D src;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(float(i&1),float(i>>1))*2.-1.;vec3 t=texture(src,Q+o*px).rgb;float l=max(t.r,max(t.g,t.b));c+=t*smoothstep(.80,1.,l);}frag=vec4(c*.25,1.);}`;
export const BLUR=`precision highp float;in vec2 Q;out vec4 frag;uniform sampler2D src;uniform vec2 px;void main(){vec3 c=texture(src,Q).rgb*.1964;c+=(texture(src,Q+px*1.41).rgb+texture(src,Q-px*1.41).rgb)*.2969;c+=(texture(src,Q+px*3.29).rgb+texture(src,Q-px*3.29).rgb)*.0945;c+=(texture(src,Q+px*5.2).rgb+texture(src,Q-px*5.2).rgb)*.0104;frag=vec4(c,1.);}`;
// glow of bright things and shafts of sun between the house and the trees
export const GLOW=`precision highp float;in vec2 Q;out vec4 frag;uniform sampler2D src,src2;uniform vec3 sp;uniform vec3 tint;uniform float amt;void main(){vec3 c=texture(src,Q).rgb*.55+texture(src2,Q).rgb*.8;vec3 s=vec3(0.);if(sp.z>0.){vec2 d=(sp.xy-Q)/22.;vec2 p=Q+d*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));float w=1.;for(int i=0;i<22;i++){s+=texture(src,p).rgb*w;p+=d;w*=.93;}s*=tint*sp.z*.055;}frag=vec4(c*amt+s,1.);}`;
