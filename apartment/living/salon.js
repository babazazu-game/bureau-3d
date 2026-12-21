import {switches,uniformCode} from './circuits.js?v=20261221-r8';
import {GLTFLoader} from '../vendor/loaders/GLTFLoader.js';
import {weaveNormal,captureEnv} from './dawn.js';

async function salonModel(){
  const blocks=await Promise.all(Array.from({length:8},async (_,i)=>{
    const r=await fetch('living/mesh'+i+'.bin?v=atelier10');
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
    if(!maps.has(name)) maps.set(name,loader.loadAsync(name+'?r=atelier10'));
    return maps.get(name);
  };
  const [desc,sun,warm,reading,probe,skyline]=await Promise.all([
    fetch('living/salon.json?r=atelier10').then(r=>r.json()),...['sky.webp','warm.webp','lamp.webp','salon_probe.jpg','astana.webp'].map(n=>source('living/'+n))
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
  const entryMaps={wood:get(desc.walnut.map,desc.walnut,true),plaster:get(desc.lime.map,desc.lime,true),stone:get(desc.stone.map,desc.stone,true)};
  return {skyline,geometry,entryMaps,reflect(renderer,scene){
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
    if(m.normalMap)m.normalScale.set(.23,-.23);
    if(finish==='floor'){
      m.map=entryMaps.wood;m.roughness=.53;
    }
    if(finish==='lime')m.color.set('#fff3dc');
    if(finish==='curtain')m.color.set('#c5ac94');
    if(fabric){
      m.normalMap=weaveNormal(.48,1.9,72).clone();
      const rep=finish==='rug'?3.8:finish==='curtain'?6.5:5.1;
      m.normalMap.repeat.set(rep,rep);m.normalMap.needsUpdate=true;
      m.normalScale.set(.32,.32);
    }
    if(finish==='caramel'||finish==='cream'){m.map=null;m.bumpMap=null;}
    if(finish==='foil'){m.roughness=.65;m.metalness=.45;}
    if(finish==='caramel')m.color.set('#b9623f');
    if(finish==='walnut'){m.color.set('#906644');m.roughness=.48;}
    if(finish==='stone')m.color.set('#eee8df');
    if(finish==='sofa')m.color.set('#faecd9');
    if(finish==='moss')m.color.set('#69704b');
    if(m.map&&!m.normalMap){
      m.bumpMap=m.map;m.bumpScale=fabric?.0007:.00018;
    }
    const power={value:1},local=action==='lamp0';
    m.uniforms={power};
    const emit=d.emit||[0,0,0,0];
    m.customProgramCacheKey=()=>[finish,!!irradiance,fabric,finish==='stone',finish==='floor',local,!!d.emit].join('/');
    m.onBeforeCompile=s=>{
      Object.assign(s.uniforms,{uniformWarm:common.salonUniform,roomFilm:common.film,sw:switches,sunMatrix:common.sunMatrix,sunVector:common.sunVector,sunDepth:common.sunDepth,roomWarm:{value:warm},roomReading:{value:reading},roomDay:common.day,roomLight:common.light,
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
        ${uniformCode}
        uniform float roomFilm,roomDay,roomPower,readingOn;
        uniform float uniformWarm;
        float localWarm(vec3 pos){
          // All emitters equal: the normalized weighted sum is exactly that value.
          if(uniformWarm>=0.)return uniformWarm;
          vec2 q=pos.xz*90.+vec2(500.,1174.);
          // Split the baked warm map by smooth influence around each emitter.
          float weight=0.,lit=0.;
          for(int i=21;i<=35;i++){
            vec3 d=vec3(q.x,pos.y*90.,q.y);
            vec3 source;
            if(i<=23)source=i==21?vec3(643,192,865):i==22?vec3(680,210,889):vec3(680,183,852);
            else if(i<=27)source=vec3(i==24||i==26?570.:753.,248.,i<26?750.:1022.);
            else if(i<=29)source=vec3(i==28?524.:799.,249.,clamp(q.y,710.,1110.));
            else if(i==30)source=vec3(clamp(q.x,522.,802.),240.,698.);
            else if(i==31)source=vec3(786.,19.,clamp(q.y,792.,990.));
            else if(i<=33)source=vec3(807.,clamp(d.y,47.,250.),i==32?817.5:964.5);
            else source=vec3(i==34?574.:775.,142.,1159.);
            vec3 delta=d-source;
            float w=1./(470.+dot(delta,delta));
            w*=w;
            weight+=w;lit+=sw[i]*w;
          }
          return lit/weight;
        }
        float sourcePower(vec3 pos){
          vec2 q=pos.xz*90.+vec2(500.,1174.);
          if(pos.y<.3)return sw[31];
          if(q.y<705.)return sw[30];
          if(q.x>805.)return q.y<891.?sw[32]:sw[33];
          if(q.x<530.||q.x>793.)return q.x<660.?sw[28]:sw[29];
          return sw[24+(q.x>662.?1:0)+(q.y>885.?2:0)];
        }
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
        .replace('#include <map_fragment>',finish==='floor'?`
          vec2 p=mat2(.707107,.707107,-.707107,.707107)*salonP.xz/.129;
          vec2 cell=floor(p), f=fract(p);
          float k=mod(cell.x+cell.y,12.);
          bool across=k>=6.;
          vec2 st=across?f.yx:f;
          float row=across?cell.x:cell.y;
          float start=(across?cell.y:cell.x)-mod(k,6.);
          float rnd=fract(sin(dot(vec2(row,start),vec2(71.3,45.3)))*1284.6);
          st.x=(st.x+mod(k,6.))/6.;
          vec2 uv=vec2(st.x*.61+rnd,st.y*.146+row*.176);
          vec3 grain=texture2D(map,uv).rgb;
          float l=dot(grain,vec3(.3,.6,.1));
          float joint=min(min(st.x,1.-st.x)*6.,min(st.y,1.-st.y));
          float px=max(.002,length(fwidth(p))*.50);
          float gap=1.-smoothstep(.0,.006+px,joint);
          diffuseColor.rgb=vec3(.486,.329,.208)*(.60+1.03*l)*(.90+.196*rnd)*(1.-.51*gap*min(1.,.014/px));
        `:`
          #include <map_fragment>
          ${finish==='lime'?'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.89,.799,.683),.53);':''}
          ${finish==='walnut'?'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.158,.074,.032),.29);':''}
          ${finish==='rug'?`
            vec2 r=salonP.xz-vec2(1.65,-3.2);
            vec2 delta=abs(r)-vec2(1.21,1.314);
            float inset=-max(delta.x,delta.y);
            float motif=abs(length((r-vec2(.2,.29))*vec2(.95,.79))-.918);
            float edge=1.-smoothstep(.003,.009,abs(inset-.088));
            float lines=1.-smoothstep(.002,.006,abs(inset-.111));
            diffuseColor.rgb*=vec3(1.11,1.069,.986)*(1.-.22*edge-.15*lines-.097*(1.-smoothstep(.034,.046,motif)));
          `:''}
          ${fabric?`
            vec2 loom=vec2(salonP.x+.73*salonP.z,salonP.y+.49*salonP.z);
            vec2 a=loom*vec2(1750.,2270.);
            vec2 fade=1.-smoothstep(vec2(.92),vec2(3.1),fwidth(a));
            diffuseColor.rgb*=1.+.066*dot(sin(a),fade)+.026*sin(loom.x*404.+sin(loom.y*121.))*(1.-smoothstep(.004,.009,fwidth(loom.x)));
          `:''}
        `)
        .replace('#include <roughnessmap_fragment>',`
          float roughnessFactor=roughness;
          #ifdef USE_ROUGHNESSMAP
            roughnessFactor=clamp(roughness+.40*texture2D(roughnessMap,vRoughnessMapUv).g-${finish==='stone'?'.025':'.21'},.18,1.);
          #endif`)
        .replace('#include <lights_fragment_maps>',`
          float roomLight=localWarm(salonP);
          vec3 dayFactor=mix(vec3(.037,.071,.154),vec3(.69,.878,1.16),roomDay)*mix(.17,1.,roomOpen.x);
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
          vec3 qs=(sunMatrix*vec4(salonP+wn*.009,1.)).xyz*.5+.5;
          qs.z-=.00042;
          float vis=0.;
          float reach=clamp((salonP.z+5.57)/(-sunVector.z),.0,8.);
          float paneX=salonP.x+reach*sunVector.x;
          float aperture=1.-smoothstep(roomOpen.x*.88,roomOpen.x*.88+.055,abs(paneX-1.845));
          aperture*=1.-smoothstep(2.438,2.523,salonP.y+reach*sunVector.y);
          float strength=smoothstep(.02,.15,roomOpen.x)*max(0.,dot(wn,sunVector))*aperture*roomDay;
          if(strength>0.){
          vec2 texel=1./vec2(textureSize(sunDepth,0));
          for(int a=-2;a<=2;a++)for(int b=-2;b<=2;b++){
            vis+=float((3-abs(a))*(3-abs(b)))*textureLod(sunDepth,qs+vec3(vec2(float(a),float(b))*texel*1.18,0.),0.);
          }
          }
          float beam=strength*vis/81.;
          vec3 n0=inverseTransformDirection(geometryNormal,viewMatrix);
          vec3 windowDir=normalize(vec3(1.845,1.72,-5.52)-salonP);
          indirect*=clamp(1.+.72*roomDay*dot(wn-n0,windowDir),.58,1.36);
          indirect=indirect*mix(vec3(1.,.97,.96),vec3(.66,.715,.798),roomDay)+vec3(3.34,2.56,1.71)*beam;
          ${finish==='curtain'?`
            // Suppress glints on matte linen near the illuminated rail.
            float upper=smoothstep(1.95,2.48,salonP.y);
            vec3 rolloff=vec3(.48,.393,.31)*roomLight+dayFactor*.56;
            indirect=mix(indirect,min(indirect,rolloff),.87*upper);
          `:''}
          ${finish==='floor'?`
            float treeDist=length(salonP.xz-vec2(3.0111,-.77778));
            indirect*=1.-.37*(1.-smoothstep(.138,.235,treeDist));
            indirect*=.74+.26*smoothstep(.073,.192,-salonP.z);
          `:''}
          ${['trim','lime','curtain'].includes(finish)?`
            // Diffuse strip in the recess. Use the continuous wall frame across UV islands.
            float rail=(1.-smoothstep(-5.235,-5.165,salonP.z))*smoothstep(2.36,2.47,salonP.y);
            float sideFalloff=1.-smoothstep(.68,1.52,abs(salonP.x-1.844));
            float face=clamp(.72+.25*n0.z+.13*n0.y,.44,1.);
            float recess=smoothstep(-5.405,-5.24,salonP.z);
            vec3 skyFill=dayFactor*(.58+.38*sideFalloff)*(.87+.24*recess);
            float proximity=1.-smoothstep(.008,.21,abs(salonP.y-2.656));
            vec3 glow=vec3(1.,.667,.382)*sw[30]*(.34+.74*proximity*(1.-.81*recess));
            vec3 bounce=(skyFill+glow)*face+readingOn*vec3(.042,.024,.011);
            ${finish==='curtain'?`
              float ridge=.48+.52*abs(n0.z);
              bounce*=ridge*(.65+.26*smoothstep(-5.51,-5.408,salonP.z));
              rail=(1.-smoothstep(-5.235,-5.165,salonP.z))*smoothstep(1.72,2.23,salonP.y);
            `:''}
            rail*=1.-smoothstep(.965,1.36,abs(salonP.x-1.844));
            indirect=mix(indirect,bounce,rail);
          `:''}
          float shade=1.-smoothstep(.19,.26,abs(salonP.z+3.263));
          if(${finish==='sofa'?'true':'false'} && salonP.x<1.10 && salonP.y<.86 && salonP.y>.17){
            indirect*=1.-shade*.36*smoothstep(.13,.23,salonP.x);
          }
          float exposure=mix(.78,.746,roomDay);
          irradiance+=PI*(exposure*indirect+.008);
          #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
            radiance+=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness)*(.035+.28*roomLight+.67*roomDay*roomOpen.x);
          #endif
        `)
        .replace('#include <colorspace_fragment>', 'if(roomFilm<-.5)gl_FragColor=sRGBTransferOETF(gl_FragColor);')
        .replace('#include <opaque_fragment>',`
          outgoingLight+=roomEmit*${local?'roomPower':finish==='led'?'sourcePower(salonP)':'roomLight'};
          ${fabric?'outgoingLight+=diffuseColor.rgb*indirect*.26*pow(max(0.,1.-abs(dot(normal,geometryViewDir))),3.);':''}
          ${local&&finish!=='glow'?'outgoingLight+=roomPower*vec3(.97,.58,.278)*(.53+.65*pow(max(0.,dot(normal,geometryViewDir)),1.7))*(.82+.18*cos((salonP.y-.938)*22.))*(1.-roomDay*.33)*smoothstep(.783,.835,salonP.y)*(1.-smoothstep(1.028,1.078,salonP.y));':''}
          outgoingLight*=smoothstep(.015,.31,indirect.r)*.15+.89;
          outgoingLight*=1.+.055*(outgoingLight-.33);
          if(salonP.x>3.05&&salonP.z< -3.94&&salonP.y>.501&&salonP.y<.855){
            vec2 axis=salonP.xz-vec2(3.22222,-4.1);
            if(length(axis)<.122)outgoingLight*=1.11+.15*cos(52.*atan(axis.x,axis.y))+.16*max(0.,dot(wn,vec3(-.8,.24,-.5)));
          }
          if(${finish==='opal'?'true':'false'}){
            float porcelain=.74+.26*abs(dot(geometryNormal,geometryViewDir));
            float opalPower=salonP.x<1.8?sw[21]:salonP.z>-3.36?sw[22]:sw[23];
            outgoingLight=vec3(1.,.826,.613)*(.075+.19*roomDay+opalPower*1.18)*porcelain;
          }
          vec3 above=max(outgoingLight-.51,vec3(.0));
          outgoingLight=min(outgoingLight,vec3(.51))+.49*above/(.49+above);
          #include <opaque_fragment>`);
    };
    return m;
  }};
}
