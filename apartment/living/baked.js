// The whole apartment with path-traced light. Every switch of every room is baked once
// as its own layer. The page keeps one sum per room and only adds or removes the layer
// that changed, so a frame costs one light map lookup and one reflection.
import * as T from 'three';
import {switches,switchAt} from './circuits.js?v=20261223-r10';

const ROOT='living/rooms/',V='20261223-r10';
const at=(x,y,h)=>new T.Vector3((x-500)/90,h,(y-1174)/90);
// zone: curtain pair, reflection boxes [x0,x1,y0,y1,h1, eye x,y,h]
const ZONES={
 L:{key:.82,fold:0,probes:[[500,807,671,1172,2.79,650,930,1.4]]},
 K:{key:.71,probes:[[252,496,803,1283,2.79,410,1070,1.4],[271,471,674,786,2.79,372,735,1.4]]},
 B:{white:[1,1,1],key:1.08,fold:1,probes:[[829.6,1095.4,674.6,1168.4,2.794,962,905,1.42]]},
 N:{key:.88,fold:2,probes:[[811,1087,1676,2008,2.79,935,1840,1.45]]},
 H:{white:[.885,1,1.34],probes:[[424,811,1180,1426,2.79,590,1260,1.45],[829,925,1180,1668,2.79,874,1420,1.45],[664,802,1298,1426,2.79,740,1365,1.4]]},
 W:{key:1.14,white:[.90,1,1.26],probes:[[935,1086,1402,1617,2.72,1000,1490,1.5],[935,1086,1192,1330,2.72,1000,1262,1.5]]}
};
export function zoneAt(x,y){
 if(y<1174)return x<500?'K':x<817?'L':'B';
 if(x>929)return y<1622?'W':'N';
 return y>=1672?'N':x<500&&y<1280?'K':'H';
}
const FILM=/* glsl */`
 vec3 agx(vec3 c){
  const mat3 A=mat3(.842479062,.042328242,.042375655,.0784336,.878468636,.0784336,.079223745,.079166127,.879142974);
  const mat3 B=mat3(1.196879005,-.052896852,-.052971636,-.098020881,1.15190313,-.09804345,-.099029744,-.098961177,1.151073673);
  vec3 x=clamp((log2(max(A*c,vec3(1e-6)))+12.47393)/16.5,0.,1.),y=x*x,z=y*y;
  x=15.5*z*y-40.14*z*x+31.96*z-6.868*y*x+.4298*y+.1191*x-.00232;
  x=pow(max(x,0.),vec3(1.25));x=mix(vec3(dot(x,vec3(.2126,.7152,.0722))),x,1.09);
  return clamp(B*x,0.,1.);
 }`;
const POINT=`varying vec3 P,N;void main(){P=(modelMatrix*vec4(position,1.)).xyz;N=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;

async function get(f){
 const r=await fetch(ROOT+f+'?v='+V);
 if(!r.ok)throw Error('Не загрузился файл квартиры: '+f);
 return r;
}
function geometry(raw){
 const n=new DataView(raw).getUint32(0,true),head=JSON.parse(new TextDecoder().decode(new Uint8Array(raw,4,n)));
 return head.map(h=>{
   let o=4+n+h.at;const c=h.vertices;
   const p=new Uint16Array(raw,o,c*4),q=new Int8Array(raw,o+=c*8,c*4),u=new Int16Array(raw,o+=c*4,c*2),l=new Uint16Array(raw,o+=c*4,c*2);o+=c*4;
   const pos=new Float32Array(c*3),uv=new Float32Array(c*2);
   for(let i=0;i<c;i++){for(let j=0;j<3;j++)pos[i*3+j]=h.lo[j]+p[i*4+j]/65535*h.span[j];uv[i*2]=u[i*2]/32767*h.uv;uv[i*2+1]=u[i*2+1]/32767*h.uv;}
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(new Int8Array(q),4,true));
   g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setAttribute('chart',new T.BufferAttribute(new Uint16Array(l),2,true));
   g.setIndex(new T.BufferAttribute(new (h.wide?Uint32Array:Uint16Array)(raw.slice(o,o+h.count*(h.wide?4:2))),1));
   return {...h,g};
 });
}
export async function loadRooms(advance=()=>{}){
 const cfg=await get('rooms.json').then(r=>r.json()),loader=new T.TextureLoader();
 const names=[...new Set([...Object.values(cfg.rooms),...Object.values(cfg.bed)].map(f=>f[1]).filter(Boolean))];
 const maps={},zones={};
 const [city]=await Promise.all([loader.loadAsync('living/astana.webp'),
   ...names.map(async n=>{
     const t=maps[n]=await loader.loadAsync(ROOT+'tex/'+n+'.webp?v='+V);
     t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;t.colorSpace=T.SRGBColorSpace;
   }),
   ...Object.keys(ZONES).map(async k=>{
     const [mesh,light]=await Promise.all([
       get(k+'/mesh.bin').then(r=>new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()),
       get(k+'/light.bin').then(r=>r.arrayBuffer())]);
     const n=new DataView(light).getUint32(0,true),head=JSON.parse(new TextDecoder().decode(new Uint8Array(light,4,n)));
     zones[k]={parts:geometry(mesh),layers:Object.entries(head).map(([id,h])=>({id,...h,on:0,blob:new Blob([new Uint8Array(light,4+n+h.at,h.size)],{type:'image/webp'})}))};
     advance();
   })]);
 city.anisotropy=4;
 return {cfg,maps,zones,city};
}

const SURFACE=`varying vec3 P,N;varying vec2 U,L;
 uniform sampler2D map,lm;uniform samplerCube env;uniform vec3 tint,lo,hi,eye,pane;uniform vec4 finish;uniform float film,shine,exposure,amb,above,fill;
 uniform float sw[${switches.value.length}];
 ${FILM}
 void main(){
  vec3 E=max(texture2D(lm,L).rgb,0.),n=normalize(N)*(gl_FrontFacing?1.:-1.),v=normalize(cameraPosition-P),a=tint;
  float nv=clamp(dot(n,v),0.,1.),rough=finish.x,f=1.-nv,alpha=1.;
  #ifdef MAPPED
   vec3 t=texture2D(map,U).rgb;a*=t;rough=clamp(rough+.22*(.45-t.g)*step(rough,.6),.05,1.);
  #endif
  float g=dot(E,vec3(.2126,.7152,.0722));
  // From above: wall tops and outer sides never saw a lamp, give them plain daylight.
  E+=above*amb*(.52+.30*n.y+.10*n.x)*(1.-smoothstep(.0,.10,g/amb));
  E+=fill*vec3(.93,1.,1.10);   // eyes adapt: an unlit corner is dim, not black
  vec3 c=a*E*(1.-finish.y);
  #ifdef SHEEN
   c+=finish.z*(a*.7+.06)*E*f*f*f;
  #endif
  #ifndef MATTE
  if(shine>0.){
   vec3 r=reflect(-v,n),q=(mix(lo,hi,step(0.,r))-P)/(r+vec3(1e-5)*(step(0.,r)*2.-1.));
   q=P+r*max(0.,min(q.x,min(q.y,q.z)))-eye;
   // Thin curved metal: widen the lookup to the pixel footprint instead of sparkling.
   vec3 dx=dFdx(r),dy=dFdy(r);float wide=.5*log2(max(dot(dx,dx),dot(dy,dy))*16384.+1e-6);
   vec3 s=textureLod(env,vec3(-q.x,q.yz),max(rough*(12.-4.8*rough),wide)).rgb;
   vec3 F=mix(vec3(finish.w),a,finish.y);float f5=f*f*f*f*f;
   F+=(max(vec3(1.-rough),F)-F)*f5;
   #ifdef GLASS
    c=s;alpha=clamp(F.r+.02,0.,.8);
   #else
    c+=s*F*mix(clamp(.08+1.9*g/amb,0.,1.),1.,finish.y*.55);
   #endif
  }else{
   #ifdef GLASS
    c=vec3(0.);alpha=.03;
   #else
    c+=a*E*finish.y*.8;
   #endif
  }
  #endif
  #ifdef PANE
   c=c*(.80+.20*cos((P.x+P.z)*520.))+pane;
  #endif
  #ifdef DISPLAY
   c+=tint*1.1/exposure;
  #endif
  #ifdef CIRCUIT
   float on=sw[CIRCUIT];
   #ifdef OPAL
    c+=on*vec3(1.,.835,.62)*(.62+.38*nv)*2.1/exposure;
   #else
    c+=on*vec3(1.,.80,.54)*3.4/exposure;
   #endif
  #endif
  #ifdef SHEER
   alpha=.34+.34*f;c+=.30*tint*amb*2.;
  #endif
  if(film>1.5){gl_FragColor=vec4(c,alpha);return;}
  c=agx(c*exposure);
  if(film>.5)c=pow(c,vec3(2.2));
  gl_FragColor=vec4(c,alpha);
 }`;
const VERTEX=`attribute vec2 chart;varying vec3 P,N;varying vec2 U,L;uniform vec2 tile;
 void main(){vec4 w=modelMatrix*vec4(position,1.);P=w.xyz;N=mat3(modelMatrix)*normal;U=uv*tile;L=chart;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;

export function buildRooms(data,renderer,{small=false,wake=()=>{}}={}){
 const model=new T.Group(),{cfg,maps}=data;
 const shared={film:{value:0},day:{value:1},openings:{value:new T.Vector3(1,1,1)},television:{value:0},viewport:{value:new T.Vector2()},light:{value:1},
   reflected:{value:null},panelCenter:{value:new T.Vector3()},panelSize:{value:new T.Vector2()},sideMaps:{value:Array(4).fill(null)},
   sidePanels:{value:Array.from({length:4},()=>new T.Vector4())},panorama:{value:data.city},shine:{value:0},above:{value:0}};
 const none=new T.WebGLCubeRenderTarget(1,{type:T.HalfFloatType}).texture;
 const cam=new T.CubeCamera(.05,30,new T.WebGLCubeRenderTarget(1));
 for(const c of cam.children)c.layers.set(5);
 const size=small?1024:2048,zones={};
 const hardware=new Set(['brass','bronze','black','shade','amber','steel','opal']);

 for(const [key,def] of Object.entries(ZONES)){
   const z=zones[key]={...def,key2:def.key,key,...data.zones[key],mean:.004,rev:0,drawn:false,lamps:[]};
   z.rt=new T.WebGLRenderTarget(size,size,{type:T.HalfFloatType,depthBuffer:false,generateMipmaps:false});
   z.exposure={value:1};z.amb={value:.2};z.fill={value:0};z.pane={value:new T.Vector3()};
   z.probes=def.probes.map(([x0,x1,y0,y1,h,ex,ey,eh])=>({rev:-1,
     cube:new T.WebGLCubeRenderTarget(small?128:256,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter}),
     env:{value:none},lo:{value:at(x0,y0,0)},hi:{value:at(x1,y1,h)},eye:{value:at(ex,ey,eh)}}));
   const table=key==='B'?cfg.bed:cfg.rooms,cache=new Map(),boxes=new Map();
   const material=(k,circuit,p)=>{
     const id=[k,circuit,p].join();if(cache.has(id))return cache.get(id);
     const [hex,map,ru,rv,rough,metal,sheen,f0,gain]=table[k],q=z.probes[p],D={};
     if(map)D.MAPPED=1;
     if(sheen)D.SHEEN=1;
     if(sheen||cfg.matte.includes(k))D.MATTE=1;
     if((k==='opal'||k==='led')&&circuit>=0)D.CIRCUIT=circuit;
     if(k==='opal')D.OPAL=1;
     if(k==='sheer')D.SHEER=1;
     if(k==='glass')D.GLASS=1;
     if(k==='display')D.DISPLAY=1;
     if(k==='ribglass'&&key==='H')D.PANE=1;
     const m=new T.ShaderMaterial({defines:D,vertexShader:VERTEX,fragmentShader:SURFACE,
       side:cfg.two.includes(k)||key==='B'&&['sheet','throw','terracotta','sand'].includes(k)?T.DoubleSide:T.FrontSide,
       uniforms:{film:shared.film,shine:shared.shine,above:shared.above,sw:switches,lm:{value:z.rt.texture},exposure:z.exposure,amb:z.amb,fill:z.fill,pane:z.pane,
         env:q.env,lo:q.lo,hi:q.hi,eye:q.eye,map:{value:map?maps[map]:null},tint:{value:new T.Color('#'+hex).multiplyScalar(gain)},
         tile:{value:new T.Vector2(ru,rv)},finish:{value:new T.Vector4(rough,metal,sheen,f0)}}});
     if(k==='sheer'||k==='glass'){m.transparent=true;m.depthWrite=false;}
     cache.set(id,m);return m;
   };
   for(const h of z.parts){
     const o=new T.Mesh(h.g,material(h.finish,h.circuit,h.probe||0));
     o.name=key+'_'+h.finish+'_'+h.action;
     o.userData={zone:key,action:h.action,finish:h.finish==='glass'?'glass':'baked-'+h.finish};
     if((h.finish==='opal'||h.finish==='led'||key==='B')&&h.circuit>=0&&!/^(fold|door|sheers)/.test(h.action))o.userData.circuit=h.circuit;
     if((h.finish==='opal'||h.finish==='led')&&h.circuit>=0){
       const box=new T.Box3(new T.Vector3(...h.lo),new T.Vector3(...h.lo).add(new T.Vector3(...h.span)));
       boxes.has(h.circuit)?boxes.get(h.circuit).union(box):boxes.set(h.circuit,box);
     }
     o.layers.enable(5);model.add(o);
   }
   z.lamps=[...boxes];
 }
 // --- views, mirrors and the television
 const plain=(name,userData,fragmentShader,uniforms)=>{
   const g=new T.BufferGeometry(),{p,n}=cfg.panels[name];
   g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));
   const o=new T.Mesh(g,new T.ShaderMaterial({vertexShader:POINT,uniforms:{film:shared.film,...uniforms},
     fragmentShader:'varying vec3 P,N;uniform float film;'+fragmentShader.replace('OUT(','if(film>.5&&film<1.5)c=pow(max(c,vec3(0.)),vec3(2.2));gl_FragColor=vec4(c,1.);if(film>1.5)gl_FragColor.rgb*=(')}));
   o.name=name;o.userData=userData;model.add(o);return o;
 };
 plain('view',{action:'static',finish:'view'},`uniform sampler2D panorama;uniform float day;
  void main(){
   vec3 e=normalize(cameraPosition-P);
   // One photograph for every window. North windows share the same horizon;
   // the nursery looks the other way and gets the other end of the panorama.
   float cityside=e.z>0.?1.:-1.;
   vec2 gaze=vec2(atan(-e.x*cityside,abs(e.z)),-asin(clamp(e.y,-1.,1.)));
   vec2 q=cityside>0.?vec2(.613+gaze.x*.365,0.):vec2(.30-gaze.x*.365,0.);
   q.x=1.-abs(1.-mod(q.x+2.,2.));
   q.y=gaze.y<0.?.451*exp(gaze.y*1.596):1.-.549*exp(-gaze.y*1.311);
   vec3 city=texture2D(panorama,clamp(q,.001,.999)).rgb;
   vec3 noon=city*vec3(.99,.996,1.01)+vec3(.114,.109,.099);
   vec3 dusk=city*vec3(.36,.43,.60)+vec3(.040,.056,.092);
   float horizon=q.y-.47;
   dusk+=vec3(.34,.15,.045)*exp(-abs(horizon)*13.)*smoothstep(-.02,.03,horizon);
   vec2 cell=floor(q*vec2(430.,190.));
   float home=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453);
   float dark=(1.-smoothstep(.22,.44,dot(city,vec3(.3,.59,.11))))*step(city.g,city.r+.045);
   dusk+=vec3(1.,.66,.30)*dark*step(.62,home)*(.35+.65*fract(home*91.7))*(1.-smoothstep(.40,.435,q.y))*smoothstep(.10,.24,q.y);
   vec3 c=mix(dusk,noon,day);c=min(c,vec3(.78))+.22*(1.-exp(-max(vec3(0.),c-.78)*4.55));
   OUT(mix(.35,2.4,day));}`,{panorama:shared.panorama,day:shared.day}).layers.enable(5);
 // Inside a probe a mirror shows the average light of its own room.
 const still={value:.1};
 const side={still,side:{value:shared.sideMaps.value},panels:shared.sidePanels};side.side=shared.sideMaps;
 const mirror=slot=>`uniform sampler2D side[4];uniform vec4 panels[4];uniform float still;
  void main(){vec4 i=panels[${slot}];vec3 c=vec3(.20,.19,.175);
   if(i.z>0.&&abs(N.x)>.95){vec2 q=.5+vec2(i.x-P.z,P.y-i.y)/i.zw;c=texture2D(side[${slot}],q).rgb*vec3(.94,.96,.97)+.008;}
   OUT(still*5.);}`;
 plain('mirror1',{action:'static',finish:'mirror'},mirror(1),side);
 plain('mirrors',{action:'static',finish:'mirror'},mirror(2).replace('panels[2]','P.z*90.+1174.>1400.?panels[2]:panels[3]').replace('texture2D(side[2],q).rgb','(P.z*90.+1174.>1400.?texture2D(side[2],q).rgb:texture2D(side[3],q).rgb)'),side);
 plain('hall',{action:'static',finish:'passage'},`uniform sampler2D reflected;uniform float still;uniform vec3 center;uniform vec2 size;
  void main(){vec3 c=vec3(.20,.19,.175);if(size.x>0.&&abs(N.z)>.95)c=texture2D(reflected,.5+(P.xy-center.xy)/size).rgb*vec3(.94,.96,.97)+.008;OUT(still*5.);}`,
  {still,reflected:shared.reflected,center:shared.panelCenter,size:shared.panelSize});
 plain('tv',{action:'television',finish:'tv'},`uniform sampler2D side[4];uniform vec4 panels[4];uniform float television;
  void main(){vec4 i=panels[0];vec3 c=vec3(.020),s=vec3(0.);
   if(i.z>0.&&abs(N.x)>.95){vec2 q=.5+vec2(i.x-P.z,P.y-i.y)/i.zw;
    s=texture2D(side[0],q).rgb*(.17+.26*pow(1.-min(abs(normalize(cameraPosition-P).x),1.),3.));c+=s;}
   vec3 p=mix(vec3(.98,.54,.33),vec3(.24,.33,.49),smoothstep(.85,1.75,P.y));
   if(P.y<1.27+.12*sin(P.z*4.))p=vec3(.26,.25,.36);
   if(P.y<1.09+.08*sin(P.z*6.))p=vec3(.09,.16,.23);
   c=mix(c,p+.32*s,television*step(.95,abs(N.x)));OUT(1.);}`,{...side,television:shared.television});

 // --- outer shell: only for the views from above, window sides stay open
 {const p=[],n=[],top=2.795,run=[[1109,2026],[1109,656],null,[229,656],[229,1286],[393,1286],[393,1447],[795,1447],[795,2026]];
  const quad=(a,b,c,d,m)=>{for(const v of [a,b,c,a,c,d]){p.push(...v);n.push(...m);}};
  for(let i=1;i<run.length;i++){const a=run[i-1],b=run[i];if(!a||!b)continue;
   const A=at(a[0],a[1],0).toArray(),C=at(b[0],b[1],0).toArray(),d=[C[0]-A[0],C[2]-A[2]],k=Math.hypot(...d),m=[-d[1]/k,0,d[0]/k],up=(v,h)=>[v[0],h,v[2]],inn=v=>[v[0]-m[0]*.10,top,v[2]-m[2]*.10];
   quad(up(A,0),up(C,0),up(C,top),up(A,top),m);quad(up(A,top),up(C,top),inn(C),inn(A),[0,1,0]);}
  cfg.panels.outside={p,n};}
 const outside=plain('outside',{action:'static',finish:'outside'},`
  void main(){vec3 c=vec3(.72,.685,.63)*(.74+.26*N.y+.10*N.x+.04*N.z);OUT(1.);}`,{});
 outside.visible=false;outside.raycast=()=>{};

 // --- seals: a closed leaf leaves about 2 cm to its frame, enough to see the lit room behind it.
 const seals={},SEALS={door0:[0,794,316.8,378.5],door1:[1,500,1190.6,1266.1],door2:[0,1174,627.6,684],door3:[0,1174,684,740.4],
  door4:[0,1174,840.9,915.4],door5:[1,929,1194.6,1270.1],door6:[1,929,1457.9,1533.4],door7:[0,1671.5,830.9,906.4]};
 for(const [id,[side,line,a,b]] of Object.entries(SEALS)){
  const p=[],n=[],l=id==='door3'?0:3.4,r=id==='door2'?0:3.4,pt=(u,h,t)=>side?at(line+t,u,h).toArray():at(u,line+t,h).toArray();
  for(const t of [-1.1,1.1])for(const [u0,u1,h0,h1] of [[a-l,a+.4,0,2.24],[b-.4,b+r,0,2.24],[a,b,2.185,2.24],[a,b,0,.022]]){
   const q=[pt(u0,h0,t),pt(u1,h0,t),pt(u1,h1,t),pt(u0,h1,t)];
   for(const i of [0,1,2,0,2,3]){p.push(...q[i]);n.push(...(side?[Math.sign(t),0,0]:[0,0,Math.sign(t)]));}
  }
  cfg.panels['seal-'+id]={p,n};
  const o=seals[id]=plain('seal-'+id,{action:id,finish:'seal'},`void main(){vec3 c=vec3(.050,.041,.035);OUT(.02);}`,{});
  o.material.side=T.DoubleSide;o.layers.enable(5);
 }

 // Door sills: the floors of neighbouring rooms stop short of each other under the leaf.
 {const p=[],n=[];
  for(const [side,line,a,b] of Object.values(SEALS)){
   const pt=(u,t)=>(side?at(line+t,u,-.004):at(u,line+t,-.004)).toArray(),q=[pt(a-4,-14),pt(b+4,-14),pt(b+4,14),pt(a-4,14)];
   for(const i of [0,1,2,0,2,3]){p.push(...q[i]);n.push(0,1,0);}
  }
  cfg.panels.sills={p,n};
  const o=plain('sills',{action:'static',finish:'sill'},'void main(){vec3 c=vec3(.075,.060,.050);OUT(.03);}',{});
  o.material.side=T.DoubleSide;o.layers.enable(5);}

 // --- light sums
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({depthTest:false,depthWrite:false,transparent:true,
   blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendEquation:T.AddEquation,
   uniforms:{w:{value:new T.Vector3()},t:{value:null},root:{value:3}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
   fragmentShader:'varying vec2 u;uniform vec3 w;uniform sampler2D t;uniform float root;void main(){vec3 c=texture2D(t,u).rgb;vec3 q=c*c*c;if(root>4.)q*=c*c;gl_FragColor=vec4(q*w,0.);}'}));
 quad.frustumCulled=false;const flat=new T.Scene();flat.add(quad);const ortho=new T.OrthographicCamera(-1,1,1,-1,0,1);
 const recent=[],LIMIT=small?6:12;
 function open(l){
   l.job??=createImageBitmap(l.blob,{imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none',
     ...(small?{resizeWidth:/^s/.test(l.id)?1024:512,resizeHeight:/^s/.test(l.id)?1024:512,resizeQuality:'medium'}:{})}).then(b=>{
     const t=new T.Texture(b);t.flipY=false;t.generateMipmaps=false;t.minFilter=T.LinearFilter;t.needsUpdate=true;l.t=t;
   });
   return l.job;
 }
 function close(l){l.t?.image?.close?.();l.t?.dispose();l.t=l.job=null;}
 const goal=new T.Vector3();
 function want(z,l){
   const day=shared.day.value,clear=z.fold===undefined?1:shared.openings.value.getComponent(z.fold);
   if(l.id==='sky')goal.set(.022+day*.978,.032+day*.968,.062+day*.938).multiplyScalar(.10+.90*clear);
   else if(l.id==='sun')goal.set(1,1,1).multiplyScalar(Math.max(0,day*1.15-.15)*(.03+.97*clear));
   else goal.fromArray(z.white??[.94,1,1.19]).multiplyScalar(switches.value[l.id]);   // the lamps are warm: balance like a photographer
   return goal;
 }
 // Returns false while a layer is still being decoded.
 function relight(z){
   const todo=[];let less=false;
   for(const l of z.layers){
     l.now??=new T.Vector3();
     if(want(z,l).distanceToSquared(l.now)>1e-9||(z.drawn===false&&goal.x>0))todo.push(l);
   }
   if(!todo.length&&z.drawn)return true;
   const wait=todo.filter(l=>!l.t);
   if(wait.length){if(!z.waiting){z.waiting=true;Promise.all(wait.map(open)).finally(()=>{z.waiting=false;wake();});}return false;}
   const auto=renderer.autoClear;renderer.autoClear=false;renderer.setRenderTarget(z.rt);
   const fresh=!z.drawn;
   if(fresh){const c=renderer.getClearColor(new T.Color()),a=renderer.getClearAlpha();renderer.setClearColor(0,0);renderer.clear();renderer.setClearColor(c,a);for(const l of z.layers)l.now.set(0,0,0);}
   for(const l of todo){
     want(z,l);if(goal.x<l.now.x-1e-6||goal.y<l.now.y-1e-6)less=true;quad.material.uniforms.w.value.copy(goal).sub(l.now).multiplyScalar(l.scale);quad.material.uniforms.t.value=l.t;quad.material.uniforms.root.value=l.root||3;
     renderer.render(flat,ortho);l.now.copy(goal);
     const i=recent.indexOf(l);if(i>=0)recent.splice(i,1);recent.push(l);
   }
   renderer.setRenderTarget(null);renderer.autoClear=auto;z.drawn=true;z.rev++;
   // Taking light away leaves rounding errors of the brighter sum: visible as coloured
   // stains in a dark room. Remember to add the remaining layers up again from zero.
   z.debt=fresh?false:z.debt||less;
   while(recent.length>LIMIT)close(recent.shift());
   z.mean=.004;for(const l of z.layers)z.mean+=(l.now.x+l.now.y+l.now.z)/3*l.mean;
   z.amb.value=z.mean;z.fill.value=z.mean*.13*Math.max(0,1-z.mean/.06);
   const sky=z.layers.find(l=>l.id==='sky');z.pane.value.copy(sky.now).multiplyScalar(z.key==='H'?.045*sky.power:0);
   return true;
 }
 // Reflections also show the neighbours through open doors.
 const LINKS=['KK','KH','LH','LH','BH','WH','WH','NH'];let opened=LINKS.map(()=>false);
 const stamp=z=>{let k=String(z.rev);for(const [i,l] of LINKS.entries())if(opened[i]&&l.includes(z.key)){const o=l.replace(z.key,'')[0];k+='|'+i+':'+zones[o].rev;}return k;};
 function reflect(z,p,scene){
   const film=shared.film.value,hidden=shared.viewport.value.clone(),shine=shared.shine.value;
   const above=shared.above.value;shared.above.value=0;p.env.value=none;still.value=z.mean*.6;shared.shine.value=0;shared.film.value=2;shared.viewport.value.set(0,0);
   cam.renderTarget=p.cube;cam.position.copy(p.eye.value);
   try{cam.update(renderer,scene);}finally{shared.film.value=film;shared.viewport.value.copy(hidden);shared.shine.value=shine;shared.above.value=above;}
   p.env.value=p.cube.texture;p.rev=stamp(z);
 }
 const target=z=>3.1*(z.key2??1)*('HW'.includes(z.key)?1:.80+.20*shared.day.value)*Math.pow(z.mean/.2,-.52);   // evenings stay a little darker
 let current='',level=0;
 // Returns true while something still has to change: call again next frame.
 function update(scene,key,{rest=true,overhead=false,dt=1/60,doors=[]}={}){
   shared.above.value=overhead?1:0;outside.visible=overhead;
   const list=[zones[key],...Object.values(zones).filter(z=>z.key!==key)];let busy=false;
   for(const [i,d] of doors.entries()){seals['door'+i].visible=d.value<.02&&!overhead;if(d.value===d.goal)opened[i]=d.value>.02;}
   for(const [i,z] of list.entries())if(!i||rest||!z.drawn)relight(z);
   if(rest){const z=list.find(z=>z.debt&&z.drawn);if(z&&!list.some(z=>!z.drawn)){z.drawn=false;relight(z);busy=true;}}
   const aim=target(zones[key]);
   if(!level||overhead!==current)level=aim;
   else{const d=Math.log(aim/level);level=Math.abs(d)<.012?aim:level*Math.exp(d*(1-Math.exp(-dt*5)));busy=level!==aim;}
   current=overhead;
   for(const z of list)z.exposure.value=overhead?target(z):level;
   if(rest&&list.every(z=>z.drawn&&!z.debt)){
     const due=[];for(const z of list)for(const p of z.probes)if(p.rev!==stamp(z))due.push([z,p]);
     if(due.length){reflect(...due[0],scene);if(!shared.shine.value&&due.length===1)shared.shine.value=1;busy=busy||due.length>1;}
   }
   return busy;
 }
 async function ready(scene,key){
   for(const z of Object.values(zones))while(!relight(z))await Promise.all(z.layers.map(l=>l.job).filter(Boolean));
   for(const z of Object.values(zones))for(const p of z.probes)reflect(z,p,scene);
   shared.shine.value=1;level=0;update(scene,key);
 }
 // Lamp under the cursor: glass first, then the metal that carries it.
 function lampAt(hit){
   const u=hit.object.userData;
   if(Number.isInteger(u.circuit))return u.circuit;
   if(!u.zone)return switchAt(hit);
   const n=/^lamp(\d+)$/.exec(u.action);
   if(n&&+n[1]!==7&&+n[1]!==8)return +n[1];
   if(!n&&(!['static','roof'].includes(u.action)||!hardware.has(u.finish.slice(6))))return -1;
   let best=-1,d=n?9:.10;
   for(const [c,box] of zones[u.zone].lamps){const q=box.distanceToPoint(hit.point);if(q<d){d=q;best=c;}}
   return best;
 }
 const idle=()=>Object.values(zones).every(z=>z.drawn&&!z.waiting&&!z.debt&&z.probes.every(p=>p.rev===stamp(z)));
 return {model,shared,zones,update,ready,idle,lampAt,reset(){for(const z of Object.values(zones)){z.drawn=false;for(const p of z.probes)p.rev=-1;for(const l of z.layers)close(l);}recent.length=0;}};
}
