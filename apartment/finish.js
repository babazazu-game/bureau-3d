import * as T from 'three';

const palette = {
  welt:'c1ab93', caramel:'bb7549', moss:'6d7160', throw:'ab8368',
  olive:'647040',twig:'573b22',lime:'ede5d9', ceiling:'fff8f0', trim:'f8f1e6', oak:'c59970', floor:'d6af88',
  walnut:'865639', stone:'e3cbb2', tile:'d3c5b7', rug:'e9dcca', curtain:'a48b73',
  porthole:'23313b', bone:'dfd4c4', ink:'352c26', metal:'aaa49c', brass:'896039', sofa:'f3e7d5', cream:'fff5e5',
  paper:'faf6ef', taupe:'ad8d78', sand:'d6b898', clay:'b6734e', rose:'e29f95', sage:'9bb9ab',
  canvas:'f3e7d9', ceramic:'faf4ee', screen:'272425', tv:'282629', water:'9bc5cb', mirror:'bab9b2',
  view:'ffffff', glow:'ffdfad', led:'fff0cb', voile:'fff8e9', glass:'abc6ca'
};
const finishes = {
  throw:['rough_linen',1.2,.85], moss:['rough_linen',1.8,.81], caramel:['rough_linen',1.65,.72],
  floor:['laminate_floor_02',.42,.48], oak:['natural_walnut_veneer',.63,.42],
  walnut:['natural_walnut_veneer',.41,.74], stone:['marble_01',.68,.45], tile:['marble_01',.46,.2],
  lime:['white_stucco',1,.15], rug:['rough_linen',1.35,.88], sofa:['rough_linen',1.9,.72],
  curtain:['rough_linen',2,.23], canvas:['rough_linen',1.7,.34], rose:['rough_linen',1.55,.52],
  sage:['rough_linen',1.55,.52], taupe:['rough_linen',1.35,.51], cream:['rough_linen',2,.29]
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

// The atlas stores 64 horizontal slices in an 8 x 8 grid. Convert once to
// a single-channel, linearly filtered WebGL2 volume (4.06 MiB on the GPU).
async function loadVolume(maxSize){
  const image=await new T.ImageLoader().loadAsync('./occlusion.png?v=20261219i');
  // Some mobile GPUs cap all three axes at 256. Resample only Z. Each
  // source row of tiles maps to an integral number of destination rows.
  const w=208,h=Math.min(320,maxSize);
  if(image.width!==8*w||image.height!==8*320)throw Error('Размер карты затенения');
  const canvas=document.createElement('canvas');
  canvas.width=image.width;
  canvas.height=8*h;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  const rgba=ctx.getImageData(0,0,canvas.width,canvas.height).data;
  const data=new Uint8Array(w*h*64);
  let dst=0;
  for(let layer=0;layer<64;layer++){
    for(let z=0;z<h;z++){
      let src=4*((Math.floor(layer/8)*h+z)*8*w+(layer%8)*w);
      for(let x=0;x<w;x++,src+=4)data[dst++]=rgba[src];
    }
  }
  canvas.width=canvas.height=0;
  const texture=new T.Data3DTexture(data,w,h,64);
  texture.format=T.RedFormat;
  texture.minFilter=texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

export async function surfaces(plan,advance,maxSize=320){
  const textures={};
  // A missing optional bake keeps the screen-space and floor shadows.
  const volume=loadVolume(maxSize).catch(error=>{
    console.warn('Карта затенения недоступна',error);
    return null;
  });
  const loader=new T.TextureLoader();
  await Promise.all([...new Set(Object.values(finishes).map(v=>v[0]))].map(async key=>{
    const map=await loader.loadAsync('./'+key+'.jpg');
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.anisotropy=4;
    textures[key]=map;
    advance();
  }));
  // Do not hold the tour indefinitely on an unavailable optional file.
  let timer;
  const grace=new Promise(resolve=>{timer=setTimeout(()=>resolve(null),3000);});
  const baked=await Promise.race([volume,grace]);
  clearTimeout(timer);
  const common={
    baked:{value:baked},
    dynamicEdges:{value:[...plan.doors,...plan.curtains].map(()=>new T.Vector4())},
    reflected:{value:null},panelCenter:{value:new T.Vector3()},
    panelSize:{value:new T.Vector2()},panelRight:{value:new T.Vector3()},
    floorMask:{value:null},occlusion:{value:null},viewport:{value:new T.Vector2()},day:{value:1},light:{value:1},bulbs:{value:plan.lights.map(()=>1)},
    positions:{value:plan.lights.map(l=>new T.Vector3((l.x-500)/plan.scale,l.z,(l.y-1174)/plan.scale))},
    opened:{value:1}, // Compatibility with cached tour.js from the first release.
    openings:{value:new T.Vector3(1,1,1)},television:{value:0},scale:{value:plan.scale},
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
      defines:{...(baked?{STATIC_VOLUME:1}:{}),[key.toUpperCase()+'_FINISH']:1},
      uniforms:{...common,albedo:{value:textures[texture]},tint:{value:tint},alpha:{value:alpha},
        tiling:{value:repeat},strength:{value:strength},power:{value:1}},
      side:['throw','cream','curtain','voile','olive'].includes(key)?T.DoubleSide:T.FrontSide,
      forceSinglePass:true,
      transparent:alpha<1,depthWrite:alpha===1,
      vertexShader:`
        varying vec3 P,N;
        varying vec2 coord;
        void main(){
          P=(modelMatrix*vec4(position,1.)).xyz;
          N=normalize(transpose(mat3(viewMatrix))*normalMatrix*normal);
          coord=uv;
          gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
        }`,
      fragmentShader:`
        varying vec3 P,N;
        varying vec2 coord;
        uniform vec3 tint,openings;
        #ifdef STATIC_VOLUME
          uniform highp sampler3D baked;
          #if defined(FLOOR_FINISH) || defined(TILE_FINISH) || defined(RUG_FINISH)
            uniform vec4 dynamicEdges[${plan.doors.length+plan.curtains.length}];
          #endif
        #endif
        #if defined(MIRROR_FINISH) || defined(TV_FINISH)
          uniform sampler2D reflected;
          uniform vec3 panelCenter,panelRight;
          uniform vec2 panelSize;
        #endif
        uniform sampler2D albedo, floorMask, occlusion;
        uniform vec2 viewport;
        uniform float day,light,power,television,tiling,alpha,strength,scale;
        uniform float bulbs[${plan.lights.length}];
        uniform vec3 positions[${plan.lights.length}];
        #ifdef VIEW_FINISH
        // Project onto distant facades in world space. Opposite windows see
        // different districts. The skyline stays distant when walking up.
        float hash21(vec2 p){
          vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));
          a+=dot(a,a.yzx+33.33);
          return fract((a.x+a.y)*a.z);
        }
        float noise2d(vec2 p){
          vec2 i=floor(p),u=fract(p);
          u=u*u*(3.-2.*u);
          return mix(mix(hash21(i),hash21(i+vec2(1.,0.)),u.x),
                     mix(hash21(i+vec2(0.,1.)),hash21(i+1.),u.x),u.y);
        }
        // A courtyard on the same datum as the tower bases. Distances in metres.
        vec3 street(vec2 p,vec3 air){
          vec2 uv=p+vec2(28.,8.);
          float aa=clamp(max(fwidth(p.x),fwidth(p.y))*.5,.05,2.);
          float road=abs(mod(uv.y,96.)-60.);
          float crossRoad=abs(mod(uv.x,160.)-88.);
          float edge=min(road,crossRoad);
          float noise=noise2d(uv*.29)*.12+noise2d(uv*1.4)*.085;
          float walkway=abs(mod(uv.x+uv.y*.56,35.)-17.5);
          vec3 garden=vec3(.34,.42,.27)+noise;
          vec3 path=vec3(.59,.565,.52)+noise*.48;
          vec3 c=mix(path,garden,smoothstep(10.-aa,10.+aa,edge)*smoothstep(.95-aa,.95+aa,walkway));
          float lane=abs(mod(edge+.05,3.5)-.15);
          float dash=step(3.,mod(uv.x+uv.y,7.));
          float stripe=1.-smoothstep(.04,.12+aa,lane);
          vec3 asphalt=vec3(.29,.305,.32)+noise*.36+stripe*dash*.25/(1.+aa*4.);
          c=mix(c,asphalt,1.-smoothstep(7.-aa,7.+aa,edge));
          float lampX=mod(uv.x,21.)-10.5;
          float lampD=length(vec2(lampX,road-8.4));
          // Two staggered lines of roadside trees with sunlit crowns and soft shadows.
          vec2 grid=vec2(uv.x+step(60.,mod(uv.y,96.))*4.,road-10.);
          vec2 id=floor(grid/7.);
          float seed=hash21(id);
          vec2 d=mod(grid,7.)-3.5+(vec2(seed,hash21(id+.7))-.5)*1.1;
          float trees=step(0.,id.y)*step(id.y,1.)*step(14.,abs(mod((id.x+.5)*7.-step(60.,mod(uv.y,96.))*4.,160.)-88.))*step(.13,seed);
          float radius=2.1+seed*.70;
          float crown=noise2d(p*2.7);
          float height=length(d)+(.095-noise)*5.+.54*(crown-.5);
          float rim=1.-smoothstep(radius-.92,radius,height);
          c*=1.-.46*trees*(1.-smoothstep(radius-1.,radius+1.,length(d+vec2(.7,-.6))));
          vec3 leaves=mix(vec3(.15,.24,.16),vec3(.42,.49,.24),seed)+noise*.68;
          c=mix(c,leaves*(.46+.32*rim+.36*crown+.095*(d.x-d.y)),trees*(1.-smoothstep(radius-aa,radius+aa,height)));
          // Service lane, parked vehicles and pools of light along the main avenue.
          float parking=abs(road-28.);
          float apron=1.-smoothstep(4.-aa,4.+aa,parking);
          c=mix(c,asphalt*.91,apron*smoothstep(9.,11.,crossRoad));
          vec2 carID=vec2(floor(uv.x/2.82),floor((uv.y+2.)/48.));
          float tone=hash21(carID);
          vec2 pos=vec2(mod(uv.x,2.82)-1.41,road-28.);
          float car=max(abs(pos.x)-.92,abs(pos.y)-1.94);
          float parked=step(.29,tone)*step(11.,abs(mod((carID.x+.5)*2.82,160.)-88.))*(1.-smoothstep(-aa,aa,car));
          vec3 paint=mix(vec3(.16,.18,.21),vec3(.93,.91,.87),tone*tone);
          if(tone>.53&&tone<.60)paint=vec3(.58,.17,.09);
          c=mix(c,paint*(1.-.64*smoothstep(.48,.81,abs(pos.y))*(1.-smoothstep(1.24,1.53,abs(pos.y)))),parked);
          float castShade=0.;
          for(int i=0;i<3;i++){
            float z=i==0?598.:i==1?284.:113.;
            float block=34.+float(i)*3.;
            float idX=floor((p.x+clamp((z-p.y)*.53,0.,14.))/block);
            vec2 seedB=vec2(idX,sign(P.z)*17.+float(i)*7.);
            float width=8.+8.*hash21(seedB+4.);
            float dx=p.x-(idX+.5)*block;
            float dz=p.y-z;
            float hasTower=step(24.,abs(mod((idX+.5)*block+28.,160.)-88.));
            float base=max(abs(dx)-width,abs(dz-5.)-6.);
            float footprint=1.-smoothstep(-2.,3.,base);
            c=mix(c,path*.77,footprint*hasTower);
            float shade=max(abs(dx+clamp(-dz*.53,0.,14.))-width,abs(dz+8.)-12.);
            castShade=max(castShade,hasTower*max(.52*exp(-max(base,0.)*.37),.35*(1.-smoothstep(-1.,2.,shade))));
          }
          c*=1.-castShade;
          vec3 night=c*vec3(.2,.26,.39)+vec3(1.,.60,.27)*(.45*exp(-lampD*.38)+1.15*exp(-lampD*2.));
          return mix(mix(night,c,day),air,clamp((p.y-36.)*.002,.095,.81));
        }
        vec3 skyline(vec3 ray){
          float side=sign(P.z);
          vec2 slope=ray.xy/max(.08,abs(ray.z));
          float lift=smoothstep(-.035,.36,slope.y);
          vec3 skyDay=mix(vec3(1.14,1.07,.95),vec3(.54,.77,1.02),lift);
          vec3 skyDusk=mix(vec3(.84,.47,.35),vec3(.08,.15,.34),sqrt(lift));
          vec3 air=mix(skyDusk,skyDay,day);
          float reach=(cameraPosition.y+42.)/max(.001,-ray.y);
          vec2 ground=(cameraPosition.xz+ray.xz*reach)*vec2(1.,side);
          vec3 city=mix(air,street(ground,air),smoothstep(.018,.09,-slope.y));
          float cloud=noise2d(slope*vec2(2.,9.))*.64+noise2d(slope*vec2(6.,17.))*.36;
          city=mix(city,mix(vec3(.91,.63,.49),vec3(1.,.99,.965),day),
                   .46*smoothstep(.5,.82,cloud)*lift);
          for(int layer=0;layer<3;layer++){
            float l=float(layer);
            float distanceZ=layer==0?598.:layer==1?284.:113.;
            vec2 q=cameraPosition.xy+slope*(distanceZ-side*cameraPosition.z);
            float block=34.+l*3.;
            float id=floor(q.x/block);
            vec2 seed=vec2(id,side*17.+l*7.);
            float style=hash21(seed);
            float x=mod(q.x,block)-block*.5;
            float width=8.+8.*hash21(seed+4.);
            float roof=floor(7.+style*17.-l*2.)*3.1-42.;
            float y=q.y-roof;
            float aa=max(.015,fwidth(q.y));
            float edge=max(abs(x)-width,y);
            edge=min(edge,max(abs(x+2.)-width*.42,y-2.));
            edge=max(edge,-42.-q.y);
            float hasTower=step(24.,abs(mod((id+.5)*block+28.,160.)-88.));
            float cover=hasTower*(1.-smoothstep(-aa,aa,edge));
            float corner=width*(.19+.52*hash21(seed+5.));
            float wing=max(0.,x-corner);
            float bay=2.45+1.45*hash21(seed+6.);
            vec2 grid=vec2((x+wing*.78)/bay,(y+.24*wing)/3.1);
            vec2 cell=abs(fract(grid)-.5);
            vec2 blur=min(vec2(.45),fwidth(grid)*.48);
            vec2 pane=1.-smoothstep(vec2(.32,.33)-blur,vec2(.32,.33)+blur,cell);
            float balcony=step(.45,hash21(seed+31.))*step(2.,mod(floor(grid.x),4.));
            float glass=pane.x*pane.y*step(y,-.35);
            float shade=smoothstep(corner,corner+aa,x);
            vec3 facade=mix(vec3(.81,.77,.70),vec3(.52,.59,.65),hash21(seed+3.));
            float tint=hash21(floor(grid)+seed*17.);
            float mullion=1.-smoothstep(.015,.015+blur.x,cell.x);
            vec3 paneColor=mix(vec3(.18,.295,.38),vec3(.58,.70,.77),tint);
            float sill=1.-smoothstep(.015,.018+blur.y,abs(fract(grid.y)-.09));
            facade=mix(facade,paneColor,glass*(.92-.26*mullion))*(1.-shade*.29);
            facade*=1.-.19*sill-.18*(1.-smoothstep(.13,.13+aa,abs(y+.49)));
            float rail=1.-smoothstep(.085,.10+blur.y,abs(fract(grid.y)-.21));
            facade=mix(facade,facade*.64+vec3(.12,.18,.2)*rail,balcony);
            facade*=1.-.13*(1.-smoothstep(.06,.065+blur.x,abs(fract(grid.x)-.12)));
            float pier=step(.45,hash21(seed+15.))*step(1.,mod(floor(grid.x),3.));
            facade*=1.-.19*pier*(1.-glass);
            facade*=.76+.24*smoothstep(-42.,-24.,q.y);
            float lamp=smoothstep(.60,.82,hash21(floor(grid)+seed*32.));
            vec3 lampTint=mix(vec3(1.14,.67,.29),vec3(.9,.93,1.),pow(tint,4.));
            vec3 dusk=vec3(.055,.071,.135)+facade*.104+lamp*glass*lampTint*(1.-.64*mullion)*(.88-.36*rail);
            vec3 building=mix(dusk,facade,day);
            city=mix(city,mix(building,air,.68-.22*l),cover);
          }
          return city;
        }
        #endif
        float band(float pos, float radius, float fade){
          return 1.-smoothstep(radius,radius+fade,abs(pos));
        }
        float pool(vec3 pos,vec3 range){
          vec3 d=(P-pos)/range;
          return 1./(1.+dot(d,d)*2.);
        }
        void main(){
          vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.);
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
          float opened=1.;
          if(px.y<1174. && px.x>500.) opened=px.x<819.?openings.x:openings.y;
          if(px.y>1668. && px.x>800.) opened=openings.z;
          // Glazing centres and sill/head are defined by window() in arena.py.
          // Approximate the solid angle of the opening and the surface's
          // incidence to separate the cool window light from the warm bounce.
          float midX=px.x<500.?371.:px.x<819.?666.:957.5;
          float paneY=px.y>1668.?2016.:664.;
          vec3 toPane=vec3((midX-px.x)/scale,1.565-h,(paneY-px.y)/scale);
          float distance2=dot(toPane,toPane);
          float exposure=window*opened/(1.+.095*distance2);
          float incidence=clamp(dot(toPane,n)*inversesqrt(distance2+.19)+.18,0.,1.);
          float natural=(.50+.195*window+.045*pow(window,4.))*(.47+.53*opened);
          vec3 lit=mix(vec3(.16,.19,.27),sky*natural,day)*facing;
          lit+=mix(vec3(.082,.114,.187),vec3(.288,.357,.448),day)*exposure*(.18+.82*incidence);
          vec3 warm=vec3(1.,.79,.56);
          lit+=light*warm*(.115+.19*(1.-day))*(.8+.19*h);
          for(int i=0;i<${plan.lights.length};i++){
            vec3 delta = positions[i]-P;
            float d=dot(delta,delta);
            lit+=warm*bulbs[i]*(.08+.54*max(0.,dot(normalize(delta),n)))/(1.+d*3.5);
          }
          // Under-cabinet and wardrobe strip wash.
          if(px.x<320. && px.y>864. && px.y<1230. && h<1.58){
            float nearBack=exp(-.022*abs(px.x-271.));
            lit+=light*vec3(1.,.86,.65)*nearBack*(.15+.29*smoothstep(.87,1.56,h));
          }
          if(px.x>679. && px.x<722. && px.y>1300. && px.y<1342.){
            float distToShelf=mod(.05-h,.43);
            lit+=light*vec3(1.,.81,.59)*(.095+.29*exp(-7.*distToShelf));
          }
          if(px.x<846. && px.x>809. && px.y>1426. && px.y<1535.){
            float dy=abs(abs(px.y-1472.)-11.);
            lit+=light*vec3(1.,.77,.46)*.69*exp(-.12*dy)*band(h-1.53,.40,.34);
          }
          // Soft light from the mirrors and the overhead wet-room fixtures.
          if(px.x>935. && (px.y>1179. && px.y<1330. || px.y>1402. && px.y<1617.)){
            float offsetY=px.y-(px.y<1330.?1220.:1512.);
            float wallDistance=abs(px.x-1082.);
            vec3 offset=vec3(wallDistance*.022,offsetY*.019,(h-1.54)*1.5);
            float halo=exp(-wallDistance*.095)*band(offsetY,30.,24.)*band(h-1.61,.51,.25);
            lit+=light*vec3(1.,.89,.75)*(.105+.30/(1.+dot(offset,offset))+.49*halo);
          }
          // Four recessed downlights in the living room (arena.py).
          if(px.x>500. && px.x<820. && px.y<1169.){
            vec2 nearestSpot=(abs(px-vec2(665.5,878.))-vec2(72.5,115.))/scale;
            float fall=max(.04,2.77-h);
            float cone=dot(nearestSpot,nearestSpot)/(.07+fall*fall);
            float beam=exp(-2.35*cone)*(.65+.35*max(0.,n.y));
            lit+=vec3(1.,.84,.63)*light*beam*(.055+.27*(1.-day));
          }
          // Recessed strip below the floating cabinet, 1.98 m long.
          float strip=step(px.x,819.)*band(px.y-891.,91.,24.)*exp(-abs(px.x-786.)*.039);
          lit+=light*vec3(1.,.65,.32)*strip*(1.-smoothstep(.10,.29,h))*(.40+.40*(1.-day));
          lit+=warm*light*pool(vec3(-.89,1.5,-2.36),vec3(.68,.57,1.1))*(.41-.15*day);
          float contact=texture2D(floorMask,px/vec2(1200.,2100.)).r;
          #ifdef STATIC_VOLUME
            contact=mix(contact,1.,.46);
          #endif
          float ao=mix(contact,1.,smoothstep(0.,.38,h));
          ao*=.81+.19*smoothstep(.0,.3,2.81-h+max(0.,-n.y));
          float sunX=px.x+(px.y-675.)*.49+h*30.;
          float sunPatch=band(sunX-660.,88.,16.)*(1.-.66*band(sunX-660.,3.,7.));
          sunPatch*=band(px.y-910.+h*115.,115.,24.)*step(505.,px.x)*step(px.x,815.);
          lit+=vec3(.25,.209,.15)*sunPatch*day*opened*max(0.,n.y*.85+n.x*.42);
          vec3 col=surface*lit*ao;
          #if defined(SOFA_FINISH) || defined(CURTAIN_FINISH) || defined(RUG_FINISH) || defined(CREAM_FINISH) || defined(MOSS_FINISH) || defined(CARAMEL_FINISH) || defined(THROW_FINISH)
            float fuzz=pow(max(0.,1.-abs(dot(eye,n))),3.);
            col+=lit*.095*fuzz;
            col*=1.+.42*(grain-mean);
          #elif defined(STONE_FINISH) || defined(TILE_FINISH) || defined(WALNUT_FINISH) || defined(FLOOR_FINISH)
            vec3 halfVector=normalize(eye+normalize(vec3(.05,.6,south>.0?1.:-1.)));
            // Soft, rough reflection of the window opening on polished finishes.
            vec3 ray=reflect(-eye,n);
            float depth=abs(toPane.z)/max(.025,abs(ray.z));
            vec2 hit=abs(ray.xy*depth-toPane.xy);
            float rough=.28+.18*depth;
            vec2 shape=1.-smoothstep(vec2(1.)-rough,vec2(1.)+rough,hit);
            float fresnel=pow(1.-clamp(dot(eye,n),0.,1.),3.);
            float reflectedPane=shape.x*shape.y*smoothstep(.0,.18,ray.z*sign(toPane.z));
            col+=vec3(.86,.93,1.)*(.085+.21*fresnel)*reflectedPane*opened*day*window;
            col+=sky*pow(max(dot(halfVector,n),0.),24.)*.095*day*opened;
          #endif
          #ifdef CANVAS_FINISH
            // Original landscape prints. Use wall coordinates in metres,
            // so print margins and the sun remain round across different frames.
            bool lounge=px.x<700.;
            bool kids=px.y>1600.;
            bool right=px.x>1000.;
            float mid=lounge?879.:kids?1839.:right?963.:880.;
            float w=(lounge?123.:kids?64.:right?67.:110.)/scale;
            float base=lounge?1.21:kids?1.15:right?1.13:1.23;
            vec2 q=vec2((px.y-mid)/scale*(right?1.:-1.),h-base-.634);
            float t=q.x/w+.5;
            float border=min(w*.5-abs(q.x),.61-abs(q.y));
            float aa=max(.0007,.41*length(fwidth(q)));
            vec3 ink=vec3(.97,.924,.84);
            vec3 rust=kids?(right?vec3(.38,.58,.54):vec3(.84,.54,.50)):vec3(.76,.39,.19);
            float disk=length(q-vec2((lounge?.16:-.15)*w,.20))-(kids?.127:.177);
            ink=mix(ink,rust,1.-smoothstep(-aa,aa,disk));
            float phase=lounge?.2:right?2.5:4.;
            for(int k=0;k<4;k++){
              float j=float(k);
              float line=.075-j*.141+.094*sin(t*5.2+2.2*j+phase)
                       +.024*sin(t*12.+j*3.)+.008*sin(t*25.+j);
              vec3 dune=k==0?vec3(.84,.701,.56):k==1?mix(rust,vec3(.84,.70,.56),.34):
                        k==2?vec3(.40,.425,.35):vec3(.21,.25,.245);
              ink=mix(ink,dune,1.-smoothstep(-aa,aa,q.y-line));
              if(k==2){
                float ribbon=abs(q.y-line+.026);
                ink=mix(ink,vec3(.99,.84,.57),.68*(1.-smoothstep(.002,.002+aa,ribbon)));
              }
            }
            col=mix(col,ink*lit*ao*(1.+.4*(grain-mean)),smoothstep(.061,.061+aa,border));
          #endif
          #ifdef THROW_FINISH
            float rib=sin(1170.*P.x+2.*sin(24.*P.y));
            col*=1.+.07*rib*(1.-smoothstep(.4,2.9,1170.*fwidth(P.x)));
          #endif
          #ifdef OLIVE_FINISH
            col*=.73+.37*abs(n.y)+.08*sin(70.*h);
          #endif
          #if defined(TAUPE_FINISH) || defined(ROSE_FINISH) || defined(SAGE_FINISH)
            if(h>.42 && h<.68 && px.x>810.){
              float across=px.y>1600.?px.x:px.y;
              float seam=abs(fract(across/18.)-.5)*18.;
              col*=1.-.045*(1.-smoothstep(.08,.35,seam));
              col+=lit*.075*pow(max(0.,1.-abs(dot(eye,n))),3.);
            }
          #endif
          #ifdef SOFA_FINISH
            col*=.88+.12*max(0.,n.y);
            float seat=band(px.y-879.,95.,12.)*band(px.x-567.,35.,8.);
            col*=1.-.15*seat*band(h-.496,.01,.035)*exp(-.041*abs(px.x-540.));
          #endif
          #ifdef RUG_FINISH
            if(px.x<800. && px.y<1169.){
              vec2 rim=vec2(117.5,122.)-abs(px-vec2(654.5,880.));
              float edge=min(rim.x,rim.y);
              col*=1.-.14*band(edge-5.,.45,.43)-.09*band(edge-7.,.2,.44);
            }
            col*=1.-.36*exp(-length(px-vec2(666.,870.))*.025);
          #endif
          #ifdef LIME_FINISH
            float edge=min(abs(px.y-674.),abs(px.y-1169.));
            col*=.76+.24*smoothstep(0.,31.,edge+abs(n.z)*50.);
          #endif
          #ifdef CEILING_FINISH
            col=surface*mix(vec3(.12,.15,.21),vec3(.54+.20*window)*(.72+.28*opened),day)+warm*.19*light+vec3(.10,.13,.18)*exposure;
          #endif
          #ifdef CURTAIN_FINISH
            float wave=.53+.43*abs(n.z)+n.x*.085;
            float hem=band(h-.13,.002,.005)+band(h-2.68,.003,.004);
            col*=wave*(1.-.15*hem);
            col+=sky*.07*day*abs(n.z);
          #endif
          #ifdef VIEW_FINISH
            col=skyline(-eye);
          #endif
          #ifdef VOILE_FINISH
            col=mix(vec3(.12,.14,.21)+vec3(.21,.15,.10)*light,vec3(.96,.96,.95),day)*(.82+.18*abs(n.z));
          #endif
          #ifdef GLOW_FINISH
            col=mix(col,vec3(1.,.87,.66),power);
          #endif
          #ifdef LED_FINISH
            col=mix(col,vec3(1.,.91,.72),light);
          #endif
          #ifdef MIRROR_FINISH
            vec3 local=P-panelCenter;
            if(panelSize.x>0. && length(local)<1. && abs(dot(n,panelRight))<.3 && abs(n.y)<.3){
              vec2 uv=.5+vec2(dot(local,panelRight),local.y)/panelSize;
              col=texture2D(reflected,uv).rgb*vec3(.92,.95,.96)+lit*.045;
            }else col+=vec3(.23)*max(0.,eye.x*.46+eye.z*.55+.5);
          #endif
          #ifdef METAL_FINISH
            col+=vec3(.36,.35,.32)*pow(abs(dot(n,normalize(eye+vec3(-.37,.8,.37)))),10.)*(.2+.4*light+.4*day);
          #endif
          #ifdef PORTHOLE_FINISH
            // Smoked glass, inner drum, rubber seal and a curved strip highlight.
            vec2 q=vec2((px.x-963.)/13.8,(h-.419)*scale/13.8);
            float radius=length(q);
            vec2 drum=q+eye.xy*.16;
            float ring=length(drum);
            float collar=band(ring-.77,.038,.075);
            float trim=band(radius-.94,.018,.055);
            vec2 grid=fract(drum*12.)-.5;
            float holes=smoothstep(.10,.24,length(grid));
            float sheenBand=band(q.y+.32*q.x-.40-.15*eye.y,.12,.09)*band(q.x+.24,.35,.22);
            vec3 smoked=vec3(.10,.127,.15)+vec3(.21,.235,.26)*collar;
            smoked+=.055*holes*(1.-smoothstep(.4,.68,ring));
            smoked+=vec3(.29,.31,.32)*trim+vec3(.32,.29,.25)*sheenBand;
            col=smoked*lit;
          #endif
          #if defined(TILE_FINISH) || defined(LIME_FINISH)
            // Match joints across adjacent wet-room walls with a shared origin.
            if(px.x>934. && ((px.y>1178. && px.y<1331.)||(px.y>1401. && px.y<1618.))){
              float y0=px.y<1360.?1179.:1402.;
              vec2 uv=(px-vec2(935.,y0))/scale;
              if(abs(n.y)<.5)uv=vec2(abs(n.x)>.5?uv.y:uv.x,h);
              vec2 size=abs(n.y)<.5?vec2(1.2,.6):vec2(.6);
              vec2 dist=abs(fract(uv/size+.5)-.5)*size;
              vec2 aa=max(fwidth(uv),vec2(.0002));
              vec2 seam=(1.-smoothstep(vec2(.00065),.00095+aa*.55,dist))*min(vec2(1.),.002/aa);
              col*=1.-.21*max(seam.x,seam.y);
            }
          #endif
          #ifdef CERAMIC_FINISH
            vec3 gloss=normalize(eye+normalize(vec3(.24,1.,.39)));
            col+=lit*(.16*pow(max(0.,dot(gloss,n)),42.)+.05*pow(1.-min(1.,abs(dot(eye,n))),4.));
          #endif
          #ifdef TV_FINISH
            if(panelSize.x>1. && abs(n.x)>.95){
              vec3 d=P-panelCenter;
              vec2 uv=.5+vec2(dot(d,panelRight),d.y)/panelSize;
              vec3 reflection=texture2D(reflected,uv).rgb;
              col=.46*col+reflection*(.14+.15*pow(1.-min(abs(n.x*eye.x),1.),3.));
            }else col+=.09*window*day*band(eye.z-.7,.08,.15);
            vec3 picture=mix(vec3(.98,.54,.33),vec3(.24,.33,.49),smoothstep(.85,1.75,h));
            if(h<1.27+.12*sin(P.z*4.)) picture=vec3(.26,.25,.36);
            if(h<1.09+.08*sin(P.z*6.)) picture=vec3(.09,.16,.23);
            col=mix(col,picture,television);
          #endif
          #ifdef BRASS_FINISH
            col+=vec3(.49,.35,.19)*pow(abs(dot(n,normalize(eye+vec3(.5,.5,-.6)))),16.);
          #endif
          #if !defined(GLOW_FINISH) && !defined(LED_FINISH) && !defined(VIEW_FINISH) && !defined(GLASS_FINISH) && !defined(VOILE_FINISH)
            // Sample on the exposed side of the surface. Subtract the
            // contribution of a lone plane at the same distance.
            #ifdef STATIC_VOLUME
              vec3 probe=(P+n*.075-vec3(-3.3,-.2,-6.1))/vec3(10.4,3.2,16.);
              float density=texture(baked,probe.xzy).r;
              col*=1.-.38*smoothstep(.29,.77,density);
              #if defined(FLOOR_FINISH) || defined(TILE_FINISH) || defined(RUG_FINISH)
                if(h<.06 && n.y>.8){
                  float nearest=400.;
                  for(int i=0;i<${plan.doors.length+plan.curtains.length};i++){
                    vec4 e=dynamicEdges[i];
                    vec2 d=px-e.xy;
                    d-=e.zw*clamp(dot(d,e.zw)/dot(e.zw,e.zw),0.,1.);
                    nearest=min(nearest,dot(d,d));
                  }
                  col*=1.-.24*exp(-nearest*.022)-.115*exp(-nearest*.006);
                }
              #endif
            #else
              if(viewport.x>0.){
                float visibility=texture2D(occlusion,gl_FragCoord.xy/viewport).r;
                col*=mix(1.,clamp(visibility,0.,1.),.56);
              }
            #endif
          #endif
          col=min(col,vec3(.78))+.22*(1.-exp(-max(vec3(0.),col-.78)*4.55));
          #ifdef VOILE_FINISH
            gl_FragColor=vec4(col,.21+.39*(1.-abs(n.z))+.13*(1.-smoothstep(.12,.13,h)));
          #else
            gl_FragColor=vec4(col,alpha);
          #endif
        }`
    });
    materials.set(name,m);
    return m;
  }
  return {material,common,contactMap};
}
