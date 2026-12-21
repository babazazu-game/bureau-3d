import {lightField,probeGL} from './field.js?v=20261221-r7';
import {switches,uniformCode} from './circuits.js?v=20261221-r8';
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
  sand:['rough_linen',1.45,.48],
  throw:['rough_linen',1.2,.85], moss:['rough_linen',1.8,.81], caramel:['rough_linen',1.65,.72],
  floor:['laminate_floor_02',.42,.48], oak:['natural_walnut_veneer',.63,.42],
  walnut:['natural_walnut_veneer',.41,.74], stone:['marble_01',.48,.36], tile:['marble_01',.46,.2],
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
  const image=await new T.ImageLoader().loadAsync('./occlusion.png?v=20261220e');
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
  const fieldJob=lightField();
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
    film:{value:0},
    roomRadiance:{value:await fieldJob},baked:{value:baked},
    sunDepth:{value:null},sunMatrix:{value:new T.Matrix4()},
    sunVector:{value:new T.Vector3(.30,.63,-1).normalize()},
    wetDoors:{value:new T.Vector2()},
    dynamicEdges:{value:[...plan.doors,...plan.curtains].map(()=>new T.Vector4())},
    reflected:{value:null},panelCenter:{value:new T.Vector3()},
    panelSize:{value:new T.Vector2()},sideMaps:{value:Array(4).fill(null)},sidePanels:{value:Array.from({length:4},()=>new T.Vector4())},
    sw:switches,floorMask:{value:null},occlusion:{value:null},viewport:{value:new T.Vector2()},day:{value:1},light:{value:1},bulbs:{value:plan.lights.map(()=>1)},
    positions:{value:plan.lights.map(l=>new T.Vector3((l.x-500)/plan.scale,l.z,(l.y-1174)/plan.scale))},
    opened:{value:1}, // Compatibility with cached tour.js from the first release.
    openings:{value:new T.Vector3(1,1,1)},television:{value:0},scale:{value:plan.scale},
  };
  // Same animated edge as the collision and contact-shadow passes.
  common.loggiaLeaf={value:common.dynamicEdges.value[0]};
  const materials=new Map();
  function material(key,action){
    const lampIndex=action.startsWith('lamp')?Number(action.slice(4)):-1;
    const door=key==='oak'&&action.startsWith('door');
    const name=key+'-'+lampIndex+(door?'-door':'');
    if(materials.has(name)) return materials.get(name);
    const [texture,repeat,strength]=finishes[key]||['white_stucco',1,0];
    const tint=new T.Color('#'+palette[key]).convertLinearToSRGB();
    const alpha=key==='voile'?.29:key==='glass'?.22:1;
    const m=new T.ShaderMaterial({
      defines:{...(door?{VENEER_DOOR:1}:{}),...(baked?{STATIC_VOLUME:1}:{}),[key.toUpperCase()+'_FINISH']:1},
      uniforms:{...common,linenMap:{value:textures.rough_linen},veneerMap:{value:textures.natural_walnut_veneer},albedo:{value:textures[texture]},tint:{value:tint},alpha:{value:alpha},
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
        uniform vec2 wetDoors;
        uniform highp sampler2DShadow sunDepth;
        uniform mat4 sunMatrix;
        uniform vec3 sunVector;
        uniform vec4 loggiaLeaf;
        #ifdef STATIC_VOLUME
          uniform highp sampler3D baked;
          #if defined(FLOOR_FINISH) || defined(TILE_FINISH) || defined(RUG_FINISH)
            uniform vec4 dynamicEdges[${plan.doors.length+plan.curtains.length}];
          #endif
        #endif
        #if defined(MIRROR_FINISH) || defined(TV_FINISH)
          uniform sampler2D sideMaps[4];
          uniform vec4 sidePanels[4];
        #endif
        ${probeGL}
        uniform float film;
        uniform sampler2D panorama;
        uniform sampler2D albedo, floorMask, occlusion, linenMap, veneerMap;
        uniform vec2 viewport;
        uniform float day,light,power,television,tiling,alpha,strength,scale;
        ${uniformCode}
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
          // Crosswalks at the four corners, with a clear junction centre.
          vec2 crossing=vec2(min(road,crossRoad),max(road,crossRoad));
          float zebra=1.-smoothstep(.16,.25+aa,abs(mod(crossing.x+.5,1.)-.5));
          zebra*=1.-smoothstep(1.36,1.6+aa,abs(crossing.y-10.2));
          c+=.39*zebra*(1.-smoothstep(6.45,6.8,crossing.x))*(1.-smoothstep(.25,.65,aa));
          // Stationary traffic in both directions; lights follow the same footprint.
          float offset=sign(mod(uv.y,96.)-60.);
          vec2 laneKey=vec2(floor((offset*p.x+29.+5.4*offset)/21.),floor(uv.y/96.)*4.+offset);
          float model=hash21(laneKey+1.83);
          vec2 vehicle=vec2(mod(offset*p.x+29.+5.4*offset,21.)-10.5,road-(model<.5?1.74:5.24));
          float traffic=step(.43,hash21(laneKey))*smoothstep(10.,14.,crossRoad);
          vehicle.x+=(model-.5)*4.;
          float shape=length(max(abs(vehicle)-vec2(1.79,.59),0.))-.38;
          float body=traffic*(1.-smoothstep(-aa,aa,shape));
          vec3 chassis=mix(vec3(.14,.15,.17),vec3(.89,.88,.84),fract(model*3.4));
          float windows=1.-smoothstep(.20,.36+aa,abs(abs(vehicle.x)-1.04));
          windows*=1.-smoothstep(.52,.80+aa,abs(vehicle.y));
          float under=length(max(abs(vehicle-vec2(.26,.41))-vec2(1.78,.52),0.));
          c*=1.-traffic*.48*(1.-smoothstep(.24,.92+aa,under));
          c=mix(c,mix(chassis,vec3(.16,.245,.32),windows)*(.88+.15*vehicle.y),body);
          float headlight=traffic*exp(-length(vec2(abs(vehicle.x)-2.,abs(vehicle.y)-.65))*3.1);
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
          night+=mix(vec3(.98,.12,.04),vec3(1.,.92,.77),step(0.,vehicle.x))*headlight;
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
            // Intersect each tower as a box 11 m deep. In a gap the ray
            // can hit the next plot. Test the front plot first so the visible
            // front never gets replaced by a more distant side wall.
            float id=floor(q.x/block);
            vec2 seed=vec2(id,side*17.+l*7.);
            float x=q.x-(id+.5)*block;
            float width=8.+8.*hash21(seed+4.);
            float front=step(24.,abs(mod((id+.5)*block+28.,160.)-88.));
            if((abs(x)>width || front<.5) && floor((q.x+slope.x*11.)/block)!=id){
              id+=sign(slope.x);
              seed.x=id;
              x=q.x-(id+.5)*block;
              width=8.+8.*hash21(seed+4.);
            }
            float roof=floor(7.+hash21(seed)*17.-l*2.)*3.1-42.;
            vec2 slopeSafe=mix(vec2(-1.),vec2(1.),step(vec2(0.),slope))*max(abs(slope),vec2(.0001));
            vec2 lo=(vec2(-width,-42.)-vec2(x,q.y))/slopeSafe;
            vec2 hi=(vec2(width,roof)-vec2(x,q.y))/slopeSafe;
            vec2 nearHit=min(lo,hi),farHit=max(lo,hi);
            float depth=max(0.,max(nearHit.x,nearHit.y));
            float exitZ=min(11.,min(farHit.x,farHit.y));
            float hasTower=step(24.,abs(mod((id+.5)*block+28.,160.)-88.));
            // Filter the projected silhouette using the pixel footprint.
            vec2 pixel=max(fwidth(q),vec2(.001));
            vec2 pad=.5*pixel/abs(slopeSafe);
            float sideWidth=nearHit.x>nearHit.y?pad.x:pad.y;
            float exitWidth=farHit.x<farHit.y?pad.x:pad.y;
            float blurZ=clamp((depth>0.?sideWidth:0.)+(exitZ<11.?exitWidth:0.),.001,3.);
            float cover=hasTower*smoothstep(-blurZ,blurZ,exitZ-depth);
            // Limit off-building coordinates before computing the facade grid.
            depth=min(depth,11.);
            float aa=clamp(fwidth(q.y),.015,1.2);
            float shade=step(.0001,nearHit.x)*step(nearHit.y,nearHit.x);
            float topFace=step(.0001,nearHit.y)*step(nearHit.x,nearHit.y);
            float y=q.y+slope.y*depth-roof;
            float localX=x+slope.x*depth;
            float bay=2.45+1.45*hash21(seed+6.);
            vec2 grid=vec2(localX+sign(localX)*depth*shade,y)/vec2(bay,3.1);
            vec2 cell=abs(fract(grid)-.5);
            vec2 blur=min(vec2(.45),fwidth(grid)*.48);
            vec2 pane=1.-smoothstep(vec2(.32,.33)-blur,vec2(.32,.33)+blur,cell);
            float balcony=step(.45,hash21(seed+31.))*step(2.,mod(floor(grid.x),4.));
            float glass=pane.x*pane.y*step(y,-.35);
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
            // Recessed entry glazing and a narrow parapet around the roof.
            float shop=(1.-smoothstep(2.85,3.15,y+roof+42.))*smoothstep(.22,.4,cell.x+.2);
            facade=mix(facade,vec3(.19,.235,.27)+.1*tint,shop*.82);
            dusk+=shop*vec3(.43,.26,.13)*(.44+.44*tint);
            vec3 building=mix(dusk,facade,day);
            float lip=min(width-abs(localX),min(depth,11.-depth));
            vec3 topColor=mix(vec3(.084,.094,.13),vec3(.61,.63,.64),day);
            topColor*=.83+.34*(1.-smoothstep(.14,.28+aa,lip));
            float plant=max(abs(localX+1.)-width*.44,abs(depth-6.)-2.2);
            topColor*=1.+.27*(1.-smoothstep(-aa,aa,plant));
            building=mix(building,topColor,topFace);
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
          #if defined(OAK_FINISH) && !defined(VENEER_DOOR)
            // Match the upright stiles to the doors; retain horizontal drawers.
            if(px.x>921. && px.x<937. && h<2.215 && abs(n.y)<.6 &&
               (px.y>1189. && px.y<1275. || px.y>1453. && px.y<1539.)){
              st=vec2(st.y*.68,st.x*1.62);
            }
          #endif
          #ifdef VENEER_DOOR
            // Use mesh UVs so vertical veneer follows each swinging leaf.
            st=vec2(st.y*.68,st.x*1.62);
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
          #ifdef VENEER_DOOR
            grain=mix(mean,grain,.69);
          #endif
          #if defined(LIME_FINISH) || defined(CREAM_FINISH) || defined(RUG_FINISH)
            grain=mix(mean,grain,.77);
          #endif
          vec3 surface=tint*max(.25,1.+(grain-mean)*strength*2.1);
          #ifdef STONE_FINISH
            // A filled, honed cut. Darker mineral bands are slightly warmer.
            surface*=vec3(1.,.995,.99)+vec3(.01,.06,.13)*(grain-mean);
          #endif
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
          // Keep bedside and desk lamps inside their own rooms. The general
          // switch controls the fixed strips, each shade supplies its own bounce.
          bool bedroom=px.x>824.5 && px.y<1174.;
          bool nursery=px.x>800. && px.y>1671.;
          bool kitchen=px.x<499.&&px.y>803.&&px.y<1276.;
          vec4 field=vec4(1.);
          // Real-world repeats, independent of imported and generated UVs.
          if(bedroom||nursery){
            vec2 face=abs(n.y)>.65?P.xz:vec2(abs(n.x)>.65?P.z:P.x,h);
            #ifdef LIME_FINISH
              float plaster=texture2D(albedo,face*.63).r-.843;
              float relief=texture2D(albedo,face*2.25).g-.827;
              surface*=1.+1.65*plaster+.85*relief;
            #elif defined(OAK_FINISH) || defined(BONE_FINISH) || defined(WALNUT_FINISH)
              vec2 uv=face.yx*vec2(.43,1.32);
              float wood=texture2D(veneerMap,uv).g-.494;
              #ifdef BONE_FINISH
                surface*=1.+wood*.66;
              #else
                surface*=1.+wood*1.15;
              #endif
            #elif defined(FLOOR_FINISH)
              vec2 plank=P.xz*vec2(5.8,.63);
              plank.y+=fract(floor(plank.x)*.618);
              vec2 edge=abs(fract(plank)-.5);
              vec2 seam=smoothstep(vec2(.493,.499)-fwidth(plank)*.5,vec2(.5)+fwidth(plank),edge);
              surface*=1.-.24*max(seam.x,seam.y)+.52*(grain-.52);
            #elif defined(RUG_FINISH)
              float fibre=texture2D(linenMap,P.xz*1.48).r-.569;
              vec2 r=abs(px-vec2(957.,881.));
              float dist=bedroom?min(107.-r.x,126.-r.y):67.32-length(px-vec2(918.,1830.));
              float border=band(dist-5.,.7,.24)+band(dist-8.2,.22,.22);
              float weave=cos(244.*(P.x+P.z))*(1.-smoothstep(.002,.012,fwidth(P.x+P.z)));
              surface*=(1.+1.95*fibre+.029*weave)*mix(vec3(1.),bedroom?vec3(.47,.61,.60):vec3(.82,.59,.48),border*.72);
            #elif defined(ROSE_FINISH) || defined(CREAM_FINISH) || defined(SAGE_FINISH) || defined(SAND_FINISH) || defined(CARAMEL_FINISH) || defined(CURTAIN_FINISH)
              vec2 weave=vec2(P.x+.67*P.z,h+.51*P.z-.37*P.x);
              float thread=texture2D(linenMap,weave*1.73).r-.569;
              float nap=texture2D(linenMap,weave*.66).g-.671;
              surface*=1.+thread*1.46+nap*.74;
              #ifdef SAGE_FINISH
                if(nursery&&px.x>1083.&&px.y>1749.&&px.y<1924.){
                  vec2 q=vec2(P.z,h)*vec2(5.4,5.);
                  q.x+=.5*mod(floor(q.y),2.);
                  vec2 r=abs(fract(q)-.5);
                  float star=1.-smoothstep(.044,.059,r.x+r.y+13.*r.x*r.y);
                  surface=mix(surface,vec3(.97,.87,.67),star*.63);
                }
              #endif
            #endif
          }
          if(bedroom||nursery||kitchen){
            field=probeRoom(P,n,bedroom?0:nursery?1:2);
            float key=field.r*(.15+.85*incidence);
            lit*=mix(.86,1.,field.a)*(1.-day*.32*(1.-field.r));
            lit+=day*opened*vec3(.035,.065,.10)*key;
            if(nursery){
              lit*=vec3(.88,.906,.96);
              float lower=1.-smoothstep(1.14,1.5,h);
              float alcove=smoothstep(995.,1046.,px.x)*band(px.y-1837.,76.,12.);
              lit*=1.-.29*alcove*lower;
              lit+=vec3(.19,.136,.103)*sw[72]*(.18+.82*max(n.y,0.))*field.a;
              lit+=vec3(.076,.048,.033)*day*opened*field.a*max(0.,-n.y);
            }
          }
          #ifdef SAGE_FINISH
            if(bedroom)surface*=vec3(.26,.45,.50);
          #endif
          #ifdef MOSS_FINISH
            if(bedroom&&h>.55&&h<.95&&px.x>864.&&px.x<896.)surface=vec3(.745,.426,.261)*(.53+grain);
          #endif
          #ifdef TAUPE_FINISH
            if(bedroom)surface*=vec3(.41,.798,.989);
          #endif
          #ifdef CREAM_FINISH
            if(bedroom&&px.x>952.&&px.x<999.&&h>.29&&h>.48-.22*smoothstep(942.,951.,abs(px.y-880.)+880.))surface*=vec3(.83,.536,.365);
          #endif
          #ifdef CURTAIN_FINISH
            if(bedroom)surface*=vec3(.57,.79,.85);
            if(nursery)surface*=vec3(1.21,1.03,.91);
          #endif
          #ifdef OAK_FINISH
            if(nursery)surface=mix(surface,vec3(.96,.819,.652),.43);
          #endif
          if(px.x<474.&&px.y<790.)lit+=warm*sw[78]*.69/(1.+4.*dot(P-vec3(-.433,1.414,-4.933),P-vec3(-.433,1.414,-4.933)));
          if(px.x>660.&&px.x<803.&&px.y>1298.&&px.y<1426.)
            lit+=warm*sw[79]*(.164+.48*exp(-.042*abs(px.x-798.)));
          if(px.y>1110.&&px.y<1280.&&px.x<470.)
            lit+=warm*sw[13]*.212*smoothstep(1110.,1210.,px.y)*(1.-smoothstep(370.,470.,px.x))*(1.-smoothstep(1260.,1280.,px.y));
          float roomFill=px.y<790.&&px.x<500.?sw[70]:px.x<500.&&px.y<1276.?
            .16*(sw[7]+sw[11]+sw[12])+.13*sw[13]+.07*sw[16]+.08*(sw[17]+sw[18]+sw[19]+sw[20]):
            px.x>660.&&px.x<811.&&px.y>1290.? (sw[38]+sw[39]+sw[40]+sw[41]+sw[42]+sw[43])/6.:
            px.x>810.?.25*(mix(.72,1.,day)*sw[50]+sw[54]+sw[55])+.03125*mix(.36,1.,day)*(sw[56]+sw[57]+sw[58]+sw[59]+sw[60]+sw[61]+sw[62]+sw[63]):
            .2*(sw[8]+sw[49]+sw[51]+sw[52]+sw[53]);
          float baseLight=roomFill;
          if(bedroom){
            // Daylight has a direction even out of direct sun. At night the
            // pendant pools and the ceiling source take over from the window.
            baseLight=.24*sw[71]+.13*(bulbs[1]+bulbs[2])+.032*(sw[74]+sw[75]+sw[76]+sw[77]);
            vec3 ceiling=vec3((988.-px.x)/scale,2.75-h,(910.-px.y)/scale);
            float key=max(0.,dot(n,normalize(ceiling)));
            float windowSide=day*(.15+.85*opened)*(.32+.68*field.r);
            lit*=mix(.90,.855,day)*(.88+.12*max(n.y,0.));
            lit+=vec3(.82,.921,1.)*windowSide*(.048+.234*incidence)*(.32+.68*window);
            lit+=sw[71]*vec3(1.,.861,.691)*(.048+.47*key)*(1.-.68*day)/(1.+.24*dot(ceiling,ceiling));
            // Warm bounce around the reading lights and behind the brass disk.
            float bedsideY=px.y<880.?780.:980.;
            float lamp=px.y<880.?bulbs[1]:bulbs[2];
            float spread=length(vec2((px.y-bedsideY)/49.,(h-1.37)/.65));
            lit+=lamp*vec3(1.,.66,.343)*(.38-.19*day)*exp(-1.13*spread*spread-.044*abs(px.x-829.));
            lit+=sw[74]*vec3(1.,.70,.43)*.19*exp(-abs(h-1.37)*3.6-abs(px.x-835.)*.073)*band(px.y-880.,51.,17.);
          }
          if(bedroom){
            lit+=warm*(sw[75]*.57*exp(-.044*abs(px.x-1058.))*band(px.y-1018.,44.,17.)*(1.-smoothstep(.45,.68,h))
              +sw[76]*.35*exp(-.082*length(px-vec2(1091.,1044.)))
              +sw[77]*.75*exp(-.078*abs(px.y-1113.)-4.3*abs(h-2.67))*band(px.x-1006.,86.,12.));
          }
          if(nursery)baseLight=.18*sw[72]+.285*(bulbs[3]+bulbs[4])+.125*(bulbs[5]+bulbs[6]);
          if(bedroom||nursery){
            // A shallow diffuser sends soft warm spill upward without
            // changing the baked furniture contacts or local reading pools.
            vec2 centre=bedroom?vec2(988.,910.):vec2(950.,1850.);
            vec2 drift=(px-centre)/scale;
            float bounce=1./(1.+.58*dot(drift,drift));
            float up=smoothstep(1.89,2.77,h);
            float ceiling=up*max(-n.y,0.);
            float roomCeiling=bedroom?sw[71]:sw[72];
            lit=mix(lit,lit*vec3(1.035,1.01,.89),
              roomCeiling*up*(1.-day)*.62);
            lit+=roomCeiling*vec3(.57,.409,.267)*bounce*(.43*ceiling+.105*up*(1.-ceiling))*(1.-.74*day);
          }
          lit+=baseLight*warm*(.115+.19*(1.-day))*(.8+.19*h);
          for(int i=0;i<${plan.lights.length};i++){
            bool bedside=i==1||i==2;
            bool child=i>=3&&i<=6;
            if(bedside!=bedroom || child!=nursery)continue;
            if(i==7&&(px.x>502.||px.y>1280.))continue;
            if(i==8&&(px.y<1170.||px.x<500.))continue;
            if(i==0&&(px.x<500.||px.y>1170.))continue;
            if(i>=9)continue;
            vec3 delta=positions[i]-P;
            float d=dot(delta,delta);
            float cosine=max(0.,dot(delta,n)*inversesqrt(d+.008));
            if(bedside||child){
              // The lower opening spreads light over the table, the shade
              // itself is a larger, softer source on the adjacent wall.
              float fall=max(delta.y,0.);
              float radial=dot(delta.xz,delta.xz);
              float poolWeight=exp(-radial/(.024+.54*fall*fall))*smoothstep(.04,.20,fall);
              float down=bedside?.94:i>=5?.49:.66;
              float wash=(.117+(bedside?.68:.51)*cosine)/(1.+2.8*d);
              float visible=i==1||i==3?field.g:i==2||i==4?field.b:field.a;
              float coverage=bedside?.38+.62*visible:.26+.74*visible;
              if(i==3||i==4)coverage*=1.53;
              lit+=vec3(1.,.828,.61)*coverage*(bedside?1.-.28*day:1.)*bulbs[i]*(wash+down*poolWeight*cosine/(1.+d*1.32));
            }else{
              lit+=warm*bulbs[i]*(.08+.54*cosine)/(1.+d*3.5);
            }
          }
          // Under-cabinet and wardrobe strip wash.
          if(px.x<320. && px.y>864. && px.y<1230. && h<1.58){
            float nearBack=exp(-.022*abs(px.x-271.));
            lit+=sw[13]*vec3(1.,.86,.65)*nearBack*(.15+.29*smoothstep(.87,1.56,h));
          }
          if(px.x>679. && px.x<722. && px.y>1300. && px.y<1342.){
            float distToShelf=mod(.05-h,.43);
            lit+=sw[37+int(clamp(ceil((h-.05)/.43),1.,6.))]*vec3(1.,.81,.59)*(.095+.29*exp(-7.*distToShelf));
          }
          if(px.x<846. && px.x>809. && px.y>1426. && px.y<1535.){
            float dy=abs(abs(px.y-1472.)-11.);
            lit+=(px.y<1480.?sw[54]:sw[55])*vec3(1.,.77,.46)*.69*exp(-.12*dy)*band(h-1.53,.40,.34);
          }
          // Keep thresholds inside the partitions. A test exactly at x=935
          // flickers between two light levels on the interpolated wall face.
          bool bath=px.y>1400.;
          bool wet=px.x>928. && ((px.y>1177. && px.y<1332.)||(px.y>1400. && px.y<1619.));
          #ifdef VENEER_DOOR
            // An opening leaf crosses the room boundary; blend its two light levels.
            vec3 hallLit=lit;
          #endif
          float vanity=bath?sw[45]:sw[44];
          float pendant=bath?bulbs[10]:bulbs[9];
          vec3 toLamp=(bath?positions[10]:positions[9])-P;
          vec3 toMirror=vec3((1082.-px.x)/scale,1.615-h,((bath?1512.:1220.)-px.y)/scale);
          float mirrorHalf=(bath?33.5:20.5)/scale;
          if(wet){
            // These rooms have no exterior windows. Separate the mirror LED,
            // pendant and corridor so each can illuminate the room alone.
            float gap=bath?wetDoors.y:wetDoors.x;
            vec3 portal=vec3((935.-px.x)/scale,1.22-h,((bath?1496.:1232.)-px.y)/scale);
            float spread=1./(1.+dot(portal,portal)*.56);
            float entry=.13+gap*spread*(.28+.46*max(0.,dot(n,normalize(portal))));
            lit=mix(vec3(.095,.115,.172),vec3(.279,.294,.32),day)*facing;
            lit+=mix(warm*roomFill*.68,vec3(.64,.68,.73)+warm*.13*roomFill,day)*entry;
            float niche=(bath?sw[80]:sw[81])*exp(-.022*abs(px.y-(bath?1610.:1323.)));
            lit+=vec3(1.,.852,.71)*niche*(.26+.29*exp(-3.*abs(h-(bath?2.24:2.40))));
            float d2=dot(toLamp,toLamp);
            float facingLamp=max(0.,dot(n,normalize(toLamp)));
            lit+=vec3(1.,.910,.792)*pendant*(.095+.58*(.31+.69*facingLamp)/(1.+d2*.54));
            vec2 edge=abs(toMirror.zy)-vec2(mirrorHalf,.515);
            float border=length(max(edge,0.))+min(0.,max(edge.x,edge.y));
            float halo=exp(-6.5*abs(border)-9.*abs(toMirror.x));
            float source=max(0.,dot(n,normalize(toMirror)));
            lit+=vec3(1.,.894,.77)*vanity*(.075+.78*halo+
              (.13+.41*source)/(1.+1.65*dot(toMirror,toMirror)));
          }
          #ifdef VENEER_DOOR
            lit=mix(hallLit,lit,smoothstep(928.,932.,px.x));
          #endif
          if(px.x>828. && px.x<900. && px.y>720. && px.y<1040.){
            vec2 edge=vec2(px.x-831.74,abs(px.y-880.)-78.4);
            lit+=vec3(1.,.74,.46)*(px.y<880.?sw[36]:sw[37])*.48*exp(-.111*length(edge))*band(h-1.425,.905,.23);
          }
          // Four recessed downlights in the living room (arena.py).
          if(px.x>500. && px.x<820. && px.y<1169.){
            vec2 nearestSpot=(abs(px-vec2(665.5,878.))-vec2(72.5,115.))/scale;
            float fall=max(.04,2.77-h);
            float cone=dot(nearestSpot,nearestSpot)/(.07+fall*fall);
            float beam=exp(-2.35*cone)*(.65+.35*max(0.,n.y));
            lit+=vec3(1.,.84,.63)*sw[24+(px.x>662.?1:0)+(px.y>885.?2:0)]*beam*(.055+.27*(1.-day));
          }
          // Recessed strip below the floating cabinet, 1.98 m long.
          float strip=step(px.x,819.)*band(px.y-891.,91.,24.)*exp(-abs(px.x-786.)*.039);
          lit+=sw[31]*vec3(1.,.65,.32)*strip*(1.-smoothstep(.10,.29,h))*(.40+.40*(1.-day));
          lit+=warm*sw[7]*pool(vec3(-.89,1.5,-2.36),vec3(.68,.57,1.1))*(.41-.15*day);
          float contact=texture2D(floorMask,px/vec2(1200.,2100.)).r;
          #ifdef STATIC_VOLUME
            contact=mix(contact,1.,.46);
          #endif
          float ao=mix(contact,1.,smoothstep(0.,.38,h));
          ao*=.81+.19*smoothstep(.0,.3,2.81-h+max(0.,-n.y));
          // North glazing only. Intersect the same light ray with the
          // curtain rail, including its gathered width at the open limit.
          float incidenceSun=max(0.,dot(sunVector,n));
          if(day>.001 && px.y<1169. && incidenceSun>.04){
            float aperture=1.;
            float railX=px.x+(px.y-682.)*sunVector.x/(-sunVector.z);
            if(px.x>500. && px.y>682.){
              float paneWidth=px.x<819.?96.:95.5;
              float halfClear=opened*(paneWidth+17.-46.9);
              float feather=1.4+.012*(px.y-682.);
              aperture=1.-smoothstep(halfClear-feather,halfClear+feather,abs(railX-midX));
              aperture*=smoothstep(0.,.06,opened);
            }
            // A closed balcony door intercepts sunlight before it reaches
            // the kitchen. Solve the intersection with the current leaf plane.
            if(px.x<500. && px.y>790.){
              vec2 axis=loggiaLeaf.zw;
              vec2 normal=normalize(vec2(-axis.y,axis.x));
              float t=dot(loggiaLeaf.xy-px,normal)/dot(sunVector.xz,normal);
              vec2 hit=px+sunVector.xz*t-loggiaLeaf.xy;
              float u=dot(hit,normalize(axis));
              float z=h+t*sunVector.y/scale;
              float feather=.85+.011*max(t,0.);
              float edge=max(max(-u,u-length(axis)),(z-2.207)*scale);
              float hitLeaf=smoothstep(2.,4.,t)*(1.-smoothstep(-feather,feather,edge));
              // The kitchen's replacement leaf is glazed. Keep shadow from
              // the frame and mullion; admit most light through the clear pane.
              float glazing=1.-smoothstep(-1.,1.,max(max(2.5-u,u-length(axis)+2.5),max(.072-z,z-2.15)*scale));
              aperture*=1.-hitLeaf*(kitchen?1.-.79*glazing:1.);
            }
            vec3 proj=(sunMatrix*vec4(P+n*.023,1.)).xyz*.5+.5;
            proj.z-=.00053;
            vec2 texel=1./vec2(textureSize(sunDepth,0));
            float visible=0.;
            // Tent-filtered comparisons. No per-pixel seed or jitter.
            for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++){
              vec2 delta=vec2(float(a),float(b))*texel*1.47;
              float weight=float((2-abs(a))*(2-abs(b)));
              visible+=weight*texture(sunDepth,proj+vec3(delta,0.));
            }
            float beam=visible*(1./16.)*day*aperture*incidenceSun;
            // Keep the same window occlusion and continuous shadows. A kitchen-only
            // bounce fills the colored strip without adding another shadow pass.
            if(kitchen){
              vec2 reach=(px-vec2(379.,914.))/vec2(147.,197.);
              float broad=exp(-dot(reach,reach))*(.38+.62*max(0.,dot(n,normalize(vec3(.22,.63,-.74)))));
              lit+=vec3(.112,.127,.151)*broad*day;
              beam*=.77;
            }
            lit+=vec3(.59,.495,.372)*beam;
          }
          if(bedroom){
            if(h<.045&&n.y>.7){
              // Footprints follow the 177 x 146 plan-unit plinth and two 40 x 39 nightstands.
              vec2 bedEdge=abs(px-vec2(925.,880.))-vec2(88.5,73.);
              float db=length(max(bedEdge,0.));
              vec2 sideEdge=vec2(abs(px.x-853.)-20.,abs(abs(px.y-880.)-100.)-19.5);
              float ds=length(max(sideEdge,0.));
              float proximity=min(db,ds);
              float penumbra=length(max(abs(px-vec2(923.,892.))-vec2(87.,70.),0.));
              ao*=(1.-.39*exp(-.31*proximity)-.16*exp(-.069*proximity))*
                  (1.-.24*day*opened*exp(-.050*penumbra));
            }
            if(h>.18&&h<1.13){
              float pillow=band(px.x-859.,9.,15.)*band(px.y-880.,55.,18.);
              if(n.x>.64&&px.x<845.)ao*=1.-.32*exp(-max(h-.64,0.)*7.)*band(px.y-880.,52.,22.);
              ao*=1.-.25*pillow*smoothstep(.25,.70,n.y)*(1.-smoothstep(.46,.57,h));
              ao*=1.-.23*smoothstep(.18,.29,h)*(1.-smoothstep(.31,.51,h))*band(px.x-944.,68.,10.)*band(px.y-880.,70.,6.);
            }
          }
          #if !defined(LED_FINISH) && !defined(GLOW_FINISH) && !defined(VIEW_FINISH) && !defined(GLASS_FINISH)
            if(bedroom||nursery||kitchen){
              // Soft contact with furniture, including the upper bunk and ladder.
              ao*=.73+.305*smoothstep(.24,.94,field.a);
              if(nursery)ao*=.89+.16*smoothstep(.2,.89,field.a);
            }
          #endif
          vec3 col=surface*lit*ao;
          #if !defined(VIEW_FINISH) && !defined(LED_FINISH) && !defined(GLOW_FINISH)
            if(bedroom||nursery){
              // Compress high diffuse values before the common highlight rolloff.
              vec3 bright=max(col-.61,0.);
              col=min(col,.61)+bright/(1.+1.62*bright);
            }
          #endif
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
            col+=sky*pow(max(dot(halfVector,n),0.),24.)*.095*day*opened*(wet?0.:1.);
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
          #if defined(TAUPE_FINISH) || defined(ROSE_FINISH) || defined(SAGE_FINISH) || defined(CREAM_FINISH) || defined(SAND_FINISH)
            // Fine warp and weft are filtered away as the camera backs up.
            if((bedroom||nursery)&&h>.245&&(h<1.12||nursery&&px.x>1000.&&h<2.18)){
              vec2 warp=coord*vec2(1430.,1620.);
              vec2 envelope=1.-smoothstep(vec2(.9),vec2(3.),fwidth(warp));
              col*=1.+.036*dot(sin(warp),envelope);
              vec2 cloth=px*.145;
              float folds=sin(cloth.x+1.24*sin(.64*cloth.y))+.56*sin(2.42*cloth.y+.68*cos(cloth.x*1.6));
              float edge=bedroom?abs(px.y-880.):abs(px.x-1044.);
              float nap=smoothstep(12.,bedroom?73.:38.,edge)*smoothstep(.37,.54,h);
              col*=1.+(.022+.035*nap)*folds;
              col+=vec3(.037,.042,.05)*lit*field.r*pow(max(0.,dot(reflect(-eye,n),normalize(toPane))),5.);
              col*=mix(1.,.89+.11*max(0.,n.y)+.039*max(0.,n.x),smoothstep(.245,.38,h)*(1.-smoothstep(.91,1.12,h)));
              // Short contact shadows where the pillows meet the fitted sheet.
              if(h<.50 && n.y>.7){
                float tuck=bedroom?band(px.x-854.,15.,10.)*band(px.y-880.,58.,13.):
                  band(px.y-1770.,16.,8.)*band(abs(px.x-949.)-95.,27.,9.);
                col*=1.-.23*tuck;
              }
              col+=lit*.067*pow(max(0.,1.-abs(dot(eye,n))),3.);
            }
          #endif
          #if defined(TAUPE_FINISH) || defined(ROSE_FINISH) || defined(SAGE_FINISH)
            if(h>.32 && h<.74 && ((bedroom&&px.x>866.)||(nursery&&px.y>1784.&&px.y<1924.))){
              vec2 panel=bedroom?px.yx-vec2(880.,872.5):px-vec2(px.x<950.?854.:1044.,1790.5);
              float along=panel.y/(bedroom?141.:131.);
              float width=bedroom?18.25:19.5;
              float stitch=abs(fract((panel.x+.44*sin(panel.y*.11))/width+.5)-.5)*width;
              float pixel=max(fwidth(panel.x),.025);
              float line=(1.-smoothstep(.02,.15+pixel*.5,stitch))*min(1.,.29/pixel);
              float top=smoothstep(.37,.83,abs(n.y));
              col*=1.-top*(.078*line+.043*exp(-stitch*1.12));
              // Short occlusion under the folded throw and at the head of the duvet.
              col*=1.-.14*exp(-abs(abs(along-.7425)-.1225)*74.)-.12*exp(-abs(along)*21.);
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
            if(!wet)col=surface*mix(vec3(.12,.15,.21),vec3(.54+.20*window)*(.72+.28*opened),day)+warm*.19*baseLight+vec3(.10,.13,.18)*exposure;
            if(bedroom||nursery){
              vec2 d=(px-(bedroom?vec2(988.,910.):vec2(950.,1850.)))/scale;
              float powerCeil=(bedroom?sw[71]:sw[72])*(1.-.91*day);
              float glow=1./(1.+.44*dot(d,d));
              // The ceiling has its own shading branch, so carry the up-light
              // here too; preserve the cool room when its ceiling light is off.
              col+=powerCeil*(vec3(.068,.046,.026)+vec3(.23,.175,.105)*glow);
              col=mix(col,col*vec3(1.045,1.02,.92),.66*powerCeil);
            }
          #endif
          #ifdef CURTAIN_FINISH
            float wave=.53+.43*abs(n.z)+n.x*.085;
            float hem=band(h-.13,.002,.005)+band(h-2.68,.003,.004);
            col*=wave*(1.-.15*hem);
            col+=sky*.07*day*abs(n.z);
          #endif
          #ifdef VIEW_FINISH
            if(P.x>.68&&P.x<3.01&&P.z<-5.){
              vec2 look=vec2(atan(-eye.x,eye.z),-asin(clamp(eye.y,-1.,1.)));
              vec2 uv=vec2(.613,.451)+look*vec2(.365,.72);
              vec3 city=texture2D(panorama,clamp(uv,.001,.999)).rgb;
              vec3 afternoon=city*vec3(.99,.996,1.01)+vec3(.114,.109,.099);
              vec3 dusk=city*vec3(.41,.48,.65)+vec3(.048,.067,.105);
              col=mix(dusk,afternoon,day);
            }else col=skyline(-eye);
          #endif
          #ifdef VOILE_FINISH
            col=mix(vec3(.12,.14,.21)+vec3(.21,.15,.10)*baseLight,vec3(.96,.96,.95),day)*(.82+.18*abs(n.z));
          #endif
          #ifdef GLOW_FINISH
            float edge=abs(dot(n,eye));
            float diffuse=.74+.26*smoothstep(.0,.95,edge);
            vec3 shade=vec3(1.19,.953,.688)*diffuse;
            if(n.y<-.5)shade=vec3(1.52,1.29,.96);
            col=mix(col,shade,${lampIndex>=78?'sw['+lampIndex+']':'power'});
          #endif
          #ifdef LED_FINISH
            float diode=baseLight;
            if(h>2.69)diode=px.y>1671.?sw[72]:px.x>825.?sw[71]:sw[70];
            else if(px.x>1077.&&px.y>1190.)diode=vanity;
            else if(px.x>965.&&px.x<989.&&abs(px.y-1443.4)<1.4)diode=sw[73];
            else if(px.x>826.&&px.y<1050.)diode=px.y<880.?sw[36]:sw[37];
            else if(px.x>679.&&px.x<722.&&px.y>1299.)diode=sw[int(clamp(37.+floor((h-.05)/.43+.5),38.,43.))];
            col=mix(col*.52,vec3(1.,.91,.72),diode);
          #endif
          #ifdef MIRROR_FINISH
            int slot=px.x<900.?1:(px.y>1400.?2:3);
            vec4 info=sidePanels[slot];
            if(info.z>0. && abs(n.x)>.95){
              vec2 uv=.5+vec2(info.x-P.z,h-info.y)/info.zw;
              vec3 mirrorColor=slot==1?texture2D(sideMaps[1],uv).rgb:
                slot==2?texture2D(sideMaps[2],uv).rgb:texture2D(sideMaps[3],uv).rgb;
              col=mirrorColor*vec3(.94,.96,.97)+lit*.032;
            }else col+=lit*.23*max(0.,eye.x*.46+eye.z*.55+.5);
          #endif
          #if defined(BRASS_FINISH) || defined(METAL_FINISH) || defined(CERAMIC_FINISH) || defined(STONE_FINISH) || defined(TILE_FINISH) || defined(LIME_FINISH)
            #ifdef BRASS_FINISH
              vec3 spec=vec3(.66,.46,.22);
            #elif defined(METAL_FINISH)
              vec3 spec=vec3(.54,.52,.49);
            #elif defined(CERAMIC_FINISH)
              vec3 spec=vec3(.31,.29,.265);
            #else
              vec3 spec=vec3(.084,.074,.065);
            #endif
            if(wet){
              vec3 bounce=reflect(-eye,n);
              float glossPower=76.;
              #if defined(TILE_FINISH) || defined(LIME_FINISH) || defined(STONE_FINISH)
                glossPower=16.;
              #endif
              float bulb=pow(max(0.,dot(bounce,normalize(toLamp))),glossPower);
              float travel=toMirror.x/max(.02,bounce.x);
              vec2 hitEdge=abs(bounce.zy*travel-toMirror.zy)-vec2(mirrorHalf,.515);
              float blur=.025+.095*abs(travel);
              float frame=length(max(hitEdge,0.))+min(0.,max(hitEdge.x,hitEdge.y));
              float ribbon=exp(-abs(frame)/blur)*smoothstep(.0,.24,bounce.x);
              col+=spec*(pendant*bulb+vanity*ribbon*.73);
              #if defined(BRASS_FINISH) || defined(METAL_FINISH)
                col+=spec*lit*(.21+.36*smoothstep(.22,.38,bounce.y)-.19*band(bounce.y+.1,.09,.08));
              #endif
            }else{
              #if defined(BRASS_FINISH) || defined(METAL_FINISH)
                col+=spec*min(lit,vec3(1.))*pow(max(0.,dot(n,normalize(eye+vec3(.45,.73,-.51)))),16.);
              #endif
            }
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
            bool bar=px.x<365.&&px.x>285.&&px.y>1228.&&px.y<1232.&&h>.944;
            if((wet&&px.x>934.&&h<2.799)||bar){
              // Polished large format limestone and narrow glazed accent tiles.
              // Trace the reflected ray to the mirror surround and the cove strip.
              float end=bath?1617.:1330.;
              bool wall=abs(n.y)<.5;
              bool accent=bar||(wall&&(px.y>end-1.1||(!bath&&px.x>1084.&&px.y>1250.)));
              vec2 uv=(px-vec2(935.,bath?1402.:1179.))/scale;
              if(wall)uv=vec2(abs(n.x)>.5?uv.y:uv.x,h);
              vec2 size=accent?vec2(.074,.296):wall?vec2(.84,1.20):vec2(.60);
              vec2 q=uv/size+vec2(.5,.03);
              vec2 cell=floor(q),p=(fract(q)-.5)*size;
              vec2 d=.5*size-abs(p);
              vec2 aa=max(fwidth(uv),vec2(.00015));
              vec2 seam=(1.-smoothstep(vec2(.00075),.0014+.55*aa,d))*min(vec2(1.),.0027/aa);
              float grout=max(seam.x,seam.y);
              float seed=fract(sin(dot(cell,vec2(32.14,72.91)))*356.27);
              vec3 stoneTex=texture2D(albedo,uv*.58+seed*.55).rgb;
              vec3 base=vec3(.93,.911,.863)*(.82+.22*stoneTex.r);
              float vein=sin(uv.x*5.3+uv.y*3.4+2.3*stoneTex.r+sin(uv.y*3.7+uv.x*.9)+.24*sin(uv.x*12.));
              base-=vec3(.124,.127,.112)*exp(-31.*abs(vein))*(.3+.7*seed);
              if(!wall)base*=.79;
              if(accent){
                vec3 pigment=bar?vec3(.24,.37,.273):bath?vec3(.157,.324,.393):vec3(.22,.424,.347);
                base=pigment*(.78+.34*seed+.15*cos(74.*p.x)+.14*stoneTex.r);
              }
              vec2 tilt=sign(p)*exp(-d*285.)*(accent?.24:.08);
              if(accent)tilt+=vec2(.038*sin(uv.x*87.)+.04*(seed-.5),.021*sin(uv.y*27.+uv.x*5.));
              vec3 normal=normalize(n+(wall?(abs(n.x)>.5?vec3(0.,tilt.y,tilt.x):vec3(tilt,0.)):vec3(tilt.x,0.,tilt.y)));
              vec3 r=reflect(-eye,normal);
              float fresnel=pow(1.-clamp(dot(eye,normal),0.,1.),3.);
              vec3 polish=vec3(0.);
              float glaze=accent?1.:.68;
              if(bar){
                polish+=vec3(1.,.78,.51)*sw[13]*.28*exp(-11.*abs(r.y-.33));
                polish+=day*vec3(.095,.137,.132)*band(r.x,.33,.1)*band(r.y,.48,.05);
              }else{
                float t=toMirror.x/max(.001,r.x);
                vec2 edge=abs(r.zy*t-toMirror.zy)-vec2(mirrorHalf,.515);
                float border=length(max(edge,0.))+min(max(edge.x,edge.y),0.);
                float softness=.015+.035*abs(t);
                float halo=exp(-abs(border)/softness)*smoothstep(.02,.19,r.x);
                float spot=max(0.,dot(r,normalize(toLamp)));
                float stripZ=bath?2.249:2.410;
                float rayT=(stripZ-h)/max(.01,r.y);
                vec2 atStrip=px+scale*rayT*r.xz;
                float strip=band(atStrip.y-(end-8.),2.4,7.5)*band(atStrip.x-(bath?1011.:1046.),bath?74.:38.,5.)*step(.01,r.y)*step(0.,rayT);
                float power=bath?sw[80]:sw[81];
                polish=vec3(1.,.88,.723)*(pendant*(.19*pow(spot,72.)+.23*pow(spot,12.))
                  + .53*halo*vanity+.22*strip*power);
                polish+=lit*(.09+.19*fresnel)*(.53+.47*cos(r.y*15.+r.x*4.));
                if(accent)polish+=vec3(1.,.853,.68)*power*.21*exp(-4.*abs(h-stripZ))*band(px.x-(bath?1011.:1046.),bath?76.:38.,6.);
              }
              vec3 glazeColor=lit*base+polish*glaze*(.75+.47*fresnel);
              col=mix(glazeColor,lit*(accent?vec3(.61,.61,.55):vec3(.57,.55,.51)),grout)*ao;
            }
          #endif
          #ifdef CERAMIC_FINISH
            vec3 gloss=normalize(eye+normalize(vec3(.24,1.,.39)));
            col+=lit*((wet?0.:.16)*pow(max(0.,dot(gloss,n)),42.)+.05*pow(1.-min(1.,abs(dot(eye,n))),4.));
          #endif
          #ifdef TV_FINISH
            vec4 tv=sidePanels[0];
            vec3 sheen=vec3(0.);
            if(tv.z>0. && abs(n.x)>.95){
              vec2 uv=.5+vec2(tv.x-P.z,h-tv.y)/tv.zw;
              vec3 reflection=texture2D(sideMaps[0],uv).rgb;
              sheen=reflection*(.205+.205*pow(1.-min(abs(n.x*eye.x),1.),3.));
              col=.42*col+sheen;
            }else col+=.09*window*day*band(eye.z-.7,.08,.15);
            vec3 picture=mix(vec3(.98,.54,.33),vec3(.24,.33,.49),smoothstep(.85,1.75,h));
            if(h<1.27+.12*sin(P.z*4.)) picture=vec3(.26,.25,.36);
            if(h<1.09+.08*sin(P.z*6.)) picture=vec3(.09,.16,.23);
            col=mix(col,picture+.32*sheen,television);
          #endif
          #if !defined(GLOW_FINISH) && !defined(LED_FINISH) && !defined(VIEW_FINISH) && !defined(GLASS_FINISH) && !defined(VOILE_FINISH)
            // Sample on the exposed side of the surface. Subtract the
            // contribution of a lone plane at the same distance.
            #ifdef STATIC_VOLUME
              vec3 probe=(P+n*.075-vec3(-3.3,-.2,-6.1))/vec3(10.4,3.2,16.);
              float density=texture(baked,probe.xzy).r;
              if(!nursery||px.x>988.||px.y>1925.)col*=1.-.38*smoothstep(.29,.77,density);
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
            gl_FragColor=vec4(col,(P.x>.53&&P.x<3.13&&P.z<-5.)?.039+.036*(1.-abs(n.z)):.21+.39*(1.-abs(n.z))+.13*(1.-smoothstep(.12,.13,h)));
          #else
            gl_FragColor=vec4(col,alpha);
          #endif
          if(film>.5)gl_FragColor.rgb=pow(max(vec3(0.),gl_FragColor.rgb),vec3(2.18));
        }`
    });
    materials.set(name,m);
    return m;
  }
  // The first frame uses the existing tile texture. Request the finer cut
  // after boot, and leave the tour usable on a slow or broken connection.
  async function loadStone(){
    try{
      const map=await loader.loadAsync('./travertine.jpg');
      map.wrapS=map.wrapT=T.RepeatWrapping;
      map.anisotropy=4;
      for(const m of materials.values()){
        if(m.defines.STONE_FINISH)m.uniforms.albedo.value=map;
      }
      return true;
    }catch(error){
      console.warn('Оставлена базовая фактура камня',error);
      return false;
    }
  }
  return {material,common,contactMap,loadStone};
}
