// Cafe "Oliva". Every lamp, the sky and the sun are baked once as separate light layers (Blender Cycles).
// The page keeps one sum per zone and only adds or removes the layer that changed,
// so a frame costs one light lookup and one reflection.
import * as T from 'three';
const V='3',$=s=>document.querySelector(s),canvas=$('#scene'),small=matchMedia('(pointer:coarse)').matches||innerWidth<760,CUBE=small?128:512;
const LAMPS=[[2,'Лампы над столами'],[1,'Бра на стене'],[3,'Подсветка полок'],[4,'Бар'],[5,'Зал и окна'],[6,'Дерево'],[7,'Туалет']],N=8;
// name, x, y, direction from north clockwise, tilt
const SPOTS=[['Лаунж',3.95,6.6,-.66,-.10],['Полки',2.35,7.42,0,.05],['Зал',4.3,6.7,2.18,-.05],['Кресла',4.6,4.9,-2.15,-.12],['Дерево',9.9,6.0,-2.30,.04],['Бар',8.2,5.75,-.10,-.06],['Диван',12.9,2.4,1.05,-.08],['Туалет',13.15,7.72,.20,-.12]];
const BLOCK=[[0,4.44,9.33,10],[0,.62,6.6,9.4],[4.92,11.28,7.2,8.08],[4.6,12,9.34,10],[11.94,13,6.44,6.57],[14,16,6.44,6.57],[11.94,12.07,6.4,10],[12.5,14.6,9.45,10],[15.35,16,8.6,9.1],[1.3,5.5,.3,1.3],[9.3,14.5,.3,1.3],[15.38,16,.95,6.06],[.78,2.86,5.98,6.34]];
const ROUND=[[7.4,3.9,1.5],[.36,6.22,.22],[1.42,8.98,.34],[3.28,8.98,.34],[1.16,7.52,.34],[1.4,8.24,.3],[3.36,8.22,.3],[1.94,7.46,.3],[7.35,6.8,.2],[8,6.8,.2],[8.67,6.8,.2],[9.35,6.8,.2],[.46,.8,.22],[1.62,3.3,.42],[3.42,3.42,.42],[2.55,2.72,.34],[15.55,9.62,.2],[12.42,7.2,.2]];
for(const y of [1.75,3.5,5.22])ROUND.push([15.06,y,.33],[14.32,y,.3]);
for(const [x,y,a] of [[11.45,2.75,.35],[12.25,4.85,-.5]])ROUND.push([x,y,.34],[x-.76*Math.cos(a),y-.76*Math.sin(a),.3],[x+.77*Math.cos(a),y+.77*Math.sin(a),.3]);
// The hall's reflections show only the shell: the tree or a chair seen from the probe would land in a wrong place. The floor and the mirror have their own.
const FRAME=new Set(['B_walnut','B_clayw','B_wall','B_floor','B_terra','B_ceiling']);   // of the hall, still seen around the closed door from inside
const SHELL=new Set(['floor','terra','greenfloor','wall','ceiling','clayw','olivewall','beam','bronze','zellige','kitkat','walnut','stone','deck','opal','led','brass','menu']);
// small things that nobody misses in the floor
const TINY=/^(books|latte|ceramic|sageglaze|paper|black|beans|glass|amber|earth|olivea|m_(?!island|mid|pachira).*)$/;
const HALL=[new T.Vector3(0,0,-10),new T.Vector3(16,3.4,0)],BOX={D:[new T.Vector3(12.07,0,-9.99),new T.Vector3(15.99,2.72,-6.57)]};
const EYES={A:new T.Vector3(2.7,1.45,-7.9),B:new T.Vector3(10.4,1.5,-3.3),C:new T.Vector3(8.1,1.75,-8.7),D:new T.Vector3(13.9,1.5,-8.3),M:new T.Vector3(15.3,1.9,-3.48)};

// washroom door: hinge, opening angle, length of the leaf; exported open
const HX=14.012,HY=6.6,SWING=84*Math.PI/180,LEAF=1.02,door={open:0,goal:0},ease=x=>x*x*(3-2*x);
const FILM=/* glsl */`
 vec3 agx(vec3 c){
  const mat3 A=mat3(.842479062,.042328242,.042375655,.0784336,.878468636,.0784336,.079223745,.079166127,.879142974);
  const mat3 B=mat3(1.196879005,-.052896852,-.052971636,-.098020881,1.15190313,-.09804345,-.099029744,-.098961177,1.151073673);
  vec3 x=clamp((log2(max(A*c,vec3(1e-6)))+12.47393)/16.5,0.,1.),y=x*x,z=y*y;
  x=15.5*z*y-40.14*z*x+31.96*z-6.868*y*x+.4298*y+.1191*x-.00232;
  x=pow(max(x,0.),vec3(1.08));x=mix(vec3(dot(x,vec3(.2126,.7152,.0722))),x,1.10);
  return clamp(B*x,0.,1.);
 }
 vec3 grain(vec3 c){return c+(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;}`;
const VERTEX=`attribute vec2 chart;varying vec3 P,N;varying vec2 U,L;uniform vec2 tile,door;uniform float flip;
 void main(){P=position;N=normal;
  #ifdef DOOR
   {vec2 q=P.xz-vec2(${HX},${-HY});P.xz=vec2(${HX},${-HY})+vec2(door.y*q.x+door.x*q.y,door.y*q.y-door.x*q.x);q=N.xz;N.xz=vec2(door.y*q.x+door.x*q.y,door.y*q.y-door.x*q.x);}
  #endif
  U=uv*tile;L=chart;gl_Position=projectionMatrix*viewMatrix*vec4(P*vec3(1.,flip,1.),1.);}`;
const SURFACE=`varying vec3 P,N;varying vec2 U,L;
 uniform sampler2D map,lm,bump,glide;uniform samplerCube env;uniform vec3 tint,lo,hi,eye;uniform vec4 finish;uniform vec2 screen;uniform float film,shine,exposure,amb,fill,outside,relief,flip,spin;uniform float sw[${N}];
 ${FILM}
 float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float cloud(vec2 p){vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
 void main(){
  float alpha=1.;vec3 a=tint;float rough=finish.x;
  #ifdef MAPPED
   vec4 t=texture2D(map,U);a*=t.rgb;
   #ifdef LEAFY
    alpha=clamp((t.a-.45)/max(fwidth(t.a),1e-4)+.5,0.,1.);if(alpha<.02)discard;
   #endif
  #endif
  #ifdef LIME
   {vec2 q=abs(N.y)>.5?P.xz:vec2(P.x+P.z,P.y);float w=cloud(q*.9)*.5+cloud(q*2.3+7.)*.3+cloud(q*vec2(6.,4.)+3.)*.2;a*=.80+.40*w;}
  #endif
  vec3 E=max(texture2D(lm,L).rgb,0.),n0=normalize(N)*(gl_FrontFacing?1.:-1.),n=n0,v=normalize(cameraPosition*vec3(1.,flip,1.)-P);
  #ifdef RELIEF
  {vec3 m=texture2D(bump,U).xyz;rough=m.z;m.xy=m.xy*2.-1.;
   vec3 px=dFdx(P),py=dFdy(P);vec2 ux=dFdx(U),uy=dFdy(U);vec3 a1=cross(py,n0),a2=cross(n0,px),tx=a1*ux.x+a2*uy.x,ty=a1*ux.y+a2*uy.y;
   float k=inversesqrt(max(max(dot(tx,tx),dot(ty,ty)),1e-20));if(film<1.5||flip<0.)n=normalize(n0+(tx*m.x+ty*m.y)*k*relief*sign(dot(cross(px,py),n0)));
   // slopes that face the brighter side of the room catch more light
   if(shine>0.){float e0=lum(textureLod(env,n0,6.).rgb),e1=lum(textureLod(env,n,6.).rgb);E*=clamp((e1+.15*amb)/(e0+.15*amb),.55,1.6);E*=clamp(1.+.55*(dot(n,v)-dot(n0,v)),.6,1.35);}
  }
  #endif
  float nv=clamp(dot(n,v),0.,1.),f=1.-nv,g=lum(E);
  E+=fill*vec3(1.,.98,.95);
  vec3 c=a*E*(1.-finish.y);
  #ifdef SHEEN
   // pile: deep when looked into, bright along the edge
   c*=1.-.38*finish.z*nv;c+=finish.z*(a*1.25+.012)*E*pow(f,2.4)*1.1;
  #endif
  #ifndef MATTE
  if(shine>0.){
   vec3 s;
   #ifdef FLOOR
    if(film<.5){
     vec2 q=gl_FragCoord.xy/screen+(n-n0).xz*vec2(.035,.05);float r1=6.283*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+spin),lod=1.+rough*2.6;vec2 d=vec2(cos(r1),sin(r1)*2.2)*(.0008+.010*rough);
     s=.2*(textureLod(glide,q,lod).rgb+textureLod(glide,q+d,lod).rgb+textureLod(glide,q-d,lod).rgb+textureLod(glide,q+vec2(-d.y*.45,d.x*2.2)*1.7,lod).rgb+textureLod(glide,q-vec2(-d.y*.45,d.x*2.2)*1.7,lod).rgb);
    }else
   #endif
   {
    vec3 r=reflect(-v,n),q=(mix(lo,hi,step(0.,r))-P)/(r+vec3(1e-5)*(step(0.,r)*2.-1.));
    q=P+r*max(0.,min(q.x,min(q.y,q.z)))-eye;
    vec3 dx=dFdx(r),dy=dFdy(r);float wide=.5*log2(max(dot(dx,dx),dot(dy,dy))*float(${CUBE*CUBE/4})+1e-6);
    s=textureLod(env,q,max(rough*(${Math.log2(CUBE)+4}.-4.8*rough),wide)).rgb;
   }
   vec3 F=mix(vec3(finish.w),a,finish.y);float f5=f*f*f*f*f;F+=(max(vec3(1.-rough),F)-F)*f5;
   #ifdef GLASS
    c=s;alpha=clamp(F.r+.02,0.,.7);
    #ifdef CIRCUIT
     c=mix(vec3(.30,.10,.015)*(g*0.+amb*1.2)+vec3(1.,.42,.09)*sw[CIRCUIT]*(.10+1.5*f*f)/exposure,s,.22);alpha=.14+.62*f;
    #endif
   #else
    #ifdef FLOOR
     c+=s*F*(film<.5?1.15:.6);
    #else
     c+=s*F*mix(clamp(.08+1.9*g/amb,0.,1.),1.,finish.y*.55);
    #endif
   #endif
  }else{
   #ifdef GLASS
    c=vec3(0.);alpha=.02;
   #else
    c+=a*E*finish.y*.8;
   #endif
  }
  #endif
  #if defined(CIRCUIT)&&!defined(GLASS)
   float on=sw[CIRCUIT];
   #ifdef OPAL
    c+=on*vec3(1.,.82,.58)*(.60+.40*nv)*2.4/exposure;
   #else
    c+=on*vec3(1.,.76,.46)*5.2/exposure;
   #endif
  #endif
  if(film>1.5){gl_FragColor=vec4(clamp(c,0.,60.),alpha);return;}
  gl_FragColor=vec4(grain(agx(c*exposure*mix(1.,outside,step(.06,P.z)))),alpha);
 }`;

const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.outputColorSpace=T.LinearSRGBColorSpace;renderer.autoClear=true;renderer.setClearColor(0x2f241c,1);
const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.04,80);scene.matrixWorldAutoUpdate=true;
const shared={film:{value:0},shine:{value:0},exposure:{value:1},outside:{value:.085},flip:{value:1},spin:{value:0},door:{value:new T.Vector2(Math.sin(84*Math.PI/180),Math.cos(84*Math.PI/180))},screen:{value:new T.Vector2(1,1)},glide:{value:null},sw:{value:Array(N).fill(1)},day:{value:1},sun:{value:1}};
const none=new T.WebGLCubeRenderTarget(1,{type:T.HalfFloatType}).texture,probeCam=new T.CubeCamera(.05,60,new T.WebGLCubeRenderTarget(1));for(const c of probeCam.children)c.layers.set(5);
const zones={};let lampBalls=[],cfg,maps={};

const file=async f=>{const r=await fetch('data/'+f+'?v='+V);if(!r.ok)throw Error('Не загрузился файл кофейни: '+f);return r;};
function geometry(raw){
 const n=new DataView(raw).getUint32(0,true),head=JSON.parse(new TextDecoder().decode(new Uint8Array(raw,4,n)));
 const parts=head.parts.map(h=>{
  let o=4+n+h.at;const c=h.vertices,p=new Uint16Array(raw,o,c*4),q=new Int8Array(raw,o+=c*8,c*4),u=new Int16Array(raw,o+=c*4,c*2),l=new Uint16Array(raw,o+=c*4,c*2);o+=c*4;
  const pos=new Float32Array(c*3),uv=new Float32Array(c*2);
  for(let i=0;i<c;i++){for(let j=0;j<3;j++)pos[i*3+j]=h.lo[j]+p[i*4+j]/65535*h.span[j];uv[i*2]=u[i*2]/32767*h.uv;uv[i*2+1]=u[i*2+1]/32767*h.uv;}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(new Int8Array(q),4,true));g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setAttribute('chart',new T.BufferAttribute(new Uint16Array(l),2,true));
  g.setIndex(new T.BufferAttribute(new (h.wide?Uint32Array:Uint16Array)(raw.slice(o,o+h.count*(h.wide?4:2))),1));return {...h,g};
 });
 return {parts,lamps:head.lamps};
}
async function load(step){
 cfg=await file('scene.json').then(r=>r.json());const loader=new T.TextureLoader(),colours=new Set(Object.values(cfg.finishes).map(f=>f[1]).filter(Boolean)),names=[...colours,...Object.keys(cfg.relief).map(k=>k+'_n')];
 let done=0;const total=names.length+1+2*cfg.zones.length,tick=()=>step(++done/total);
 const view=loader.loadAsync('data/view.webp?v='+V).then(t=>{t.wrapS=T.MirroredRepeatWrapping;t.generateMipmaps=false;t.minFilter=T.LinearFilter;tick();return t;});
 await Promise.all([...names.map(async n=>{const t=maps[n]=await loader.loadAsync('data/tex/'+n+'.webp?v='+V);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;t.colorSpace=colours.has(n)?T.SRGBColorSpace:T.NoColorSpace;tick();}),
  ...cfg.zones.split('').map(async k=>{
   const [mesh,light]=await Promise.all([file('mesh-'+k+'.bin').then(r=>new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()).then(b=>{tick();return b;}),file('light-'+k+'.bin').then(r=>r.arrayBuffer()).then(b=>{tick();return b;})]);
   const n=new DataView(light).getUint32(0,true),head=JSON.parse(new TextDecoder().decode(new Uint8Array(light,4,n)));
   zones[k]={key:k,...geometry(mesh),layers:Object.entries(head).map(([id,h])=>({id,...h,door:k==='D'||k==='E',now:new T.Vector3(),blob:new Blob([new Uint8Array(light,4+n+h.at,h.size)],{type:'image/webp'})}))};
  })]);
 return view;
}
// ------------------------------------------------------------------ light sums
const sum=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({depthTest:false,depthWrite:false,transparent:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendEquation:T.AddEquation,
 uniforms:{w:{value:new T.Vector3()},t:{value:null}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'varying vec2 u;uniform vec3 w;uniform sampler2D t;void main(){vec3 c=texture2D(t,u).rgb;gl_FragColor=vec4(c*c*c*w,0.);}'}));
sum.frustumCulled=false;const flat=new T.Scene();flat.add(sum);const ortho=new T.OrthographicCamera(-1,1,1,-1,0,1);
const open=l=>l.job??=createImageBitmap(l.blob,{imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none',...(small?{resizeWidth:/^s/.test(l.id)?1024:512,resizeHeight:/^s/.test(l.id)?1024:512,resizeQuality:'medium'}:{})}).then(b=>{const t=new T.Texture(b);t.flipY=false;t.generateMipmaps=false;t.minFilter=T.LinearFilter;t.needsUpdate=true;l.t=t;});
const KEY={A:17.5,B:16.5,C:17,D:30};   // how bright each zone reads; the owner found 9..12 too dark
const goal=new T.Vector3();
function want(l){
 const d=shared.day.value,shut=l.id.endsWith('c'),id=shut?l.id.slice(0,-1):l.id;
 if(id==='sky')goal.set(.034+d*.966,.046+d*.954,.080+d*.92);
 else if(id==='sun')goal.setScalar(Math.max(0,d*1.15-.15));
 else goal.set(.94,1,1.16).multiplyScalar(shared.sw.value[+id]);
 if(l.door){const o=Math.round(ease(door.open)*12)/12;goal.multiplyScalar(shut?1-o:o);}   // the washroom and the leaf are lit differently with the door open and closed
 return goal;
}
function relight(z){
 const todo=z.layers.filter(l=>want(l).distanceToSquared(l.now)>1e-9||(!z.drawn&&goal.x>0));
 if(!todo.length&&z.drawn)return true;
 const wait=todo.filter(l=>!l.t);if(wait.length){if(!z.waiting){z.waiting=true;Promise.all(wait.map(open)).finally(()=>{z.waiting=false;wake();});}return false;}
 const fresh=!z.drawn;renderer.autoClear=false;renderer.setRenderTarget(z.rt);
 if(fresh){renderer.setClearColor(0,0);renderer.clear();renderer.setClearColor(0x2f241c,1);for(const l of z.layers)l.now.set(0,0,0);}
 for(const l of todo){want(l);sum.material.uniforms.w.value.copy(goal).sub(l.now).multiplyScalar(l.scale);sum.material.uniforms.t.value=l.t;renderer.render(flat,ortho);l.now.copy(goal);}
 renderer.setRenderTarget(null);renderer.autoClear=true;z.drawn=true;z.rev++;z.debt=!fresh;   // many small steps leave rounding stains: add everything up again at rest
 z.mean=.004;for(const l of z.layers)z.mean+=(l.now.x+l.now.y+l.now.z)/3*l.mean;z.amb.value=z.mean;z.fill.value=z.mean*(z.key==='D'?.16:.12)+.0030*Math.max(1-shared.day.value,z.key==='D'?1-door.open:0)*Math.max(0,1-z.mean/.0075);return true;
}
const stamp=()=>Object.values(zones).map(z=>z.rev).join('|')+'|'+(door.open>0);
function shoot(cube,eye,layer){probeCam.renderTarget=cube;probeCam.position.copy(eye);for(const c of probeCam.children)c.layers.set(layer);probeCam.update(renderer,scene);}
function reflect(z){
 for(const q of Object.values(zones))for(const o of q.meshes)o.visible=true;
 const shine=shared.shine.value;shared.shine.value=0;shared.film.value=2;z.env.value=none;if(z.key==='B')silver.env.value=none;
 shoot(z.cube,z.eye.value,z.key==='B'?6:5);if(z.key==='B')shoot(silver.cube,silver.eye.value,5);
 shared.film.value=0;shared.shine.value=shine;z.env.value=z.cube.texture;if(z.key==='B')silver.env.value=silver.cube.texture;z.probe=stamp();
}
let silver;   // the arched mirror in the hall sees everything, from its own place
let level=0;
function lights(dt,rest){
 let busy=false;const list=Object.values(zones);for(const z of list)if(!relight(z))busy=true;
 if(rest&&!busy){const z=list.find(z=>z.debt);if(z){z.drawn=false;relight(z);busy=true;}}
 const z=zones[here()],aim=KEY[z.key]*(.80+.20*shared.day.value)*Math.pow(Math.max(z.mean,.006)/.1,-.50);
 if(!level)level=aim;else{const d=Math.log(aim/level);level=Math.abs(d)<.012?aim:level*Math.exp(d*(1-Math.exp(-dt*4)));busy||=level!==aim;}
 shared.exposure.value=level;
 if(rest&&!busy){const due=list.filter(z=>z.key!=='E'&&z.probe!==stamp());if(due.length){reflect(due[0]);shared.shine.value=1;busy=due.length>1;}}
 return busy;
}
function build(viewMap){
 const size=small?1024:2048;
 silver={env:{value:none},eye:{value:EYES.M},cube:new T.WebGLCubeRenderTarget(CUBE,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})};
 for(const z of Object.values(zones)){
  const n=z.key==='E'?size/2:size;Object.assign(z,{rt:new T.WebGLRenderTarget(n,n,{type:T.HalfFloatType,depthBuffer:false,generateMipmaps:false}),amb:{value:.2},fill:{value:0},env:{value:none},eye:{value:EYES[z.key]},rev:0,drawn:false,meshes:[],mean:.1,cube:new T.WebGLCubeRenderTarget(CUBE,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})});
 }
 zones.E.env=zones.B.env;zones.E.eye=zones.B.eye;   // the leaf reflects the hall
 for(const z of Object.values(zones)){
  for(const h of z.parts){
   const k=h.finish,[hex,map,ru,rv,rough,metal,sheen,f0,gain]=cfg.finishes[k],D={};if(map)D.MAPPED=1;if(sheen)D.SHEEN=1;if(cfg.matte.includes(k)||sheen>.3)D.MATTE=1;if(cfg.leafy.includes(k))D.LEAFY=1;if(map&&cfg.relief[map])D.RELIEF=1;if(z.key==='E')D.DOOR=1;if(cfg.lime.includes(k))D.LIME=1;if(cfg.mirror.includes(k))D.FLOOR=1;const own=k==='mirror'&&z.key==='B'?silver:z,room=BOX[z.key]||HALL;if(k==='glass')D.GLASS=1;if(h.circuit>=0){D.CIRCUIT=h.circuit;if(k==='opal')D.OPAL=1;}
   const m=new T.ShaderMaterial({defines:D,vertexShader:VERTEX,fragmentShader:SURFACE,side:cfg.two.includes(k)||k==='glass'?T.DoubleSide:T.FrontSide,alphaToCoverage:!!D.LEAFY,
    uniforms:{film:shared.film,shine:shared.shine,exposure:shared.exposure,outside:shared.outside,sw:shared.sw,lm:{value:z.rt.texture},amb:z.amb,fill:z.fill,env:own.env,lo:{value:room[0]},hi:{value:room[1]},eye:own.eye,flip:shared.flip,door:shared.door,spin:shared.spin,screen:shared.screen,glide:shared.glide,bump:{value:D.RELIEF?maps[map+'_n']:null},relief:{value:map?cfg.relief[map]||1:1},map:{value:map?maps[map]:null},tint:{value:new T.Color('#'+hex).multiplyScalar(gain)},tile:{value:new T.Vector2(ru,rv)},finish:{value:new T.Vector4(rough,metal,sheen,f0)}}});
   if(k==='glass'){m.transparent=true;m.depthWrite=false;}
   const o=new T.Mesh(h.g,m);o.name=z.key+'_'+k;o.matrixAutoUpdate=false;o.frustumCulled=z.key!=='E';if(k==='glass')o.renderOrder=5;else{o.layers.enable(5);if(SHELL.has(k))o.layers.enable(6);if(!D.FLOOR&&!TINY.test(k)&&k!=='deck')o.layers.enable(7);}z.meshes.push(o);scene.add(o);
  }
  for(const [c,l] of Object.entries(z.lamps))for(const [x,y,q,r] of l)lampBalls.push({c:+c,p:new T.Vector3(x,y,q),r});
 }
 // the sea and the promenade, by direction only: no parallax, like a real distance
 sky=new T.Mesh(new T.SphereGeometry(60,48,24),new T.ShaderMaterial({side:T.DoubleSide,depthWrite:false,uniforms:{film:shared.film,flip:shared.flip,day:shared.day,view:{value:viewMap},power:{value:zones.B.layers.find(l=>l.id==='sky').power*4.2}},vertexShader:'varying vec3 D;uniform float flip;void main(){D=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*vec3(1.,flip,1.),1.);gl_Position=p.xyww;}',
  fragmentShader:`varying vec3 D;uniform sampler2D view;uniform float film,day,power,flip;${FILM}
  void main(){vec3 d=normalize(D);vec2 q=vec2(.5+atan(d.x,d.z)/3.14159265,.5+asin(clamp(d.y,-1.,1.))/1.22173);
   vec3 c=texture2D(view,vec2(q.x,clamp(q.y,.002,.998))).rgb;
   vec3 noon=1.-exp(-pow(c,vec3(1.35))*2.35);noon=clamp(mix(vec3(dot(noon,vec3(.3,.6,.1))),noon,1.12),0.,1.);
   float h=q.y-.5;vec3 dusk=pow(c,vec3(1.5))*vec3(.17,.23,.38)+vec3(.012,.018,.036);dusk+=vec3(.30,.12,.045)*exp(-abs(h)*16.)*smoothstep(-.01,.02,h);
   // lit windows along the shore: small round soft lights
   vec2 G=q*vec2(560.,216.),I=floor(G);float w=fract(sin(dot(I,vec2(12.9898,78.233)))*43758.5453),w2=fract(w*57.31);
   float spot=smoothstep(.30,.04,length(fract(G)-.5-(vec2(w2,fract(w2*31.7))-.5)*.4));
   dusk+=vec3(1.,.66,.32)*spot*step(.86,w)*(.35+.65*w2)*smoothstep(.42,.22,dot(c,vec3(.33)))*smoothstep(-.004,.004,h)*(1.-smoothstep(.018,.034,h));
   c=mix(dusk,noon,day);
   if(film>1.5){gl_FragColor=vec4(pow(c,vec3(2.2))*power*(flip<0.?.34:1.)*mix(.016,1.,day)*mix(vec3(.8,.9,1.15),vec3(1.,.94,.84),day),1.);return;}
   gl_FragColor=vec4(grain(c),1.);}`}));
 sky.frustumCulled=false;sky.renderOrder=1;sky.layers.enable(5);sky.layers.enable(6);sky.layers.enable(7);scene.add(sky);
 // soft glow around lamps
 {const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(lampBalls.flatMap(l=>l.p.toArray()),3));g.setAttribute('k',new T.Float32BufferAttribute(lampBalls.flatMap(l=>[l.c,l.r]),2));
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{sw:shared.sw,day:shared.day,high:{value:900}},vertexShader:`attribute vec2 k;uniform float sw[${N}],high,day;varying float A;void main(){int i=int(k.x+.5);A=0.;for(int j=0;j<${N};j++)if(j==i)A=sw[j];vec4 p=viewMatrix*vec4(position,1.);p.xyz+=normalize(-p.xyz)*k.y*1.6;gl_Position=projectionMatrix*p;gl_PointSize=min(high*k.y*4.6/max(-p.z,.2),700.);A*=mix(.30,.13,day);}`,
   fragmentShader:'varying float A;void main(){float d=length(gl_PointCoord-.5)*2.;float g=max(0.,1.-d);gl_FragColor=vec4(vec3(1.,.74,.42)*g*g*A,1.);}'});
  const o=new T.Points(g,m);o.frustumCulled=false;o.renderOrder=6;scene.add(o);halo=m;}
}
let halo;
// ------------------------------------------------------------------ walking
const pos={x:3.95,y:6.6};let yaw=0,pitch=0,dayGoal=1,awake=true,moving=0,last=0,ratio=1,slow=0,fast=0;
const wake=()=>{awake=true;still=0;};
const here=()=>pos.x>12.06&&pos.y>6.5?'D':pos.x<4.7&&pos.y>6.1?'A':pos.y>6.75?'C':'B';
function put(x,y,a,b=-.05){pos.x=x;pos.y=y;yaw=a;pitch=b;wake();}
function solve(){
 const R=.26;for(let k=0;k<3;k++){
  for(const [a,b,c,d] of BLOCK){const qx=Math.max(a,Math.min(b,pos.x)),qy=Math.max(c,Math.min(d,pos.y)),dx=pos.x-qx,dy=pos.y-qy,l=Math.hypot(dx,dy);
   if(l>=R)continue;if(l>1e-6){pos.x=qx+dx/l*R;pos.y=qy+dy/l*R;}else{const m=[pos.x-a,b-pos.x,pos.y-c,d-pos.y],i=m.indexOf(Math.min(...m));if(i===0)pos.x=a-R;if(i===1)pos.x=b+R;if(i===2)pos.y=c-R;if(i===3)pos.y=d+R;}}
  for(const [x,y,r] of ROUND){const dx=pos.x-x,dy=pos.y-y,l=Math.hypot(dx,dy)||1e-4,q=r+R-.06;if(l<q){pos.x=x+dx/l*q;pos.y=y+dy/l*q;}}
  {const a=ease(door.open)*SWING;for(let i=0;i<7;i++){const s=.08+i*.158,x=HX-Math.cos(a)*s,y=HY+.02+Math.sin(a)*s,dx=pos.x-x,dy=pos.y-y,l=Math.hypot(dx,dy)||1e-4;if(l<R+.04){pos.x=x+dx/l*(R+.04);pos.y=y+dy/l*(R+.04);}}}
  pos.x=Math.max(.32,Math.min(15.68,pos.x));pos.y=Math.max(.36,Math.min(9.66,pos.y));}
}
const keys=new Set(),stick={x:0,y:0};
addEventListener('keydown',e=>{if(e.target.closest?.('dialog'))return;keys.add(e.code);if(e.code==='KeyE'&&!e.repeat&&!knob.hidden)swing();if(/Arrow|Space/.test(e.code))e.preventDefault();wake();});
addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>keys.clear());
let drag=null;const ray=new T.Raycaster();
canvas.addEventListener('pointerdown',e=>{if(drag)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,far:0};canvas.setPointerCapture(e.pointerId);});
canvas.addEventListener('pointermove',e=>{if(!drag&&e.pointerType==='mouse')canvas.style.cursor=atDoor(e)?'pointer':'';if(!drag||drag.id!==e.pointerId)return;const k=(e.pointerType==='touch'?2.6:2)/innerHeight,dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.far+=Math.abs(dx)+Math.abs(dy);yaw+=dx*k;pitch=Math.max(-1.2,Math.min(1.2,pitch-dy*k));drag.x=e.clientX;drag.y=e.clientY;wake();});
canvas.addEventListener('pointerup',e=>{if(drag?.id!==e.pointerId)return;if(drag.far<7)tap(e);drag=null;});canvas.addEventListener('pointercancel',()=>{drag=null;});
function atDoor(e){   // does this point of the screen lie on the leaf
 if(Math.hypot(pos.x-13.5,pos.y-HY)>4.5)return false;
 ray.setFromCamera(new T.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2),camera);const a=ease(door.open)*SWING,dx=-Math.cos(a),dz=-Math.sin(a),o=ray.ray.origin,r=ray.ray.direction,den=r.x*dz-r.z*dx;if(Math.abs(den)<1e-5)return false;
 const t=((HX-o.x)*dz-(-HY-o.z)*dx)/den,x=o.x+r.x*t,y=o.y+r.y*t,z=o.z+r.z*t,s=(x-HX)*dx+(z+HY)*dz;return t>0&&t<4.5&&s>0&&s<LEAF&&y>0&&y<2.27;
}
const knob=$('#door');
function swing(){door.goal=door.goal?0:1;knob.textContent=door.goal?'Закрыть дверь':'Открыть дверь';wake();}
knob.onpointerup=e=>{if(e.pointerType==='touch'){const b=knob.getBoundingClientRect();if(e.clientX>b.left&&e.clientX<b.right&&e.clientY>b.top&&e.clientY<b.bottom)swing();}};   // right after a swipe the browser may drop the click
knob.onclick=e=>{if(e.pointerType!=='touch')swing();};
function tap(e){   // a click on a lamp switches its line
 ray.setFromCamera(new T.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2),camera);let best=null,far=12;
 for(const l of lampBalls){if(l.r<.04)continue;const d=ray.ray.distanceToPoint(l.p),q=l.p.distanceTo(camera.position);if(d<l.r+.012*q&&q<far){far=q;best=l;}}
 if(best)toggle(best.c);else if(atDoor(e))swing();
}
const st=$('#stick'),nub=st.firstElementChild;let sid=null;
function stir(e){const r=st.getBoundingClientRect(),q=r.width/2;let x=(e.clientX-r.left-q)/q,y=(e.clientY-r.top-q)/q;const l=Math.hypot(x,y);if(l>1){x/=l;y/=l;}stick.x=x;stick.y=y;nub.style.transform=`translate(${x*32}px,${y*32}px)`;wake();}
st.addEventListener('pointerdown',e=>{sid=e.pointerId;st.setPointerCapture(sid);stir(e);});st.addEventListener('pointermove',e=>{if(e.pointerId===sid)stir(e);});
for(const t of ['pointerup','pointercancel'])st.addEventListener(t,()=>{sid=null;stick.x=stick.y=0;nub.style.transform='';});
// ------------------------------------------------------------------ panels
const nav=$('#spots'),panel=$('#light');
SPOTS.forEach(s=>{const b=document.createElement('button');b.textContent=s[0];b.onclick=()=>{put(...s.slice(1));mark();};nav.append(b);});
function mark(){let k=0,d=9;SPOTS.forEach((s,i)=>{const q=Math.hypot(s[1]-pos.x,s[2]-pos.y);if(q<d){d=q;k=i;}});[...nav.children].forEach((b,i)=>b.classList.toggle('active',i===k&&d<1.1));}
const rows=new Map(LAMPS.map(([c,name])=>{const b=document.createElement('button');b.className='row';b.setAttribute('role','switch');b.innerHTML='<span></span><i></i>';b.firstChild.textContent=name;b.onclick=()=>toggle(c);$('#lines').append(b);return [c,b];}));
function sync(){for(const [c,b] of rows)b.setAttribute('aria-checked',shared.sw.value[c]>.5);const any=LAMPS.some(([c])=>shared.sw.value[c]>.5);$('#all').textContent=any?'Выключить все лампы':'Включить все лампы';$('#day').classList.toggle('active',dayGoal>.5);$('#eve').classList.toggle('active',dayGoal<.5);wake();}
function toggle(c){shared.sw.value[c]=shared.sw.value[c]>.5?0:1;sync();}
$('#all').onclick=()=>{const v=LAMPS.some(([c])=>shared.sw.value[c]>.5)?0:1;for(const [c] of LAMPS)shared.sw.value[c]=v;sync();};
$('#day').onclick=()=>{dayGoal=1;sync();};$('#eve').onclick=()=>{dayGoal=0;sync();};
$('#lamp').onclick=()=>{panel.hidden=!panel.hidden;$('#lamp').setAttribute('aria-expanded',!panel.hidden);};
$('#help').onclick=()=>$('#dlg').showModal();$('#close').onclick=()=>$('#dlg').close();$('#expand').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.();
// ------------------------------------------------------------------ frame
// The floor mirrors the real room: the scene is drawn once more upside down at low resolution and blurred by the floor's roughness.
const glide=new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});shared.glide.value=glide.texture;
const upside=new T.Matrix4().makeScale(1,-1,1),upright=new T.Matrix4();
let sky,sealed=false;   // sealed: in the washroom behind the closed door, where no sky may leak in along the walls
function mirror(){
 sky.visible=!sealed;
 const list=[];for(const z of Object.values(zones))for(const o of z.meshes)if(o.layers.isEnabled(7)){o.matrixWorld.copy(upside);o.matrixWorldAutoUpdate=false;list.push(o);}
 shared.flip.value=-1;shared.film.value=2;const m=camera.layers.mask;camera.layers.set(7);renderer.setRenderTarget(glide);renderer.render(scene,camera);renderer.setRenderTarget(null);camera.layers.mask=m;sky.visible=true;shared.flip.value=1;shared.film.value=0;for(const o of list)o.matrixWorld.copy(upright);
}
// Picture finish: soft glow of bright things; at rest several shifted frames are averaged, so leaves and thin lines become smooth.
const post=new T.Scene(),quad=new T.Mesh(new T.PlaneGeometry(2,2));quad.frustumCulled=false;post.add(quad);
const pass=(frag,u,extra={})=>new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:u,vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'varying vec2 u;'+frag,...extra});
let snap=null;const half=()=>new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,depthBuffer:false}),sumA=half(),g1=half(),g2=half(),g3=half(),g4=half();
const PASS={
 add:pass('uniform sampler2D t;uniform float k;void main(){gl_FragColor=vec4(texture2D(t,u).rgb,k);}',{t:{value:null},k:{value:1}},{transparent:true,blending:T.NormalBlending}),
 bright:pass('uniform sampler2D t;uniform vec2 d;void main(){vec3 s=vec3(0.);for(int y=0;y<2;y++)for(int x=0;x<2;x++){vec3 c=texture2D(t,u+(vec2(x,y)-.5)*d).rgb;float m=max(c.r,max(c.g,c.b));s+=c*smoothstep(.72,1.,m);}gl_FragColor=vec4(s*.25,1.);}',{t:{value:null},d:{value:new T.Vector2()}}),
 blur:pass('uniform sampler2D t;uniform vec2 d;void main(){vec3 s=texture2D(t,u).rgb*.227;s+=(texture2D(t,u+d*1.385).rgb+texture2D(t,u-d*1.385).rgb)*.316;s+=(texture2D(t,u+d*3.23).rgb+texture2D(t,u-d*3.23).rgb)*.0703;gl_FragColor=vec4(s,1.);}',{t:{value:null},d:{value:new T.Vector2()}}),
 out:pass('uniform sampler2D t,a,b;uniform float whole;void main(){vec3 g=texture2D(a,u).rgb*.10+texture2D(b,u).rgb*.20;vec2 q=u-.5;float v=dot(q,q);gl_FragColor=whole>.5?vec4((texture2D(t,u).rgb+g)*(1.-.20*v),1.):vec4(g,.20*v);}',{t:{value:null},a:{value:g1.texture},b:{value:g3.texture},whole:{value:0}},{transparent:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor}),
};
function draw(p,to){quad.material=p;renderer.setRenderTarget(to);renderer.render(post,ortho);}
function blur(a,b,x,y){PASS.blur.uniforms.t.value=a.texture;PASS.blur.uniforms.d.value.set(x,0);draw(PASS.blur,b);PASS.blur.uniforms.t.value=b.texture;PASS.blur.uniforms.d.value.set(0,y);draw(PASS.blur,a);}
let still=0;const STILL=small?6:16,seesFloor=()=>pitch<.45;
function paint(rest){
 const w=canvas.width,h=canvas.height;
 if(!snap||snap.image.width!==w||snap.image.height!==h){snap?.dispose();snap=new T.FramebufferTexture(w,h);snap.minFilter=snap.magFilter=T.LinearFilter;snap.generateMipmaps=false;for(const [t,k] of [[sumA,1],[g1,4],[g2,4],[g3,16],[g4,16]])t.setSize(Math.ceil(w/k),Math.ceil(h/k));const m=small?3:2;glide.setSize(Math.ceil(w/m),Math.ceil(h/m));shared.screen.value.set(w,h);still=0;}
 if(!rest)still=0;
 if(still){const a=still*.754877,b=still*.56984;camera.setViewOffset(w,h,a%1-.5,b%1-.5,w,h);shared.spin.value=(still*.618034)%1;}else shared.spin.value=0;
 if(seesFloor())mirror();
 renderer.render(scene,camera);if(still)camera.clearViewOffset();
 renderer.copyFramebufferToTexture(snap);renderer.autoClear=false;let pic=snap;
 if(rest){PASS.add.uniforms.t.value=snap;PASS.add.uniforms.k.value=1/(still+1);draw(PASS.add,sumA);pic=sumA.texture;still++;}
 PASS.bright.uniforms.t.value=pic;PASS.bright.uniforms.d.value.set(2/w,2/h);draw(PASS.bright,g1);blur(g1,g2,4/w,4/h);PASS.bright.uniforms.t.value=g1.texture;PASS.bright.uniforms.d.value.set(8/w,8/h);
 PASS.blur.uniforms.t.value=g1.texture;PASS.blur.uniforms.d.value.set(6/w,6/h);draw(PASS.blur,g3);blur(g3,g4,16/w,16/h);blur(g3,g4,32/w,32/h);
 PASS.out.uniforms.whole.value=rest?1:0;PASS.out.uniforms.t.value=pic;draw(PASS.out,null);renderer.autoClear=true;
}
function resize(){const w=innerWidth,h=innerHeight,top=Math.min(devicePixelRatio,small?1.75:2);still=0;renderer.setPixelRatio(top*ratio);renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=w<h?72:58;camera.updateProjectionMatrix();if(halo)halo.uniforms.high.value=h*top*ratio;wake();}
addEventListener('resize',resize);
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();});canvas.addEventListener('webglcontextrestored',()=>location.reload());
function frame(t){
 requestAnimationFrame(frame);const raw=t-last,dt=Math.min(.05,raw/1000);last=t;
 let fx=stick.x,fy=-stick.y,turn=0;const k=(...c)=>c.some(q=>keys.has(q));
 if(k('KeyW','ArrowUp'))fy+=1;if(k('KeyS','ArrowDown'))fy-=1;if(k('KeyD'))fx+=1;if(k('KeyA'))fx-=1;if(k('ArrowLeft'))turn-=1;if(k('ArrowRight'))turn+=1;
 const l=Math.hypot(fx,fy),go=l>.05||turn;
 if(go){if(l>1){fx/=l;fy/=l;}const v=(k('ShiftLeft','ShiftRight')?2.6:1.45)*dt,s=Math.sin(yaw),c=Math.cos(yaw);pos.x+=(s*fy+c*fx)*v;pos.y+=(c*fy-s*fx)*v;yaw+=turn*1.7*dt;solve();mark();awake=true;}
 const active=go||!!drag;if(active)moving=t;
 if(shared.day.value!==dayGoal){const d=dayGoal-shared.day.value;shared.day.value=Math.abs(d)<.02?dayGoal:shared.day.value+Math.sign(d)*Math.min(Math.abs(d),dt*1.3);awake=true;}
 if(door.open!==door.goal){const s=Math.sign(door.goal-door.open);door.open=Math.max(0,Math.min(1,door.open+s*dt/1.1));if(Math.abs(door.goal-door.open)<1e-4)door.open=door.goal;solve();awake=true;}
 if(!awake)return;
 const a=(1-ease(door.open))*SWING;shared.door.value.set(Math.sin(a),Math.cos(a));knob.hidden=Math.hypot(pos.x-13.5,pos.y-HY)>2.6;
 // a weak graphics card gets a coarser picture while moving, the sharp one comes back at rest
 if(active&&raw<200){raw>25?slow++:raw<19&&fast++;if(slow>14&&ratio>.55){ratio*=.82;slow=fast=0;resize();}else if(slow+fast>90)slow=fast=0;}
 awake=false;
 camera.position.set(pos.x,1.52,-pos.y);camera.rotation.set(pitch,-yaw,0,'YXZ');camera.updateMatrixWorld();
 const inside=pos.y>6.5&&pos.x>12.06,ajar=door.open>0||door.goal>0;sealed=inside&&!ajar;const near=inside||ajar&&pos.x>9.5&&pos.y<6.5;for(const o of zones.D.meshes)o.visible=near;for(const k of 'ABC')for(const o of zones[k].meshes)o.visible=!inside||k==='B'&&(ajar||FRAME.has(o.name));
 const turning=shared.day.value!==dayGoal||door.open!==door.goal,busy=lights(dt,!turning&&t-moving>120);if(busy||active||turning)awake=true;
 if(ratio<1&&!active&&t-moving>350&&!sharp){const q=ratio;ratio=1;resize();ratio=q;sharp=true;}
 if(sharp&&active){sharp=false;resize();}
 const rest=!busy&&!active&&!turning&&t-moving>400;paint(rest);
 if(!rest||still<STILL)awake=true;
}
let sharp=false;
(async()=>{
 const view=await load(p=>{$('#prog').value=p*.9;});build(view);$('#stage').textContent='Включаю свет…';resize();put(...SPOTS[0].slice(1));mark();sync();
 for(const z of Object.values(zones))while(!relight(z))await Promise.all(z.layers.map(l=>l.job).filter(Boolean));
 lights(0,false);for(const z of Object.values(zones))if(z.key!=='E')reflect(z);shared.shine.value=1;   // exposure first: lamps in the reflections depend on it
 $('#prog').value=1;await renderer.compileAsync?.(scene,camera);requestAnimationFrame(t=>{last=t;frame(t);$('#boot').hidden=true;window.__ready=true;for(const k of 'DE')zones[k].layers.forEach(open);});
})().catch(e=>{$('#stage').textContent='Тур не загрузился. '+e.message;console.error(e);});
// used by source/shot.cjs
window.__shot=async(x,y,a,b,day,sw,ajar=0)=>{door.open=door.goal=ajar;knob.textContent=ajar?'Закрыть дверь':'Открыть дверь';shared.day.value=dayGoal=day;shared.sw.value=[0,...sw];sync();put(x,y,a,b);level=0;moving=0;for(let i=0;i<90;i++){awake=true;await new Promise(r=>requestAnimationFrame(r));if(i>12&&Object.values(zones).every(z=>z.drawn&&!z.debt&&!z.waiting&&(z.key==='E'||z.probe===stamp())))break;}still=0;for(let i=0;i<60&&still<STILL;i++){awake=true;await new Promise(r=>requestAnimationFrame(r));}};
window.__spots=SPOTS;window.__info=()=>({...renderer.info.render,means:Object.values(zones).map(z=>+z.mean.toFixed(3)),level:+level.toFixed(2),ratio});
// used by source/check.cjs
window.__pos=()=>[pos.x,pos.y];window.__look=()=>[yaw,pitch];window.__door=()=>door.open;window.__view=(a,b)=>{yaw=a;pitch=b;wake();};window.__lit=c=>shared.sw.value[c];
window.__lampxy=c=>{let r=null;for(const l of lampBalls)if(l.c===c&&l.r>.04){const v=l.p.clone().project(camera);if(v.z<1&&Math.abs(v.x)<.9&&Math.abs(v.y)<.75)r=[(v.x+1)/2*innerWidth,(1-v.y)/2*innerHeight];}return r;};
window.__walk=(a,s,n)=>{for(let i=0;i<n;i++){pos.x+=Math.sin(a)*s;pos.y+=Math.cos(a)*s;solve();}};
window.__free=()=>BLOCK.every(([a,b,c,d])=>!(pos.x>a+.02&&pos.x<b-.02&&pos.y>c+.02&&pos.y<d-.02))&&ROUND.every(([x,y,r])=>Math.hypot(pos.x-x,pos.y-y)>r*.6);
