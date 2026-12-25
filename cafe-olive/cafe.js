// Cafe "Oliva". Every line of lamps, the sky and the sun are baked once as separate light layers (Blender Cycles).
// The page keeps one sum per zone and only adds or removes the layer that changed,
// so a frame costs one light lookup and one reflection.
import * as T from 'three';
const V='3',fresh=f=>/^(mesh|lamps)/.test(f)?'5':V,$=s=>document.querySelector(s),canvas=$('#scene'),small=matchMedia('(pointer:coarse)').matches||innerWidth<760,CUBE=small?128:512;
// name, area, x, y, direction from north clockwise, tilt
const ROOMS={A:['Лаунж',17,3.95,6.6,-.66,-.10],B:['Зал',104,4.95,6.2,2.2,-.05],C:['Бар',25,8.2,5.75,-.10,-.06],D:['Туалет',13,13.15,7.72,.20,-.12]};
const OWN={A:[1,2,3],B:[5,6],C:[4],D:[7]};   // lines of lamps that hang in each room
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
const CUT=2.7;   // the doll's house is open above this height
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
 #ifdef CIRCUIT
  attribute float lamp;uniform float sw[LAMPS];varying float on;
 #endif
 void main(){P=position;N=normal;
  #ifdef CIRCUIT
   on=sw[int(lamp+.5)];
  #endif
  #ifdef DOOR
   {vec2 q=P.xz-vec2(${HX},${-HY});P.xz=vec2(${HX},${-HY})+vec2(door.y*q.x+door.x*q.y,door.y*q.y-door.x*q.x);q=N.xz;N.xz=vec2(door.y*q.x+door.x*q.y,door.y*q.y-door.x*q.x);}
  #endif
  U=uv*tile;L=chart;gl_Position=projectionMatrix*viewMatrix*vec4(P*vec3(1.,flip,1.),1.);}`;
const SURFACE=`varying vec3 P,N;varying vec2 U,L;
 uniform sampler2D map,lm,bump,glide;uniform samplerCube env;uniform vec3 tint,lo,hi,eye;uniform vec4 finish;uniform vec2 screen;uniform float film,shine,exposure,amb,fill,outside,relief,flip,spin;uniform vec4 levels;varying float on;
 ${FILM}
 float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float cloud(vec2 p){vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
 void main(){
  #ifdef DOLL
   #ifndef TALL
    if(P.y>${CUT}||P.z>.06)discard;
   #endif
   #ifdef LOW
    if(P.y>2.5)discard;
   #endif
   #ifdef CLOSED
    float ex=levels.w;
   #else
    float ex=mix(levels.y,mix(levels.x,levels.z,smoothstep(4.,5.2,P.x)),smoothstep(5.2,7.6,-P.z));
   #endif
  #else
   float ex=exposure;
  #endif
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
  #ifdef DOLL
   #ifdef GLASS
    #ifdef CIRCUIT
     c=vec3(1.,.42,.09)*(.02+on*.5)/ex;alpha=.55;
    #else
     c=vec3(.6,.7,.75)*.1/ex;alpha=.07;
    #endif
   #else
    c+=a*E*finish.y*.8;
   #endif
  #elif !defined(MATTE)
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
     c=mix(vec3(.30,.10,.015)*(g*0.+amb*1.2)+vec3(1.,.42,.09)*on*(.10+1.5*f*f)/ex,s,.22);alpha=.14+.62*f;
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
   #ifdef OPAL
    c+=on*vec3(1.,.82,.58)*(.60+.40*nv)*2.4/ex;
   #else
    c+=on*vec3(1.,.76,.46)*5.2/ex;
   #endif
  #endif
  if(film>1.5){gl_FragColor=vec4(clamp(c,0.,60.),alpha);return;}
  gl_FragColor=vec4(grain(agx(c*ex*mix(1.,outside,step(.06,P.z)))),alpha);
 }`;

const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.outputColorSpace=T.LinearSRGBColorSpace;renderer.autoClear=true;renderer.setClearColor(0x2f241c,1);
const paper=hex=>new T.Color().setHex(hex,T.LinearSRGBColorSpace),DARK=paper(0x0b0604);let back=DARK;
const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.04,80);scene.matrixWorldAutoUpdate=true;
const shared={film:{value:0},shine:{value:0},exposure:{value:1},outside:{value:.085},flip:{value:1},spin:{value:0},door:{value:new T.Vector2(Math.sin(84*Math.PI/180),Math.cos(84*Math.PI/180))},screen:{value:new T.Vector2(1,1)},glide:{value:null},levels:{value:new T.Vector4(1,1,1,1)},sw:{value:[]},day:{value:1},sun:{value:1}};
const none=new T.WebGLCubeRenderTarget(1,{type:T.HalfFloatType}).texture,probeCam=new T.CubeCamera(.05,60,new T.WebGLCubeRenderTarget(1));for(const c of probeCam.children)c.layers.set(5);
const zones={};let lamps=[],lampBalls=[],cfg,maps={};

const file=async f=>{const r=await fetch('data/'+f+'?v='+fresh(f));if(!r.ok)throw Error('Не загрузился файл кофейни: '+f);return r;};
function geometry(raw){
 const n=new DataView(raw).getUint32(0,true),head=JSON.parse(new TextDecoder().decode(new Uint8Array(raw,4,n)));
 const parts=head.parts.map(h=>{
  let o=4+n+h.at;const c=h.vertices,p=new Uint16Array(raw,o,c*4),q=new Int8Array(raw,o+=c*8,c*4),u=new Int16Array(raw,o+=c*4,c*2),l=new Uint16Array(raw,o+=c*4,c*2);o+=c*4;
  const pos=new Float32Array(c*3),uv=new Float32Array(c*2);
  for(let i=0;i<c;i++){for(let j=0;j<3;j++)pos[i*3+j]=h.lo[j]+p[i*4+j]/65535*h.span[j];uv[i*2]=u[i*2]/32767*h.uv;uv[i*2+1]=u[i*2+1]/32767*h.uv;}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(new Int8Array(q),4,true));g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setAttribute('chart',new T.BufferAttribute(new Uint16Array(l),2,true));if(h.circuit>=0)g.setAttribute('lamp',new T.BufferAttribute(Float32Array.from({length:c},(_,i)=>p[i*4+3]),1));
  g.setIndex(new T.BufferAttribute(new (h.wide?Uint32Array:Uint16Array)(raw.slice(o,o+h.count*(h.wide?4:2))),1));return {...h,g};
 });
 return {parts,lamps:head.lamps};
}
async function load(step){
 [cfg,lamps]=await Promise.all(['scene.json','lamps.json'].map(f=>file(f).then(r=>r.json())));shared.sw.value=lamps.map(()=>1);for(const l of lamps)l.boxes=l.boxes.map(b=>new T.Box3(new T.Vector3(...b.slice(0,3)),new T.Vector3(...b.slice(3))));
 const loader=new T.TextureLoader(),colours=new Set(Object.values(cfg.finishes).map(f=>f[1]).filter(Boolean)),names=[...colours,...Object.keys(cfg.relief).map(k=>k+'_n')];
 let done=0;const total=names.length+1+2*cfg.zones.length,tick=()=>step(++done/total);
 const view=loader.loadAsync('data/view.webp?v='+V).then(t=>{t.wrapS=T.MirroredRepeatWrapping;t.generateMipmaps=false;t.minFilter=T.LinearFilter;tick();return t;});
 await Promise.all([...names.map(async n=>{const t=maps[n]=await loader.loadAsync('data/tex/'+n+'.webp?v='+V);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;t.colorSpace=colours.has(n)?T.SRGBColorSpace:T.NoColorSpace;tick();}),
  ...cfg.zones.split('').map(async k=>{
   const [mesh,light]=await Promise.all([file('mesh-'+k+'.bin').then(r=>new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()).then(b=>{tick();return b;}),file('light-'+k+'.bin').then(r=>r.arrayBuffer()).then(b=>{tick();return b;})]);
   const n=new DataView(light).getUint32(0,true),head=JSON.parse(new TextDecoder().decode(new Uint8Array(light,4,n)));
   zones[k]={key:k,...geometry(mesh),single:{},layers:Object.entries(head).map(([id,h])=>({id,...h,door:k==='D'||k==='E',now:new T.Vector3(),blob:new Blob([new Uint8Array(light,4+n+h.at,h.size)],{type:'image/webp'})}))};
  })]);
 return view;
}
// ------------------------------------------------------------------ light sums
const sum=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({depthTest:false,depthWrite:false,transparent:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendEquation:T.AddEquation,
 uniforms:{w:{value:new T.Vector3()},t:{value:null}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'varying vec2 u;uniform vec3 w;uniform sampler2D t;void main(){vec3 c=texture2D(t,u).rgb;gl_FragColor=vec4(c*c*c*w,0.);}'}));
sum.frustumCulled=false;const flat=new T.Scene();flat.add(sum);const ortho=new T.OrthographicCamera(-1,1,1,-1,0,1);
const open=l=>l.job??=createImageBitmap(l.blob,{imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none',...(small?{resizeWidth:/^s/.test(l.id)?1024:512,resizeHeight:/^s/.test(l.id)?1024:512,resizeQuality:'medium'}:{})}).then(b=>{const t=new T.Texture(b);t.flipY=false;t.generateMipmaps=false;t.minFilter=T.LinearFilter;t.needsUpdate=true;l.t=t;});
const KEY={A:12.9,B:12.1,C:12.5,D:21.7};   // how bright each zone reads; the owner found 9..12 too dark and 16..17 a little too bright
const goal=new T.Vector3();
const share=g=>{let n=0,k=0;lamps.forEach((l,i)=>{if(l.group===g){n++;k+=shared.sw.value[i];}});return k/n;};
// A line that is all on is one layer. As soon as single lamps differ, the layer of every burning lamp is added up instead;
// lamps too far away for a layer of their own count as a share of the whole line.
const split=(z,g)=>{const k=share(g);return z.single[g]&&k>0&&k<1;};
const asked={};
function singles(g){return asked[g]??=file('lamps-'+g+'.bin').then(r=>r.arrayBuffer()).then(b=>{
 const n=new DataView(b).getUint32(0,true),head=JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n)));
 for(const [k,list] of Object.entries(head)){const z=zones[k];for(const h of list.lamps)z.layers.push({...h,id:'one',now:new T.Vector3(),blob:new Blob([new Uint8Array(b,4+n+h.at,h.size)],{type:'image/webp'})});z.single[g]=list.rest;}if(share(g)%1)wake();
}).catch(e=>{delete asked[g];console.error(e);});}
function want(l,z){
 if(l.lamp!==undefined){goal.set(.94,1,1.16).multiplyScalar(split(z,lamps[l.lamp].group)?shared.sw.value[l.lamp]:0);return goal;}
 const d=shared.day.value,shut=l.id.endsWith('c'),id=shut?l.id.slice(0,-1):l.id;
 if(id==='sky')goal.set(.034+d*.966,.046+d*.954,.080+d*.92);
 else if(id==='sun')goal.setScalar(Math.max(0,d*1.15-.15));
 else goal.set(.94,1,1.16).multiplyScalar(split(z,+id)?z.single[+id].reduce((a,[i,k])=>a+k*shared.sw.value[i],0):share(+id));
 if(l.door){const o=Math.round(ease(door.open)*12)/12;goal.multiplyScalar(shut?1-o:o);}   // the washroom and the leaf are lit differently with the door open and closed
 return goal;
}
const spare=new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,depthBuffer:false,generateMipmaps:false});
const plus=(l,w)=>{sum.material.uniforms.w.value.copy(w).multiplyScalar(l.scale);sum.material.uniforms.t.value=l.t;renderer.render(flat,ortho);};
function into(target,clear,job){renderer.autoClear=false;renderer.setRenderTarget(target);if(clear){renderer.setClearColor(0,0);renderer.clear();renderer.setClearColor(back,1);}job();renderer.setRenderTarget(null);renderer.autoClear=true;}
function settle(z,debt){
 z.drawn=true;z.rev++;z.debt=debt;   // many small steps leave rounding stains: add everything up again at rest
 z.mean=.004;for(const l of z.layers)z.mean+=(l.now.x+l.now.y+l.now.z)/3*l.mean;z.amb.value=z.mean;z.fill.value=z.mean*(z.key==='D'?.16:.12)+.0030*Math.max(1-shared.day.value,z.key==='D'?1-door.open:0)*Math.max(0,1-z.mean/.0075);
}
// Single lamps: their textures come and go one after another, the finished sum replaces the old one at once.
let mixing=null;
async function compose(z){
 const plan=z.layers.map(l=>[l,want(l,z).clone()]);spare.setSize(z.rt.width,z.rt.height);into(spare,true,()=>{});
 const run=plan.filter(([,w])=>w.x>0);
 for(let i=0;i<run.length;i+=4){const part=run.slice(i,i+4);await Promise.all(part.map(([l])=>open(l)));into(spare,false,()=>{for(const [l,w] of part)plus(l,w);});
  for(const [l] of part)if(l.lamp!==undefined){l.t.dispose();l.t.image.close?.();l.t=l.job=null;}}
 into(z.rt,true,()=>{PASS.add.uniforms.t.value=spare.texture;PASS.add.uniforms.k.value=1;quad.material=PASS.add;renderer.render(post,ortho);});
 for(const [l,w] of plan)l.now.copy(w);settle(z,false);
}
function relight(z){
 if(mixing)return false;
 const todo=z.layers.filter(l=>want(l,z).distanceToSquared(l.now)>1e-9||(!z.drawn&&goal.x>0));
 if(!todo.length&&z.drawn)return true;
 if(todo.some(l=>l.lamp!==undefined)){mixing=compose(z).catch(e=>console.error(e)).finally(()=>{mixing=null;wake();});return false;}
 const wait=todo.filter(l=>!l.t);if(wait.length){if(!z.waiting){z.waiting=true;Promise.all(wait.map(open)).finally(()=>{z.waiting=false;wake();});}return false;}
 const first=!z.drawn;into(z.rt,first,()=>{if(first)for(const l of z.layers)l.now.set(0,0,0);for(const l of todo){want(l,z);plus(l,step.copy(goal).sub(l.now));l.now.copy(goal);}});
 settle(z,!first);return true;
}
const step=new T.Vector3();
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
 const bright=z=>KEY[z.key]*(.80+.20*shared.day.value)*Math.pow(Math.max(z.mean,.006)/.1,-.50);
 if(above){shared.levels.value.set(bright(zones.A),bright(zones.B),bright(zones.C),bright(zones.D)).multiplyScalar(1.2);return busy;}
 const aim=bright(zones[here()]);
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
   const k=h.finish,[hex,map,ru,rv,rough,metal,sheen,f0,gain]=cfg.finishes[k],D={};if(map)D.MAPPED=1;if(sheen)D.SHEEN=1;if(cfg.matte.includes(k)||sheen>.3)D.MATTE=1;if(cfg.leafy.includes(k))D.LEAFY=1;if(map&&cfg.relief[map])D.RELIEF=1;if(z.key==='E')D.DOOR=1;if(cfg.lime.includes(k))D.LIME=1;if(cfg.mirror.includes(k))D.FLOOR=1;const own=k==='mirror'&&z.key==='B'?silver:z,room=BOX[z.key]||HALL;if(k==='glass')D.GLASS=1;if(h.circuit>=0){D.CIRCUIT=1;D.LAMPS=lamps.length;if(k==='opal')D.OPAL=1;}if(/island/.test(k))D.TALL=1;if(z.key==='D'){D.CLOSED=1;if(k==='black'||k==='led')D.LOW=1;}
   const m=new T.ShaderMaterial({defines:D,vertexShader:VERTEX,fragmentShader:SURFACE,side:cfg.two.includes(k)||k==='glass'?T.DoubleSide:T.FrontSide,alphaToCoverage:!!D.LEAFY,
    uniforms:{levels:shared.levels,film:shared.film,shine:shared.shine,exposure:shared.exposure,outside:shared.outside,sw:shared.sw,lm:{value:z.rt.texture},amb:z.amb,fill:z.fill,env:own.env,lo:{value:room[0]},hi:{value:room[1]},eye:own.eye,flip:shared.flip,door:shared.door,spin:shared.spin,screen:shared.screen,glide:shared.glide,bump:{value:D.RELIEF?maps[map+'_n']:null},relief:{value:map?cfg.relief[map]||1:1},map:{value:map?maps[map]:null},tint:{value:new T.Color('#'+hex).multiplyScalar(gain)},tile:{value:new T.Vector2(ru,rv)},finish:{value:new T.Vector4(rough,metal,sheen,f0)}}});
   if(k==='glass'){m.transparent=true;m.depthWrite=false;}
   const o=new T.Mesh(h.g,m);o.name=z.key+'_'+k;o.matrixAutoUpdate=false;o.frustumCulled=z.key!=='E';if(k==='glass')o.renderOrder=5;else{o.layers.enable(5);if(SHELL.has(k))o.layers.enable(6);if(!D.FLOOR&&!TINY.test(k)&&k!=='deck')o.layers.enable(7);}z.meshes.push(o);scene.add(o);
  }
  for(const [c,x,y,q,r] of z.lamps)lampBalls.push({c,p:new T.Vector3(x,y,q),r});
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
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{sw:shared.sw,day:shared.day,high:{value:900}},vertexShader:`attribute vec2 k;uniform float sw[${lamps.length}],high,day;varying float A;void main(){A=sw[int(k.x+.5)];vec4 p=viewMatrix*vec4(position,1.);p.xyz+=normalize(-p.xyz)*k.y*1.6;gl_Position=projectionMatrix*p;gl_PointSize=min(high*k.y*4.6/max(-p.z,.2),700.);A*=mix(.30,.13,day);}`,
   fragmentShader:'varying float A;void main(){float d=length(gl_PointCoord-.5)*2.;float g=max(0.,1.-d);gl_FragColor=vec4(vec3(1.,.74,.42)*g*g*A,1.);}'});
  const o=new T.Points(g,m);o.frustumCulled=false;o.renderOrder=6;scene.add(o);halo=m;ball=o;}
}
let halo,ball;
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
const modal=$('#modal');let view='walk',inner='walk',above=false,zoom=1;
addEventListener('keydown',e=>{if(modal.open)return;if(e.code==='Escape'&&above){select(inner);return;}keys.add(e.code);if(e.code==='KeyE'&&!e.repeat&&!above&&Math.hypot(pos.x-13.5,pos.y-HY)<2.6)swing();if(/Arrow|Space/.test(e.code))e.preventDefault();wake();});
addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>keys.clear());
const coarse=matchMedia('(pointer:coarse)').matches;
let drag=null,aimed=null,measuring=false;const ray=new T.Raycaster(),fingers=new Map();let pinch=null;
const pair=()=>{const [a,b]=[...fingers.values()];return {x:(a.x+b.x)/2/innerWidth,y:(a.y+b.y)/2/innerHeight,span:Math.max(20,Math.hypot(a.x-b.x,a.y-b.y))};};
canvas.addEventListener('touchstart',e=>e.preventDefault(),{passive:false});
canvas.addEventListener('pointerdown',e=>{
 if(e.button!==0)return;
 if(above&&e.pointerType==='touch'){if(fingers.size>1)return;fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(fingers.size===2){canvas.setPointerCapture(e.pointerId);const {x,y,span}=pair();pinch={span,zoom,u:left+x/zoom,v:topOffset+y/zoom};drag=null;return;}}
 if(drag)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,far:0};canvas.setPointerCapture(e.pointerId);});
canvas.addEventListener('pointermove',e=>{
 if(fingers.has(e.pointerId)){fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pinch){const {x,y,span}=pair();zoomAt(pinch.zoom*span/pinch.span,x,y,pinch.u,pinch.v);return;}}
 if(!drag&&e.pointerType==='mouse')canvas.style.cursor=measuring?'crosshair':!above&&target(e.clientX,e.clientY)?'pointer':'';
 if(!drag||drag.id!==e.pointerId)return;const k=(e.pointerType==='touch'?2.6:2)/innerHeight,dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.far+=Math.abs(dx)+Math.abs(dy);drag.x=e.clientX;drag.y=e.clientY;
 if(above){if(drag.far<7)return;azimuth-=dx*4/innerWidth;if(view==='doll')elevation=Math.max(.45,Math.min(1.52,elevation+dy*2/innerHeight));}
 else{yaw+=dx*k;pitch=Math.max(-1.2,Math.min(1.2,pitch-dy*k));}wake();});
function release(e){
 if(fingers.delete(e.pointerId)&&pinch){pinch=null;for(const [id,{x,y}] of fingers)drag={id,x,y,far:99};return;}   // a finger that stays goes on turning and never counts as a tap
 if(drag?.id!==e.pointerId)return;const go=e.type==='pointerup'&&drag.far<7;drag=null;wake();if(go)tap(e.clientX,e.clientY);}
for(const t of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(t,release);
canvas.addEventListener('wheel',e=>{if(!above)return;e.preventDefault();zoomAt(zoom*Math.exp(-e.deltaY*.0015),e.clientX/innerWidth,e.clientY/innerHeight);},{passive:false});
const aimAt=(x,y)=>ray.setFromCamera(new T.Vector2(x/innerWidth*2-1,1-y/innerHeight*2),camera);
function doorAhead(){   // does the ray meet the leaf
 if(Math.hypot(pos.x-13.5,pos.y-HY)>4.5)return false;
 const a=ease(door.open)*SWING,dx=-Math.cos(a),dz=-Math.sin(a),o=ray.ray.origin,r=ray.ray.direction,den=r.x*dz-r.z*dx;if(Math.abs(den)<1e-5)return false;
 const t=((HX-o.x)*dz-(-HY-o.z)*dx)/den,x=o.x+r.x*t,y=o.y+r.y*t,z=o.z+r.z*t,s=(x-HX)*dx+(z+HY)*dz;return t>0&&t<4.5&&s>0&&s<LEAF&&y>0&&y<2.27;
}
const grown=new T.Box3(),spotAt=new T.Vector3();
function lampAhead(){   // the exact lamp first, then with a margin that a finger needs
 const room=here(),way=door.open>.5&&Math.hypot(pos.x-13.5,pos.y-HY)<4;
 for(const pad of [.004,.45,1]){let best=-1,far=13;
  lamps.forEach((l,i)=>{if((l.zone==='D')!==(room==='D')&&!way)return;for(const b of l.boxes){const q=b.distanceToPoint(camera.position);if(q>far)continue;if(ray.ray.intersectBox(grown.copy(b).expandByScalar(pad*(.05+.014*q)),spotAt)){const d=spotAt.distanceTo(camera.position);if(d<far){far=d;best=i;}}}});
  if(best>=0)return {lamp:best,far};}
 return null;
}
function target(x,y){aimAt(x,y);return lampAhead()||(doorAhead()?{door:true}:null);}
function surface(){   // the nearest real surface under the ray
 let hit=null;for(const z of Object.values(zones))if(z.key!=='E')for(const o of z.meshes){if(!o.visible||/_glass$/.test(o.name))continue;const h=ray.intersectObject(o,false).find(h=>!above||h.point.y<CUT||/island/.test(o.name));if(h&&(!hit||h.distance<hit.distance))hit=h;}
 return hit;
}
function swing(){door.goal=door.goal?0:1;notice(door.goal?'Дверь открыта':'Дверь закрыта');wake();}
function use(t){if(!t)return;if(t.door)return swing();const l=lamps[t.lamp];flick([t.lamp],shared.sw.value[t.lamp]<.5);notice(l.name+(shared.sw.value[t.lamp]>.5?' · вкл':' · выкл'));}
function tap(x,y){
 aimAt(x,y);
 if(measuring){const h=surface();if(h)measure(h.point);return;}
 if(above){const r=ray.ray,t=(.4-r.origin.y)/r.direction.y,px=r.origin.x+r.direction.x*t,py=-r.origin.z-r.direction.z*t;if(px>-.4&&px<16.4&&py>-.4&&py<10.4)enter(roomAt(px,py));return;}
 const t=target(x,y);if(t?.lamp>=0){const h=surface();if(h&&h.distance<t.far-.3)return doorAhead()?swing():undefined;}   // something stands in front of the lamp
 use(t);
}
const st=$('#stick'),nub=st.firstElementChild;let sid=null;
function stir(e){const r=st.getBoundingClientRect(),q=r.width/2;let x=(e.clientX-r.left-q)/q,y=(e.clientY-r.top-q)/q;const l=Math.hypot(x,y);if(l>1){x/=l;y/=l;}stick.x=x;stick.y=y;nub.style.transform=`translate(${x*32}px,${y*32}px)`;wake();}
st.addEventListener('pointerdown',e=>{if(sid!==null)return;sid=e.pointerId;st.setPointerCapture(sid);stir(e);});st.addEventListener('pointermove',e=>{if(e.pointerId===sid)stir(e);});
for(const t of ['pointerup','pointercancel'])st.addEventListener(t,e=>{if(e.pointerId!==sid)return;sid=null;stick.x=stick.y=0;nub.style.transform='';});
// ------------------------------------------------------------------ panels
const SVG={cube:'M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5M12 12v10',map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16',ruler:'M2 15L15 2l7 7L9 22zM6 11l3 3m1-7 3 3m1-7 3 3',
 pin:'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4L19 5',
 moon:'M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z',bulb:'M9 17c0-3-4-3-4-8a7 7 0 0 1 14 0c0 5-4 5-4 8H9ZM10 21h4',up:'M5 15l7-7 7 7',x:'M6 6l12 12M6 18 18 6',help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 5 2l-2 2v1m0 3v.1',
 full:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',reset:'M4 4v6h6m-6 0a8 8 0 1 1 2 8',hand:'M8 12V4a2 2 0 0 1 4 0v6-2a2 2 0 0 1 4 0v2a2 2 0 0 1 4 0v6a6 6 0 0 1-6 6h-2c-3 0-4-1-6-4l-3-5q-1-4 3-2l2 3'};
const icon=n=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${SVG[n]}"/></svg>`;
for(const e of document.querySelectorAll('[data-icon]')){e.insertAdjacentHTML('afterbegin',icon(e.dataset.icon));if(e.ariaLabel)e.title=e.ariaLabel;}
const content=$('#content');let timer;
function notice(t){clearTimeout(timer);$('#tip').hidden=false;$('#tip').textContent=t;timer=setTimeout(()=>$('#tip').hidden=true,2200);}
function show(title){keys.clear();$('#title').textContent=title;content.replaceChildren();modal.showModal();}
const row=(name,note,on,go)=>{const b=document.createElement('button'),s=document.createElement('span');b.textContent=name;s.textContent=note;b.append(s);b.classList.toggle('active',on);b.onclick=go;content.append(b);return b;};
$('#close').onclick=()=>modal.close();modal.onclick=e=>{if(e.target===modal)modal.close();};modal.addEventListener('close',()=>wake());
// lamps and time of day
function sync(){const any=shared.sw.value.some(v=>v>.5),b=$('#lights');b.classList.toggle('active',!any);b.ariaLabel=b.title=any?'Выключить весь свет':'Включить весь свет';const t=$('#time');t.innerHTML=icon(dayGoal?'sun':'moon');t.ariaLabel=t.title=dayGoal?'Включить вечер':'Включить день';wake();}
function flick(list,on){for(const i of list){shared.sw.value[i]=on?1:0;const k=share(lamps[i].group);if(k>0&&k<1)singles(lamps[i].group);}sync();}
$('#lights').onclick=()=>{const on=!shared.sw.value.some(v=>v>.5);flick(lamps.map((_,i)=>i),on);notice(on?'Свет включён':'Свет выключен');};
$('#time').onclick=()=>{dayGoal=dayGoal?0:1;sync();notice(dayGoal?'День':'Вечер');};
$('#use').onclick=()=>use(aimed);
// ------------------------------------------------------------------ views
const VIEWS=[['wide','Широкий обзор','Осмотреть зал целиком'],['walk','Прогулка','На уровне глаз'],['doll','Кукольный домик','Вращайте кофейню и выберите место'],['top','Вид сверху','План с мебелью в 3D']];
let azimuth=0,elevation=0,left=0,topOffset=0,shiftY=0,fitW=1,fitH=1;const MAXZOOM=5;
const roomAt=(x,y)=>x>12&&y>6.5?'D':x<4.65&&y>6.15?'A':y>6.7&&x<12?'C':'B';
const place=()=>here()==='B'&&pos.y>5.4&&pos.x>5.6&&pos.x<11.6?'C':here();   // in front of the bar counts as the bar
let dolls=null;
function dollMode(){   // the same surfaces without reflections and open from above
 dolls=[];for(const z of Object.values(zones))for(const o of z.meshes){const m=o.material,d=new T.ShaderMaterial({defines:{...m.defines,DOLL:1},vertexShader:VERTEX,fragmentShader:SURFACE,side:m.side,alphaToCoverage:m.alphaToCoverage,uniforms:m.uniforms});delete d.defines.RELIEF;d.transparent=m.transparent;d.depthWrite=m.depthWrite;dolls.push([o,m,d]);}
 // plain outer walls and their cut tops: the baked room has no outside
 const g=[],W=[[-.26,-.012,-.12,4,0,CUT],[-.26,-.012,4,5.6,2.6,CUT],[-.26,-.012,5.6,10.26,0,CUT],[-.012,16.012,10.012,10.26,0,CUT],[16.012,16.26,-.12,10.26,0,CUT],[12.02,13,6.452,6.55,0,CUT],[14,16.012,6.452,6.55,0,CUT],[13,14,6.452,6.55,2.27,CUT],[11.952,12.05,6.452,10.012,0,CUT],[-.26,16.26,-.12,10.26,-.32,-.03]];
 for(const [a,b,c,d,e,f] of W){const q=new T.BoxGeometry(b-a,f-e,d-c);q.translate((a+b)/2,(e+f)/2,-(c+d)/2);g.push(q);}
 const mat=new T.ShaderMaterial({uniforms:{day:shared.day},vertexShader:'varying vec3 N;void main(){N=normal;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 N;uniform float day;void main(){gl_FragColor=vec4((N.y>.5?vec3(.80,.76,.70):vec3(.60,.565,.52)*(1.-.16*abs(N.x)))*mix(.42,1.,day),1.);}'});
 shell=g.map(q=>{const o=new T.Mesh(q,mat);o.visible=false;scene.add(o);return o;});
}
let shell=[];
function dress(){for(const [o,m,d] of dolls||[])o.material=above?d:m;for(const o of shell)o.visible=above;sky.visible=!above;if(ball)ball.visible=!above;}
function fit(){   // reserve the real area of the bars, as in the apartment tour
 const h=innerHeight,w=innerWidth,c=$('#zoomPanel').getBoundingClientRect(),side=c.height>c.width,top=$('header').getBoundingClientRect().bottom+12,bar=$('nav').getBoundingClientRect().top,below=h-(side||!c.height?bar:c.top)+12;
 fitH=Math.max(.3,1-(top+below)/h);fitW=side?Math.max(.4,1-2*(w-c.left+10)/w):.9;shiftY=(below-top)/(2*h);
}
const mid=new T.Vector3(8,1.2,-5.07),corner=new T.Vector3();
function over(){
 camera.rotation.set(-elevation,azimuth,0,'YXZ');const back=camera.quaternion.clone().invert(),k=Math.tan(camera.fov*Math.PI/360);let far=0;
 for(const x of [-.26,16.26])for(const z of [-10.26,.12])for(const y of [-.3,CUT]){corner.set(x,y,z).sub(mid).applyQuaternion(back);far=Math.max(far,corner.z+Math.max(Math.abs(corner.x)/(fitW*camera.aspect),Math.abs(corner.y)/fitH)/k);}
 camera.position.set(0,0,far).applyQuaternion(camera.quaternion).add(mid);camera.updateMatrixWorld();
}
function select(id){
 if(measuring)$('#ruler').click();view=id;above=id==='doll'||id==='top';if(!above)inner=id;
 azimuth=id==='top'?(innerWidth<innerHeight?Math.PI/2:0):innerWidth>innerHeight?.36:1.25;elevation=id==='top'?Math.PI/2:.98;zoom=1;left=topOffset=0;drag=pinch=null;fingers.clear();
 if(above&&!dolls)dollMode();back=above?paper(0x92816f):DARK;renderer.setClearColor(back,1);dress();
 $('#views').classList.toggle('active',above);document.body.classList.toggle('overview',above);$('#room').textContent=above?'Места':ROOMS[place()][0];$('#use').hidden=true;modal.close();ratio=1;zoomAt(1);
}
$('#views').onclick=()=>{if(!dolls)setTimeout(()=>{if(dolls)return;dollMode();for(const [o,,d] of dolls)o.material=d;renderer.compileAsync?.(scene,camera);for(const [o,m] of dolls)o.material=m;},60);   // ready by the time a view is chosen
 show('Вид кофейни');for(const [id,name,note] of VIEWS)row(name,note,id===view,()=>select(id)).classList.add('view-option');};
function zoomAt(v,x=.5,y=.5,u=left+x/zoom,w=topOffset+y/zoom){
 zoom=Math.max(1,Math.min(MAXZOOM,v));left=Math.max(0,Math.min(1-1/zoom,u-x/zoom));topOffset=Math.max(0,Math.min(1-1/zoom,w-y/zoom));
 $('#zoomReset').textContent=Number(zoom.toFixed(1)).toLocaleString('ru')+'×';$('#zoomOut').disabled=zoom<=1;$('#zoomIn').disabled=zoom>=MAXZOOM;resize();
}
$('#zoomIn').onclick=()=>zoomAt(zoom*1.35);$('#zoomOut').onclick=()=>zoomAt(zoom/1.35);$('#zoomReset').onclick=()=>zoomAt(1);
function enter(k){if(above)select(inner);if(measuring)clearMeasure();put(...ROOMS[k].slice(2));modal.close();}
$('#rooms').onclick=()=>{show('Перейти');for(const [k,r] of Object.entries(ROOMS))row(r[0],r[1]+' м²',!above&&k===place(),()=>enter(k));};
$('#plan').onclick=()=>{
 show('План кофейни');const c=document.createElement('canvas'),S=70;c.width=17*S;c.height=11.2*S;const g=c.getContext('2d'),X=x=>(x+.5)*S,Y=y=>(10.6-y)*S,box=(a,b,d,e,f)=>{g.fillStyle=f;g.fillRect(X(a),Y(e),(b-a)*S,(e-d)*S);};
 const now=above?'':place(),tone=k=>k===now?'#ebceaf':'#ede6da';box(0,16,0,10,tone('B'));box(0,4.6,6.2,10,tone('A'));box(4.6,12,6.7,10,tone('C'));box(12,16,6.5,10,tone('D'));
 for(const [a,b,d,e] of BLOCK.slice(0,4).concat(BLOCK.slice(7)))box(Math.max(0,a),Math.min(16,b),d,Math.min(10,e),'#cfc2b1');g.fillStyle='#cfc2b1';for(const [x,y,r] of ROUND){g.beginPath();g.arc(X(x),Y(y),r*S,0,7);g.fill();}
 for(const [a,b,d,e] of [[-.25,0,-.1,4],[-.25,0,5.6,10.25],[-.25,16.25,10,10.25],[16,16.25,-.1,10.25],[11.94,13,6.44,6.57],[14,16,6.44,6.57],[11.94,12.07,6.44,10]])box(a,b,d,e,'#504339');box(0,16,-.1,.02,'#8fb0bd');box(-.2,-.08,4,5.6,'#8fb0bd');
 g.fillStyle='#504339';g.textAlign='center';g.font='bold 46px Arial';for(const [t,x,y] of [['Лаунж',2.75,8.05],['Зал',11.2,3.95],['Бар',8.1,8.45],['Туалет',14,7.6]])g.fillText(t,X(x),Y(y));
 if(!above){g.save();g.translate(X(pos.x),Y(pos.y));g.rotate(yaw);g.beginPath();g.moveTo(0,-34);g.lineTo(19,20);g.lineTo(0,12);g.lineTo(-19,20);g.closePath();g.fillStyle='#a6491b';g.strokeStyle='#fff';g.lineWidth=6;g.stroke();g.fill();g.restore();}
 c.onclick=e=>{const r=c.getBoundingClientRect(),k=Math.min(r.width/c.width,r.height/c.height),x=((e.clientX-r.left-r.width/2)/k+c.width/2)/S-.5,y=10.6-((e.clientY-r.top-r.height/2)/k+c.height/2)/S;if(x>0&&x<16&&y>0&&y<10)enter(roomAt(x,y));};
 content.append(c);content.insertAdjacentHTML('beforeend','<p>Нажмите на место для перехода.</p>');
};
$('#help').onclick=()=>{show('Как осмотреть кофейню');content.innerHTML='<p><b>На компьютере.</b> Ходьба: WASD или стрелки. Зажмите левую кнопку мыши и потяните, чтобы осмотреться.</p><p><b>На телефоне.</b> Левый круг управляет шагом. Свайп вправо поворачивает взгляд вправо, вверх поднимает его.</p><p>Нажмите на любую лампу, чтобы включить или выключить именно её. Солнце меняет время суток, лампочка наверху гасит и зажигает весь свет. Дверь в туалет открывается нажатием на неё или клавишей E.</p><p>В меню «Вид» есть широкий обзор, прогулка, кукольный домик и вид сверху. Макет вращается одним пальцем, двумя пальцами или колёсиком меняется масштаб. Нажмите на место в макете, чтобы войти.</p><p>Для замера выберите две точки на поверхностях.</p><p>Кофейня «Олива» придумана для демонстрации. <a href="NOTICE.txt" target="_blank" rel="noopener">Авторы моделей и лицензии</a></p>';};
// ------------------------------------------------------------------ ruler
const marks=new T.Group();marks.renderOrder=9;scene.add(marks);let first=null;
function clearMeasure(){first=null;for(const o of marks.children){o.geometry.dispose();o.material.dispose();}marks.clear();$('#length').textContent='Укажите первую точку';wake();}
function measure(p){
 if(!first)clearMeasure();const far=above?.06:.004+.006*p.distanceTo(camera.position),dot=new T.Mesh(new T.SphereGeometry(far,16,12),new T.MeshBasicMaterial({color:new T.Color().setHex(0xf8be68,T.LinearSRGBColorSpace),depthTest:false,transparent:true}));dot.position.copy(p);dot.renderOrder=9;marks.add(dot);
 if(!first){first=p.clone();$('#length').textContent='Укажите вторую точку';}
 else{const l=new T.Line(new T.BufferGeometry().setFromPoints([first,p]),new T.LineBasicMaterial({color:0xffffff,depthTest:false,transparent:true}));l.renderOrder=8;l.frustumCulled=false;marks.add(l);$('#length').textContent='≈ '+first.distanceTo(p).toFixed(2).replace('.',',')+' м';first=null;}
 wake();
}
$('#ruler').onclick=()=>{measuring=!measuring;clearMeasure();$('#measurement').hidden=!measuring;$('#ruler').classList.toggle('active',measuring);document.body.classList.toggle('measuring',measuring);$('#tip').hidden=true;canvas.style.cursor=measuring?'crosshair':'';};
$('#clear').onclick=clearMeasure;
$('#expand').hidden=!document.fullscreenEnabled;$('#expand').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.();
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
 if(still){const a=still*.754877,b=still*.56984;lens(w,h,a%1-.5,b%1-.5);shared.spin.value=(still*.618034)%1;}else shared.spin.value=0;
 if(seesFloor()&&!above)mirror();
 renderer.render(scene,camera);if(still)lens(w,h,0,0);
 renderer.copyFramebufferToTexture(snap);renderer.autoClear=false;let pic=snap;
 if(rest){PASS.add.uniforms.t.value=snap;PASS.add.uniforms.k.value=1/(still+1);draw(PASS.add,sumA);pic=sumA.texture;still++;}
 PASS.bright.uniforms.t.value=pic;PASS.bright.uniforms.d.value.set(2/w,2/h);draw(PASS.bright,g1);blur(g1,g2,4/w,4/h);PASS.bright.uniforms.t.value=g1.texture;PASS.bright.uniforms.d.value.set(8/w,8/h);
 PASS.blur.uniforms.t.value=g1.texture;PASS.blur.uniforms.d.value.set(6/w,6/h);draw(PASS.blur,g3);blur(g3,g4,16/w,16/h);blur(g3,g4,32/w,32/h);
 PASS.out.uniforms.whole.value=rest?1:0;PASS.out.uniforms.t.value=pic;draw(PASS.out,null);renderer.autoClear=true;
}
function lens(w,h,x,y){if(above)camera.setViewOffset(w,h,left*w+x/zoom,(topOffset+shiftY)*h+y/zoom,w/zoom,h/zoom);else if(x||y)camera.setViewOffset(w,h,x,y,w,h);else camera.clearViewOffset();}
function resize(){const w=innerWidth,h=innerHeight,top=Math.min(devicePixelRatio,small?1.75:2);still=0;renderer.setPixelRatio(top*ratio);renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=above?24:(w<h?72:58)+(view==='wide'?11:0);camera.near=above?.5:.04;camera.far=above?200:80;if(above)fit();lens(w,h,0,0);camera.updateProjectionMatrix();if(halo)halo.uniforms.high.value=h*top*ratio;wake();}
addEventListener('resize',resize);
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();});canvas.addEventListener('webglcontextrestored',()=>location.reload());
function frame(t){
 requestAnimationFrame(frame);const raw=t-last,dt=Math.min(.05,raw/1000);last=t;
 let fx=stick.x,fy=-stick.y,turn=0;const k=(...c)=>c.some(q=>keys.has(q));
 if(k('KeyW','ArrowUp'))fy+=1;if(k('KeyS','ArrowDown'))fy-=1;if(k('KeyD'))fx+=1;if(k('KeyA'))fx-=1;if(k('ArrowLeft'))turn-=1;if(k('ArrowRight'))turn+=1;
 const l=Math.hypot(fx,fy),go=!above&&!modal.open&&(l>.05||turn);
 if(go){if(l>1){fx/=l;fy/=l;}const v=(k('ShiftLeft','ShiftRight')?2.6:1.45)*dt,s=Math.sin(yaw),c=Math.cos(yaw);pos.x+=(s*fy+c*fx)*v;pos.y+=(c*fy-s*fx)*v;yaw+=turn*1.7*dt;solve();awake=true;}
 const active=go||!!drag||!!pinch;if(active)moving=t;
 if(shared.day.value!==dayGoal){const d=dayGoal-shared.day.value;shared.day.value=Math.abs(d)<.02?dayGoal:shared.day.value+Math.sign(d)*Math.min(Math.abs(d),dt*1.3);awake=true;}
 if(door.open!==door.goal){const s=Math.sign(door.goal-door.open);door.open=Math.max(0,Math.min(1,door.open+s*dt/1.1));if(Math.abs(door.goal-door.open)<1e-4)door.open=door.goal;solve();awake=true;}
 if(!awake)return;
 const a=(1-ease(door.open))*SWING;shared.door.value.set(Math.sin(a),Math.cos(a));if(!above&&$('#room').textContent!==ROOMS[place()][0])$('#room').textContent=ROOMS[place()][0];
 // a weak graphics card gets a coarser picture while moving, the sharp one comes back at rest
 if(active&&raw<200){raw>25?slow++:raw<19&&fast++;if(slow>14&&ratio>.55){ratio*=.82;slow=fast=0;resize();}else if(slow+fast>90)slow=fast=0;}
 awake=false;
 if(above)over();else{camera.position.set(pos.x,view==='wide'?1.36:1.52,-pos.y);camera.rotation.set(pitch,-yaw,0,'YXZ');camera.updateMatrixWorld();}
 if(coarse){aimed=above||measuring?null:target(innerWidth/2,innerHeight/2);$('#use').hidden=!aimed;}
 const inside=!above&&pos.y>6.5&&pos.x>12.06,ajar=door.open>0||door.goal>0;sealed=inside&&!ajar;const near=above||inside||ajar&&pos.x>9.5&&pos.y<6.5;for(const o of zones.D.meshes)o.visible=near;for(const k of 'ABC')for(const o of zones[k].meshes)o.visible=!inside||k==='B'&&(ajar||FRAME.has(o.name));
 const turning=shared.day.value!==dayGoal||door.open!==door.goal,busy=lights(dt,!turning&&t-moving>120);if(busy||active||turning)awake=true;
 if(ratio<1&&!active&&t-moving>350&&!sharp){const q=ratio;ratio=1;resize();ratio=q;sharp=true;}
 if(sharp&&active){sharp=false;resize();}
 const rest=!busy&&!active&&!turning&&t-moving>400;paint(rest);
 if(!rest||still<STILL)awake=true;
 else if(!above&&!navigator.connection?.saveData)for(const g of OWN[here()])singles(g);   // the lamps within reach, fetched ahead at rest
}
let sharp=false;
(async()=>{
 const view=await load(p=>{$('#prog').value=p*.9;});build(view);$('#stage').textContent='Включаю свет…';put(...ROOMS.A.slice(2));resize();sync();
 for(const z of Object.values(zones))while(!relight(z))await Promise.all(z.layers.map(l=>l.job).filter(Boolean));
 lights(0,false);for(const z of Object.values(zones))if(z.key!=='E')reflect(z);shared.shine.value=1;   // exposure first: lamps in the reflections depend on it
 $('#prog').value=1;await renderer.compileAsync?.(scene,camera);requestAnimationFrame(t=>{last=t;frame(t);$('#boot').hidden=true;window.__ready=true;for(const k of 'DE')zones[k].layers.forEach(open);});
})().catch(e=>{$('#stage').textContent='Тур не загрузился. '+e.message;console.error(e);});
// used by source/shot.cjs
window.__shot=async(x,y,a,b,day,sw,ajar=0)=>{door.open=door.goal=ajar;shared.day.value=dayGoal=day;lamps.forEach((l,i)=>shared.sw.value[i]=sw[l.group-1]);sync();put(x,y,a,b);level=0;moving=0;for(let i=0;i<90;i++){awake=true;await new Promise(r=>requestAnimationFrame(r));if(i>12&&Object.values(zones).every(z=>z.drawn&&!z.debt&&!z.waiting&&(z.key==='E'||z.probe===stamp())))break;}still=0;for(let i=0;i<60&&still<STILL;i++){awake=true;await new Promise(r=>requestAnimationFrame(r));}};
window.__info=()=>({fov:camera.fov,...renderer.info.render,means:Object.values(zones).map(z=>+z.mean.toFixed(3)),level:+level.toFixed(2),ratio});
// used by source/check.cjs
window.__pos=()=>[pos.x,pos.y];window.__look=()=>[yaw,pitch];window.__door=()=>door.open;window.__view=(a,b)=>{yaw=a;pitch=b;wake();};window.__lit=c=>shared.sw.value[c];
window.__lamps=()=>lamps.map(l=>[l.name,l.group,l.zone]);window.__idle=()=>!mixing&&still>=STILL&&!awake;
window.__put=put;window.__far=i=>lamps[i].boxes[0].distanceToPoint(camera.position);window.__probe=(x,y)=>{aimAt(x,y);return surface()?.distance;};window.__flick=flick;window.__loaded=()=>Object.keys(asked);window.__orbit=()=>[azimuth,elevation,zoom];window.__spin=a=>{azimuth+=a;wake();};window.__tapped=(x,y)=>{const t=target(x,y);if(!(t?.lamp>=0))return -1;const h=surface();return h&&h.distance<t.far-.3?-2:t.lamp;};
window.__screen=(x,y,h=.4)=>{const v=new T.Vector3(x,h,-y).project(camera);return [(v.x+1)/2*innerWidth,(1-v.y)/2*innerHeight];};window.__doorxy=()=>{const a=ease(door.open)*SWING;return __screen(HX-Math.cos(a)*.5,HY+Math.sin(a)*.5,1.2);};
window.__lampxy=i=>{const v=lamps[i].boxes[0].getCenter(new T.Vector3()).project(camera);return v.z<1&&Math.abs(v.x)<.95&&Math.abs(v.y)<.9?[(v.x+1)/2*innerWidth,(1-v.y)/2*innerHeight]:null;};
window.__walk=(a,s,n)=>{for(let i=0;i<n;i++){pos.x+=Math.sin(a)*s;pos.y+=Math.cos(a)*s;solve();}};
window.__free=()=>BLOCK.every(([a,b,c,d])=>!(pos.x>a+.02&&pos.x<b-.02&&pos.y>c+.02&&pos.y<d-.02))&&ROUND.every(([x,y,r])=>Math.hypot(pos.x-x,pos.y-y)>r*.6);
