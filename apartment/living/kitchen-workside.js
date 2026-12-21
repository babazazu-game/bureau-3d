import * as T from 'three';
import {GLTFLoader} from '../vendor/loaders/GLTFLoader.js';
import {mergeGeometries} from '../vendor/utils/BufferGeometryUtils.js';
import {uniformCode} from './circuits.js?v=20261221-r8';
import {V} from './passage.js?v=20261221-r8';

const resource = f => new URL('./kitchen-assets/'+f,import.meta.url).href;
export async function loadWorkside(){
  const loader=new GLTFLoader(),tex=new T.TextureLoader();
  const quiet=(promise,label)=>promise.catch(err=>{console.warn(label,err);return null});
  const [oven,hob,coffee,wood]=await Promise.all([
    ...['wall-oven','induction-hob','drip-coffee-maker'].map(name=>quiet(loader.loadAsync(resource(name+'.glb')),name)),
    quiet(Promise.all(['albedo','normal','arm'].map(k=>tex.loadAsync(resource('walnut-front-'+k+'.webp')))),'walnut')
  ]);
  if(wood){
    for(const t of wood){t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;t.needsUpdate=true;}
  }
  return {oven,hob,coffee,wood};
}
const vs=`
  varying vec3 P,N;varying vec2 U;
  void main(){P=position;N=normal;U=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(P,1.);}
`;
const fs=`
  ${uniformCode}
  uniform vec3 ink;
  uniform float opacity,rough,metal,screen,day,film;
  uniform sampler2D map;
  varying vec3 P,N;varying vec2 U;
  void main(){
    vec3 n=normalize(N), v=normalize(cameraPosition-P),r=reflect(-v,n);
    vec3 w=normalize(vec3(-1.47,1.57,-4.18)-P);
    vec3 top=normalize(vec3(.06,.62,.78));
    float f=pow(1.-max(0.,dot(n,v)),4.);
    float led=.42*sw[13]+.15*(sw[17]+sw[18]+sw[19]+sw[20])+.14*sw[7];
    float energy=.30+.39*day+.17*led;
    vec3 a=ink;
    #ifdef MODEL_MAP
      a*=texture2D(map,U).rgb;
    #endif
    float positive=step(.002,-r.z);
    vec2 pane=(P+r*clamp((-4.25-P.z)/min(-.002,r.z),0.,8.)).xy;
    vec2 edge=abs(pane-vec2(-1.48,1.35));
    float wide=.026+rough*.36;
    float env=(1.-smoothstep(.59-wide,.59+wide,edge.x))*(1.-smoothstep(.83-wide,.83+wide,edge.y))*positive*day;
    float ceiling=pow(max(0.,dot(r,top)),mix(36.,7.,rough))*(.3+.64*led);
    float light=.31+.46*max(0.,dot(n,w))+.25*max(0.,n.y);
    vec3 c=a*(.25+energy*light)*(1.-.53*metal);
    c+=(vec3(.72,.82,1.)*env*.19+vec3(1.,.82,.65)*ceiling*.086+vec3(.07,.079,.092)*f)
      *(mix(.37,1.30,metal)+.15*(1.-rough));
    if(screen>.5)c+=a*.63;
    c=c/(1.+.28*c);
    if(film<.5)c=pow(max(c,vec3(0.)),vec3(.454545));
    gl_FragColor=vec4(c,opacity);
  }
`;
function applianceMaterial(material,shared){
  const darkGlass=/Glass|Window/.test(material.name);
  const luminous=/LED|Display/.test(material.name);
  const a=(material.color||new T.Color(.1,.1,.1)).clone();
  if(darkGlass&&!material.transparent)a.lerp(new T.Color(.029,.034,.040),.33);
  return new T.ShaderMaterial({
    defines:material.map?{MODEL_MAP:1}:{},
    uniforms:{day:shared.day,sw:shared.sw,film:shared.film,ink:{value:a},map:{value:material.map||null},
      opacity:{value:material.opacity??1},rough:{value:material.roughness??.48},
      metal:{value:material.metalness??0},screen:{value:Number(luminous)}},
    transparent:!!material.transparent, depthWrite:!material.transparent,
    side:material.side, vertexShader:vs,fragmentShader:fs
  });
}
function fit(root,model,shared,params){
  if(!model)return;
  const {name,w,h,d,front,center,y}=params;
  const gltf=model.scene;
  gltf.updateMatrixWorld(true);
  const bounds=new T.Box3().setFromObject(gltf),size=bounds.getSize(new T.Vector3());
  if(Math.min(size.x,size.y,size.z)<.001)throw Error('Invalid appliance bounds '+name);
  const origin=bounds.getCenter(new T.Vector3());origin.y=bounds.min.y;
  const offset=V(front,center,y);
  const groups=new Map();
  gltf.traverse(o=>{
    if(!o.isMesh)return;
    const m=o.material,g=o.geometry.clone().applyMatrix4(o.matrixWorld)
      .translate(-origin.x,-origin.y,-bounds.max.z)
      .scale(w/size.x,h/size.y,d/size.z)
      .rotateY(Math.PI/2).translate(offset.x,offset.y,offset.z);
    for(const key of Object.keys(g.attributes))
      if(!['position','normal','uv'].includes(key))g.deleteAttribute(key);
    if(!g.attributes.uv)g.setAttribute('uv',new T.BufferAttribute(new Float32Array(g.attributes.position.count*2),2));
    if(!groups.has(m))groups.set(m,[]);
    groups.get(m).push(g);
  });
  let i=0;
  for(const [m,meshes] of groups){
    const geo=meshes.length>1?mergeGeometries(meshes,false):meshes[0];
    if(!geo)throw Error('Incompatible appliance vertices '+name);
    const part=new T.Mesh(geo,applianceMaterial(m,shared));
    part.name=name+'_'+i++;part.userData={asset:name,action:'static',finish:'kitchenEquipment',custom:true};
    root.add(part);
  }
}
export function placeWorkside(root,assets,shared){
  if(!assets)return;
  fit(root,assets.oven,shared,{name:'Oven',w:.605,h:.650,d:.55,front:310.4,center:1077,y:.218});
  fit(root,assets.hob,shared,{name:'Hob',w:.583,h:.048,d:.48,front:305.7,center:1077,y:.898});
  fit(root,assets.coffee,shared,{name:'CoffeeMaker',w:.238,h:.349,d:.29,front:289.8,center:894,y:.934});
}
