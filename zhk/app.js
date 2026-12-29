// The house by the sea: turn it, choose a flat, open its floor, walk in and look out of the window.
import * as T from 'three';
import {sunAt,makeSky,prepare,rad} from './light.js?v=2';
import * as SH from './shaders.js?v=2';
const VER='2',$=s=>document.querySelector(s),canvas=$('#scene'),coarse=matchMedia('(pointer:coarse)').matches,small=coarse||innerWidth<760,ease=x=>x*x*(3-2*x),clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const gl=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance',stencil:false});
if(!gl){$('#stage').textContent='Этот браузер не показывает 3D. Откройте страницу в свежем Chrome, Edge или Safari.';throw new Error('no webgl2');}
const R=new T.WebGLRenderer({canvas,context:gl});R.outputColorSpace=T.LinearSRGBColorSpace;R.toneMapping=T.NoToneMapping;R.autoClear=false;R.info.autoReset=false;
const cam=new T.PerspectiveCamera(38,1,.5,9000),scene=new T.Scene();scene.matrixWorldAutoUpdate=false;
let done=0,total=1;const prog=n=>{done+=n;$('#prog').value=done/total;};
const get=async(f,as)=>{const r=await fetch(`data/${f}?v=${VER}`);if(!r.ok)throw new Error(f);const v=await r[as]();prog(1);return v;};
const picture=async(f,size)=>createImageBitmap(await get(f,'blob'),{premultiplyAlpha:'none',colorSpaceConversion:'none',...(size?{resizeWidth:size,resizeHeight:size,resizeQuality:'high'}:{})});
const U={skyT:{value:null},sun:{value:new T.Vector3(0,1,0)},sunE:{value:new T.Vector3()},west:{value:new T.Vector3()},east:{value:new T.Vector3()},gnd:{value:new T.Vector3()},expo:{value:.2},night:{value:0},time:{value:0},haze:{value:1/7500},far_:{value:null},near_:{value:null},wide_:{value:null},wideM:{value:new T.Matrix4()},farM:{value:new T.Matrix4()},nearM:{value:new T.Matrix4()},shp:{value:new T.Vector2(1,0)},
 tx:{value:null},mats:{value:[]},avg:{value:[]},pal:{value:[]},ghost:{value:0},inside:{value:0},doll:{value:0},flatSel:{value:0},xray:{value:0},stT:{value:null},poolT:{value:null},leafT:{value:null},seaT:{value:null},wind:{value:1},far1:{value:0},w0:{value:new T.Vector3()},w1:{value:new T.Vector3()},inv:{value:new T.Matrix4()},xr:{value:0},lampIn:{value:new T.Vector4()},gain:{value:1},raw:{value:0},envW:{value:null},envE:{value:null},envX:{value:1}};
let plan,H,LS,world,light;const M={};
// ------------------------------------------------------------------ load
function rawTexture(target,build){const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(target,t);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);build();R.state.reset();return t;}
function wrap(kind,id){const t=kind==='array'?new T.DataArrayTexture(null,1,1,1):new T.Texture();t.version=0;R.properties.get(t).__webglTexture=id;R.properties.get(t).__webglInit=true;return t;}
const aniso=gl.getExtension('EXT_texture_filter_anisotropic');
function wrapMode(target,w,mip=true){gl.texParameteri(target,gl.TEXTURE_WRAP_S,w);gl.texParameteri(target,gl.TEXTURE_WRAP_T,w);gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,mip?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);if(mip&&aniso)gl.texParameterf(target,aniso.TEXTURE_MAX_ANISOTROPY_EXT,small?4:8);}
const flatTex=(im,srgb,w,mip)=>wrap('2d',rawTexture(gl.TEXTURE_2D,()=>{gl.texImage2D(gl.TEXTURE_2D,0,srgb?gl.SRGB8_ALPHA8:gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,im);wrapMode(gl.TEXTURE_2D,w,mip);if(mip)gl.generateMipmap(gl.TEXTURE_2D);}));
async function load(){
 total=34;plan=await get('plan.json','json');LS=await get('light.json','json');
 const TS=small?512:768,names='shell sandpanel white wood concrete ceiling screed plaster pave brickpave asphalt rubber grass sand steppe rock deck roof plain'.split(' ');
 const [bin,ims,leaves,sea,...lm]=await Promise.all([get('world.bin','arrayBuffer'),Promise.all(names.map(n=>picture(`tex/${n}.webp`,TS))),picture('tex/leaves.webp'),picture('tex/sea.webp'),...['ext','int','ground','extsun_0','extsun_1','intsun_0','intsun_1','intlamp'].map(n=>picture(`l-${n}.webp`))]);
 let b=bin;if(new Uint8Array(b,0,2)[0]===31)b=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 const n=new Uint32Array(b,0,1)[0];H=JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n)));world={b,at:4+n};
 U.tx.value=wrap('array',rawTexture(gl.TEXTURE_2D_ARRAY,()=>{gl.texStorage3D(gl.TEXTURE_2D_ARRAY,Math.log2(TS)+1|0,gl.SRGB8_ALPHA8,TS,TS,ims.length);ims.forEach((im,i)=>gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,i,TS,TS,1,gl.RGBA,gl.UNSIGNED_BYTE,im));wrapMode(gl.TEXTURE_2D_ARRAY,gl.REPEAT);gl.generateMipmap(gl.TEXTURE_2D_ARRAY);}));
 U.leafT.value=flatTex(leaves,true,gl.CLAMP_TO_EDGE,true);U.seaT.value=flatTex(sea,false,gl.REPEAT,true);light={};['ext','int','ground','extsun_0','extsun_1','intsun_0','intsun_1','intlamp'].forEach((k,i)=>light[k]={t:{value:flatTex(lm[i],false,gl.CLAMP_TO_EDGE,k==='ground')},s:{value:new T.Vector3(...LS[k])}});
 U.mats.value=H.mat.map(v=>new T.Vector4(...v));U.avg.value=H.avg.map(v=>new T.Vector3(...v));U.pal.value=H.pal.map(v=>new T.Vector3(...v));
}
const TA={uint16:Uint16Array,int8:Int8Array,int16:Int16Array,uint32:Uint32Array,uint8:Uint8Array,float32:Float32Array};
const arr=(r,k)=>new TA[r[2]](world.b,world.at+r[0],r[1]*k);
function geometry(h,o={}){const g=o.inst?new T.InstancedBufferGeometry():new T.BufferGeometry(),A=(n,a,k,z)=>g.setAttribute(n,new T.BufferAttribute(a,k,z));A('position',arr(h.p,4),4,false);A('n',arr(h.n,4),4,true);if(h.u)A('u',arr(h.u,2),2,false);if(h.l)A('l',arr(h.l,o.leaf?4:2),o.leaf?4:2,true);if(h.e)A('e',arr(h.e,4),4,false);if(h.c)A('c',arr(h.c,4),4,true);if(h.i)g.setIndex(new T.BufferAttribute(arr(h.i,1),1));
 if(o.inst&&o.inst!==true){const f=arr(o.inst,5),c=f.length/5,b=new T.InstancedInterleavedBuffer(f,5);g.setAttribute('at',new T.InterleavedBufferAttribute(b,4,0));g.setAttribute('extra',new T.InterleavedBufferAttribute(b,1,4));g.instanceCount=c;const nm=Object.keys(H.inst).find(k=>H.inst[k]===o.inst);if(nm)pack(nm,g);}
 g.boundingSphere=new T.Sphere(new T.Vector3(),1e5);return g;}
function material(fs,defs,h,extra={},opt={}){const u={...U,lo:{value:new T.Vector3(...h.lo)},span:{value:new T.Vector3(...h.span)},rise:{value:0},vcs:{value:h.scale||1},...extra};return new T.RawShaderMaterial({glslVersion:T.GLSL3,defines:defs,vertexShader:SH.VERT,fragmentShader:fs,uniforms:u,...opt});}
const groups=[],shadowers=[];
function mesh(g,m,opt={}){const o=new T.Mesh(g,m);o.name=Object.keys(m.defines||{}).join('+')+':'+((g.index?g.index.count:g.attributes.position.count)/3|0);o.frustumCulled=false;o.matrixAutoUpdate=false;o.renderOrder=opt.order||0;scene.add(o);
 if(opt.cast){const d=new T.RawShaderMaterial({glslVersion:T.GLSL3,defines:m.defines,vertexShader:SH.VERT,fragmentShader:SH.DEPTH,uniforms:m.uniforms,side:T.DoubleSide,colorWrite:false});shadowers.push([o,m,d,opt.cast]);}return o;}
const Zf=k=>k===1?0:plan.GROUND+(k-2)*plan.STEP;
const floors=[];let room,ghosts=[],xrooms;
function build(){
 // house, floor by floor
 const L=light,lit={lmT:L.ext.t,lmS:L.ext.s,s0T:L.extsun_0.t,s0S:L.extsun_0.s,s1T:L.extsun_1.t,s1S:L.extsun_1.s},gE=geometry(H.ext);
 for(let k=1;k<=plan.FLOORS+1;k++){const part=(gl_,mk)=>{const r=H.ext.groups.find(g=>g[0]===k*2+gl_);if(!r)return null;const g=new T.BufferGeometry();for(const n in gE.attributes)g.setAttribute(n,gE.attributes[n]);g.setIndex(gE.index);g.setDrawRange(r[1],r[2]);g.boundingSphere=gE.boundingSphere;return mk(g);};
  const rise={value:0},f={k,rise,solid:part(0,g=>mesh(g,material(SH.SOLID,{HOUSE:1},H.ext,{...lit,rise}),{cast:'house'})),glass:part(1,g=>mesh(g,material(SH.GLASS,{HOUSE:1},H.ext,{...lit,rise,clear:{value:0}},{side:T.DoubleSide,transparent:true}),{order:1}))};
  for(const q of [f.solid,f.glass])if(q){const g=mesh(q.geometry,material(SH.GHOST,{HOUSE:1},H.ext,{rise},{transparent:true,depthWrite:false,depthTest:false,blending:T.AdditiveBlending}),{order:5});g.visible=false;ghosts.push(g);}
  if(f.glass)f.glass.material.depthWrite=true;floors.push(f);}
 // one furnished-with-nothing floor, placed where it is needed
 const rl={lmT:L.int.t,lmS:L.int.s,s0T:L.intsun_0.t,s0S:L.intsun_0.s,s1T:L.intsun_1.t,s1S:L.intsun_1.s,bulbT:L.intlamp.t,bulbS:L.intlamp.s},one=(lifts,x)=>{const g=geometry(H.int,{inst:true});g.setAttribute('lift',new T.InstancedBufferAttribute(new Float32Array(lifts),1));g.instanceCount=lifts.length;const o=mesh(g,material(SH.SOLID,{HOUSE:1,FLOORS:1,ROOMS:1},H.int,{...rl,far1:{value:lifts[0]},xray:{value:x}}),{cast:x?null:'room'});o.visible=false;return o;};
 room=one([0],0);const all=[];for(let k=2;k<=plan.FLOORS;k++)all.push(Zf(k));xrooms=one(all,1);
 const pool={poolT:U.poolT};for(const k of ['ground','street'])mesh(geometry(H[k]),material(SH.SOLID,{TRI:1,GROUND:1,...(k==='street'?{STREET:1}:{})},H[k],{lmT:L.ground.t,lmS:L.ground.s}),{order:.2});mesh(geometry(H.land),material(SH.SOLID,{TRI:1,LAND:1},H.land),{order:.3});mesh(geometry(H.town),material(SH.SOLID,{TRI:1,TOWN:1},H.town),{cast:'wide'});for(const k of ['h0','h1','h2','h3','post','carf'])mesh(geometry(H[k],{inst:H.inst[k]}),material(SH.SOLID,{TRI:1,INST:1,...(k==='carf'?{}:{MODEL:1})},H[k]),{cast:k==='post'?null:'wide'});mesh(geometry(H.props),material(SH.SOLID,{TRI:1,VC:1},H.props,{},{side:T.FrontSide}),{cast:'far'});mesh(geometry(H.lights),material(SH.SOLID,{TRI:1,EMIT:1},H.lights));mesh(geometry(H.car,{inst:H.inst.car}),material(SH.SOLID,{TRI:1,VC:1,INST:1},H.car),{cast:'far'});
 for(const k of ['t0','t1','b2','b3','b4','t2','t3'])mesh(geometry(H[k],{inst:H.inst[k],leaf:true}),material(SH.LEAF,{LEAF:1,INST:1},H[k],{},{side:T.DoubleSide,alphaToCoverage:true}),{cast:k==='t2'||k==='t3'?'wide':'far'});
 growPacks();
 // sea and sky
 {const xs=[-9000,-5000,-2600,-1500,-900,-560,-360,-240,-170,-130,-105,-90,-80,-72,-66,-60,-52,-30,60,320],zs=[-9000,-5000,-3000,-2000,-1400,-1000,-700,-480,-320,-210,-140,-90,-55,-25,0,25,55,90,140,210,320,480,700,1000,1400,2000,3000,5000,9000],p=[],i=[];for(const z of zs)for(const x of xs)p.push(x,z);const w=xs.length;for(let a=0;a<zs.length-1;a++)for(let b=0;b<w-1;b++){const q=a*w+b;i.push(q,q+w,q+1,q+1,q+w,q+w+1);}const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(p),2));g.setIndex(i);g.boundingSphere=new T.Sphere(new T.Vector3(),1e5);const o=new T.Mesh(g,new T.RawShaderMaterial({glslVersion:T.GLSL3,vertexShader:SH.SEAV,fragmentShader:SH.SEA,uniforms:U,transparent:true}));o.frustumCulled=false;o.renderOrder=.5;scene.add(o);M.sea=o;}
 {const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array([-1,-1,3,-1,-1,3]),2));g.boundingSphere=new T.Sphere(new T.Vector3(),1e5);const o=new T.Mesh(g,new T.RawShaderMaterial({glslVersion:T.GLSL3,vertexShader:SH.SKYV,fragmentShader:SH.SKY,uniforms:U,depthWrite:false}));o.frustumCulled=false;o.renderOrder=.4;const m4=new T.Matrix4();o.onBeforeRender=(r,q,c)=>{m4.copy(c.matrixWorldInverse);m4.elements[12]=m4.elements[13]=m4.elements[14]=0;U.inv.value.multiplyMatrices(c.projectionMatrix,m4).invert();};scene.add(o);M.sky=o;}
 // lifts for the x-ray
 {const m=new T.MeshBasicMaterial({color:0xffb25a,transparent:true,opacity:.95});M.lifts=[];for(const s of [1,-1])for(const r of plan.rooms.filter(r=>r[1].startsWith('Лифт'))){const o=new T.Mesh(new T.BoxGeometry(r[4]-r[2]-.3,2.3,r[5]-r[3]-.3),m);o.position.set((r[2]+r[4])/2-plan.D/2,0,-s*(r[3]+r[5])/2);o.visible=false;o.renderOrder=4;o.userData.ph=M.lifts.length*2.3;scene.add(o);M.lifts.push(o);}}
 {const q=[-1,-1,1,-1,1,1,-1,1],ins=(rows,vs,fs,order,dt)=>{const g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(q),2));g.setIndex([0,2,1,0,3,2]);g.setAttribute('at',new T.InstancedBufferAttribute(new Float32Array(rows.flat()),4));g.instanceCount=rows.length;g.boundingSphere=new T.Sphere(new T.Vector3(),1e5);const o=new T.Mesh(g,new T.RawShaderMaterial({glslVersion:T.GLSL3,vertexShader:vs,fragmentShader:fs,uniforms:U,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,polygonOffset:dt,polygonOffsetFactor:-2,polygonOffsetUnits:-40}));o.frustumCulled=false;o.renderOrder=order;scene.add(o);return o;};
  const tip_=p=>[p[0]+Math.cos(p[3])*1.35,p[1],p[2]+Math.sin(p[3])*1.35];const S_=H.posts.map(p=>[p[0]+Math.cos(p[3])*1.35,p[1]+Math.sin(p[3])*1.35]);
  M.night_=[ins(S_.map(p=>[p[0],.13,-p[1],11.5]),SH.POOLV,SH.POOL,2.2,true),ins([...S_.map(p=>[p[0],7.5,-p[1],1.7]),...H.lamps.map(([x,y])=>[x+(x<0||x>50?.45:.16),4.3,-y-(x<0||x>50?0:.4),1.1])],SH.HALOV,SH.HALO,6,false)];}
 // pools of lamp light on the ground
 {const c=document.createElement('canvas');c.width=528;c.height=512;const g=c.getContext('2d');g.globalCompositeOperation='lighter';g.fillStyle='#000';g.fillRect(0,0,528,512);const spot=(x,z,r,a)=>{const X=(x+46)*4,Y=(z+64)*4,q=g.createRadialGradient(X,Y,0,X,Y,r*4);q.addColorStop(0,`rgba(255,255,255,${a})`);q.addColorStop(.35,`rgba(255,255,255,${a*.38})`);q.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=q;g.fillRect(X-r*4,Y-r*4,r*8,r*8);};for(const [x,y] of H.lamps)spot(x+(x<0||x>50?.45:.2),-y,8.5,.62);for(let z=-28;z<29;z+=4){spot(-9.5,z,6,.30);}for(const z of [-7.3,7.3])spot(10.5,z,7,.7);
  const t=new T.CanvasTexture(c);t.flipY=false;t.colorSpace=T.NoColorSpace;U.poolT.value=t;}
 state=new T.DataTexture(new Uint8Array(128*4),128,1,T.RGBAFormat);state.needsUpdate=true;U.stT.value=state;
 for(const [k,s,hw] of [['far_',small?2048:4096,0],['near_',small?1024:2048,0],['wide_',small?1024:2048,0]]){const rt=new T.WebGLRenderTarget(s,s,{depthBuffer:true,format:T.RedFormat,type:T.UnsignedByteType});rt.depthTexture=new T.DepthTexture(s,s,T.UnsignedIntType);rt.depthTexture.compareFunction=T.LessEqualCompare;rt.depthTexture.minFilter=rt.depthTexture.magFilter=T.LinearFilter;U[k].value=rt.depthTexture;M[k]=rt;}
}
// bare bulbs of the chosen flat
let bulbs=null;function hangBulbs(f){bulbs?.removeFromParent();bulbs=new T.Group();const m=new T.MeshBasicMaterial({color:0xfff0d2}),c=new T.MeshBasicMaterial({color:0x15181a}),d=new T.MeshBasicMaterial({color:0x8d8a84});for(const r of plan.rooms){if(r[0]!==f.t)continue;const w=r[4]-r[2],h=r[5]-r[3],k=Math.min(w,h)<2.2?Math.max(1,Math.round(Math.max(w,h)/4.5)):1,dark=/Прих|Сан|Туал|Гард|Корид/.test(r[1]);for(let q=0;q<k;q++){const x=r[2]+w*(w>h?(q+.5)/k:.5)-plan.D/2,z=-(f.s?-1:1)*(r[3]+h*(h>=w?(q+.5)/k:.5)),y=Zf(f.k),b=new T.Mesh(new T.SphereGeometry(.045,16,12),dark?m:d);b.position.set(x,y+2.42,z);b.userData.day=dark;const s=new T.Mesh(new T.CylinderGeometry(.006,.006,.5,5),c);s.position.set(x,y+2.74,z);const p=new T.Mesh(new T.CylinderGeometry(.02,.024,.07,10),c);p.position.set(x,y+2.49,z);bulbs.add(b,s,p);}}bulbs.userData={on:m,off:d};bulbs.renderOrder=0;scene.add(bulbs);bulbs.updateMatrixWorld(true);}
let state;
// ------------------------------------------------------------------ sun and shadows
const scam=new T.OrthographicCamera(),BIAS=new T.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);let hour=9.6,shadowDirty=true;
function drawShadow(rt,mat,cx,cy,cz,half,depth,kinds){
 const s=U.sun.value,y=Math.max(s.y,.035);scam.left=scam.bottom=-half;scam.right=scam.top=half;scam.near=0;scam.far=depth*2;scam.position.set(cx+s.x*depth,cy+y*depth,cz+s.z*depth);scam.up.set(0,1,0);scam.lookAt(cx,cy,cz);scam.updateMatrixWorld(true);scam.updateProjectionMatrix();mat.value.multiplyMatrices(BIAS,scam.projectionMatrix).multiply(scam.matrixWorldInverse);
 const hid=[];for(const o of scene.children)hid.push([o,o.visible]);for(const o of scene.children)o.visible=false;
 for(const [o,m,d,k] of shadowers)if(kinds.includes(k)&&hid.find(h=>h[0]===o)[1]){o.visible=true;o.material=d;}
 R.setRenderTarget(rt);R.clear();R.render(scene,scam);R.setRenderTarget(null);for(const [o,m] of shadowers)o.material=m;for(const [o,v] of hid)o.visible=v;
}
const nearBox=new T.Vector4(0,10,0,12);let nearOn=false;
function shadows(){fullPacks();if(U.sun.value.y>-.02||!M.nearOnce){drawShadow(M.far_,U.farM,18,8,0,86,170,['house','room','far','wide']);drawShadow(M.wide_,U.wideM,110,10,0,430,700,['house','far','wide']);if(nearOn||!M.nearOnce)M.nearOnce=1,drawShadow(M.near_,U.nearM,nearBox.x,nearBox.y,nearBox.z,nearBox.w,60,['house','room']);}U.shp.value.set(1,nearOn?1:0);shadowDirty=false;}
let skyNow=null;
function setHour(h){hour=h;const s=sunAt(h,plan);U.sun.value.copy(s);skyNow?.tex.dispose();const k=skyNow=makeSky(s);U.skyT.value=k.tex;U.west.value.copy(k.west);U.east.value.copy(k.east);U.sunE.value.copy(k.sunE);
 const up=Math.max(s.y,0),E=k.sunE.clone().multiplyScalar(up/Math.PI),S=k.west.clone().add(k.east).multiplyScalar(.5);U.gnd.value.set((E.x+S.x*.12)*.40,(E.y+S.y*.12)*.35,(E.z+S.z*.12)*.27);
 const lum=v=>v.x*.2126+v.y*.7152+v.z*.0722;M.lum=lum(E)*.62+lum(k.sunE)*.05+lum(S)*.55;M.night=T.MathUtils.smoothstep(-s.y,-.085,.07);
 // bounced sun: blend the two nearest baked hours
 const q=plan.hours,w=[0,0,0,0,0,0];if(h<=q[0])w[0]=1;else if(h>=q[5])w[5]=1;else for(let i=0;i<5;i++)if(h>=q[i]&&h<=q[i+1]){const t=(h-q[i])/(q[i+1]-q[i]);w[i]=1-t;w[i+1]=t;}U.w0.value.set(w[0],w[1],w[2]);U.w1.value.set(w[3],w[4],w[5]);shadowDirty=true;if(probes.length)askFilm();
 const mm=Math.round(h*60),t=String(mm/60|0).padStart(2,'0')+':'+String(mm%60).padStart(2,'0');$('#clock').textContent=t;$('#hour').value=h;}
// ------------------------------------------------------------------ camera
const orb={yaw:2.42,pitch:.20,dist:128,tx:-4,ty:13,tz:0},goal={...orb},eye={x:0,y:0,z:0,yaw:0,pitch:0},HOME={yaw:2.42,pitch:.20,dist:128,tx:-4,ty:13,tz:0};
let mode='home',fly=null,open=0,lift=0,liftGoal=0,sel=null,ghostGoal=0,exposure=0,W=1,HH=1,fov=38;
function orbitCam(o,out){const c=Math.cos(o.pitch);out.position.set(o.tx+Math.sin(o.yaw)*-c*o.dist*-1,o.ty+Math.sin(o.pitch)*o.dist,o.tz+Math.cos(o.yaw)*c*o.dist);out.lookAt(o.tx,o.ty,o.tz);}
function eyeCam(e,out){out.position.set(e.x,e.y,e.z);out.rotation.set(e.pitch,e.yaw,0,'YXZ');}
// the camera passes over the neighbours, never through them
let HB=null;function over(){if(!HB){HB=[];const z=[[46,13,17],[33,14,31],[23,18,43],[13,11,9]];for(let i=0;i<4;i++){const f=arr(H.inst['h'+i],5);for(let j=0;j<f.length;j+=5){const t=Math.abs(Math.sin(f[j+3]))>.5;HB.push([f[j],f[j+2],z[i][t?1:0]/2,z[i][t?0:1]/2,z[i][2]]);}}}
 const c=Math.cos(goal.pitch)*goal.dist,x=goal.tx+Math.sin(goal.yaw)*c,z=goal.tz+Math.cos(goal.yaw)*c;let top=0;for(const b of HB){const d=Math.max(Math.abs(x-b[0])-b[2],Math.abs(z-b[1])-b[3],0);if(d<16)top=Math.max(top,b[4]+5-d*.6);}return top>goal.ty?Math.asin(Math.min(.95,(top-goal.ty)/goal.dist)):0;}
const wide=()=>W/HH<1?clamp(1/(W/HH)*.62+.38,1,1.75):1;
function goHome(){Object.assign(goal,HOME,{dist:HOME.dist*wide()});}
// ------------------------------------------------------------------ flats
const T_=['A','B','C','D','E','G'],flatId=(k,s,t)=>1+(k-2)*12+s*6+T_.indexOf(t),flatOf=id=>({id,k:((id-1)/12|0)+2,s:((id-1)%12)/6|0,t:T_[(id-1)%6]}),NUM=f=>f.s*(plan.FLOORS-1)*6+(f.k-2)*6+T_.indexOf(f.t)+1;
const SOLD=id=>((id*7919+13)%97)%7===3;   // invented, only to show how it looks
const NX=plan=>plan.D/2;
const sgn=s=>s===0?1:-1,wx=x=>x-plan.D/2,wz=(s,y)=>-sgn(s)*y;
function centre(f){const r=plan.rooms.filter(r=>r[0]===f.t);let a=1e9,b=1e9,c=-1e9,d=-1e9;for(const q of r){a=Math.min(a,q[2]);b=Math.min(b,q[3]);c=Math.max(c,q[4]);d=Math.max(d,q[5]);}return{x:wx((a+c)/2),z:wz(f.s,(b+d)/2),w:c-a,l:d-b};}
const filter={rooms:null,type:null,side:null};
// turn the house so that what was asked for is in sight
function face(){const sides=new Set(T_.filter(t=>(!filter.rooms||plan.flats[t].n===filter.rooms)&&(!filter.side||plan.flats[t].side===filter.side)).map(t=>plan.flats[t].side));auto=0;if(sides.size!==1)return;const w=sides.has('w');goal.yaw=w?-Math.PI/2+.55:Math.PI/2+.75;near2pi();}
const match=f=>(!filter.rooms||plan.flats[f.t].n===filter.rooms)&&(!filter.type||f.t===filter.type)&&(!filter.side||plan.flats[f.t].side===filter.side);
function paint(){const d=state.image.data,choosing=mode==='pick'&&!open;for(let id=1;id<=96;id++){const f=flatOf(id),on=choosing&&match(f)&&!SOLD(id);d[id*4]=on?255:0;d[id*4+1]=choosing&&sel&&sel.id===id?255:0;}state.needsUpdate=true;U.flatSel.value=open?(sel?T_.indexOf(sel.t)+1:0):choosing?1:0;}
// draw the plan of a flat as a small picture
function planSVG(t,big,mirror){const rs=plan.rooms.filter(r=>r[0]===t),by=plan.bays[t],xs=[...rs.map(r=>r[2]),...rs.map(r=>r[4])],ys=[...rs.map(r=>r[3]),...rs.map(r=>r[5])];let x0=Math.min(...xs)-.35,x1=Math.max(...xs)+.35,y0=Math.min(...ys)-.2,y1=Math.max(...ys)+.35;const w=by[0]==='w';if(w)x0=-plan.DEEP-.15;else x1=plan.D+plan.DEEP+.15;
 // sea on top of the picture for the western flats, the yard for the eastern ones
 const X=y=>mirror?y1-y:y-y0,Y=x=>w?x-x0:x1-x,rc=(a,b,c,d,s)=>`<rect x="${Math.min(X(b),X(d)).toFixed(2)}" y="${Math.min(Y(a),Y(c)).toFixed(2)}" width="${Math.abs(X(d)-X(b)).toFixed(2)}" height="${Math.abs(Y(c)-Y(a)).toFixed(2)}" ${s}/>`;
 let s=`<svg class="plan" viewBox="-.1 -.1 ${(y1-y0+.2).toFixed(2)} ${(x1-x0+.2).toFixed(2)}" role="img" aria-label="План квартиры">`;const W0=w?rc(0,y0+.2-.1,Math.max(...xs)+.1,y1-.35+.1,'fill="#3a454b"'):rc(Math.min(...xs)-.1,y0+.1,plan.D,y1-.25,'fill="#3a454b"');
 s+=W0+(w?rc(-plan.DEEP-.1,by[1]-.12,0,by[2]+.12,'fill="#3a454b"')+rc(-plan.DEEP,by[1],0,by[2],'fill="#dfe9ec"'):rc(plan.D,by[1]-.12,plan.D+plan.DEEP+.1,by[2]+.12,'fill="#3a454b"')+rc(plan.D,by[1],plan.D+plan.DEEP,by[2],'fill="#dfe9ec"'));
 for(const r of rs)s+=rc(r[2],r[3],r[4],r[5],`fill="${/Сан|Туал/.test(r[1])?'#e3edf0':/Прих|Корид|Гард/.test(r[1])?'#f3ece2':'#fffaf2'}"`);
 for(const o of plan.open){const mx=(o[1]+o[3])/2,my=(o[2]+o[4])/2,near=rs.some(r=>mx>r[2]-.4&&mx<r[4]+.4&&my>r[3]-.4&&my<r[5]+.4);if(near)s+=rc(o[1],o[2],o[3],o[4],`fill="${o[0]==='win'||o[0]==='slide'?'#7fb7cc':o[0]==='entry'?'#b5723c':'#fffaf2'}"`);}
 if(big)for(const r of rs){const a=(r[4]-r[2])*(r[5]-r[3]);if(a<2)continue;const cx=(X(r[3])+X(r[5]))/2,cy=(Y(r[2])+Y(r[4]))/2,wd=r[5]-r[3],fs=clamp(wd*.105,.22,.40);s+=`<text x="${cx.toFixed(2)}" y="${(cy-.05).toFixed(2)}" font-size="${fs.toFixed(2)}" text-anchor="middle" fill="#26343b">${wd<2.0?({Гардеробная:'Гард.',Санузел:'С/у',Туалет:'Туал.',Коридор:'Кор.'}[r[1]]||r[1]):r[1]}</text><text x="${cx.toFixed(2)}" y="${(cy+fs*1.05).toFixed(2)}" font-size="${fs.toFixed(2)}" text-anchor="middle" fill="#6b7a80">${a.toFixed(1).replace('.',',')}</text>`;}
 return s+'</svg>';}
const ru=n=>String(n).replace('.',','),ROOMS={1:'1-комнатная',2:'2-комнатная',3:'3-комнатная'},SIDE={w:'на море',e:'во двор'};
function panel(){
 const p=$('#panel'),b=$('#body');p.hidden=mode!=='pick';document.body.classList.toggle('picking',mode==='pick');if(mode!=='pick')return;
 if(!sel){
  const list=T_.filter(t=>(!filter.rooms||plan.flats[t].n===filter.rooms)&&(!filter.side||plan.flats[t].side===filter.side)).sort((a,c)=>plan.flats[a].total-plan.flats[c].total);
  b.innerHTML=`<h2>Квартиры</h2><div class="chips" role="group" aria-label="Число комнат">${[1,2,3].map(n=>`<button data-rooms="${n}" class="${filter.rooms===n?'on':''}">${n} ${n===1?'комната':'комнаты'}</button>`).join('')}</div><div class="chips" role="group" aria-label="Вид из окон"><button data-side="w" class="${filter.side==='w'?'on':''}">Вид на море</button><button data-side="e" class="${filter.side==='e'?'on':''}">Вид во двор</button></div>
  <div class="cards">${list.map(t=>{const q=plan.flats[t];let free=0;for(let i=1;i<=96;i++){const f=flatOf(i);if(f.t===t&&!SOLD(i))free++;}return `<button class="card" data-type="${t}">${planSVG(t)}<span><b>${ROOMS[q.n]}</b><strong>${ru(q.total)} м²</strong><small>${SIDE[q.side]} · свободно ${free}</small></span></button>`;}).join('')}</div>`;
 }else{
  const q=plan.flats[sel.t],fl=[];for(let k=plan.FLOORS;k>=2;k--)fl.push(k);
  b.innerHTML=`<button class="back" data-back aria-label="Ко всем квартирам">${icon('left')}Все квартиры</button><h2>${ROOMS[q.n]}, ${ru(q.total)} м²</h2><p class="sub">Квартира ${NUM(sel)} · ${sel.k} этаж · ${sel.s?'секция Б':'секция А'} · ${SIDE[q.side]}</p>
  <div class="row"><span>Этаж</span><div class="chips floors">${fl.map(k=>`<button data-floor="${k}" class="${k===sel.k?'on':''}" ${SOLD(flatId(k,sel.s,sel.t))?'disabled title="Продана"':''}>${k}</button>`).join('')}</div></div>
  <div class="row"><span>Секция</span><div class="chips"><button data-sec="0" class="${sel.s===0?'on':''}">А</button><button data-sec="1" class="${sel.s===1?'on':''}">Б</button></div></div>
  ${planSVG(sel.t,true,sel.s===1?plan.bays[sel.t][0]==='w':plan.bays[sel.t][0]==='e')}<p class="sub">Жилая ${ru(q.living)} м² · потолки ${ru(plan.TOP.toFixed(1))} м · черновая отделка</p>
  <div class="acts"><button class="main" data-enter>${icon('door')}Войти</button><button class="ghost" data-floorview>${open?'Собрать дом':'Показать этаж'}</button></div>`;
 }
 b.scrollTop=0;
}
function choose(f,stay){sel=f;panel();paint();if(f&&open)showFloor();else if(f&&!stay){const c=centre(f),w=plan.flats[f.t].side==='w';Object.assign(goal,{yaw:w?-Math.PI/2+.42*sgn(f.s)*-1:Math.PI/2+.42*sgn(f.s),pitch:.16,dist:54*wide(),tx:w?-6:6,ty:Zf(f.k)+1,tz:c.z*.8});near2pi();}sheet();}
function near2pi(){while(goal.yaw-orb.yaw>Math.PI)goal.yaw-=2*Math.PI;while(goal.yaw-orb.yaw<-Math.PI)goal.yaw+=2*Math.PI;}
// on a phone the panel covers the lower half, on a computer the right side: the picture moves aside
let shiftX=0,shiftY=0;function sheet(){}
function showFloor(){open=sel.k;liftGoal=1;const c=centre(sel),w=plan.flats[sel.t].side==='w';room.geometry.attributes.lift.setX(0,Zf(open));room.geometry.attributes.lift.needsUpdate=true;room.material.uniforms.far1.value=Zf(open);room.visible=true;U.doll.value=1;Object.assign(goal,{yaw:(w?-1:1)*(Math.PI/2-.0)+(w?.34:-.34)*sgn(sel.s)*-1,pitch:1.0,dist:(plan.flats[sel.t].n===3?27:22)*wide(),tx:c.x,ty:Zf(open)+.6,tz:c.z});near2pi();glassMode();paint();panel();shadowDirty=true;}
function closeFloor(){if(!open)return;liftGoal=0;closing=true;paintLater=true;}
let closing=false,paintLater=false;
function glassMode(){for(const f of floors)if(f.glass){const c=f.k===open||mode==='walk'&&f.k===sel?.k;f.glass.material.uniforms.clear.value=c?1:0;f.glass.material.depthWrite=!c;f.glass.renderOrder=c?2:1;}}
function xray(on){ghostGoal=on?1:0;$('#rx').classList.toggle('on',on);if(on){if(mode==='pick'){leavePick();}if(goal.dist<90)goHome(),near2pi();goal.pitch=Math.min(goal.pitch,.5);xrooms.visible=true;for(const g of ghosts)g.visible=true;for(const l of M.lifts)l.visible=true;}}
function leavePick(){sel=null;filter.type=null;if(open)closeFloor();mode='home';panel();paint();$('#flats').classList.remove('on');}
function startPick(){xray(false);mode='pick';sel=null;$('#flats').classList.add('on');panel();paint();if(orb.dist<60)goHome();}
// ------------------------------------------------------------------ walking
let walkRects=[];const RAD=.22;
function enter(){
 const f=sel,s=f.s,z=Zf(f.k);walkRects=[];const add=(a,b,c,d)=>walkRects.push([wx(a),Math.min(wz(s,b),wz(s,d)),wx(c),Math.max(wz(s,b),wz(s,d))]);for(const r of plan.rooms)if(r[0]===f.t)add(r[2],r[3],r[4],r[5]);
 const rs=plan.rooms.filter(r=>r[0]===f.t),inR=(x,y)=>rs.some(r=>x>r[2]-.06&&x<r[4]+.06&&y>r[3]-.06&&y<r[5]+.06);
 for(const o of plan.open){if(o[0]!=='door'&&o[0]!=='slide')continue;const mx=(o[1]+o[3])/2,my=(o[2]+o[4])/2,al=o[3]-o[1]<.4;if(al?inR(o[1]-.03,my)&&inR(o[3]+.03,my)||o[0]==='slide'&&(inR(o[1]-.03,my)||inR(o[3]+.03,my)):inR(mx,o[2]-.03)&&inR(mx,o[4]+.03))add(o[1]-(al?.02:0),o[2]-(al?0:.02),o[3]+(al?.02:0),o[4]+(al?0:.02));}
 const b=plan.bays[f.t];b[0]==='w'?add(-plan.DEEP+.16,b[1],.02,b[2]):add(plan.D-.02,b[1],plan.D+plan.DEEP-.16,b[2]);
 const big=rs.find(r=>r[1]==='Кухня-гостиная'||r[1]==='Комната'),w=b[0]==='w';const px=wx(w?big[4]-.75:big[2]+.75),pz=wz(s,(big[3]+big[5])/2);
 const to={x:px,y:z+1.62,z:pz,yaw:w?Math.PI/2:-Math.PI/2,pitch:-.02};
 if(open){open=0;liftGoal=0;closing=true;}
 const from=cam.position.clone(),q0=cam.quaternion.clone(),c2=new T.PerspectiveCamera();eyeCam(to,c2);const out=new T.Vector3(w?-26:26,z+4,pz);
 mode='fly';panel();for(const id of ['nav'])$('#'+id).hidden=true;
 fly={t:0,d:2.6,from,q0,mid:out,to:new T.Vector3(to.x,to.y,to.z),q1:c2.quaternion.clone(),end(){mode='walk';Object.assign(eye,to);nearBox.set(centre(f).x,z+1.4,centre(f).z,10.5);nearOn=true;shadowDirty=true;$('#inside').hidden=false;$('#where').hidden=false;document.body.classList.add('walking');tip(coarse?'Левый круг: ходьба. Тяните экран: обзор':'W A S D: ходьба. Тяните мышью: обзор');}};
 room.geometry.attributes.lift.setX(0,z);room.geometry.attributes.lift.needsUpdate=true;room.material.uniforms.far1.value=z;room.visible=true;hangBulbs(f);glassModeWalk(f.k);
}
function glassModeWalk(k){for(const f of floors)if(f.glass){const c=f.k===k;f.glass.material.uniforms.clear.value=c?1:0;f.glass.material.depthWrite=!c;f.glass.renderOrder=c?2:1;}U.flatSel.value=0;}
function leaveFlat(){
 const c=centre(sel),w=plan.flats[sel.t].side==='w';mode='fly';nearOn=false;$('#inside').hidden=true;$('#where').hidden=true;document.body.classList.remove('walking');keys.clear();
 Object.assign(goal,{yaw:w?-Math.PI/2-.42*sgn(sel.s):Math.PI/2+.42*sgn(sel.s),pitch:.18,dist:72*wide(),tx:w?-6:6,ty:Zf(sel.k)+1,tz:c.z*.7});Object.assign(orb,goal);const t=new T.PerspectiveCamera();orbitCam(orb,t);t.updateMatrixWorld();
 fly={t:0,d:2.2,from:cam.position.clone(),q0:cam.quaternion.clone(),mid:new T.Vector3(w?-24:24,Zf(sel.k)+3,cam.position.z),to:t.position.clone(),q1:t.quaternion.clone(),end(){mode='pick';room.visible=false;bulbs?.removeFromParent();U.doll.value=0;glassMode();panel();paint();$('#nav').hidden=false;shadowDirty=true;}};
}
const okAt=(x,z)=>walkRects.some(r=>x>=r[0]&&x<=r[2]&&z>=r[1]&&z<=r[3]);
const free=(x,z)=>{for(let i=0;i<8;i++){const a=i*Math.PI/4;if(!okAt(x+Math.cos(a)*RAD,z+Math.sin(a)*RAD))return false;}return okAt(x,z);};
const roomAt=()=>{const s=sel.s,x=eye.x+plan.D/2,y=-eye.z*sgn(s);const r=plan.rooms.find(r=>r[0]===sel.t&&x>=r[2]&&x<=r[4]&&y>=r[3]&&y<=r[5]);return r?`${r[1]} · ${ru(((r[4]-r[2])*(r[5]-r[3])).toFixed(1))} м²`:(x<0||x>plan.D)?`Лоджия · ${ru(((plan.bays[sel.t][2]-plan.bays[sel.t][1])*(plan.DEEP-.16)).toFixed(1))} м²`:null;};
const keys=new Set(),stick={x:0,y:0,id:null};
// ------------------------------------------------------------------ frame
let last=0,ratio=1,slow=0,frames=0,vel=0,busy=0,labelsOn=false;
function size(){W=innerWidth;HH=innerHeight;ratio=Math.min(devicePixelRatio||1,small?1.6:1.5);R.setPixelRatio(ratio*scaleNow);R.setSize(W,HH,false);}
let scaleNow=1;
function frame(now){
 requestAnimationFrame(frame);if(document.hidden)return;let dt=Math.min((now-last)/1000,.08);last=now;step(dt);draw();tune(dt);}
let lockScale=0;const avgT=[];function tune(dt){if(lockScale)return;avgT.push(dt);if(avgT.length<40)return;const m=avgT.slice().sort((a,b)=>a-b)[20];avgT.length=0;if(m>.024&&scaleNow>.55){scaleNow=Math.max(.55,scaleNow*.86);size();}else if(m<.0135&&scaleNow<1&&++slow>4){slow=0;scaleNow=Math.min(1,scaleNow*1.08);size();}}
function step(dt){
 U.time.value+=dt;
 if(fly){fly.t=Math.min(1,fly.t+dt/fly.d);const t=ease(fly.t),a=1-t,p=cam.position;for(const k of ['x','y','z'])p[k]=a*a*fly.from[k]+2*a*t*fly.mid[k]+t*t*fly.to[k];cam.quaternion.slerpQuaternions(fly.q0,fly.q1,ease(clamp(fly.t*1.25-.12,0,1)));if(fly.t===1){const f=fly;fly=null;f.end();}}
 else if(mode==='walk'){
  let f=(keys.has('w')?1:0)-(keys.has('s')?1:0)-stick.y,s=(keys.has('d')?1:0)-(keys.has('a')?1:0)+stick.x;const l=Math.hypot(f,s);if(l>1){f/=l;s/=l;}const v=1.75*dt,sn=Math.sin(eye.yaw),cs=Math.cos(eye.yaw),dx=(-sn*f+cs*s)*v,dz=(-cs*f-sn*s)*v;
  if(free(eye.x+dx,eye.z+dz)){eye.x+=dx;eye.z+=dz;}else if(free(eye.x+dx,eye.z))eye.x+=dx;else if(free(eye.x,eye.z+dz))eye.z+=dz;
  const q=(keys.has('q')?1:0)-(keys.has('e')?1:0);eye.yaw+=q*dt*1.6;eyeCam(eye,cam);const r=roomAt();if(r)$('#where').textContent=r;
 }else{
  if(auto>0&&mode==='home'&&!ghostGoal)goal.yaw+=dt*.045;const k=1-Math.exp(-dt*(open?4.5:4)),need=over();for(const q in orb)orb[q]+=((q==='pitch'?Math.max(goal.pitch,need):goal[q])-orb[q])*k;orbitCam(orb,cam);
 }
 lift+=(liftGoal-lift)*(1-Math.exp(-dt*3.2));if(Math.abs(lift-liftGoal)<.004)lift=liftGoal;
 const ko=open||lastOpen;if(open)lastOpen=open;for(const f of floors){const up=ko&&f.k>ko&&lift>0;f.rise.value=up?lift*46:0;const vis=!(up&&lift>.93);for(const o of [f.solid,f.glass])if(o&&o.visible!==vis){o.visible=vis;shadowDirty=true;}}
 if(closing&&lift<.02){closing=false;if(!open){if(mode!=='walk'&&mode!=='fly'){room.visible=false;}U.doll.value=0;open=0;lastOpen=0;glassMode();if(mode==='walk'||mode==='fly')glassModeWalk(sel.k);paint();panel();}lift=0;shadowDirty=true;}
 if(closing&&!open&&U.doll.value&&(mode==='fly'))U.doll.value=lift>.4?1:0;
 const g=U.ghost.value;U.ghost.value+=(ghostGoal-g)*(1-Math.exp(-dt*4));if(Math.abs(U.ghost.value-ghostGoal)<.01){U.ghost.value=ghostGoal;}U.xr.value=U.ghost.value;const gh=U.ghost.value>0;if(!gh&&xrooms.visible){xrooms.visible=false;for(const x of ghosts)x.visible=false;for(const l of M.lifts)l.visible=false;}
 if(gh)for(const l of M.lifts){const h=Zf(plan.FLOORS)-0;const p=(Math.sin(U.time.value*.22+l.userData.ph)*.5+.5);l.position.y=1.2+p*h;l.updateMatrix();l.updateMatrixWorld(true);}
 // the eye gets used to the room, the window stays readable
 const inn=mode==='walk'||mode==='fly'&&fly&&room.visible&&cam.position.x>-9.6&&cam.position.x<9.6&&Math.abs(cam.position.z)<30;const base=M.base=1.12/(M.lum+.0030)*(1-.86*M.night),want=inn?base*1.55:base;if(bulbs)for(const b of bulbs.children)if(b.userData.day===false)b.material=M.night>.25?bulbs.userData.on:bulbs.userData.off;for(const o of M.night_)o.visible=M.night>.02&&!ghostGoal;{const w=sel&&plan.flats[sel.t].side==='w'?-1:1,f=T.MathUtils.smoothstep(U.sun.value.x*w*Math.min(1,U.sunE.value.x/3),.02,.45),g=(inn&&mode!=='pick')?8.4-5.9*f-M.night*3.0:1;U.gain.value+=(g-U.gain.value)*(1-Math.exp(-dt*3));}exposure=exposure?exposure*Math.pow(want/exposure,1-Math.exp(-dt*3)):want;U.expo.value=exposure;U.inside.value=inn?1:0;U.night.value=M.night*2.1/exposure;{const k=1/(exposure*(inn?U.gain.value:1));U.lampIn.value.set((inn?.30:.10)*k,(inn?.62:.16)*M.night*k,0,0);}
 const fw=mode==='walk'?(W/HH<1?74:62):38;fov+=(fw-fov)*(1-Math.exp(-dt*4));cam.fov=fov;cam.near=mode==='walk'||mode==='fly'?.08:clamp(orb.dist*.022,.5,3);cam.aspect=W/HH;
 // room for the panel
 const pick=mode==='pick'&&!fly,sx=pick&&W>760?.15:0,sy=pick&&W<=760?.235:0;shiftX+=(sx-shiftX)*(1-Math.exp(-dt*5));shiftY+=(sy-shiftY)*(1-Math.exp(-dt*5));cam.setViewOffset(W,HH,W*shiftX,HH*shiftY,W,HH);cam.updateProjectionMatrix();cam.updateMatrixWorld(true);
 labels();
}
let lastOpen=0;
function draw(){if(shadowDirty)shadows();U.wind.value=mode==='home'||mode==='pick'?1:.7;R.info.reset();film();cull(cam);R.setRenderTarget(null);R.clear();R.render(scene,cam);glow();}
// two pictures of the surroundings for the panes, one per long facade; one side of a cube a frame, so nothing stutters
const PS=small?256:512,probes=[];let film_=[],filmAt=0;
function makeProbes(){gl.getExtension('EXT_color_buffer_float');gl.getExtension('EXT_color_buffer_half_float');for(const x of [-15,15]){const rt=new T.WebGLCubeRenderTarget(PS,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter}),c=new T.CubeCamera(.5,9000,rt);c.position.set(x,14,0);c.updateMatrixWorld(true);c.coordinateSystem=R.coordinateSystem;c.updateCoordinateSystem();c.updateMatrixWorld(true);probes.push({rt,c,x});}U.envW.value=probes[0].rt.texture;U.envE.value=probes[1].rt.texture;}
function askFilm(){film_=[];for(let p=0;p<2;p++)for(let f=0;f<6;f++)if(f!==(p?1:0))film_.push([p,f]);filmAt=performance.now()+180;}
function film(all){if(!film_.length||!all&&(performance.now()<filmAt||ghostGoal||U.ghost.value>0||lift>0||fly))return;const hid=[];for(const f of floors)for(const o of [f.solid,f.glass])if(o)hid.push([o,o.visible]);hid.push([room,room.visible]);if(bulbs)hid.push([bulbs,bulbs.visible]);for(const [o] of hid)o.visible=false;
 const keep=[U.expo.value,U.night.value,U.flatSel.value];U.raw.value=1;U.expo.value=M.base;U.night.value=M.night*2.1/M.base;U.flatSel.value=0;
 do{const [p,f]=film_.shift(),q=probes[p],c=q.c.children[f];q.rt.texture.generateMipmaps=!film_.some(v=>v[0]===p);const w=c.matrixWorld;const e={position:new T.Vector3().setFromMatrixPosition(w),quaternion:new T.Quaternion().setFromRotationMatrix(w),fov:f,projectionMatrix:c.projectionMatrix,matrixWorldInverse:c.matrixWorldInverse.copy(w).invert()};packKey='';cull(e);R.setRenderTarget(q.rt,f);R.clear();R.render(scene,c);}while(all&&film_.length);
 R.setRenderTarget(null);U.raw.value=0;U.envX.value=M.base;[U.expo.value,U.night.value,U.flatSel.value]=keep;for(const [o,v] of hid)o.visible=v;packKey='';}
// copies: only those in sight are drawn, the distant ones take a simpler model
const packs={},fr=new T.Frustum(),fm=new T.Matrix4(),sph=new T.Sphere();
const RADI={t0:4,t1:5,t2:5,t3:4,b2:1,b3:1,b4:1.4,car:2.6,carf:2.6,h0:28,h1:26,h2:30,h3:9,post:5},NEARER={t0:['t3',95],t1:['t2',95],car:['carf',85]},LIMIT={b2:260,b3:230,b4:260,post:520};
function pack(k,g){const b=g.attributes.at.data;packs[k]={g,b,src:b.array.slice(),n:b.array.length/5,cap:b.array.length/5};}
function growPacks(){for(const k in NEARER){const [f]=NEARER[k],p=packs[f],add=packs[k].n,na=new Float32Array((p.n+add)*5);na.set(p.src);const b=new T.InstancedInterleavedBuffer(na,5);b.setUsage(T.DynamicDrawUsage);p.g.setAttribute('at',new T.InterleavedBufferAttribute(b,4,0));p.g.setAttribute('extra',new T.InterleavedBufferAttribute(b,1,4));p.b=b;}for(const k in packs)packs[k].b.setUsage(T.DynamicDrawUsage);}
let packKey='';
function fullPacks(){for(const k in packs){const p=packs[k];p.b.array.set(p.src);p.b.needsUpdate=true;p.g.instanceCount=p.n;}packKey='';}
function cull(cam){const e=cam.position,q=cam.quaternion,key=[e.x,e.y,e.z,q.x,q.y,q.z,q.w,cam.fov,shiftX,shiftY].map(v=>v.toFixed(3)).join();if(key===packKey)return;packKey=key;fr.setFromProjectionMatrix(fm.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));const n={};for(const k in packs)n[k]=0;
 for(const k in packs){const p=packs[k],s=p.src,r=RADI[k],lim=LIMIT[k]||1e9,lo=NEARER[k];for(let i=0,o=0;i<p.n;i++,o+=5){const x=s[o],y=s[o+1],z=s[o+2],d=Math.hypot(x-e.x,y-e.y,z-e.z);if(d>lim)continue;sph.center.set(x,y+r*.55,z);sph.radius=r;if(!fr.intersectsSphere(sph))continue;const t=lo&&d>lo[1]?lo[0]:k,a=packs[t].b.array;let w=n[t]++*5;a[w]=x;a[w+1]=y;a[w+2]=z;a[w+3]=s[o+3];a[w+4]=t!==k&&k!=='car'?s[o+4]*1.02:s[o+4];}}
 for(const k in packs){const p=packs[k];p.g.instanceCount=n[k];p.b.needsUpdate=true;}}
// glow and shafts: the finished picture is copied small, blurred and laid back over itself
const post={s:null};{const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array([-1,-1,3,-1,-1,3]),2));g.boundingSphere=new T.Sphere(new T.Vector3(),1e5);const q=new T.Mesh(g);q.frustumCulled=false;const sc=new T.Scene();sc.add(q);const mk=(fs,u,o)=>new T.RawShaderMaterial({glslVersion:T.GLSL3,vertexShader:SH.FULL,fragmentShader:fs,uniforms:u,depthTest:false,depthWrite:false,...o});
 const v=()=>({value:null}),px=()=>({value:new T.Vector2()});Object.assign(post,{q,sc,cam:new T.Camera(),br:mk(SH.BRIGHT,{src:v(),px:px()}),bl:mk(SH.BLUR,{src:v(),px:px()}),mix:mk(SH.GLOW,{src:v(),src2:v(),sp:{value:new T.Vector3()},tint:{value:new T.Vector3()},amt:{value:.2}},{transparent:true,blending:T.CustomBlending,blendSrc:T.OneMinusDstColorFactor,blendDst:T.OneFactor})});}
function glow(){if(post.off)return;if(scaleNow<.8&&M.night<.05){const e=v3.set(0,0,-1).applyQuaternion(cam.quaternion);if(e.dot(U.sun.value)<.6)return;}const w=canvas.width,h=canvas.height;if(post.w!==w||post.h!==h){post.w=w;post.h=h;if(post.id)gl.deleteTexture(post.id);post.rt?.forEach(r=>r.dispose());post.id=rawTexture(gl.TEXTURE_2D,()=>{gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGB8,w,h);wrapMode(gl.TEXTURE_2D,gl.CLAMP_TO_EDGE,false);});post.full=wrap('2d',post.id);const rt=k=>new T.WebGLRenderTarget(Math.max(w/k|0,8),Math.max(h/k|0,8),{depthBuffer:false});post.rt=[rt(4),rt(4),rt(16),rt(16)];}
 R.state.activeTexture(gl.TEXTURE0);R.state.bindTexture(gl.TEXTURE_2D,post.id);gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,w,h);const [a,b,c,d]=post.rt,run=(m,src,to,x,y)=>{m.uniforms.src.value=src;m.uniforms.px?.value.set(x,y);post.q.material=m;R.setRenderTarget(to);R.render(post.sc,post.cam);};
 run(post.br,post.full,a,1/w,1/h);run(post.bl,a.texture,b,1/a.width,0);run(post.bl,b.texture,a,0,1/a.height);run(post.bl,a.texture,c,3/a.width,0);run(post.bl,c.texture,d,0,1.6/c.height);run(post.bl,d.texture,c,1.6/c.width,0);
 const s=v3.copy(U.sun.value).multiplyScalar(4000).add(cam.position).project(cam),f=new T.Vector3();cam.getWorldDirection(f);const vis=f.dot(U.sun.value)>.1&&U.sun.value.y>-.03?Math.max(0,1-Math.max(Math.abs(s.x),Math.abs(s.y),1)+.55)/.55:0;const e=U.sunE.value,m=Math.max(e.x,e.y,e.z,.01),u=post.mix.uniforms;u.sp.value.set(s.x*.5+.5,s.y*.5+.5,Math.max(0,vis));u.tint.value.set(e.x/m,e.y/m,e.z/m);u.src2.value=c.texture;u.amt.value=.16+.34*M.night;run(post.mix,a.texture,null);}
// names and areas over the open floor
const v3=new T.Vector3();function labels(){const box=$('#labels'),on=open&&lift>.75&&mode==='pick'&&sel;if(!on){if(labelsOn){box.innerHTML='';labelsOn=false;box.dataset.k='';}return;}const key=sel.id;if(box.dataset.k!==String(key)){box.dataset.k=key;box.innerHTML='';for(const r of plan.rooms.filter(r=>r[0]===sel.t)){const a=(r[4]-r[2])*(r[5]-r[3]);if(a<4)continue;const e=document.createElement('span');e.innerHTML=`${r[1]}<b>${ru(a.toFixed(1))}</b>`;e.r=r;box.append(e);}labelsOn=true;}
 for(const e of box.children){const r=e.r;v3.set(wx((r[2]+r[4])/2),Zf(open)+.2,wz(sel.s,(r[3]+r[5])/2)).project(cam);e.style.transform=`translate(${((v3.x*.5+.5)*W).toFixed(1)}px,${((-v3.y*.5+.5)*HH).toFixed(1)}px) translate(-50%,-50%)`;}}
// ------------------------------------------------------------------ touch the house
function pickAt(px,py){const o=cam.position,d=v3.set(px/W*2-1,-(py/HH*2-1),.5).unproject(cam).sub(o).normalize().clone(),HX=plan.D/2;let best=null;
 const test=(t,side)=>{if(t<=0||best&&t>best.t)return;const y=o.y+d.y*t,z=o.z+d.z*t,x=o.x+d.x*t;if(y<Zf(2)-.4||y>Zf(plan.FLOORS)+3.3||Math.abs(z)>plan.L+.3||Math.abs(x)>HX+plan.DEEP+.3)return;const k=open||clamp(Math.floor((y+.46-plan.GROUND)/plan.STEP)+2,2,plan.FLOORS),s=z<=0?0:1,n=Math.abs(z);let ty;for(const q of T_){if(plan.flats[q].side!==side)continue;const r=plan.rooms.filter(r=>r[0]===q&&(side==='w'?r[2]<.4:r[4]>plan.D-.4));if(n>=Math.min(...r.map(r=>r[3]))-.15&&n<=Math.max(...r.map(r=>r[5]))+.4)ty=q;}if(ty)best={t,f:flatOf(flatId(k,s,ty))};else best={t,f:null};};
 if(open){const t=(Zf(open)+1-o.y)/d.y;if(t>0){const x=o.x+d.x*t+plan.D/2,z=o.z+d.z*t,s=z<=0?0:1,y=Math.abs(z),r=plan.rooms.find(r=>T_.includes(r[0])&&x>=r[2]-.1&&x<=r[4]+.1&&y>=r[3]-.1&&y<=r[5]+.1);if(r)return flatOf(flatId(open,s,r[0]));}return null;}
 for(const e of [0,plan.DEEP]){test((-HX-e-o.x)/d.x,'w');test((HX+e-o.x)/d.x,'e');}for(const s of [-1,1]){const t=(s*plan.L-o.z)/d.z,x=o.x+d.x*t;if(Math.abs(x)<HX)test(t,x<0?'w':'e');}return best?.f||null;}
// ------------------------------------------------------------------ hands
let auto=1;const ptr=new Map();let moved=0,pinch=0;
canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);ptr.set(e.pointerId,[e.clientX,e.clientY]);if(ptr.size===1)moved=0;auto=0;pinch=0;});
canvas.addEventListener('pointermove',e=>{const p=ptr.get(e.pointerId);if(!p)return;const dx=e.clientX-p[0],dy=e.clientY-p[1];p[0]=e.clientX;p[1]=e.clientY;moved+=Math.abs(dx)+Math.abs(dy);
 if(mode==='walk'){const k=(W/HH<1?.0042:.0030);eye.yaw-=dx*k;eye.pitch=clamp(eye.pitch-dy*k,-1.25,1.25);return;}   // the look follows the hand
 if(fly)return;if(ptr.size===2){const [a,b]=[...ptr.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch)zoom(pinch/d);pinch=d;return;}
 goal.yaw-=dx*.0052;goal.pitch=clamp(goal.pitch+dy*.0042,open?.45:.035,1.45);});
const up=e=>{const had=ptr.delete(e.pointerId);pinch=0;if(had&&!ptr.size&&moved<7&&e.type==='pointerup'&&!fly&&(mode==='pick'||mode==='home')&&!ghostGoal){const f=pickAt(e.clientX,e.clientY);if(f&&!SOLD(f.id)){if(mode==='home'){startPick();}filter.type=null;choose(f);}else if(f){tip('Эта квартира уже продана');}}};
canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);
const zoom=k=>{goal.dist=clamp(goal.dist*k,open?9:26,open?70:260);};
canvas.addEventListener('wheel',e=>{e.preventDefault();auto=0;if(mode==='walk'||fly)return;zoom(Math.exp(e.deltaY*.0011));},{passive:false});
const KEY={KeyW:'w',ArrowUp:'w',KeyS:'s',ArrowDown:'s',KeyA:'a',KeyD:'d',ArrowLeft:'q',ArrowRight:'e',KeyQ:'q',KeyE:'e'};
addEventListener('keydown',e=>{if(e.key==='Escape'){if(mode==='walk')leaveFlat();else if(open)closeFloorNow();else if(mode==='pick')sel?choose(null):leavePick();return;}const k=KEY[e.code];if(k&&e.target.tagName!=='INPUT'){keys.add(k);if(mode!=='walk'){auto=0;if(k==='q')goal.yaw+=.12;if(k==='e')goal.yaw-=.12;}e.preventDefault();}});
addEventListener('keyup',e=>keys.delete(KEY[e.code]));addEventListener('blur',()=>keys.clear());
const st=$('#stick');st.addEventListener('pointerdown',e=>{st.setPointerCapture(e.pointerId);stick.id=e.pointerId;mv(e);});const mv=e=>{if(e.pointerId!==stick.id)return;const r=st.getBoundingClientRect();let x=(e.clientX-r.left)/r.width*2-1,y=(e.clientY-r.top)/r.height*2-1;const l=Math.hypot(x,y);if(l>1){x/=l;y/=l;}stick.x=x;stick.y=y;st.firstElementChild.style.transform=`translate(${x*30}px,${y*30}px)`;};st.addEventListener('pointermove',mv);for(const t of ['pointerup','pointercancel'])st.addEventListener(t,()=>{stick.id=null;stick.x=stick.y=0;st.firstElementChild.style.transform='';});
const SVG={home:'M4 21V8l8-5 8 5v13M9 21v-6h6v6',cube:'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',ray:'M5 4h14v16H5zM9 4v16M15 4v16M9 9h6M9 14h6',sun:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5',left:'M15 5l-7 7 7 7',door:'M6 21V3h12v18M3 21h18M14.5 12v.5',full:'M8 3H3v5M16 3h5v5M21 16v5h-5M8 21H3v-5',help:'M9.2 9a3 3 0 1 1 4.6 2.5c-1.2.8-1.8 1.4-1.8 2.8M12 18v.3',x:'M6 6l12 12M18 6L6 18',map:'M4 4h16v16H4zM4 11h8V4M12 14v6M12 11h3'};
function icon(n){return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${SVG[n]}"/></svg>`;}
for(const e of document.querySelectorAll('[data-icon]')){e.insertAdjacentHTML('afterbegin',icon(e.dataset.icon));if(e.ariaLabel)e.title=e.ariaLabel;}
let tt;function tip(s){const e=$('#tip');e.textContent=s;e.hidden=false;clearTimeout(tt);tt=setTimeout(()=>e.hidden=true,4200);}
function closeFloorNow(){const f=sel;open=0;closeIt();sel=f;panel();const w=plan.flats[f.t].side==='w';Object.assign(goal,{pitch:.16,dist:54*wide(),tx:w?-6:6});}
function closeIt(){liftGoal=0;closing=true;}
closeFloor=function(){open=0;closeIt();};
$('#flats').onclick=()=>{auto=0;mode==='pick'?leavePick():startPick();};$('#rx').onclick=()=>{auto=0;xray(!ghostGoal);};$('#day').onclick=()=>{const p=$('#sunbar');p.hidden=!p.hidden;$('#day').classList.toggle('on',!p.hidden);};$('#sun2').onclick=()=>{const p=$('#sunbar');p.hidden=!p.hidden;};
$('#hour').oninput=e=>setHour(+e.target.value);$('#out').onclick=leaveFlat;$('#shut').onclick=()=>leavePick();$('#see').onclick=()=>{const d=$('#modal');$('#title').textContent=`${ROOMS[plan.flats[sel.t].n]}, ${ru(plan.flats[sel.t].total)} м²`;$('#content').innerHTML=planSVG(sel.t,true,sel.s===1?plan.bays[sel.t][0]==='w':plan.bays[sel.t][0]==='e');d.showModal();};
$('#help').onclick=()=>{$('#title').textContent='Как смотреть';$('#content').innerHTML='<p>Тяните дом пальцем или мышью, чтобы повернуть. Колесо или два пальца приближают.</p><p>Нажмите на окна дома или кнопку «Квартиры», выберите квартиру и войдите внутрь.</p><p>«Рентген» показывает лифты, лестницы и коридоры. «Солнце» двигает время дня: положение солнца настоящее, для 2 августа.</p><p class="note">Проект вымышленный. Номера и статусы квартир условные.</p>';$('#modal').showModal();};
$('#close').onclick=()=>$('#modal').close();$('#modal').onclick=e=>{if(e.target===$('#modal'))$('#modal').close();};$('#expand').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.();if(!document.documentElement.requestFullscreen)$('#expand').hidden=true;$('#homeb').onclick=()=>{if(fly)return;if(mode==='walk')return leaveFlat();if(mode==='pick')leavePick();xray(false);goHome();near2pi();};
$('#body').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;if(d.rooms){filter.rooms=filter.rooms===+d.rooms?null:+d.rooms;panel();paint();face();}else if(d.side){filter.side=filter.side===d.side?null:d.side;panel();paint();face();}else if(d.type){filter.type=d.type;let id;for(let k=6;k<=9&&!id;k++)if(!SOLD(flatId(k,0,d.type)))id=flatId(k,0,d.type);choose(flatOf(id));}else if('back' in d){filter.type=null;if(open)closeFloor();choose(null);goHome();near2pi();}else if(d.floor)choose(flatOf(flatId(+d.floor,sel.s,sel.t)));else if(d.sec){let k=sel.k,s=+d.sec;while(SOLD(flatId(k,s,sel.t)))k=k===9?2:k+1;choose(flatOf(flatId(k,s,sel.t)));}else if('enter' in d)enter();else if('floorview' in d)open?closeFloorNow():showFloor();});
addEventListener('resize',size);
// ------------------------------------------------------------------ go
try{
 prepare();await load();$('#stage').textContent='Почти готово…';await new Promise(r=>setTimeout(r,20));build();makeProbes();size();setHour(9.6);Object.assign(orb,HOME,{dist:HOME.dist*wide()*1.35,yaw:HOME.yaw-.5});goHome();step(.016);shadows();film(true);draw();
 requestAnimationFrame(t=>{last=t;frame(t);});$('#boot').classList.add('gone');setTimeout(()=>$('#boot').remove(),900);window.__ready=1;
}catch(e){console.error(e);$('#stage').textContent='Не получилось загрузить. Обновите страницу.';}
// for the checks
window.__t={scene,R,floors,room,plan,cam,view(x,y,z,yaw,pitch){eyeCam({x,y,z,yaw,pitch},cam);cam.updateMatrixWorld(true);},cost(n=10){const px=new Uint8Array(4),t=[];for(let i=0;i<n;i++){const a=performance.now();draw();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);t.push(performance.now()-a);}return t.sort((a,b)=>a-b)[n>>2];},lock(k){lockScale=k;scaleNow=k;size();},orb,goal,eye,setHour,xray,enter,leaveFlat,startPick,leavePick,showFloor,flatOf,flatId,choose,free,get mode(){return mode},get sel(){return sel},get open(){return open},get lift(){return lift},get fly(){return fly},stop(){auto=0},snap(o){auto=0;Object.assign(goal,o);Object.assign(orb,goal);},look(o){Object.assign(eye,o);},post,info:()=>({calls:R.info.render.calls,tris:R.info.render.triangles,scale:scaleNow,ratio}),SOLD,roomAt};
