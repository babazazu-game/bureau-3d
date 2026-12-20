import {GLTFLoader} from '../vendor/loaders/GLTFLoader.js';
import {weaveNormal,captureEnv} from './dawn.js';

async function salonModel(){
  const blocks=await Promise.all(Array.from({length:6},async (_,i)=>{
    const r=await fetch('living/mesh'+i+'.bin');
    if(!r.ok)throw Error('Ошибка загрузки гостиной '+i);
    return r.arrayBuffer();
  }));
  const raw=new Blob(blocks).stream().pipeThrough(new DecompressionStream('gzip'));
  const data=await new Response(raw).arrayBuffer();
  return (await new GLTFLoader().parseAsync(data,'')).scene;
}

// Batches are in world coordinates. Keep adjacent rooms, structural slabs,
// door frames, glazing and curtains' translucent inner layer in the base GLB.
export function insertSalon(root,room){
  const clip=(obj,incoming)=>{
    if(!obj.isMesh)return;
    const {finish:k,action:g}=obj.userData;
    if(g==='television'||g==='lamp0'||g==='fold0'||g==='fold1'){
      if(!incoming)root.remove(obj);
      return;
    }
    if(!['roof','static'].includes(g)||['glass','view','voile','water'].includes(k))return;
    const slab=k==='floor'||k==='ceiling';
    if(slab&&!incoming)return;
    const geo=obj.geometry,ix=geo.index.array,a=geo.attributes.position.array;
    const keep=[];
    for(let i=0;i<ix.length;i+=3){
      const u=ix[i]*3,v=ix[i+1]*3,w=ix[i+2]*3;
      const x=500+30*(a[u]+a[v]+a[w]),y=1174+30*(a[u+2]+a[v+2]+a[w+2]);
      const h=(a[u+1]+a[v+1]+a[w+1])/3;
      let inside=x>496&&x<821&&y>652&&y<1168;
      if(slab)inside=h>.00004&&h<2.79996;
      if(k==='lime'||k==='trim'){
        const mx=500+45*(Math.min(a[u],a[v],a[w])+Math.max(a[u],a[v],a[w]));
        const my=1174+45*(Math.min(a[u+2],a[v+2],a[w+2])+Math.max(a[u+2],a[v+2],a[w+2]));
        inside=mx>496&&mx<819.9&&my>652&&my<1168;
      }
      if(k==='oak'&&y>1130)inside=false;
      if(inside===incoming)keep.push(ix[i],ix[i+1],ix[i+2]);
    }
    if(!keep.length){obj.removeFromParent();return;}
    if(keep.length!==ix.length)geo.setIndex(keep);
  };
  for(const obj of [...root.children])clip(obj,false);
  for(const obj of [...room.children])clip(obj,true);
  root.add(...room.children.slice());
}
import * as T from 'three';

// Linear illumination from three Cycles passes, independent of display resolution.
export async function prepareSalon(){
  const geometryJob=salonModel();
  const url=n=>['white_stucco','natural_walnut_veneer','laminate_floor_02'].includes(n)?n+'.jpg':'living/'+n+'.webp';
  const loader=new T.TextureLoader(), maps=new Map();
  const source=async name=>{
    if(!maps.has(name)) maps.set(name,loader.loadAsync(name+'?r=salon4'));
    return maps.get(name);
  };
  const [desc,sun,warm,reading,probe,skyline]=await Promise.all([
    fetch('living/salon.json?r=salon4').then(r=>r.json()),...['sky.webp','warm.webp','lamp.webp','salon_probe.jpg','astana.webp'].map(n=>source('living/'+n))
  ]);
  const list=new Set();
  for(const m of Object.values(desc))for(const k of [m.map,m.normal,m.roughnessMap])if(k)list.add(url(k));
  await Promise.all([...list].map(source));
  for(const [n,v] of maps)maps.set(n,await v);
  for(const t of [sun,warm,reading]){
    t.flipY=false;t.channel=1;t.generateMipmaps=false;t.minFilter=T.LinearFilter;
  }
  probe.mapping=T.EquirectangularReflectionMapping;
  probe.colorSpace=T.SRGBColorSpace;
  skyline.anisotropy=4;
  const get=(name,v,color=false)=>{
    if(!name)return null;
    const t=maps.get(url(name)).clone();
    t.wrapS=t.wrapT=T.RepeatWrapping;t.flipY=false;t.anisotropy=4;
    t.repeat.set(...v.uv);
    if(color)t.colorSpace=T.SRGBColorSpace;
    t.needsUpdate=true;
    return t;
  };
  const surfaces=[],geometry=await geometryJob;
  return {skyline,geometry,reflect(renderer,scene){
    if(!renderer.extensions.has('EXT_color_buffer_float')||!renderer.extensions.has('OES_texture_float_linear'))return;
    const env=captureEnv(renderer,scene,new T.Vector3(1.844,1.41,-3.122),new T.Vector3(.07,0,-5.6),new T.Vector3(3.47,2.8,-.05),128);
    for(const m of surfaces){m.envMap=env.target.texture;m.needsUpdate=true;}
  },build(obj,common){
    const {finish,irradiance,action}=obj.userData;
    const d=desc[finish],fabric=['caramel','moss','curtain','cream','sofa','rug'].includes(finish);
    const m=new T.MeshStandardMaterial({
      color:'#'+d.hex,roughness:d.roughness,metalness:d.metalness,
      map:get(d.map,d,true),normalMap:get(d.normal,d),roughnessMap:get(d.roughnessMap,d),
      lightMap:irradiance?sun:null,envMap:probe,envMapIntensity:.88,
      side:['curtain','leaf','olive','sage','ivory','coffee','clay','sand','cedar','ochre','earth'].includes(finish)?T.DoubleSide:T.FrontSide
    });
    surfaces.push(m);
    if(m.normalMap)m.normalScale.set(.38,-.38);
    if(fabric){
      m.normalMap=weaveNormal(.48,1.9,72).clone();
      const rep=finish==='rug'?3.8:finish==='curtain'?6.5:5.1;
      m.normalMap.repeat.set(rep,rep);m.normalMap.needsUpdate=true;
      m.normalScale.set(.42,.42);
    }
    if(finish==='caramel'||finish==='cream'){m.map=null;m.bumpMap=null;}
    if(finish==='foil'){m.roughness=.65;m.metalness=.45;}
    if(finish==='walnut'){m.color.multiplyScalar(.73);m.roughness=.43;}
    if(finish==='stone')m.color.set('#eee8df');
    if(finish==='sofa')m.color.set('#f0e8dc');
    if(finish==='moss')m.color.set('#656c45');
    if(m.map&&!m.normalMap){
      m.bumpMap=m.map;m.bumpScale=fabric?.0018:.0009;
    }
    const power={value:1},local=action==='lamp0';
    m.uniforms={power};
    const emit=d.emit||[0,0,0,0];
    m.customProgramCacheKey=()=>[local?finish:0,!!irradiance,fabric,finish==='stone',finish==='floor',local,!!d.emit].join('/');
    m.onBeforeCompile=s=>{
      Object.assign(s.uniforms,{sunMatrix:common.sunMatrix,sunVector:common.sunVector,sunDepth:common.sunDepth,roomWarm:{value:warm},roomReading:{value:reading},roomDay:common.day,roomLight:common.light,
        roomOpen:common.openings,roomPower:power,readingOn:common.salonLamp,
        roomEmit:{value:new T.Vector3(...emit.slice(0,3)).multiplyScalar(emit[3])}});
      s.vertexShader='varying vec3 salonP;\n'+s.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nsalonP=(modelMatrix*vec4(transformed,1.)).xyz;');
      s.fragmentShader=`
        varying vec3 salonP;
        uniform highp sampler2DShadow sunDepth;
        uniform mat4 sunMatrix;
        uniform vec3 sunVector;
        uniform sampler2D roomWarm,roomReading;
        uniform float roomDay,roomLight,roomPower,readingOn;
        uniform vec3 roomOpen,roomEmit;
        vec3 salonDecode(vec3 c){return 8.*c*c;}
        vec3 boxRay(vec3 d){
          vec3 t0=(vec3(.07,0.,-5.6)-salonP)/d;
          vec3 t1=(vec3(3.47,2.8,-.05)-salonP)/d;
          vec3 t=max(t0,t1);
          return normalize(salonP+d*max(.0,min(min(t.x,t.y),t.z))-vec3(1.844,1.41,-3.122));
        }
      `+s.fragmentShader;
      s.fragmentShader=s.fragmentShader.replace('#include <envmap_physical_pars_fragment>',T.ShaderChunk.envmap_physical_pars_fragment
        .replace('envMapRotation * reflectVec','envMapRotation * boxRay(reflectVec)'))
        .replace('#include <roughnessmap_fragment>',`
          float roughnessFactor=roughness;
          #ifdef USE_ROUGHNESSMAP
            roughnessFactor=clamp(roughness+.40*texture2D(roughnessMap,vRoughnessMapUv).g-${finish==='stone'?'.025':'.21'},.18,1.);
          #endif`)
        .replace('#include <lights_fragment_maps>',`
          vec3 dayFactor=mix(vec3(.037,.071,.154),vec3(.71,.89,1.14),roomDay)*mix(.17,1.,roomOpen.x);
          vec3 indirect;
          #ifdef USE_LIGHTMAP
            indirect=salonDecode(texture2D(lightMap,vLightMapUv).rgb)*dayFactor
                    +salonDecode(texture2D(roomWarm,vLightMapUv).rgb)*roomLight
                    +salonDecode(texture2D(roomReading,vLightMapUv).rgb)*readingOn;
          #else
            float loft=1.-smoothstep(0.,4.8,salonP.z+5.55);
            float lambert=.5+.5*dot(inverseTransformDirection(normal,viewMatrix),normalize(vec3(.25,.8,-.55)));
            indirect=(.3+.84*lambert)*(dayFactor*(.15+1.19*loft)+roomLight*vec3(.64,.46,.305));
          #endif
          vec3 wn=inverseTransformDirection(normal,viewMatrix);
          vec3 qs=(sunMatrix*vec4(salonP+wn*.013,1.)).xyz*.5+.5;
          qs.z-=.00042;
          float vis=0.;
          vec2 texel=1./vec2(textureSize(sunDepth,0));
          for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++){
            vis+=float((2-abs(a))*(2-abs(b)))*texture(sunDepth,qs+vec3(vec2(float(a),float(b))*texel*1.45,0.));
          }
          float reach=clamp((salonP.z+5.57)/(-sunVector.z),.0,8.);
          float paneX=salonP.x+reach*sunVector.x;
          float aperture=1.-smoothstep(roomOpen.x*.88,roomOpen.x*.88+.055,abs(paneX-1.845));
          float beam=smoothstep(.02,.15,roomOpen.x)*vis/16.*max(0.,dot(wn,sunVector))*aperture*roomDay;
          vec3 n0=inverseTransformDirection(geometryNormal,viewMatrix);
          vec3 windowDir=normalize(vec3(1.845,1.72,-5.52)-salonP);
          indirect*=clamp(1.+.72*roomDay*dot(wn-n0,windowDir),.58,1.36);
          indirect=indirect*mix(vec3(1.,.97,.96),vec3(.66,.715,.798),roomDay)+vec3(2.55,1.93,1.23)*beam;
          float shade=1.-smoothstep(.19,.26,abs(salonP.z+3.338));
          if(${finish==='sofa'?'true':'false'} && salonP.x<1.10 && salonP.y<.86 && salonP.y>.17){
            indirect*=1.-shade*.36*smoothstep(.13,.23,salonP.x);
          }
          float exposure=mix(.83,.635,roomDay);
          irradiance+=PI*(exposure*indirect+.008);
          #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
            radiance+=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness)*(.035+.28*roomLight+.67*roomDay*roomOpen.x);
          #endif
        `)
        .replace('#include <opaque_fragment>',`
          outgoingLight+=roomEmit*${local?'roomPower':'roomLight'};
          ${fabric?'outgoingLight+=diffuseColor.rgb*indirect*.26*pow(max(0.,1.-abs(dot(normal,geometryViewDir))),3.);':''}
          ${local&&finish!=='glow'?'outgoingLight+=roomPower*vec3(.97,.58,.278)*(.53+.65*pow(max(0.,dot(normal,geometryViewDir)),1.7))*(.82+.18*cos((salonP.y-.938)*22.))*(1.-roomDay*.33)*smoothstep(.783,.835,salonP.y)*(1.-smoothstep(1.028,1.078,salonP.y));':''}
          outgoingLight*=smoothstep(.015,.31,indirect.r)*.15+.89;
          outgoingLight*=1.+.055*(outgoingLight-.33);
          if(salonP.x>3.05&&salonP.z< -3.94&&salonP.y>.501&&salonP.y<.855){
            vec2 axis=salonP.xz-vec2(3.22222,-4.1);
            if(length(axis)<.122)outgoingLight*=1.11+.15*cos(52.*atan(axis.x,axis.y))+.16*max(0.,dot(wn,vec3(-.8,.24,-.5)));
          }
          vec3 above=max(outgoingLight-.51,vec3(.0));
          outgoingLight=min(outgoingLight,vec3(.51))+.49*above/(.49+above);
          #include <opaque_fragment>`);
    };
    return m;
  }};
}

