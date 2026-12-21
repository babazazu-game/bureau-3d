import * as T from 'three';
import {GLTFLoader} from '../vendor/loaders/GLTFLoader.js';
import {mergeGeometries} from '../vendor/utils/BufferGeometryUtils.js';
import {uniformCode} from './circuits.js?v=20261221-r8';
import {V} from './passage.js?v=20261221-r8';

const keys=['dining_chair_02','round_wooden_table_02'];
export async function loadDiningAssets(){
  try{
    const loader=new GLTFLoader();
    const results=await Promise.all(keys.map(k=>loader.loadAsync(new URL('./kitchen-assets/'+k+'.glb',import.meta.url).href)));
    return results.map(item=>{
      item.scene.updateMatrixWorld(true);
      let source;
      item.scene.traverse(o=>{if(o.isMesh&&!source)source=o});
      if(!source?.material.map||!source.material.normalMap||!source.material.roughnessMap)throw Error('Missing dining maps');
      const geometry=source.geometry.clone().applyMatrix4(source.matrixWorld);
      for(const name of Object.keys(geometry.attributes))
        if(!['position','normal','uv'].includes(name))geometry.deleteAttribute(name);
      return {geometry,m:source.material};
    });
  }catch(err){
    console.warn('Модели обеденной группы не загрузились; оставлена исходная мебель.',err);
    return null;
  }
}
function furnitureMaterial({map,normalMap,roughnessMap},shared,isChair){
  return new T.ShaderMaterial({
    uniforms:{albedo:{value:map},detailNormal:{value:normalMap},arm:{value:roughnessMap},
      day:shared.day,film:shared.film,chair:{value:Number(isChair)},sw:shared.sw},
    vertexShader:`
      varying vec3 P,N; varying vec2 U;
      void main(){P=position;N=normal;U=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(P,1.);}
    `,
    fragmentShader:`
      ${uniformCode}
      uniform sampler2D albedo,detailNormal,arm;
      uniform float day,film,chair;
      varying vec3 P,N; varying vec2 U;
      mat3 frame(vec3 n,vec3 p,vec2 uv0){
        vec3 dx=dFdx(p),dy=dFdy(p); vec2 a=dFdx(uv0),b=dFdy(uv0);
        vec3 s=cross(dy,n),t=cross(n,dx);
        vec3 u=s*a.x+t*b.x,v=s*a.y+t*b.y;
        float scale=inversesqrt(max(1e-12,max(dot(u,u),dot(v,v))));
        return mat3(u*scale,v*scale,n);
      }
      float lambert(vec3 n,vec3 d){return max(0.,dot(n,d));}
      void main(){
        vec3 base=texture2D(albedo,U).rgb;
        vec3 arms=texture2D(arm,U).rgb;
        vec3 normalTex=texture2D(detailNormal,U).xyz*2.-1.;
        vec3 n0=normalize(N);
        vec3 n=normalize(frame(n0,P,U)*vec3(normalTex.xy*.62,normalTex.z));
        vec3 view=normalize(cameraPosition-P);
        vec3 windowDir=normalize(vec3(-1.33,1.69,-4.19)-P);
        vec3 pendant=normalize(vec3(-.85,1.77,-2.32)-P);
        float lamps=(sw[7]+sw[11]+sw[12])*.333;
        float a=lambert(n,windowDir),b=lambert(n,pendant);
        float rough=clamp(arms.g,.26,.89);
        float gloss=mix(85.,7.,rough);
        float ao=mix(.52,1.,arms.r)*mix(.69,1.,smoothstep(0.,.44,P.y));
        vec3 term=(vec3(.23,.215,.196)*(1.+.28*max(n.y,0.))
          + day*vec3(.55,.63,.72)*(.21+.79*a)
          + lamps*vec3(.51,.35,.197)*(.16+.84*b))*ao;
        // Preserve the scanned materials, restrain saturation to the warm-neutral room.
        float sourceLuma=dot(base,vec3(.2126,.7152,.0722));
        // The source variants are dark stained and read almost black in this
        // grade. Refinish, retaining their brightness variation and micro normals.
        vec3 pattern=pow(max(base,vec3(.0001)),vec3(.57));
        vec3 walnut=vec3(.042,.025,.015)+pattern*vec3(.99,.83,.69);
        vec3 leather=vec3(.088,.054,.033)+pow(max(sourceLuma,.0001),.54)*vec3(.84,.60,.43);
        float upper=smoothstep(.37,.46,P.y);
        base=mix(walnut,mix(walnut*.80,leather,upper),chair);
        float hv=pow(max(dot(n,normalize(windowDir+view)),0.),gloss);
        float hp=pow(max(dot(n,normalize(pendant+view)),0.),gloss);
        float rim=pow(1.-max(0.,dot(n,view)),4.);
        vec3 c=base*term+.048*ao*(vec3(.7,.82,1.)*day*a*hv+vec3(1.,.70,.4)*lamps*b*hp)
          +.024*ao*(day+.4*lamps)*rim;
        c=c/(1.+.24*c);
        if(film<.5)c=pow(max(c,vec3(0.)),vec3(.454545));
        gl_FragColor=vec4(c,1.);
      }`
  });
}
export function placeDiningAssets(root,assets,shared){
  if(!assets)return;
  const [chair,table]=assets, copies=[];
  for(const x of [388,458])for(const side of [-1,1]){
    const p=V(x,965+51*side,-.001);
    const g=chair.geometry.clone().translate(0,0,.043).scale(.97,.88,.86)
      .rotateY(side===1?Math.PI:0).translate(p.x,p.y,p.z);
    copies.push(g);
  }
  const c=V(423,965,-.001), tableGeometry=table.geometry.clone();
  // Refine the pedestal rather than stretching its whole footprint with the top.
  const positions=tableGeometry.attributes.position;
  for(let i=0;i<positions.count;i++){
    const y=positions.getY(i), blend=T.MathUtils.smoothstep(y,.678,.724);
    positions.setX(i,positions.getX(i)*T.MathUtils.lerp(1.03,1.635,blend));
  }
  tableGeometry.scale(1.,1.067,1.08).translate(c.x,c.y,c.z);
  const meshes=[
    ['CC0_dining_chairs',mergeGeometries(copies,false),chair,true],
    ['CC0_dining_table',tableGeometry,table,false]
  ];
  for(const [name,g,a,isChair] of meshes){
    const o=new T.Mesh(g,furnitureMaterial(a.m,shared,isChair));
    o.name=name;o.userData={action:'static',finish:'kitchenAsset',custom:true};
    root.add(o);
  }
  copies.forEach(g=>g.dispose());
}
