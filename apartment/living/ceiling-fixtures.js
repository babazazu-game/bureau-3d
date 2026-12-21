import * as T from 'three';
import {kit,V} from './passage.js?v=20261221-r8';
import {switches,uniformCode} from './circuits.js?v=20261221-r8';

const palette=['mount','rim','shade','opal','edge'];
const fixtures=[
  {x:1011,y:1238,id:9,type:'wet'},
  {x:1011,y:1461,id:10,type:'wet'},
  {x:988,y:910,id:71,type:'bed'},
  {x:950,y:1850,id:72,type:'child'}
];
function fixtureMaterial(s,circuit){
  return new T.ShaderMaterial({
    uniforms:{film:s.film,day:s.day,sw:switches,circuit:{value:circuit},power:{value:1}},
    vertexShader:`
      attribute float finishId;
      varying vec3 P,N;
      varying float partId;
      void main(){
        P=position;N=normal;partId=finishId;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(P,1.);
      }`,
    fragmentShader:`
      ${uniformCode}
      uniform float day,film;
      uniform int circuit;
      varying vec3 P,N;
      varying float partId;
      void main(){
        float on=sw[circuit];
        vec3 n=normalize(N),v=normalize(cameraPosition-P);
        float edge=pow(1.-max(dot(n,v),0.),2.5);
        float side=.74+.26*max(0.,dot(n,normalize(vec3(-.49,.26,-.815))));
        vec3 env=(vec3(.28,.274,.26)+day*vec3(.16,.18,.21)+on*vec3(.11,.08,.057))*side;
        vec3 c;
        if(partId<.5)c=env*vec3(.31,.245,.174);
        else if(partId<1.5)c=env*vec3(.42,.295,.154)+vec3(.125,.091,.053)*edge;
        else if(partId<2.5)c=env*vec3(.77,.675,.557)+on*vec3(.27,.191,.114)*(.58+.42*side)+.019*edge;
        else if(partId<3.5)c=env*vec3(.846,.862,.838)+vec3(.64,.56,.43)*on*(.87+.13*max(dot(n,v),0.));
        else c=env*vec3(.58,.49,.40)+on*vec3(.105,.075,.047);
        c=c/(1.+.21*c);
        if(film<.5)c=pow(max(c,vec3(0.)),vec3(.454545));
        gl_FragColor=vec4(c,1.);
      }`
  });
}
function profile(b,k,x,y,h,points,g,petals=0){
  const geo=new T.LatheGeometry(points.map(([r,z])=>new T.Vector2(r,z)),petals?72:48);
  if(petals){
    const p=geo.attributes.position;
    for(let i=0;i<p.count;i++){
      const a=Math.atan2(p.getZ(i),p.getX(i)),blend=.92+.08*Math.cos(petals*a);
      p.setX(i,p.getX(i)*blend);p.setZ(i,p.getZ(i)*blend);
    }
    // Lathe has duplicate seam vertices; smooth the duplicated normals.
    geo.computeVertexNormals();
    const n=geo.attributes.normal;
    for(let j=0;j<points.length;j++){
      const end=72*points.length+j,a=new T.Vector3().fromBufferAttribute(n,j),z=new T.Vector3().fromBufferAttribute(n,end);
      a.add(z).normalize();n.setXYZ(j,a.x,a.y,a.z);n.setXYZ(end,a.x,a.y,a.z);
    }
  }
  b.part(k,geo,V(x,y,h),g);
}
function design(b,f,g){
  const {x,y,type}=f;
  if(type==='wet'){
    // Compact, flush opal disc; no suspended shade blocking the mirror.
    b.rod('mount',x,y,2.773,.106,.044,g,'y',.108);
    b.rod('edge',x,y,2.745,.123,.027,g,'y',.126);
    b.rod('opal',x,y,2.727,.104,.014,g,'y',.106);
    return;
  }
  if(type==='bed'){
    b.rod('mount',x,y,2.776,.112,.039,g);
    b.rod('rim',x,y,2.743,.044,.053,g);
    profile(b,'shade',x,y,2.629,[[.216,0],[.243,.011],[.253,.034],[.250,.065],[.228,.084],[.206,.091]],g);
    profile(b,'rim',x,y,2.629,[[.198,-.007],[.218,-.005],[.233,0],[.238,.009]],g);
    profile(b,'opal',x,y,2.630,[[0,-.020],[.110,-.018],[.185,-.014],[.208,-.006],[.216,.004]],g);
    return;
  }
  b.rod('mount',x,y,2.776,.103,.038,g);
  b.rod('edge',x,y,2.746,.082,.047,g);
  profile(b,'shade',x,y,2.661,[[.203,-.009],[.226,.002],[.247,.025],[.24,.043],[.206,.061],[.165,.074],[.113,.078]],g,6);
  profile(b,'opal',x,y,2.657,[[0,-.020],[.105,-.016],[.168,-.010],[.198,-.002],[.209,.005]],g,6);
}
export function setCeilingLightPositions(plan){
  for(const {x,y,id,type} of fixtures)if(type==='wet')Object.assign(plan.lights[id],{x,y,z:2.718});
}
export function installCeilingFixtures(root,shared){
  for(const obj of [...root.children])
    if(['lamp9','lamp10'].includes(obj.userData.action))root.remove(obj);
  for(const f of fixtures){
    const g='roof';
    const b=kit(palette,'CeilingAccent');
    design(b,f,g);
    b.finish(root,fixtureMaterial(shared,f.id));
    const o=root.children.at(-1);
    o.name='CeilingAccent_'+f.id;o.userData.circuit=f.id;
  }
}
