// Cafe with two floors. Every line of lamps, the sky and the sun are baked once as separate light layers (Blender Cycles).
// The page keeps one sum per zone and only adds or removes the layer that changed,
// so a frame costs one light lookup and one reflection.
import * as T from 'three';
const V='7',$=s=>document.querySelector(s),canvas=$('#scene'),small=matchMedia('(pointer:coarse)').matches||innerWidth<760,CUBE=small?128:512;
const UP=2.64,EYE=1.56;   // height of the upper floor, height of the eyes
// where a person appears: x, y, direction from north clockwise, tilt, floor
const ROOMS={A:['Зал',-.45,-1.0,-2.08,-.05,0],B:['За стойкой',-3.45,-5.15,-.18,-.06,0],C:['Второй этаж',-1.2,-4.05,-.98,-.07,1],D:['Туалет',-3.72,-.95,-1.05,-.12,0]};
const OWN={A:[1,3,5],B:[3,4,5],C:[2,6,7,8],D:[9]};   // lines of lamps that hang in each room
const MAP={x:-5,y:-6,s:.025,w:228,h:272},STAIR={x0:-3.62,x1:-.5,y0:-.40,y1:.54,foot:-.62,top:-3.55};
// The probes see only the shell: a chair seen from the probe would land in a wrong place. The floor and the mirrors have their own.
const SHELL=/^(floor|wall|concrete|ply|slate|tile|mint|duct|led|leaf.|mural|menu.|black|graphite|wcfloor|wcwall)$/;
const TINY=/^(crumb|choco|ground|cork|stone|herb|stem|can_.*|label_wine|cup|tag|pack_.|jar.|helix|towel|glass|bulb|pane|tileg?rout)$/;   // small things that nobody misses in the floor
const v3=(x,y,z)=>new T.Vector3(x,y,z),LOW=[v3(-4.89,0,-.59),v3(.45,2.62,5.8)],HIGH=[v3(-4.89,UP,-.59),v3(.45,5.15,5.8)],BOX={A:LOW,B:LOW,C:HIGH,D:[v3(-4.89,0,-.49),v3(-3.34,2.48,1.34)]};
const EYES={A:v3(-1.25,1.5,2.4),B:v3(-3.4,1.7,3.4),C:v3(-2.2,4.15,3.9),D:v3(-4.0,1.55,.6)};
// flat mirrors: plane x, the side it looks to, extent
const GLASSES={round:{x:-4.862,s:1,box:new T.Box3(v3(-4.9,3.66,1.6),v3(-4.8,4.66,4.8))},wc:{x:-4.88,s:1,box:new T.Box3(v3(-4.9,1.2,.45),v3(-4.85,2.29,1.34))},pane:{x:.50,s:-1,box:new T.Box3(v3(.4,0,-.39),v3(.54,4.75,5.67))}};
// washroom door: hinge, opening angle, length of the leaf; exported open
const HX=-3.345,HY=-.665,SWING=85*Math.PI/180,LEAF=.66,door={open:0,goal:0},ease=x=>x*x*(3-2*x);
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
const VERTEX=`attribute vec2 chart;varying vec3 P,N;varying vec2 U,L;uniform vec2 tile,door;uniform vec3 ms,mo;
 #ifdef CIRCUIT
  attribute float lamp;uniform float sw[LAMPS];uniform vec3 lt[LAMPS];varying vec3 on;
 #endif
 void main(){P=position;N=normal;
  #ifdef CIRCUIT
   on=sw[int(lamp+.5)]*lt[int(lamp+.5)];
  #endif
  #ifdef DOOR
   {vec2 h=vec2(${HX},${-HY}),q=P.xz-h;P.xz=h+vec2(door.y*q.x+door.x*q.y,door.y*q.y-door.x*q.x);q=N.xz;N.xz=vec2(door.y*q.x+door.x*q.y,door.y*q.y-door.x*q.x);}
  #endif
  U=uv*tile;L=chart;gl_Position=projectionMatrix*viewMatrix*vec4(P*ms+mo,1.);}`;
const SURFACE=`varying vec3 P,N;varying vec2 U,L;
 uniform sampler2D map,lm,bump,glide,silver;uniform samplerCube env;uniform vec3 tint,lo,hi,eye,ms,mo;uniform vec4 finish;uniform vec2 screen,gk,part;uniform vec3 wb;uniform float film,shine,exposure,amb,fill,relief,spin,cutY,dollEx,day,plane,flat_;
 #ifdef CIRCUIT
  varying vec3 on;
 #endif
 ${FILM}
 float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
 vec3 mirrored(vec2 q){return texture2D(silver,min(q*part,part-vec2(.0005))).rgb;}   // the reflection fills only a part of its sheet while walking
 void main(){
  #ifdef DOLL
   if(P.y>cutY||P.x>.56)discard;
   float ex=dollEx;
  #else
   float ex=exposure;
  #endif
  float alpha=1.;vec3 a=tint;float rough=finish.x;
  #ifdef MAPPED
   vec4 t=texture2D(map,U);a*=t.rgb;
   #ifdef DECAL
    alpha=t.a;if(alpha<.01)discard;
   #endif
  #endif
  vec3 E=max(texture2D(lm,L).rgb,0.),n0=normalize(N)*(gl_FrontFacing?1.:-1.),n=n0,cam=cameraPosition*ms+mo,v=normalize(cam-P);
  #ifdef RELIEF
  {vec3 m=texture2D(bump,U).xyz;rough=mix(rough,m.z,.5);m.xy=m.xy*2.-1.;
   vec3 px=dFdx(P),py=dFdy(P);vec2 ux=dFdx(U),uy=dFdy(U);vec3 a1=cross(py,n0),a2=cross(n0,px),tx=a1*ux.x+a2*uy.x,ty=a1*ux.y+a2*uy.y;
   float k=inversesqrt(max(max(dot(tx,tx),dot(ty,ty)),1e-20));n=normalize(n0+(tx*m.x+ty*m.y)*k*relief*sign(dot(cross(px,py),n0)));
   // slopes that face the brighter side of the room catch more light
   if(shine>0.){float e0=lum(textureLod(env,n0,6.).rgb),e1=lum(textureLod(env,n,6.).rgb);E*=clamp((e1+.15*amb)/(e0+.15*amb),.55,1.6);E*=clamp(1.+.55*(dot(n,v)-dot(n0,v)),.6,1.35);}
  }
  #endif
  float nv=clamp(dot(n,v),0.,1.),f=1.-nv,g=lum(E);
  E+=fill*vec3(1.,.98,.95);
  vec3 c=a*E*(1.-finish.y);
  #ifdef SHEEN
   c*=1.-.38*finish.z*nv;c+=finish.z*(a*1.25+.012)*E*pow(f,2.4)*1.1;
  #endif
  #if defined(DOLL)||defined(MATTE)
   #ifdef GLASS
    c=vec3(0.);
   #else
    c+=a*E*finish.y*.8;
   #endif
  #else
  if(shine>0.){
   vec3 s;
   {
    vec3 r=reflect(-v,n),q=(mix(lo,hi,step(0.,r))-P)/(r+vec3(1e-5)*(step(0.,r)*2.-1.));
    q=P+r*max(0.,min(q.x,min(q.y,q.z)))-eye;
    vec3 dx=dFdx(r),dy=dFdy(r);float wide=.5*log2(max(dot(dx,dx),dot(dy,dy))*float(${CUBE*CUBE/4})+1e-6);
    s=textureLod(env,q,max(rough*(${Math.log2(CUBE)+4}.-4.8*rough),wide)).rgb;
   }
   vec3 F=mix(vec3(finish.w),a,finish.y);float f5=f*f*f*f*f;F+=(max(vec3(1.-rough),F)-F)*f5;
   vec2 q0=gl_FragCoord.xy/screen;
   #ifdef FLOOR
    float own=film<.5&&abs(P.y-plane)<.12?gk.x:0.;
    if(own>0.){
     vec2 q=q0+(n-n0).xz*vec2(.035,.05);float r1=6.283*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+spin),lod=1.+rough*2.6;vec2 d=vec2(cos(r1),sin(r1)*2.2)*(.0008+.010*rough);
     s=mix(s,.2*(textureLod(glide,q,lod).rgb+textureLod(glide,q+d,lod).rgb+textureLod(glide,q-d,lod).rgb+textureLod(glide,q+vec2(-d.y*.45,d.x*2.2)*1.7,lod).rgb+textureLod(glide,q-vec2(-d.y*.45,d.x*2.2)*1.7,lod).rgb),own);
    }
    c+=s*F*mix(.6,1.15,own);
   #elif defined(LOOKING)
    if(film<.5&&flat_>.5&&abs(n0.x)>.9)s=mirrored(q0);
    c=s*a*.94;
   #elif defined(GLASS)
    #ifdef PANE
     if(film<.5)s=flat_>.5?mirrored(q0):vec3(0.);
     {float m=max(s.r,max(s.g,s.b))*ex;c=s*(F+.012)*mix(mix(.10,.55,smoothstep(1.,3.,m)),.12,day);}   // at night only the lamps stay clear in the panes, the room itself is a faint shadow over the street
    #else
     c=s*(F+.01)*.34;
    #endif
    #ifdef CIRCUIT
     c+=on*(.05+1.3*f*f)/ex;
    #endif
   #else
    c+=s*F*mix(clamp(.08+1.9*g/amb,0.,1.),1.,finish.y*.55);
   #endif
  }else{
   #ifdef GLASS
    c=vec3(0.);
   #else
    c+=a*E*finish.y*.8;
   #endif
  }
  #endif
  #if defined(CIRCUIT)&&!defined(GLASS)
   c+=on*5.4/ex;
  #endif
  if(film>1.5){float m=max(c.r,max(c.g,c.b)),top=film>3.5?1.8/exposure:film>2.5?3.2/exposure:60.;gl_FragColor=vec4(max(c,0.)*min(1.,top/max(m,1e-6)),alpha);return;}   // flat mirrors: a lamp brighter than white would leave stairs on its edge
  vec3 tone=wb*mix(vec3(1.05,1.,.87),vec3(1.),day);   // evening: lamp light is a little warm
  #ifdef GLASS
   gl_FragColor=vec4(max(agx(c*ex*tone)-agx(vec3(0.)),0.),1.);
  #else
   gl_FragColor=vec4(grain(agx(c*ex*tone)),alpha);
  #endif
 }`;

const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.outputColorSpace=T.LinearSRGBColorSpace;renderer.autoClear=true;renderer.setClearColor(0x1d1f1f,1);
const paper=hex=>new T.Color().setHex(hex,T.LinearSRGBColorSpace),DARK=paper(0x070808);let back=DARK;
const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.04,80);scene.matrixWorldAutoUpdate=true;
const WB={A:v3(.96,1.01,1.12),C:v3(.95,1.01,1.13),D:v3(1.03,1.015,.95)};   // what the owner's camera calls white
const shared={soft:{value:1},film:{value:0},shine:{value:0},exposure:{value:1},ms:{value:v3(1,1,1)},mo:{value:v3(0,0,0)},spin:{value:0},door:{value:new T.Vector2(1,0)},screen:{value:new T.Vector2(1,1)},glide:{value:null},gk:{value:new T.Vector2(1,0)},plane:{value:0},cutY:{value:9},sw:{value:[]},lt:{value:[]},day:{value:1}};
const none=new T.WebGLCubeRenderTarget(1,{type:T.HalfFloatType}).texture,probeCam=new T.CubeCamera(.05,60,new T.WebGLCubeRenderTarget(1));for(const c of probeCam.children)c.layers.set(5);
const zones={};let lamps=[],cfg,maps={},walk;

// Files come six at a time, the big ones first. A broken or frozen download goes on from the byte where it stopped.
const nap=ms=>new Promise(r=>setTimeout(r,ms)),queue=[];let running=0,heard=performance.now(),came=0,weigh=()=>{};
const turn=()=>{while(running<6&&queue.length){running++;queue.shift()();}};
async function file(f){
 if(small&&/^(light|lamps)-/.test(f))f=f.replace('.bin','-s.bin');   // a phone keeps these pictures in half size
 await new Promise(go=>{queue.push(go);turn();});
 try{
  let parts=[],have=0,fails=0;
  for(;;){
   const stop=new AbortController();let last=performance.now();const watch=setInterval(()=>{const t=performance.now();if(t-last>45e3||t-last>15e3&&t-heard>10e3)stop.abort();},2000);
   try{
    const r=await fetch('data/'+f+'?v='+V,{signal:stop.signal,...(have?{headers:{Range:'bytes='+have+'-'}}:{})});
    if(!r.ok)throw Object.assign(Error('Не загрузился файл кофейни: '+f),{gone:r.status===404});
    if(have&&r.status!==206){came-=have;have=0;parts=[];}
    const type=r.headers.get('content-type')||'';
    if(r.body?.getReader)for(const it=r.body.getReader();;){const {done,value}=await it.read();if(done)break;parts.push(value);have+=value.length;came+=value.length;last=heard=performance.now();fails=0;weigh();}
    else{const b=await r.blob();parts.push(b);have+=b.size;came+=b.size;heard=performance.now();weigh();}
    return new Blob(parts,{type});
   }catch(e){if(/json$/.test(f)){came-=have;have=0;parts=[];}if(e.gone&&fails>1||++fails>8)throw e;weigh(true);await nap(Math.min(8e3,500*2**fails));}
   finally{clearInterval(watch);}
  }
 }finally{running--;turn();}
}
function geometry(raw){
 const n=new DataView(raw).getUint32(0,true),head=JSON.parse(new TextDecoder().decode(new Uint8Array(raw,4,n)));
 const parts=head.parts.map(h=>{
  let o=4+n+h.at;const c=h.vertices,b=new Uint8Array(raw);   // planes of bytes, differences from the vertex before (source/squeeze.py)
  const two=(A,k)=>{for(let j=0;j<k;j++){let s=0;for(let i=0;i<c;i++){s+=b[o+i]|b[o+c+i]<<8;A[i*k+j]=s;}o+=2*c;}return A;},one=(A,k)=>{for(let j=0;j<k;j++){let s=0;for(let i=0;i<c;i++){s+=b[o+i];A[i*k+j]=s;}o+=c;}return A;};
  const p=two(new Uint16Array(c*4),4),q=one(new Int8Array(c*4),4),u=two(new Int16Array(c*2),2),l=two(new Uint16Array(c*2),2),m=h.count,ix=new (h.wide?Uint32Array:Uint16Array)(m);
  for(let i=0,top=0;i<m;i++){const v=top-(b[o+i]|b[o+m+i]<<8|b[o+2*m+i]<<16);ix[i]=v;if(v>=top)top=v+1;}
  const pos=new Float32Array(c*3),uv=new Float32Array(c*2);
  for(let i=0;i<c;i++){for(let j=0;j<3;j++)pos[i*3+j]=h.lo[j]+p[i*4+j]/65535*h.span[j];uv[i*2]=u[i*2]/32767*h.uv;uv[i*2+1]=u[i*2+1]/32767*h.uv;}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(q,4,true));g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setAttribute('chart',new T.BufferAttribute(l,2,true));if(h.circuit>=0)g.setAttribute('lamp',new T.BufferAttribute(Float32Array.from({length:c},(_,i)=>p[i*4+3]),1));
  g.setIndex(new T.BufferAttribute(ix,1));return {...h,g};
 });
 return {parts,lamps:head.lamps};
}
async function load(step){
 [cfg,lamps]=await Promise.all(['scene.json','lamps.json'].map(f=>file(f).then(async r=>JSON.parse(await r.text()))));shared.sw.value=lamps.map(()=>1);shared.lt.value=lamps.map(l=>new T.Color('#'+l.tint));walk=new Int8Array(await file('walk.bin').then(r=>r.arrayBuffer()));for(const l of lamps)l.boxes=l.boxes.map(b=>new T.Box3(new T.Vector3(...b.slice(0,3)),new T.Vector3(...b.slice(3))));
 const loader=new T.TextureLoader(),colours=new Set(Object.values(cfg.finishes).map(f=>f[1]).filter(Boolean)),names=[...colours,...Object.keys(cfg.relief).map(k=>k+'_n')];
 const B=cfg.bytes,list=['street.webp','dusk.webp',...names.map(n=>'tex/'+n+'.webp'),...cfg.zones.split('').flatMap(k=>['mesh-'+k+'.bin','light-'+k+(small?'-s':'')+'.bin'])],total=list.reduce((a,f)=>a+(B[f]||0),0);came=0;
 weigh=again=>step(Math.min(1,came/total),came,total,again);weigh();
 const picture=async f=>{const b=await file(f),u=URL.createObjectURL(b);try{return await loader.loadAsync(u);}finally{URL.revokeObjectURL(u);}};
 const view=Promise.all(['street','dusk'].map(n=>picture(n+'.webp').then(t=>{t.generateMipmaps=false;t.minFilter=T.LinearFilter;return t;})));
 await Promise.all([...names.map(async n=>{const t=maps[n]=await picture('tex/'+n+'.webp');t.wrapS=t.wrapT=cfg.decal.includes(n)?T.ClampToEdgeWrapping:T.RepeatWrapping;t.anisotropy=8;t.colorSpace=colours.has(n)?T.SRGBColorSpace:T.NoColorSpace;if(n==='palette'){t.generateMipmaps=false;t.magFilter=t.minFilter=T.NearestFilter;}}),
  ...cfg.zones.split('').map(async k=>{
   const [mesh,light]=await Promise.all([file('mesh-'+k+'.bin').then(r=>new Response(r.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()),file('light-'+k+'.bin').then(r=>r.arrayBuffer())]);
   const n=new DataView(light).getUint32(0,true),head=JSON.parse(new TextDecoder().decode(new Uint8Array(light,4,n)));
   zones[k]={key:k,...geometry(mesh),single:{},layers:Object.entries(head).map(([id,h])=>({id,...h,door:k==='D'||k==='E',now:new T.Vector3(),blob:new Blob([new Uint8Array(light,4+n+h.at,h.size)],{type:'image/webp'})}))};
  })]);
 return view;
}
// ------------------------------------------------------------------ light sums
const sum=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({depthTest:false,depthWrite:false,transparent:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendEquation:T.AddEquation,
 uniforms:{w:{value:new T.Vector3()},t:{value:null}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'varying vec2 u;uniform vec3 w;uniform sampler2D t;void main(){vec3 c=texture2D(t,u).rgb;float g=dot(c,vec3(.299,.587,.114));c=max(g+(c-g)/3.,0.);gl_FragColor=vec4(c*c*c*w,0.);}'}));
sum.frustumCulled=false;const flat=new T.Scene();flat.add(sum);const ortho=new T.OrthographicCamera(-1,1,1,-1,0,1);
const open=l=>l.job??=createImageBitmap(l.blob,{imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none',...(small?{resizeWidth:/^s/.test(l.id)?1024:512,resizeHeight:/^s/.test(l.id)?1024:512,resizeQuality:'medium'}:{})}).then(b=>{const t=new T.Texture(b);t.flipY=false;t.generateMipmaps=false;t.minFilter=T.LinearFilter;t.needsUpdate=true;l.t=t;});
const KEY={A:9.6,B:9.6,C:13.4,D:18.5};   // how bright each zone reads, set by the owner's renders
const goal=new T.Vector3();
const share=g=>{let n=0,k=0;lamps.forEach((l,i)=>{if(l.group===g){n++;k+=shared.sw.value[i];}});return k/n;};
// A line that is all on is one layer. As soon as single lamps differ, the layer of every burning lamp is added up instead;
// lamps too far away for a layer of their own count as a share of the whole line.
const split=(z,g)=>{const k=share(g);return z.single[g]&&k>0&&k<1;};
const asked={};
function singles(g){if(lamps.filter(l=>l.group===g).length<2)return Promise.resolve();return asked[g]??=file('lamps-'+g+'.bin').then(r=>r.arrayBuffer()).then(b=>{
 const n=new DataView(b).getUint32(0,true),head=JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n)));
 for(const [k,list] of Object.entries(head)){const z=zones[k];for(const h of list.lamps)z.layers.push({...h,id:'one',now:new T.Vector3(),blob:new Blob([new Uint8Array(b,4+n+h.at,h.size)],{type:'image/webp'})});z.single[g]=list.rest;}if(share(g)%1)wake();
}).catch(e=>{delete asked[g];console.error(e);});}
function want(l,z){
 if(l.lamp!==undefined){goal.set(1,1,1).multiplyScalar(split(z,lamps[l.lamp].group)?shared.sw.value[l.lamp]:0);return goal;}
 const d=shared.day.value,shut=l.id.endsWith('c'),id=shut?l.id.slice(0,-1):l.id;
 if(id==='sky')goal.set(.034+d*.966,.046+d*.954,.080+d*.92);
 else if(id==='sun')goal.setScalar(Math.max(0,d*1.15-.15));
 else goal.set(1,1,1).multiplyScalar(split(z,+id)?z.single[+id].reduce((a,[i,k])=>a+k*shared.sw.value[i],0):share(+id));
 if(l.door){const o=Math.round(ease(door.open)*12)/12;goal.multiplyScalar(shut?1-o:o);}   // the washroom and the leaf are lit differently with the door open and closed
 return goal;
}
const spare=new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,depthBuffer:false,generateMipmaps:false});
const rgb=new T.Vector3(),plus=(l,w)=>{sum.material.uniforms.w.value.copy(w).multiplyScalar(l.scale).multiply(rgb.fromArray(l.tint));sum.material.uniforms.t.value=l.t;renderer.render(flat,ortho);};
function into(target,clear,job){renderer.autoClear=false;renderer.setRenderTarget(target);if(clear){renderer.setClearColor(0,0);renderer.clear();renderer.setClearColor(back,1);}job();renderer.setRenderTarget(null);renderer.autoClear=true;}
function settle(z,debt){
 z.drawn=true;z.rev++;z.debt=debt;   // many small steps leave rounding stains: add everything up again at rest
 z.mean=.004;for(const l of z.layers)z.mean+=(l.now.x+l.now.y+l.now.z)/3*l.mean;z.amb.value=z.mean;z.fill.value=z.mean*(z.key==='D'?.10:.07)+.0030*Math.max(1-shared.day.value,z.key==='D'?1-door.open:0)*Math.max(0,1-z.mean/.0075);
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
 const shine=shared.shine.value;shared.shine.value=0;shared.film.value=2;for(const q of Object.values(zones))q.env.value=none;
 shoot(z.cube,z.eye.value,z.key==='D'?5:6);
 shared.film.value=0;shared.shine.value=shine;z.probe=stamp();for(const q of Object.values(zones))if(q.key!=='E')q.env.value=q.probe?q.cube.texture:none;
}
let level=0;
function lights(dt,rest){
 let busy=false;const list=Object.values(zones);for(const z of list)if(!relight(z))busy=true;
 if(rest&&!busy){const z=list.find(z=>z.debt);if(z){z.drawn=false;relight(z);busy=true;}}
 const hall=(zones.A.mean+zones.B.mean)/2,bright=k=>KEY[k]*(1+(k==='D'?0:k==='C'?-.16:.02)*(1-shared.day.value))*Math.pow(Math.max(k==='A'||k==='B'?hall:zones[k].mean,.006)/.1,-.50);
 if(above){for(const z of list)z.dollEx.value=bright(z.key==='E'?'A':z.key)*1.1;return busy;}
 const k=here(),up=Math.max(0,Math.min(1,(pos.h-.5)/(UP-1))),aim=k==='D'?bright('D'):Math.exp(Math.log(bright('A'))*(1-up)+Math.log(bright('C'))*up);
 if(!level)level=aim;else{const d=Math.log(aim/level);level=Math.abs(d)<.012?aim:level*Math.exp(d*(1-Math.exp(-dt*4)));busy||=level!==aim;}
 shared.exposure.value=level;
 if(rest&&!busy){const due=list.filter(z=>z.key!=='E'&&z.probe!==stamp());if(due.length){reflect(due[0]);shared.shine.value=1;busy=due.length>1;}}
 return busy;
}
const looking={round:{value:0},wc:{value:0},pane:{value:0}};
function build([street,dusk]){
 const size=small?1024:2048;
 for(const z of Object.values(zones)){
  const n=z.key==='E'?size/4:size;Object.assign(z,{rt:new T.WebGLRenderTarget(n,n,{type:T.HalfFloatType,depthBuffer:false,generateMipmaps:false}),amb:{value:.2},fill:{value:0},dollEx:{value:1},env:{value:none},eye:{value:EYES[z.key]},rev:0,drawn:false,meshes:[],mean:.1,cube:new T.WebGLCubeRenderTarget(CUBE,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})});
 }
 zones.E.env=zones.A.env;zones.E.eye=zones.A.eye;   // the leaf reflects the hall
 for(const z of Object.values(zones))for(const h of z.parts){
  const k=h.finish,[hex,map,ru,rv,rough,metal,sheen,f0,gain]=cfg.finishes[k],D={},clear=cfg.clear.includes(k),decal=cfg.decal.includes(k),from=z.key==='B'&&k==='wall'?zones.A:z,room=BOX[from.key]||LOW;   // the left wall runs through hall and bar: one room lights its relief, or a seam shows
  if(map)D.MAPPED=1;if(sheen)D.SHEEN=1;if(cfg.matte.includes(k)||decal||sheen>.3)D.MATTE=1;if(decal)D.DECAL=1;if(map&&cfg.relief[map]&&!decal)D.RELIEF=1;if(z.key==='E')D.DOOR=1;if(cfg.mirror.includes(k))D.FLOOR=1;if(clear)D.GLASS=1;if(k==='pane')D.PANE=1;if(k==='mirror')D.LOOKING=1;if(h.circuit>=0){D.CIRCUIT=1;D.LAMPS=lamps.length;}
  const see=k==='pane'?looking.pane:z.key==='D'?looking.wc:looking.round;
  const m=new T.ShaderMaterial({defines:D,vertexShader:VERTEX,fragmentShader:SURFACE,side:cfg.two.includes(k)||clear?T.DoubleSide:T.FrontSide,
   uniforms:{...Object.fromEntries(['film','shine','exposure','ms','mo','spin','door','screen','glide','gk','plane','cutY','sw','lt','day'].map(n=>[n,shared[n]])),wb:{value:WB[from.key]||WB.A},dollEx:z.dollEx,silver:{value:(k==='pane'?paneRT:silverRT).texture},part:k==='pane'?paneRT.part:silverRT.part,flat_:see,lm:{value:z.rt.texture},amb:from.amb,fill:from.fill,env:from.env,lo:{value:room[0]},hi:{value:room[1]},eye:from.eye,bump:{value:D.RELIEF?maps[map+'_n']:null},relief:{value:map?cfg.relief[map]||1:1},map:{value:map?maps[map]:null},tint:{value:new T.Color('#'+hex).multiplyScalar(gain)},tile:{value:new T.Vector2(ru,rv)},finish:{value:new T.Vector4(rough,metal,sheen,f0)}}});
  if(clear)Object.assign(m,{transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcColorFactor,blendEquation:T.AddEquation});
  if(decal)Object.assign(m,{transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  const o=new T.Mesh(h.g,m);o.name=z.key+'_'+k;o.matrixAutoUpdate=false;o.frustumCulled=z.key!=='E';if(clear)o.renderOrder=5;else{o.renderOrder=decal?2:0;o.layers.enable(5);if(SHELL.test(k))o.layers.enable(6);if(!D.FLOOR&&!TINY.test(k))o.layers.enable(7);}z.meshes.push(o);scene.add(o);
 }
 // the street, by direction only: no parallax, like a real distance
 sky=new T.Mesh(new T.SphereGeometry(60,48,24),new T.ShaderMaterial({side:T.DoubleSide,depthWrite:false,uniforms:{film:shared.film,ms:shared.ms,day:shared.day,noon:{value:street},dusk:{value:dusk},soft:shared.soft,power:{value:zones.A.layers.find(l=>l.id==='sky').power*4.2*1.6}},vertexShader:'varying vec3 D;uniform vec3 ms;void main(){D=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*ms,1.);gl_Position=p.xyww;}',
  fragmentShader:`varying vec3 D;uniform sampler2D noon,dusk;uniform float film,day,power,soft;${FILM}
  void main(){vec3 d=normalize(D);vec2 q=vec2(.5+atan(d.z,d.x)*${(180/Math.PI/190).toFixed(7)},.5+asin(clamp(d.y,-1.,1.))*${(180/Math.PI/90).toFixed(7)});q=clamp(q,.002,.998);
   vec3 c=mix(pow(texture2D(dusk,q).rgb,vec3(1.5)),texture2D(noon,q).rgb,day);
   if(film>1.5){gl_FragColor=vec4(pow(c,vec3(2.2))*power*mix(soft<1.?.30:.05,soft,day),1.);return;}
   gl_FragColor=vec4(grain(c),1.);}`}));
 sky.frustumCulled=false;sky.renderOrder=1;for(const l of [5,6,7])sky.layers.enable(l);scene.add(sky);
 // soft glow around single lamps
 {const R={1:.15,2:.15,4:.075,7:.07,9:.06},B=lamps.map((l,i)=>[l,i]).filter(([l,i])=>R[l.group]&&i!==30),g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(B.flatMap(([l])=>l.boxes[0].getCenter(v3()).toArray()),3));g.setAttribute('k',new T.Float32BufferAttribute(B.flatMap(([l,i])=>[i,R[l.group]]),2));
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{sw:shared.sw,lt:shared.lt,day:shared.day,high:{value:900}},vertexShader:`attribute vec2 k;uniform float sw[${lamps.length}],high,day;uniform vec3 lt[${lamps.length}];varying vec3 A;void main(){int i=int(k.x+.5);A=sw[i]*lt[i]*lt[i];vec4 p=viewMatrix*vec4(position,1.);p.xyz+=normalize(-p.xyz)*k.y*.5;gl_Position=projectionMatrix*p;gl_PointSize=min(high*k.y*4.6/max(-p.z,.2),700.);A*=mix(.28,.08,day);}`,
   fragmentShader:'varying vec3 A;void main(){float d=length(gl_PointCoord-.5)*2.;float g=max(0.,1.-d);gl_FragColor=vec4(g*g*A,1.);}'});
  const o=new T.Points(g,m);o.frustumCulled=false;o.renderOrder=6;scene.add(o);halo=m;ball=o;}
 {const g=new T.RingGeometry(.296,.42,96,1);g.rotateY(Math.PI/2);const m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{sw:shared.sw,day:shared.day,film:shared.film,exposure:shared.exposure,ms:shared.ms,mo:shared.mo},vertexShader:'varying vec2 q;uniform vec3 ms,mo;void main(){q=position.zy;gl_Position=projectionMatrix*viewMatrix*vec4((position+vec3(-2.3655,.6885,2.4965))*ms+mo,1.);}',
   fragmentShader:`varying vec2 q;uniform float sw[${lamps.length}],day,film,exposure;void main(){float d=length(q)-.302;float a=(smoothstep(-.004,.002,d)*(smoothstep(.024,.016,d)*.75+.42*exp(-max(d-.012,0.)*30.)))*sw[25];gl_FragColor=vec4(a*vec3(1.,.93,.78)*(film>1.5?1.5/exposure:1.),1.);}`,side:T.DoubleSide});
  ring=new T.Mesh(g,m);ring.frustumCulled=false;ring.renderOrder=4;ring.layers.enable(7);scene.add(ring);}
}
let halo,ball,ring;
// ------------------------------------------------------------------ walking
const pos={x:-.42,y:-1.75,h:0};let deck=0,yaw=0,pitch=0,dayGoal=1,awake=true,moving=0,last=0,ratio=1,slow=0,fast=0;
const wake=()=>{awake=true;still=0;};
const here=()=>deck?'C':pos.x<-3.36&&pos.y>-1.34?'D':pos.x<-2.3&&pos.y<-1.4?'B':'A';
const steps=()=>pos.y>STAIR.y0&&pos.y<STAIR.y1&&(deck?pos.x<-1.4&&pos.x>STAIR.x0-.3:pos.x>-2.75&&pos.x<STAIR.x1+.1);
function rise(){   // height of the feet, and the floor whose map is in force
 if(steps()){const k=Math.max(0,Math.min(1,(STAIR.foot-pos.x)/(STAIR.foot-STAIR.top)));pos.h=UP*k;if(deck&&pos.x>-2.0)deck=0;else if(!deck&&pos.x<-2.2)deck=1;}else pos.h=UP*deck;
}
function put(x,y,a,b=-.05,d=0){pos.x=x;pos.y=y;yaw=a;pitch=b;deck=d;rise();wake();}
function gap(x,y){   // distance to the nearest thing, metres
 const u=Math.max(0,Math.min(MAP.w-1.001,(x-MAP.x)/MAP.s-.5)),v=Math.max(0,Math.min(MAP.h-1.001,(y-MAP.y)/MAP.s-.5)),i=u|0,j=v|0,a=u-i,b=v-j,o=deck*MAP.w*MAP.h+j*MAP.w+i;
 return ((walk[o]*(1-a)+walk[o+1]*a)*(1-b)+(walk[o+MAP.w]*(1-a)+walk[o+MAP.w+1]*a)*b)/100;
}
const BODY=.19;
function solve(){
 for(let k=0;k<5;k++){
  const d=gap(pos.x,pos.y);if(d<BODY){const e=.035,gx=gap(pos.x+e,pos.y)-gap(pos.x-e,pos.y),gy=gap(pos.x,pos.y+e)-gap(pos.x,pos.y-e),l=Math.hypot(gx,gy)||1;pos.x+=gx/l*(BODY-d+.001);pos.y+=gy/l*(BODY-d+.001);}
  if(!deck&&Math.hypot(pos.x-HX,pos.y-HY)<1.2){const a=ease(door.open)*SWING;for(let i=0;i<8;i++){const s=.04+i*.087,x=HX-Math.sin(a)*s,y=HY-Math.cos(a)*s,dx=pos.x-x,dy=pos.y-y,l=Math.hypot(dx,dy)||1e-4;if(l<BODY+.03){pos.x=x+dx/l*(BODY+.03);pos.y=y+dy/l*(BODY+.03);}}}
 }
 rise();
}
const nearDoor=r=>!deck&&Math.hypot(pos.x-HX,pos.y-HY+.35)<r;
const keys=new Set(),stick={x:0,y:0};
const modal=$('#modal');let view='walk',inner='walk',above=false,zoom=1;
addEventListener('keydown',e=>{if(modal.open)return;if(e.code==='Escape'&&above){select(inner);return;}keys.add(e.code);if(e.code==='KeyE'&&!e.repeat&&!above&&nearDoor(2.4))swing();if(/Arrow|Space/.test(e.code))e.preventDefault();wake();});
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
 if(!nearDoor(4))return false;
 const a=ease(door.open)*SWING,dx=-Math.sin(a),dz=Math.cos(a),o=ray.ray.origin,r=ray.ray.direction,den=r.x*dz-r.z*dx;if(Math.abs(den)<1e-5)return false;
 const t=((HX-o.x)*dz-(-HY-o.z)*dx)/den,x=o.x+r.x*t,y=o.y+r.y*t,z=o.z+r.z*t,s=(x-HX)*dx+(z+HY)*dz;return t>0&&t<4&&s>0&&s<LEAF&&y>0&&y<2.05;
}
const grown=new T.Box3(),spotAt=new T.Vector3();
function lampAhead(){   // the exact lamp first, then with a margin that a finger needs
 const room=here(),way=door.open>.5&&nearDoor(3);
 for(const pad of [.004,.45,1]){let best=-1,far=9;
  lamps.forEach((l,i)=>{if((l.zone==='D')!==(room==='D')&&!way)return;for(const b of l.boxes){const q=b.distanceToPoint(camera.position);if(q>far)continue;if(ray.ray.intersectBox(grown.copy(b).expandByScalar(pad*(.05+.014*q)),spotAt)){const d=spotAt.distanceTo(camera.position);if(d<far){far=d;best=i;}}}});
  if(best>=0)return {lamp:best,far};}
 return null;
}
function target(x,y){aimAt(x,y);return lampAhead()||(doorAhead()?{door:true}:null);}
function surface(){   // the nearest real surface under the ray
 let hit=null;for(const z of Object.values(zones))if(z.key!=='E')for(const o of z.meshes){if(!o.visible||/_(glass|pane|bulb)$/.test(o.name))continue;const h=ray.intersectObject(o,false).find(h=>!above||h.point.y<shared.cutY.value);if(h&&(!hit||h.distance<hit.distance))hit=h;}
 return hit;
}
let aside=0;
function swing(){door.goal=door.goal?0:1;aside=door.goal&&!deck&&pos.x<HX-.05&&Math.hypot(pos.x-HX,pos.y-HY)<LEAF+BODY+.12?1:0;notice(door.goal?'Дверь открыта':'Дверь закрыта');wake();}
function use(t){if(!t)return;if(t.door)return swing();const l=lamps[t.lamp];flick([t.lamp],shared.sw.value[t.lamp]<.5);notice(l.name+(shared.sw.value[t.lamp]>.5?' · вкл':' · выкл'));}
function tap(x,y){
 aimAt(x,y);
 if(measuring){const h=surface();if(h)measure(h.point);return;}
 if(above){const h=surface();if(h&&h.point.x>-4.9&&h.point.x<.5)land(h.point.x,-h.point.z,h.point.y>UP-.35?1:0);return;}
 const t=target(x,y);if(t?.lamp>=0){const h=surface();if(h&&h.distance<t.far-.3)return doorAhead()?swing():undefined;}   // something stands in front of the lamp
 use(t);
}
const st=$('#stick'),nub=st.firstElementChild;let sid=null;
function stir(e){const r=st.getBoundingClientRect(),q=r.width/2;let x=(e.clientX-r.left-q)/q,y=(e.clientY-r.top-q)/q;const l=Math.hypot(x,y);if(l>1){x/=l;y/=l;}stick.x=x;stick.y=y;nub.style.transform=`translate(${x*32}px,${y*32}px)`;wake();}
st.addEventListener('pointerdown',e=>{if(sid!==null)return;sid=e.pointerId;st.setPointerCapture(sid);stir(e);});st.addEventListener('pointermove',e=>{if(e.pointerId===sid)stir(e);});
for(const t of ['pointerup','pointercancel'])st.addEventListener(t,e=>{if(e.pointerId!==sid)return;sid=null;stick.x=stick.y=0;nub.style.transform='';});
// ------------------------------------------------------------------ panels
const SVG={cube:'M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5M12 12v10',map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16',ruler:'M2 15L15 2l7 7L9 22zM6 11l3 3m1-7 3 3m1-7 3 3',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4L19 5',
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
let azimuth=0,elevation=0,left=0,topOffset=0,shiftY=0,fitW=1,fitH=1,storey=1;const MAXZOOM=5,CUTS=[2.20,4.60];
let dolls=null,walls=null;
function dollMode(){   // the same surfaces without reflections and open from above
 dolls=[];for(const z of Object.values(zones))for(const o of z.meshes){const m=o.material,d=new T.ShaderMaterial({defines:{...m.defines,DOLL:1},vertexShader:VERTEX,fragmentShader:SURFACE,side:m.side,uniforms:m.uniforms});delete d.defines.RELIEF;for(const k of ['transparent','depthWrite','blending','blendSrc','blendDst','blendEquation','polygonOffset','polygonOffsetFactor','polygonOffsetUnits'])d[k]=m[k];dolls.push([o,m,d]);}
 // plain outer walls and their cut tops: the baked room has no outside. x0 x1 y0 y1 z0, height over which the wall is gone
 const W=[[-5.12,-4.905,-6.03,.80,0,9],[-4.905,.56,-6.03,-5.812,0,9],[-4.905,.56,.60,.80,0,9],[-5.12,.56,-6.03,.80,-.25,-.02],[-3.335,-3.245,-1.33,-1.30,0,2.3],[-3.335,-3.245,-.57,.59,0,2.3],[-4.89,-3.245,-1.435,-1.35,0,2.3],[-.23,.54,-2.86,-2.38,0,9]];
 walls=new T.Group();const mat=new T.ShaderMaterial({uniforms:{day:shared.day},vertexShader:'varying vec3 N;void main(){N=normal;gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 N;uniform float day;void main(){gl_FragColor=vec4((N.y>.5?vec3(.70,.70,.69):vec3(.53,.53,.525)*(1.-.16*abs(N.x)))*mix(.42,1.,day),1.);}'});
 for(const [a,b,c,d,e,f] of W){const q=new T.BoxGeometry(b-a,1,d-c);q.translate(0,.5,0);const o=new T.Mesh(q,mat);o.position.set((a+b)/2,e,-(c+d)/2);o.userData=[e,f];walls.add(o);}
 walls.visible=false;scene.add(walls);
}
function level3(){mid.y=storey?2.1:.9;   // which storey the model is cut open at
 shared.cutY.value=CUTS[storey];if(walls)for(const o of walls.children){const [e,f]=o.userData,t=Math.min(f,CUTS[storey]);o.visible=t>e;o.scale.y=Math.max(.01,t-e);}
 const b=$('#storey');b.textContent=storey?'2 этаж':'1 этаж';b.ariaLabel=b.title=storey?'Показать первый этаж':'Показать второй этаж';
}
function dress(){for(const [o,m,d] of dolls||[])o.material=above?d:m;if(walls)walls.visible=above;sky.visible=!above;if(ball)ball.visible=!above;}
function fit(){   // reserve the real area of the bars, as in the apartment tour
 const h=innerHeight,w=innerWidth,c=$('#zoomPanel').getBoundingClientRect(),side=c.height>c.width,top=$('header').getBoundingClientRect().bottom+12,bar=$('nav').getBoundingClientRect().top,below=h-(side||!c.height?bar:c.top)+12;
 fitH=Math.max(.3,1-(top+below)/h);fitW=side?Math.max(.4,1-2*(w-c.left+10)/w):.9;shiftY=(below-top)/(2*h);
}
const mid=new T.Vector3(-2.3,1.9,2.62),corner=new T.Vector3();
function over(){
 camera.rotation.set(-elevation,azimuth,0,'YXZ');const back=camera.quaternion.clone().invert(),k=Math.tan(camera.fov*Math.PI/360);let far=0;
 for(const x of [-5.12,.56])for(const z of [-.8,6.03])for(const y of [-.25,CUTS[storey]]){corner.set(x,y,z).sub(mid).applyQuaternion(back);far=Math.max(far,corner.z+Math.max(Math.abs(corner.x)/(fitW*camera.aspect),Math.abs(corner.y)/fitH)/k);}
 camera.position.set(0,0,far).applyQuaternion(camera.quaternion).add(mid);camera.updateMatrixWorld();
}
function select(id){
 if(measuring)$('#ruler').click();view=id;above=id==='doll'||id==='top';if(!above)inner=id;
 if(above)storey=deck;azimuth=id==='top'?(innerWidth<innerHeight?0:Math.PI/2):.62;elevation=id==='top'?Math.PI/2:.88;zoom=1;left=topOffset=0;drag=pinch=null;fingers.clear();
 if(above&&!dolls)dollMode();back=above?paper(0x8a8d8c):DARK;renderer.setClearColor(back,1);dress();level3();
 $('#views').classList.toggle('active',above);document.body.classList.toggle('overview',above);$('#use').hidden=true;modal.close();ratio=1;zoomAt(1);
}
$('#views').onclick=()=>{if(!dolls)setTimeout(()=>{if(dolls)return;dollMode();for(const [o,,d] of dolls)o.material=d;renderer.compileAsync?.(scene,camera);for(const [o,m] of dolls)o.material=m;},60);   // ready by the time a view is chosen
 show('Вид кофейни');for(const [id,name,note] of VIEWS)row(name,note,id===view,()=>select(id)).classList.add('view-option');};
function zoomAt(v,x=.5,y=.5,u=left+x/zoom,w=topOffset+y/zoom){
 zoom=Math.max(1,Math.min(MAXZOOM,v));left=Math.max(0,Math.min(1-1/zoom,u-x/zoom));topOffset=Math.max(0,Math.min(1-1/zoom,w-y/zoom));
 $('#zoomReset').textContent=Number(zoom.toFixed(1)).toLocaleString('ru')+'×';$('#zoomOut').disabled=zoom<=1;$('#zoomIn').disabled=zoom>=MAXZOOM;resize();
}
$('#zoomIn').onclick=()=>zoomAt(zoom*1.35);$('#zoomOut').onclick=()=>zoomAt(zoom/1.35);$('#zoomReset').onclick=()=>zoomAt(1);
$('#storey').onclick=()=>{storey=storey?0:1;level3();resize();};
function land(x,y,d){   // step down at the chosen place, or as near to it as the furniture lets
 if(above)select(inner);if(measuring)clearMeasure();
 deck=d;let b=null;for(let r=0;r<1.6&&!b;r+=.06)for(let i=0;i<Math.max(1,r*70);i++){const a=i/Math.max(1,r*70)*Math.PI*2,u=x+Math.sin(a)*r,v=y+Math.cos(a)*r;if(gap(u,v)>BODY+.02&&!(d&&u>-3.45&&u<-.9&&v>-2.7&&v<.55)&&!(!d&&u>-3.3&&u<-2.2&&v>-.45)){b=[u,v];break;}}
 if(!b)return enter(d?'C':'A');const home=d?[-2.2,-3.9]:b[0]<-3.36&&b[1]>-1.34?[-4.1,-.2]:b[0]<-2.6&&b[1]<-1.5?[-3.5,-3.2]:[-2.4,-3.0];put(b[0],b[1],Math.atan2(home[0]-b[0],home[1]-b[1]),-.05,d);solve();modal.close();
}
function enter(k){const r=ROOMS[k];if(above)select(inner);if(measuring)clearMeasure();put(r[1],r[2],r[3],r[4],r[5]);modal.close();}
const PLAN={x:-5.2,y:.9,w:6,h:7.05};   // left and north edge of the drawings, metres
$('#plan').onclick=()=>{
 show('План кофейни');const w=document.createElement('div');w.className='plans';content.append(w);
 for(const d of [0,1]){
  const f=document.createElement('figure'),i=new Image(),t=document.createElement('figcaption');i.src='data/plan'+(d+1)+'.webp?v='+V;i.alt=d?'Второй этаж':'Первый этаж';t.textContent=i.alt;f.append(t,i);w.append(f);
  if(!above&&deck===d){const m=document.createElement('b');m.className='me';m.style.left=(pos.x-PLAN.x)/PLAN.w*100+'%';m.style.top=(PLAN.y-pos.y)/PLAN.h*100+'%';m.style.transform=`translate(-50%,-50%) rotate(${yaw}rad)`;m.innerHTML='<svg viewBox="-12 -12 24 24"><path d="M0-10 7 8 0 4-7 8Z"/></svg>';const h=document.createElement('span');h.append(i,m);f.append(h);}
  i.onclick=e=>{const r=i.getBoundingClientRect();land(PLAN.x+(e.clientX-r.left)/r.width*PLAN.w,PLAN.y-(e.clientY-r.top)/r.height*PLAN.h,d);};
 }
 content.insertAdjacentHTML('beforeend','<p>Нажмите на место для перехода. Зал примерно 5,3 × 6,4 м, высота до потолка 5,15 м, второй этаж на отметке 2,64 м.</p>');
};
$('#help').onclick=()=>{show('Как осмотреть кофейню');content.innerHTML='<p><b>На компьютере.</b> Ходьба: WASD или стрелки. Зажмите левую кнопку мыши и потяните, чтобы осмотреться.</p><p><b>На телефоне.</b> Левый круг управляет шагом. Свайп вправо поворачивает взгляд вправо, вверх поднимает его.</p><p>На второй этаж поднимайтесь прямо по лестнице.</p><p>Нажмите на любую лампу, чтобы включить или выключить именно её. Солнце меняет время суток, лампочка наверху гасит и зажигает весь свет. Дверь в туалет открывается нажатием на неё или клавишей E.</p><p>В меню «Вид» есть широкий обзор, прогулка, кукольный домик и вид сверху. Макет вращается одним пальцем, двумя пальцами или колёсиком меняется масштаб, кнопка этажа снимает верхний уровень. Нажмите на место в макете, чтобы войти.</p><p>Для замера выберите две точки на поверхностях.</p><p><a href="NOTICE.txt" target="_blank" rel="noopener">Лицензии</a></p>';};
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
const plate=(o={})=>new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,...o}),glide=plate(),paneRT=plate({generateMipmaps:false,minFilter:T.LinearFilter,samples:4}),silverRT=plate({generateMipmaps:false,minFilter:T.LinearFilter,samples:4});for(const t of [paneRT,silverRT])t.part={value:new T.Vector2(1,1)};
// Sharpness of the panes and mirrors: 1 = as sharp as the full picture; it does not sink along with the picture. At rest always 1; while walking a weak graphics card gets less.
let crisp=small?1:.75;shared.glide.value=glide.texture;
const inside=new T.Matrix4(),upright=new T.Matrix4(),projection=new T.Matrix4(),frustum=new T.Frustum(),clip=new T.Plane(),q4=new T.Vector4(),eye0=v3();
let sky,sealed=false;   // sealed: in the washroom behind the closed door, where no sky may leak in along the walls
// The part of the screen a flat mirror covers, as [left, bottom, right, top] from 0 to 1. Only that part of the reflection is drawn.
const ndc=new T.Vector4();
function covers(g){
 const m=projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),a=g.box.min,b=g.box.max,q=[[a.y,a.z],[b.y,a.z],[b.y,b.z],[a.y,b.z]].map(([y,z])=>ndc.set(g.x,y,z,1).applyMatrix4(m).toArray()),r=[1,1,0,0],near=.02;
 const take=c=>{const x=c[0]/c[3]*.5+.5,y=c[1]/c[3]*.5+.5;r[0]=Math.min(r[0],x);r[1]=Math.min(r[1],y);r[2]=Math.max(r[2],x);r[3]=Math.max(r[3],y);};
 q.forEach((c,i)=>{const d=q[(i+1)%4];if(c[3]>near)take(c);if(c[3]>near!==d[3]>near){const k=(near-c[3])/(d[3]-c[3]);take(c.map((v,j)=>v+(d[j]-v)*k));}});
 return r.map(v=>Math.max(0,Math.min(1,v)));
}
// The scene is drawn once more through a flat mirror. Whatever lies between the eye and the mirror is cut off by the near plane.
function through(target,layer,axis,at,side,g){
 if(g){   // panes and mirrors: cut to what is seen
  const [x0,y0,x1,y1]=covers(g),k=resting?1:Math.min(1,crisp/ratio),w=Math.ceil(target.width*k),h=Math.ceil(target.height*k),x=Math.max(0,Math.floor(x0*w)-3),y=Math.max(0,Math.floor(y0*h)-3);if(x1<=x0||y1<=y0)return;
  target.part.value.set(w/target.width,h/target.height);target.viewport.set(0,0,w,h);target.scissor.set(x,y,Math.min(w,Math.ceil(x1*w)+3)-x,Math.min(h,Math.ceil(y1*h)+3)-y);target.scissorTest=true;
 }
 const S=shared.ms.value.set(1,1,1),O=shared.mo.value.set(0,0,0);S.setComponent(axis,-1);O.setComponent(axis,2*at);inside.makeScale(S.x,S.y,S.z);
 const list=[];for(const z of Object.values(zones))for(const o of z.meshes)if(o.visible&&o.layers.isEnabled(layer)){o.matrixWorld.copy(inside).setPosition(O);o.matrixWorldAutoUpdate=false;list.push(o);}
 projection.copy(camera.projectionMatrix);
 clip.normal.set(0,0,0).setComponent(axis,-side);clip.constant=side*at+.002;clip.applyMatrix4(camera.matrixWorldInverse);
 const p=camera.projectionMatrix.elements,c=q4.set(clip.normal.x,clip.normal.y,clip.normal.z,clip.constant),qx=(Math.sign(c.x)+p[8])/p[0],qy=(Math.sign(c.y)+p[9])/p[5],qw=(1+p[10])/p[14],k=2/(c.x*qx+c.y*qy-c.z+c.w*qw);
 p[2]=c.x*k;p[6]=c.y*k;p[10]=c.z*k+1;p[14]=c.w*k;camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
 shared.film.value=target===silverRT?4:3;shared.soft.value=target===silverRT?.40:1;const m=camera.layers.mask;camera.layers.set(layer);renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.setRenderTarget(null);camera.layers.mask=m;
 camera.projectionMatrix.copy(projection);camera.projectionMatrixInverse.copy(projection).invert();shared.film.value=0;shared.soft.value=1;S.set(1,1,1);O.set(0,0,0);for(const o of list)o.matrixWorld.copy(upright);
}
function mirrors(){
 sky.visible=!sealed;camera.updateMatrixWorld();frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
 const e=eye0.copy(camera.position),inWC=here()==='D',seen=(k,ok)=>{const g=GLASSES[k];return looking[k].value=ok&&(e.x-g.x)*g.s>.02&&frustum.intersectsBox(g.box)?1:0;};
 const upper=e.y>UP+.02;shared.plane.value=upper?UP:0;shared.gk.value.x=upper?Math.min(1,(e.y-UP)/.3):Math.max(0,Math.min(1,(UP+.05-e.y)/.5));
 if(pitch<.5&&shared.gk.value.x>0)through(glide,7,1,shared.plane.value,1);
 const r=seen('round',e.y>2.2&&!inWC),w=seen('wc',!r&&(inWC||door.open>.2&&!deck&&pos.x<-1.2));
 if(r||w){const g=GLASSES[r?'round':'wc'];through(silverRT,5,0,g.x,g.s,g);}
 if(seen('pane',!sealed)&&!inWC)through(paneRT,7,0,GLASSES.pane.x,-1,GLASSES.pane);else looking.pane.value=0;
 sky.visible=!sealed;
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
let still=0,resting=false;const STILL=small?6:16;
function paint(rest){
 const w=canvas.width,h=canvas.height;
 if(!snap||snap.image.width!==w||snap.image.height!==h){snap?.dispose();snap=new T.FramebufferTexture(w,h);snap.minFilter=snap.magFilter=T.LinearFilter;snap.generateMipmaps=false;for(const [t,k] of [[sumA,1],[g1,4],[g2,4],[g3,16],[g4,16]])t.setSize(Math.ceil(w/k),Math.ceil(h/k));const m=small?3:2,q=Math.min(1,Math.sqrt(2.1e6/(w*h)));glide.setSize(Math.ceil(w/m),Math.ceil(h/m));paneRT.setSize(Math.ceil(w*q),Math.ceil(h*q));silverRT.setSize(Math.ceil(w*q),Math.ceil(h*q));shared.screen.value.set(w,h);still=0;}
 if(!rest)still=0;resting=rest;
 if(still){const a=still*.754877,b=still*.56984;lens(w,h,a%1-.5,b%1-.5);shared.spin.value=(still*.618034)%1;}else shared.spin.value=0;
 if(!above)mirrors();
 renderer.render(scene,camera);if(still)lens(w,h,0,0);
 renderer.copyFramebufferToTexture(snap);renderer.autoClear=false;let pic=snap;
 if(rest){PASS.add.uniforms.t.value=snap;PASS.add.uniforms.k.value=1/(still+1);draw(PASS.add,sumA);pic=sumA.texture;still++;}
 PASS.bright.uniforms.t.value=pic;PASS.bright.uniforms.d.value.set(2/w,2/h);draw(PASS.bright,g1);blur(g1,g2,4/w,4/h);PASS.bright.uniforms.t.value=g1.texture;PASS.bright.uniforms.d.value.set(8/w,8/h);
 PASS.blur.uniforms.t.value=g1.texture;PASS.blur.uniforms.d.value.set(6/w,6/h);draw(PASS.blur,g3);blur(g3,g4,16/w,16/h);blur(g3,g4,32/w,32/h);
 PASS.out.uniforms.whole.value=rest?1:0;PASS.out.uniforms.t.value=pic;draw(PASS.out,null);renderer.autoClear=true;
}
function lens(w,h,x,y){if(above)camera.setViewOffset(w,h,left*w+x/zoom,(topOffset+shiftY)*h+y/zoom,w/zoom,h/zoom);else if(x||y)camera.setViewOffset(w,h,x,y,w,h);else camera.clearViewOffset();}
function resize(){const w=innerWidth,h=innerHeight,top=Math.min(devicePixelRatio,small?1.75:2);still=0;renderer.setPixelRatio(top*ratio);renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=above?24:(w<h?74:60)+(view==='wide'?12:0);camera.near=above?.5:.04;camera.far=above?200:80;if(above)fit();lens(w,h,0,0);camera.updateProjectionMatrix();if(halo)halo.uniforms.high.value=h*top*ratio;wake();}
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
 if(aside){const dx=-4.2-pos.x,dy=-.98-pos.y,l=Math.hypot(dx,dy),k=Math.min(l,dt*2.2);if(l<.03)aside=0;else{pos.x+=dx/l*k;pos.y+=dy/l*k;solve();}awake=true;}
 if(door.open!==door.goal&&!(aside&&Math.hypot(pos.x-HX,pos.y-HY)<LEAF+BODY&&pos.x>-3.95)){const s=Math.sign(door.goal-door.open);door.open=Math.max(0,Math.min(1,door.open+s*dt/1.1));if(Math.abs(door.goal-door.open)<1e-4)door.open=door.goal;solve();awake=true;}
 if(!awake)return;
 const a=(1-ease(door.open))*SWING;shared.door.value.set(Math.sin(a),Math.cos(a));
 // a weak graphics card gets a coarser picture while moving, the sharp one comes back at rest
 if(active&&raw<200)pace(raw,t);
 awake=false;
 if(above)over();else{camera.position.set(pos.x,pos.h+(view==='wide'?1.40:EYE),-pos.y);camera.rotation.set(pitch,-yaw,0,'YXZ');if(window.__cam){const c=window.__cam;camera.position.set(c[0],c[2],-c[1]);camera.lookAt(c[3],c[5],-c[4]);if(camera.fov!==c[6]||camera.near!==(c[7]||.04)){camera.fov=c[6];camera.near=c[7]||.04;camera.updateProjectionMatrix();}}camera.updateMatrixWorld();}
 if(coarse){aimed=above||measuring?null:target(innerWidth/2,innerHeight/2)||(door.goal&&nearDoor(1.8)&&Math.cos(Math.atan2(HX-pos.x,HY-LEAF/2-pos.y)-yaw)>.5?{door:true}:null);/* an open leaf stands aside: its button stays */$('#use').hidden=!aimed;}
 const room=here(),inWC=!above&&room==='D',ajar=door.open>0||door.goal>0;sealed=inWC&&!ajar;const near=above||inWC||ajar&&(pos.h<2.2);for(const o of zones.D.meshes)o.visible=near;for(const o of zones.E.meshes)o.visible=true;for(const k of 'ABC')for(const o of zones[k].meshes)o.visible=!sealed;
 const turning=shared.day.value!==dayGoal||door.open!==door.goal,busy=lights(dt,!turning&&t-moving>120);if(busy||active||turning)awake=true;
 if(ratio<1&&!active&&t-moving>350&&!sharp){const q=ratio;ratio=1;resize();ratio=q;sharp=true;}
 if(sharp&&active){sharp=false;resize();}
 const rest=!busy&&!active&&!turning&&t-moving>400;paint(rest);
 if(!rest||still<STILL)awake=true;
 else if(!above&&!navigator.connection?.saveData)for(const g of OWN[here()])singles(g);   // the lamps within reach, fetched ahead at rest
}
let sharp=false;
// Too slow while walking: first the reflections get coarser, then the picture. A step that brings nothing is taken back:
// a phone in low power mode shows 30 frames however little there is to draw.
const gauge={n:0,sum:0,even:0,by:1,before:0,step:'',rest:0};
function pace(raw,t){
 if(++gauge.n<6||t<gauge.rest)return;gauge.sum+=raw;if(Math.abs(raw-33.4)<1.2)gauge.even++;raw>25?slow++:raw<19&&fast++;
 if(slow<=8){if(slow+fast>90){slow=fast=0;gauge.n=5;gauge.sum=gauge.even=0;gauge.step='';}return;}
 const mean=gauge.sum/(gauge.n-5);let idle=false;
 if(gauge.step&&mean>gauge.before*.97&&gauge.even>.85*(gauge.n-5)){if(gauge.step==='crisp'){crisp/=.7;idle=true;}else{ratio=Math.min(1,ratio/gauge.by);gauge.rest=t+20000;gauge.step='';slow=fast=gauge.n=gauge.sum=gauge.even=0;resize();return;}}
 gauge.before=mean;slow=fast=gauge.n=gauge.sum=gauge.even=0;
 if(!idle&&(looking.pane.value||looking.round.value||looking.wc.value)&&crisp>.5){crisp*=.7;gauge.step='crisp';}
 else if(ratio>.55){gauge.by=Math.max(.55/ratio,mean>32?.68:.82);ratio*=gauge.by;gauge.step='ratio';resize();}else gauge.step='';
}
(async()=>{
 window.__started=true;const view=await load((p,a,b,again)=>{$('#prog').value=p*.95;$('#stage').textContent=again?'Связь прерывается, продолжаю загрузку…':p<1?`Загружаю кофейню, ${Math.floor(a/1e6)} из ${Math.ceil(b/1e6)} МБ`:'Собираю кофейню…';});build(view);$('#stage').textContent='Включаю свет…';put(...ROOMS.A.slice(1));resize();sync();
 for(const z of Object.values(zones))while(!relight(z))await Promise.all(z.layers.map(l=>l.job).filter(Boolean));
 lights(0,false);for(const z of Object.values(zones))if(z.key!=='E')reflect(z);shared.shine.value=1;   // exposure first: lamps in the reflections depend on it
 $('#prog').value=1;await renderer.compileAsync?.(scene,camera);requestAnimationFrame(t=>{last=t;frame(t);$('#boot').hidden=true;window.__ready=true;for(const k of 'DE')zones[k].layers.forEach(open);});
})().catch(e=>{$('#stage').textContent='Тур не загрузился. '+e.message;$('#again').hidden=false;console.error(e);});
// used by source/shot.cjs
window.__shot=async(x,y,a,b,d,day,sw,ajar=0,cam)=>{door.open=door.goal=ajar;shared.day.value=dayGoal=day;lamps.forEach((l,i)=>shared.sw.value[i]=sw[l.group-1]);sync();put(x,y,a,b,d);window.__cam=cam;level=0;moving=0;for(let i=0;i<120;i++){awake=true;await new Promise(r=>requestAnimationFrame(r));if(i>12&&Object.values(zones).every(z=>z.drawn&&!z.debt&&!z.waiting&&(z.key==='E'||z.probe===stamp())))break;}still=0;for(let i=0;i<60&&still<STILL;i++){awake=true;await new Promise(r=>requestAnimationFrame(r));}};
window.__zone=k=>zones[k].layers.map(l=>[l.id,l.lamp,+l.now.x.toFixed(3),l.mean,l.scale]);window.__info=()=>({fov:camera.fov,...renderer.info.render,means:Object.values(zones).map(z=>+z.mean.toFixed(3)),level:+level.toFixed(2),ratio,crisp});
// used by source/check.cjs
window.__pos=()=>[pos.x,pos.y,pos.h,deck];window.__look=()=>[yaw,pitch];window.__door=()=>door.open;window.__view=(a,b)=>{yaw=a;pitch=b;wake();};window.__lit=c=>shared.sw.value[c];
window.__lamps=()=>lamps.map(l=>[l.name,l.group,l.zone]);window.__idle=()=>!mixing&&still>=STILL&&!awake;
window.__put=put;window.__place=()=>ROOMS[here()][0];window.__far=i=>lamps[i].boxes[0].distanceToPoint(camera.position);window.__probe=(x,y)=>{aimAt(x,y);return surface()?.distance;};window.__flick=flick;window.__loaded=()=>Object.keys(asked);window.__orbit=()=>[azimuth,elevation,zoom];window.__spin=a=>{azimuth+=a;wake();};window.__tapped=(x,y)=>{const t=target(x,y);if(!(t?.lamp>=0))return -1;const h=surface();return h&&h.distance<t.far-.3?-2:t.lamp;};
window.__screen=(x,y,h=.4)=>{const v=new T.Vector3(x,h,-y).project(camera);return [(v.x+1)/2*innerWidth,(1-v.y)/2*innerHeight];};window.__doorxy=()=>{const a=ease(door.open)*SWING;return __screen(HX-Math.sin(a)*.4,HY-Math.cos(a)*.4,1.2);};
window.__lampxy=i=>{const v=lamps[i].boxes[0].getCenter(new T.Vector3()).project(camera);return v.z<1&&Math.abs(v.x)<.95&&Math.abs(v.y)<.9?[(v.x+1)/2*innerWidth,(1-v.y)/2*innerHeight]:null;};
window.__walk=(a,s,n)=>{for(let i=0;i<n;i++){pos.x+=Math.sin(a)*s;pos.y+=Math.cos(a)*s;solve();}};
window.__free=()=>gap(pos.x,pos.y)>BODY-.03;window.__walls=(x,y,d)=>{const o=deck;deck=d;const g=gap(x,y);deck=o;return g;};
