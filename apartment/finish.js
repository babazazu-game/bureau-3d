import * as T from 'three';

const palette = {
  olive:'647040',twig:'573b22',lime:'ede5d9', ceiling:'fff8f0', trim:'f8f1e6', oak:'c59970', floor:'d6af88',
  walnut:'865639', stone:'e3cbb2', tile:'d3c5b7', rug:'e9dcca', curtain:'a48b73',
  bone:'dfd4c4', ink:'352c26', metal:'aaa49c', brass:'896039', sofa:'f3e7d5', cream:'fff5e5',
  paper:'faf6ef', taupe:'ad8d78', sand:'d6b898', clay:'b6734e', rose:'e29f95', sage:'9bb9ab',
  canvas:'f3e7d9', ceramic:'faf4ee', screen:'272425', tv:'282629', water:'9bc5cb', mirror:'bab9b2',
  view:'ffffff', glow:'ffdfad', led:'fff0cb', voile:'fff8e9', glass:'abc6ca'
};
const finishes = {
  floor:['laminate_floor_02',.42,.48], oak:['natural_walnut_veneer',.63,.42],
  walnut:['natural_walnut_veneer',.41,.74], stone:['marble_01',.68,.45], tile:['marble_01',.46,.2],
  lime:['white_stucco',1,.15], rug:['rough_linen',1.35,.88], sofa:['rough_linen',1.9,.72],
  curtain:['rough_linen',2,.23], canvas:['rough_linen',1.7,.34], rose:['rough_linen',2,.27],
  sage:['rough_linen',2,.27], taupe:['rough_linen',2,.25], cream:['rough_linen',2,.29]
};

// Project low static triangles instead of using rectangular walking colliders.
function contactMap(plan,model){
  const mask=document.createElement('canvas');
  mask.width=1200;
  mask.height=2100;
  const paint=mask.getContext('2d');
  paint.setTransform(plan.scale,0,0,plan.scale,500,1174);
  model.updateMatrixWorld(true);
  const triangle=[new T.Vector3(),new T.Vector3(),new T.Vector3()];
  model.traverse(obj=>{
    if(!obj.isMesh || obj.userData.action!=='static')return;
    if(['floor','tile','rug','trim'].includes(obj.userData.finish))return;
    const {index,attributes}=obj.geometry;
    const vertices=attributes.position;
    const count=index ? index.count : vertices.count;
    for(let i=0;i<count;i+=3){
      for(let j=0;j<3;j++){
        const id=index ? index.getX(i+j) : i+j;
        triangle[j].fromBufferAttribute(vertices,id).applyMatrix4(obj.matrixWorld);
      }
      const [a,b,c]=triangle;
      if(Math.max(a.y,b.y,c.y)>.19)continue;
      paint.beginPath();
      paint.moveTo(a.x,a.z);
      paint.lineTo(b.x,b.z);
      paint.lineTo(c.x,c.z);
      paint.fill();
    }
  });
  const canvas=mask.cloneNode();
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='white';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  for(const blur of [4,15,36]){
    ctx.filter='blur('+blur+'px)';
    ctx.globalAlpha=.21;
    ctx.drawImage(mask,0,0);
  }
  const map=new T.CanvasTexture(canvas);
  map.flipY=false;
  return map;
}

export async function surfaces(plan,advance){
  const textures={};
  const loader=new T.TextureLoader();
  await Promise.all([...new Set(Object.values(finishes).map(v=>v[0]))].map(async key=>{
    const map=await loader.loadAsync('./'+key+'.jpg');
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.anisotropy=4;
    textures[key]=map;
    advance();
  }));
  const common={
    floorMask:{value:null},occlusion:{value:null},viewport:{value:new T.Vector2()},day:{value:1},light:{value:1},bulbs:{value:plan.lights.map(()=>1)},
    positions:{value:plan.lights.map(l=>new T.Vector3((l.x-500)/plan.scale,l.z,(l.y-1174)/plan.scale))},
    opened:{value:1},television:{value:0},scale:{value:plan.scale},
  };
  const materials=new Map();
  function material(key,action){
    const lampIndex=action.startsWith('lamp')?Number(action.slice(4)):-1;
    const name=key+'-'+lampIndex;
    if(materials.has(name)) return materials.get(name);
    const [texture,repeat,strength]=finishes[key]||['white_stucco',1,0];
    const tint=new T.Color('#'+palette[key]).convertLinearToSRGB();
    const alpha=key==='voile'?.29:key==='glass'?.22:1;
    const m=new T.ShaderMaterial({
      defines:{[key.toUpperCase()+'_FINISH']:1},
      uniforms:{...common,albedo:{value:textures[texture]},tint:{value:tint},alpha:{value:alpha},
        tiling:{value:repeat},strength:{value:strength},power:{value:1}},
      transparent:alpha<1,depthWrite:alpha===1,
      vertexShader:`
        varying vec3 P,N;
        varying vec2 coord;
        void main(){
          P=(modelMatrix*vec4(position,1.)).xyz;
          N=normalize(mat3(modelMatrix)*normal);
          coord=uv;
          gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
        }`,
      fragmentShader:`
        varying vec3 P,N;
        varying vec2 coord;
        uniform vec3 tint;
        uniform sampler2D albedo, floorMask, occlusion;
        uniform vec2 viewport;
        uniform float day,light,power,television,opened,tiling,alpha,strength,scale;
        uniform float bulbs[${plan.lights.length}];
        uniform vec3 positions[${plan.lights.length}];
        float noise(vec2 p){return fract(sin(dot(p,vec2(27.1,91.3)))*43758.5);}
        float band(float pos, float radius, float fade){
          return 1.-smoothstep(radius,radius+fade,abs(pos));
        }
        float pool(vec3 pos,vec3 range){
          vec3 d=(P-pos)/range;
          return 1./(1.+dot(d,d)*2.);
        }
        void main(){
          vec3 n=normalize(N);
          vec3 eye=normalize(cameraPosition-P);
          vec2 px=P.xz*scale+vec2(500.,1174.);
          float h=P.y;
          float north=clamp((1174.-px.y)/510.,0.,1.);
          float south=clamp((px.y-1650.)/360.,0.,1.);
          float window=max(north,south);
          float facing=clamp(.89+.08*n.x+.12*n.y-.07*n.z,0.,1.15);
          vec2 st=coord*tiling;
          #ifdef WALNUT_FINISH
            st=vec2(st.y*.6,st.x*1.8);
          #endif
          vec3 tex=texture2D(albedo,st).rgb;
          float grain=dot(tex,vec3(.3,.55,.15));
          float mean=.62;
          #if defined(LIME_FINISH)
            mean=.83;
          #elif defined(WALNUT_FINISH) || defined(OAK_FINISH)
            mean=.49;
          #elif defined(FLOOR_FINISH)
            mean=.52;
          #endif
          vec3 surface=tint*max(.25,1.+(grain-mean)*strength*2.1);
          vec3 sky=vec3(1.,.985,.957);
          float natural=(.50+.29*window+.115*pow(window,4.))*(.47+.53*opened);
          vec3 lit=mix(vec3(.16,.19,.27),sky*natural,day)*facing;
          vec3 warm=vec3(1.,.79,.56);
          lit+=light*warm*(.13+.27*(1.-day))*(.8+.19*h);
          for(int i=0;i<${plan.lights.length};i++){
            vec3 delta = positions[i]-P;
            float d=dot(delta,delta);
            lit+=warm*bulbs[i]*(.08+.54*max(0.,dot(normalize(delta),n)))/(1.+d*3.5);
          }
          lit+=warm*light*pool(vec3(3.18,.18,-3.18),vec3(.54,.26,1.6))*.83;
          lit+=warm*light*pool(vec3(-.89,1.5,-2.36),vec3(.68,.57,1.1))*.41;
          float contact=texture2D(floorMask,px/vec2(1200.,2100.)).r;
          float ao=mix(contact,1.,smoothstep(0.,.38,h));
          ao*=.81+.19*smoothstep(.0,.3,2.81-h+max(0.,-n.y));
          float sunX=px.x+(px.y-675.)*.49+h*30.;
          float sunPatch=band(sunX-660.,88.,16.)*(1.-.66*band(sunX-660.,3.,7.));
          sunPatch*=band(px.y-910.+h*115.,115.,24.)*step(505.,px.x)*step(px.x,815.);
          lit+=vec3(.32,.265,.19)*sunPatch*day*opened*max(0.,n.y*.85+n.x*.42);
          vec3 col=surface*lit*ao;
          #if defined(SOFA_FINISH) || defined(CURTAIN_FINISH) || defined(RUG_FINISH) || defined(CREAM_FINISH)
            float fuzz=pow(1.-abs(dot(eye,n)),3.);
            col+=lit*.095*fuzz;
            col*=1.+.42*(grain-mean);
          #elif defined(STONE_FINISH) || defined(TILE_FINISH) || defined(WALNUT_FINISH) || defined(FLOOR_FINISH)
            vec3 halfVector=normalize(eye+normalize(vec3(.05,.6,south>.0?1.:-1.)));
            col+=sky*pow(max(dot(halfVector,n),0.),24.)*.17*day*opened;
          #endif
          #ifdef SOFA_FINISH
            col*=.91+.09*max(0.,n.y);
          #endif
          #ifdef RUG_FINISH
            col*=1.-.32*exp(-length(px-vec2(666.,870.))*.025);
          #endif
          #ifdef LIME_FINISH
            float edge=min(abs(px.y-674.),abs(px.y-1169.));
            col*=.76+.24*smoothstep(0.,31.,edge+abs(n.z)*50.);
          #endif
          #ifdef CEILING_FINISH
            col=surface*mix(vec3(.12,.15,.21),vec3(.58+.22*window),day)+warm*.19*light;
          #endif
          #ifdef CURTAIN_FINISH
            col*=.9+.17*n.z+.095*cos(px.x*.92);
          #endif
          #ifdef VIEW_FINISH
            float horiz=clamp(h*.55-.1,0.,1.);
            vec3 outside=mix(vec3(.99,.95,.86),vec3(.64,.81,.97),horiz);
            float tower=floor((P.x+20.)*5.);
            if(h<.68+noise(vec2(tower,1.))*.58){
              outside=mix(vec3(.7,.72,.76),vec3(.95,.92,.87),noise(vec2(tower,2.)));
              outside-=.06*step(.42,fract(P.x*18.))*step(.32,fract(h*16.));
            }
            col=mix(vec3(.08,.13,.24),outside*1.13,day);
          #endif
          #ifdef VOILE_FINISH
            col=mix(vec3(.38,.35,.32)*light,vec3(1.,.99,.96),day);
          #endif
          #ifdef GLOW_FINISH
            col=mix(col,vec3(1.,.87,.66),power);
          #endif
          #ifdef LED_FINISH
            col=mix(col,vec3(1.,.91,.72),light);
          #endif
          #ifdef MIRROR_FINISH
            col+=vec3(.23)*max(0.,eye.x*.46+eye.z*.55+.5);
          #endif
          #ifdef TV_FINISH
            col+=.09*window*day*band(eye.z-.7,.08,.15);
            vec3 picture=mix(vec3(.98,.54,.33),vec3(.24,.33,.49),smoothstep(.85,1.75,h));
            if(h<1.27+.12*sin(P.z*4.)) picture=vec3(.26,.25,.36);
            if(h<1.09+.08*sin(P.z*6.)) picture=vec3(.09,.16,.23);
            col=mix(col,picture,television);
          #endif
          #ifdef BRASS_FINISH
            col+=vec3(.49,.35,.19)*pow(abs(dot(n,normalize(eye+vec3(.5,.5,-.6)))),16.);
          #endif
          #if !defined(GLOW_FINISH) && !defined(LED_FINISH) && !defined(VIEW_FINISH) && !defined(GLASS_FINISH) && !defined(VOILE_FINISH)
            if(viewport.x>0.){
              float visibility=texture2D(occlusion,gl_FragCoord.xy/viewport).r;
              col*=mix(1.,clamp(visibility,0.,1.),.56);
            }
          #endif
          col=min(col,vec3(.78))+.22*(1.-exp(-max(vec3(0.),col-.78)*4.55));
          col+=.014*(noise(gl_FragCoord.xy)-.5);
          gl_FragColor=vec4(col,alpha);
        }`
    });
    materials.set(name,m);
    return m;
  }
  return {material,common,contactMap};
}
