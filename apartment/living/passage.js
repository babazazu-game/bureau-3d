import {switches,uniformCode} from './circuits.js?v=20261221-r8';
import * as T from 'three';

// Plan units are 1/90 m. Each action is a single batch, including door hardware.
// The finish kit shares the textures and the light controls of the apartment.
const finishes=['plaster','walnut','stone','bronze','gold','opal','tile','art','mirror','porcelain','leaf','black','linen','clay','diffuser'];
export const V=(x,y,h)=>new T.Vector3((x-500)/90,h,(y-1174)/90);
export function kit(palette=finishes,zone='Passage'){
  const batches=new Map();
  function part(k,geo,p,g='static'){
    if(!batches.has(g))batches.set(g,{p:[],n:[],id:[]});
    const b=batches.get(g),id=palette.indexOf(k);
    if(id<0)throw Error(k);
    geo.translate(p.x,p.y,p.z);
    const a=geo.index?geo.toNonIndexed().attributes:geo.attributes;
    for(const x of a.position.array)b.p.push(x);
    for(const x of a.normal.array)b.n.push(x);
    for(let i=0;i<a.position.count;i++)b.id.push(id);
    geo.dispose();
  }
  function box(k,x,y,z,w,d,h,g='static',a=0){
    part(k,new T.BoxGeometry(w/90,h,d/90).rotateY(a),V(x,y,z+h/2),g);
  }
  function rod(k,x,y,z,r,h,g='static',axis='y',top=r){
    const geo=new T.CylinderGeometry(top,r,h,32);
    if(axis==='x')geo.rotateZ(Math.PI/2);
    if(axis==='z')geo.rotateX(Math.PI/2);
    part(k,geo,V(x,y,z),g);
  }
  function ball(k,x,y,h,w,d,t,g='static',a=0){
    part(k,new T.SphereGeometry(1,20,12).scale(w,t,d).rotateZ(a),V(x,y,h),g);
  }
  function line(k,A,B,r,g='static'){
    const a=V(...A),b=V(...B),dir=b.clone().sub(a);
    const geo=new T.CylinderGeometry(r,r,dir.length(),8);
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()));
    part(k,geo,a.lerp(b,.5),g);
  }
  function finish(root,material){
    for(const [action,b] of batches){
      const geo=new T.BufferGeometry();
      for(const [key,a,size] of [['position',b.p,3],['normal',b.n,3],['finishId',b.id,1]])
        geo.setAttribute(key,new T.Float32BufferAttribute(a,size));
      const o=new T.Mesh(geo,material);
      o.name=zone+'_'+action;o.userData={action,finish:zone.toLowerCase(),custom:true};
      root.add(o);
    }
  }
  return {box,rod,ball,line,part,finish};
}
function clearOld(root,plan){
  const renew=plan.doors.filter(d=>["door1","door4","door5","door6","door7"].includes(d.id));
  for(const obj of [...root.children]){
    const {action,finish,custom,salon}=obj.userData;
    if(custom||salon||!obj.isMesh)continue;
    if(['lamp8','door1','door4','door5','door6','door7'].includes(action)){
      root.remove(obj);continue;
    }
    if(!['static','roof'].includes(action)||['floor','ceiling','lime','trim'].includes(finish))continue;
    const geo=obj.geometry,idx=geo.index.array,a=geo.attributes.position.array,keep=[];
    for(let i=0;i<idx.length;i+=3){
      const u=idx[i]*3,v=idx[i+1]*3,w=idx[i+2]*3;
      const x=500+30*(a[u]+a[v]+a[w]),y=1174+30*(a[u+2]+a[v+2]+a[w+2]);
      // The original oak reveals on the double door have exactly the same
      // x faces as the new bronze jambs. Retain only the new lining.
      if(finish==='oak'&&x>620&&x<749&&y>1164&&y<1184)continue;
      // Remove the base-model oak jamb inside each replaced doorway, without
      // touching the wall mesh or the two original living-room leaves.
      if(finish==='oak'&&renew.some(d=>{
        const minX=Math.min(d.x,d.x+d.dx)-(d.dx?4.6:10.5);
        const maxX=Math.max(d.x,d.x+d.dx)+(d.dx?4.6:10.5);
        const minY=Math.min(d.y,d.y+d.dy)-(d.dy?4.6:10.5);
        const maxY=Math.max(d.y,d.y+d.dy)+(d.dy?4.6:10.5);
        return [u,v,w].every(k=>{
          const xx=500+90*a[k],yy=1174+90*a[k+2];
          return xx>minX&&xx<maxX&&yy>minY&&yy<maxY;
        });
      }))continue;
      const console=x>448&&x<615&&y>1380&&y<1426;
      const relief=x>=811&&x<823&&y>1432&&y<1510;
      const spots=action==='roof'&&x>811&&x<923&&y>1180&&y<1666;
      if(!console&&!relief&&!spots)keep.push(idx[i],idx[i+1],idx[i+2]);
    }
    if(!keep.length)root.remove(obj);
    else if(keep.length!==idx.length)geo.setIndex(keep);
  }
}
function doorSet(b,d){
  const {box,rod,line}=b,span=Math.abs(d.dx||d.dy),horiz=!!d.dx,sign=Math.sign(d.dx||d.dy);
  const g=d.id,mid=span*.5*sign,at=(u,v)=>horiz?[d.x+u,d.y+v]:[d.x+v,d.y+u];
  const panel=(k,u,v,z,w,t,h,target=g)=>box(k,...at(u,v),z,horiz?w:t,horiz?t:w,h,target);
  const inside=g==='door1'||g==='door4'?1:-1;
  const off=g==='door7'?5.7:horiz||g==='door1'?6.2:7.2;
  const width=span-.78;
  // Sober matte fronts on the passage, warmer veneer towards the bedrooms.
  panel('bronze',mid,0,.013,width,3.18,2.179);
  for(const side of [-1,1]){
    const timber=(g==='door4'||g==='door7')&&side!==inside;
    panel(timber?'walnut':'plaster',mid,side*1.61,.016,width-.24,.24,2.174);
    for(const edge of [-1,1]){
      const u=mid+edge*(span*.5+1.22);
      panel('bronze',u,side*off,.011,1.64,2.02,2.191,'static');
      panel('black',u-edge*.82,side*(off-.89),.012,.39,1.01,2.190,'static');
    }
    panel('bronze',mid,side*off,2.194,span+3.35,2.02,.032,'static');
    panel('black',mid,side*(off-.88),2.191,span+.46,1.08,.009,'static');
    // Softly radiused straight lever on a compact dark rosette.
    const h=sign*(span-8.8),axis=horiz?'z':'x';
    rod('black',...at(h,side*1.86),1.003,.023,.006,g,axis);
    rod('bronze',...at(h,side*3.45),1.003,.012,.042,g,axis);
    line('bronze',[...at(h,side*5.17),1.003],[...at(h-sign*8.72,side*5.17),1.003],.0108,g);
    b.ball('bronze',...at(h-sign*8.72,side*5.17),1.003,.0108,.0108,.0108,g);
    if(g==='door5'||g==='door6'){
      rod('black',...at(h,side*1.81),.932,.016,.0058,g,axis);
      rod('bronze',...at(h,side*2.11),.932,.0074,.007,g,axis);
    }
  }
}
function architecture(b,returnX){
  const {box,rod}=b;
  const strip=(k,x,y,w,d,h,z)=>box(k,x,y,z,w,d,h,'roof');
  // Three contiguous floor/ceiling runs; keep the wardrobe and rooms beyond the sills.
  for(const [a,c,l,r] of [[505,923,1179,1288],[811,923,1288,1667],[424,654,1288,1426],[424,505,1285,1288]]){
    box('tile',(a+c)/2,(l+r)/2,.0002,c-a,r-l,.003);
    strip('plaster',(a+c)/2,(l+r)/2,c-a,r-l,.052,2.748);
  }
  for(const [x,y,w,d] of [[684,1177,113,4],[877,1177,76,4],[869,1669,77,4],[503,1228,4,77],[926,1232,6,77],[926,1496,6,77],[420,1356,8,94]])
    box('tile',x,y,.0002,w,d,.003);
  // Face each span from the passage. A brass shadow joint hides the skirting return.
  function wall(x,y,end,side,vertical=false,k='plaster'){
    const length=end-(vertical?y:x);
    const skin=(m,z,t,n,depth)=>box(m,x+(vertical?n*side:length/2),y+(vertical?length/2:n*side),z,vertical?depth:length,vertical?length:depth,t);
    skin(k,.077,2.67,.68,1.19);skin('bronze',.0035,.074,1.01,1.31);
    skin('gold',.076,.004,1.56,.21);
  }
  for(const span of [[505,1179,625,1],[743,1179,838,1],[654,1288,811,-1],[424,1426,654,-1],[424,1285,505,1]]) {
    wall(...span);
  }
  for(const span of [[returnX,1288,1667,1],[923,1272,1456,-1],[923,1536,1667,-1],[654,1288,1323,-1],[654,1403,1426,-1],[424,1285,1309,1],[424,1403,1426,1]])wall(...span,true);
  for(const [x,y,w] of [[684,1180.64,126]]){
    box('walnut',x,y,2.254,w,1.42,.49);
    box('bronze',x,y,2.215,w,1.72,.039);
  }
  for(const x of [624.1,743.9]){
    box('walnut',x,1180.38,.004,6.44,2.62,2.204);
    box('bronze',x+(x<684?2.98:-2.98),1181.66,.004,.42,.21,2.202);
  }

  // Continuous inside corner from the bedroom architrave to the WC.
  box('walnut',921.39,1180.27,.003,3.79,2.48,2.741);
  box('walnut',921.66,1186.15,.003,2.56,9.28,2.741);
  box('bronze',920.22,1181.73,.003,.51,.53,2.741);
  box('gold',920.04,1181.83,.019,.22,.22,2.711);
  // Fixed apartment entrance: distinct darker leaf, aligned to the old recess.
  box('walnut',418.6,1356,.012,4.8,92.8,2.209);
  box('bronze',421.06,1356,.018,.34,92.1,2.191);
  box('walnut',421.28,1356,.022,.18,90.7,2.180);
  box('bronze',422,1356,.009,2.3,93,.013);
  for(const y of [1309.3,1402.7])box('bronze',423,y,.006,3.1,1.74,2.224);
  box('bronze',423,1356,2.204,3.1,94.8,.026);
  box('black',422.73,1320,.852,.61,3.22,.341);
  rod('bronze',425.85,1320,1.025,.0113,.254);
  for(const h of [.927,1.12])rod('bronze',424.4,1320,h,.0087,.028,'static','x');
  rod('black',421.44,1356,1.55,.013,.011,'static','x');
  // Recessed slot with a dark return and narrow, separately emissive diffuser.
  for(const [x,y,w,d] of [[818,1476,5,367],[716,1186,402,4.3],[651,1280,270,4],[535,1416,198,5]]){
    strip('bronze',x,y,w,d,.025,2.723);
    strip('diffuser',x,y,Math.max(1.3,w-3.6),Math.max(1.3,d-3.6),.005,2.718);
  }
  for(const [x,y] of [[872,1230],[872,1354],[872,1478],[872,1602],[739,1231],[503,1351],[600,1351]]){
    strip('black',x,y,10,21,.022,2.726);
    for(const q of [-5,5]){
      rod('bronze',x,y+q,2.715,.041,.027,'roof');
      rod('opal',x,y+q,2.701,.03,.003,'roof');
    }
  }
  for(const mid of [1371,1562]){
    for(let i=-9;i<10;i++)box('walnut',returnX+2.32,mid+i*2.78,.082,2.27,2.13,2.636);
    rod('bronze',returnX+4.3,mid,1.567,.106,.027,'static','x');
    rod('gold',returnX+7.2,mid,1.567,.016,.072,'static','x');
    rod('gold',returnX+10,mid,1.567,.017,.804);
    for(const s of [-1,1]){
      rod('opal',returnX+10,mid,1.567+s*.195,.025,.319);
      rod('gold',821,mid,1.567+s*.361,.026,.012);
    }
  }
}
function consoleWall(b){
  const {box,rod,ball,part,line}=b;
  for(let i=0;i<2;i++)for(let j=0;j<15;j++){
    box('walnut',i?592+j*2.91:449+j*2.91,1423.88,.082,2.25,2.17,2.655);
  }
  box('stone',540,1423.79,.081,100,1.95,2.651);
  for(const x of [490,590])box('gold',x,1422.6,.087,.58,.81,2.644);
  box('diffuser',540,1422,.845,85.5,.83,1.584);
  box('bronze',540,1421.11,.859,83.4,1.52,1.552);
  box('gold',540,1420.1,.868,82,1.06,1.534);
  box('mirror',540,1419.64,.9,78,.78,1.47);
  box('walnut',532,1408.55,.277,133,30.5,.335);
  box('bronze',532,1393,.303,131,1,.294);
  for(const x of [488,532,576]){
    box('walnut',x,1392.15,.296,43.5,1.25,.306);
    box('gold',x,1391.45,.562,13,.48,.006);
  }
  box('stone',532,1407,.613,136,33.65,.051);
  box('diffuser',532,1416,.27,124,1,.012);
  for(let i=0;i<2;i++){
    const x=560+i*1.8,y=1405,z=.664+i*.04,w=24-i*2,d=19-i*2;
    const a=.095-i*.22,k=i?'clay':'black';
    for(const [h,c,t] of [[0,k,.005],[.005,'linen',.03],[.035,k,.005]])box(c,x,y,z+h,w,d,t,'static',a);
  }
  rod('bronze',562,1406,.762,.047,.036,'static','y',.075);
  rod('gold',562,1406,.782,.075,.005);
  const profile=[[.062,0],[.084,.015],[.097,.079],[.099,.167],[.083,.213],[.042,.256],[.034,.287],[.034,.312],[.028,.312],[.028,.245]];
  part('porcelain',new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),48),V(510,1407,.664));
  for(let i=0;i<5;i++){
    const a=i*2.4,dx=17*Math.cos(a),dy=11*Math.sin(a);
    const at=t=>[510+dx*t*t,1407+dy*t,.93+(.39+.11*Math.cos(i*2.9))*t];
    line('bronze',[510,1407,.883],at(0),.002);
    for(let j=1;j<=10;j++){
      const p=at(j/10);
      line('bronze',at((j-1)/10),p,.0017);
      const s=j%2?1:-1;
      if(j>2)ball('leaf',p[0]+s*1.87,p[1],p[2]+.014,.037,.014,.007,'static',s*.59);
    }
  }
  // Two off-axis opal drops share the existing interactive switch.
  const g='lamp8';
  rod('bronze',591,1241,2.728,.191,.04,g);
  for(const [x,y,z,r] of [[582,1237,2.269,.135],[600,1245,2.439,.105]]){
    rod('bronze',x,y,(z+2.73)/2,.0031,2.73-z,g);
    rod('gold',x,y,z+r+.006,.026,.053,g);
    ball('opal',x,y,z,r,r,r,g);
    rod('gold',x,y,z-r,.016,.014,g);
  }
}
function gallery(b,returnX){
  const {box,rod}=b;
  box('walnut',731,1286.24,.082,145,1.52,2.659);
  for(const x of [672,790])box('gold',x,1285.24,.09,.34,.47,2.629);
  box('bronze',731,1283.79,1.026,105,3.75,1.022);
  box('gold',731,1281.78,1.035,103.8,.71,1.004);
  box('linen',731,1281.13,1.048,102,.61,.978);
  box('art',731,1280.65,1.111,91,.47,.852);
  for(const x of [714,748])rod('gold',x,1278,2.122,.008,.18,'static','z');
  rod('gold',731,1270.7,2.122,.018,.72,'static','x');
  box('diffuser',731,1270.7,2.103,62,1.8,.004);
  // A shallow contrasting niche along the return.
  box('stone',returnX+2.48,1467,.084,1.77,104,2.661);
  for(const y of [1415,1519])box('gold',returnX+3.56,y,.087,.36,.46,2.645);
  box('bronze',returnX+4.52,1467,.98,2,66,1.137);
  box('linen',returnX+5.84,1467,.996,.71,63.7,1.105);
  box('art',returnX+6.44,1467,1.071,.62,51,.96);
}
function material(shared,maps){
  return new T.ShaderMaterial({
    uniforms:{sw:switches,day:shared.day,lamp:shared.light,power:{value:1},film:shared.film,openings:shared.openings,
      veneer:{value:maps.wood},stucco:{value:maps.plaster},trav:{value:maps.stone},
      mirrorMap:shared.reflected,panel:shared.panelSize,mirrorCenter:shared.panelCenter},
    vertexShader:`
      attribute float finishId;
      varying vec3 P,Q,N;
      varying float id;
      void main(){
        id=finishId;Q=position;
        P=(modelMatrix*vec4(position,1.)).xyz;
        N=mat3(modelMatrix)*normal;
        gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
      }`,
    fragmentShader:`
      varying vec3 P,Q,N;
      varying float id;
      uniform sampler2D veneer,stucco,trav,mirrorMap;
      uniform vec3 openings,mirrorCenter;
      uniform vec2 panel;
      ${uniformCode}
      uniform float day,power,film;
      float soft(float d){return 1./(1.+d*d);}
      float periodic(float u,float stepSize){return abs(mod(u+stepSize*.5,stepSize)-.5*stepSize);}
      vec3 picture(vec2 u,bool tall){
        if(tall)u.x=1.-u.x;
        vec3 c=vec3(.797,.671,.482);
        float x=u.x,y=u.y;
        vec2 q=(u-vec2(.66,.67))*vec2(tall?.59:1.185,1.);
        if(length(q)<.143)c=tall?vec3(.13,.24,.205):vec3(.58,.138,.046);
        for(int j=0;j<5;j++){
          float f=float(j);
          float level=.585-.112*f+.079*sin(5.4*x+f*1.76)+.033*cos(x*11.3+f)+.022*sin(16.*x+f*1.62);
          vec3 dune=mix(vec3(.695,.45,.238),vec3(.089,.046,.025),f*.215);
          if(j==1)dune=tall?vec3(.25,.279,.198):vec3(.39,.138,.068);
          if(j==3)dune=vec3(.068,.102,.083);
          if(j==4)dune=vec3(.149,.082,.055);
          c=mix(c,dune,1.-smoothstep(level-.003,level+.003,y));
          if(j==3&&y<level&&y>level-.082)c+=vec3(.26,.17,.079)*smoothstep(.77,.98,cos((y-level)*236.));
        }
        return c;
      }
      void main(){
        vec3 n=normalize(N),v=normalize(cameraPosition-P);
        vec2 s=P.xz*90.+vec2(500.,1174.);
        float x=s.x,y=s.y,h=P.y;
        int spot=y>1292.&&x>810.?int(clamp(floor((y-1230.)/124.+.5),1.,3.)):x>809.?0:y<1290.?4:x<550.?5:6;
        float sy=spot<4?1230.+124.*float(spot):spot==4?1231.:1351.;
        int spotId=56+spot*2;
        float pairOn=mix(sw[spotId],sw[spotId+1],smoothstep(sy-18.,sy+18.,y));
        float wallOn=y<1465.?sw[54]:sw[55];
        float corridor=smoothstep(810.,834.,x)*smoothstep(1176.,1214.,y);
        float evening=(1.-day)*corridor;
        float spotDim=1.-.67*evening;
        float hallCove=1.-.19*evening;
        float lamp=mix(.15*(sw[8]+sw[49])+.12*(sw[51]+sw[52]+sw[53])+.10*(sw[46]+sw[47]+sw[48])+.04*pairOn,
          .26*sw[50]*hallCove+.17*(sw[54]+sw[55])+.4*pairOn*spotDim,smoothstep(801.,839.,x));
        float curtain=.39+.61*openings.x;
        float crossHall=1.-smoothstep(1276.,1320.,y);
        float hall=1.-smoothstep(791.,828.,x);
        float direct=soft((x-684.)/116.)*soft((y-1180.)/155.);
        float ambient=day*(.23+.46*direct*curtain+.15*hall+.09*crossHall);
        float sky=.53+.47*max(dot(n,normalize(vec3(.1,.65,-1.))),0.);
        float diffuse=.74+.24*n.y+.11*max(-n.x,0.);
        float corner=min(abs(x-811.),abs(x-923.));
        float border=mix(min(abs(y-1179.),abs(y-1288.)),corner,smoothstep(810.,829.,x));
        if(x<654.&&y>1276.)border=min(abs(x-424.),abs(y-1426.));
        float wall=1.-abs(n.y);
        float ao=mix(.76,1.,smoothstep(.0,.25,min(h,2.75-h)))*wall+(1.-wall)*mix(.72,1.,smoothstep(0.,20.,border));
        float z=max(0.,abs(h-1.567)-.29);
        float sconces=soft(length(vec3(x-818.,min(abs(y-1371.),abs(y-1562.)),z*90.))/18.);
        float cove=soft((2.72-h)/.226)*(.18*lamp+.86*sw[50]*hallCove*soft((x-815.)/32.)+.9*sw[51]*soft((y-1183.)/32.)+.77*sw[53]*soft((y-1418.)/23.)+.63*sw[52]*soft((y-1280.)/26.));
        vec2 edge=abs(vec2(x-540.,(h-1.636)*90.))-vec2(42.,70.);
        float back=soft(length(max(edge,0.))/10.)*soft((y-1423.)/12.);
        float under=soft((y-1415.)/22.)*(1.-smoothstep(62.,75.,abs(x-532.)))*(1.-smoothstep(.14,.45,h));
        float pic=soft((x-731.)/42.)*soft((y-1280.)/18.)*soft((h-2.)/.36);
        float pool=soft((y-sy)/43.)*soft((x-(spot<4?872.:spot==4?739.:spot==5?503.:600.))/74.);
        float globe=.58*sw[8]*soft(length(vec3(x-582.,y-1237.,(h-2.27)*90.))/67.)+.42*sw[49]*soft(length(vec3(x-600.,y-1245.,(h-2.44)*90.))/67.);
        vec3 warm=vec3(1.,.688,.389);
        vec3 energy=vec3(.046,.062,.099)+ambient*sky*vec3(.75,.91,1.12)
          +lamp*vec3(.498,.391,.302)*diffuse+warm*(.247*pool*pairOn*spotDim+.72*cove+1.52*sconces*wallOn+.88*back*sw[46]+.99*under*sw[47]+.65*pic*sw[48])
          +warm*.72*globe;
        // The existing concealed strip lightly washes the opposing matte wall.
        // It is not a new lamp, and its switch controls the entire contribution.
        float approach=smoothstep(1366.,1450.,y)*(1.-smoothstep(1642.,1675.,y));
        float eastWall=smoothstep(878.,916.,x)*(1.-smoothstep(925.,938.,x));
        float wallWash=approach*eastWall*max(-n.x,0.)*
          soft((h-1.84)/.97)*(.42+.58*soft((2.72-h)/1.23));
        energy+=evening*sw[50]*vec3(.232,.185,.138)*wallWash;
        energy*=ao;
        float u=Q.x+.916*Q.z;
        vec2 uv=vec2(u,h);
        vec3 c;
        vec3 textureStone=texture2D(trav,uv*vec2(.577,.541)).rgb;
        float grazing=pow(max(0.,1.-abs(dot(n,v))),3.);
        vec3 ray=reflect(-v,n);
        float shine=pow(max(0.,dot(ray,normalize(vec3(.47,.73,-.67)))),12.);
        if(id<.5){
          vec3 plaster=texture2D(stucco,uv*.75+P.xz*.13).rgb;
          c=(vec3(.756,.677,.567)+.17*(plaster-.72))*energy;
        }else if(id<1.5){
          vec3 grain=texture2D(veneer,vec2(h*.29+.065*u,u*.81)).rgb;
          c=(grain*.43+vec3(.15,.065,.029))*vec3(.86,.74,.61)*energy+(.022*grazing+.027*shine)*(.15+lamp);
        }else if(id<2.5){
          c=(vec3(.38,.315,.22)+textureStone*.506)*energy;
        }else if(id<4.5){
          float brass=step(3.5,id);
          float spec=.52+.21*n.y+.32*abs(n.x)+.36*grazing+1.35*shine+.21*cos(ray.y*9.);
          c=mix(vec3(.068,.038,.024),vec3(.76,.469,.22),brass)*(.21+energy)*spec;
        }else if(id<5.5||id>13.5){
          float lit;
          if(id<5.5)lit=h>2.65?sw[spotId+(y>sy?1:0)]*spotDim:x<620.?(x<593.?sw[8]:sw[49]):wallOn;
          else if(h>2.65)lit=y>1290.?(x>811.?sw[50]*hallCove:sw[53]):(y<1250.?sw[51]:sw[52]);
          else lit=x>660.?sw[48]:h<.5?sw[47]:sw[46];
          c=(.23*energy+vec3(1.69,1.22,.746)*lit)*(.72+.28*abs(dot(n,v)));
        }else if(id<6.5){
          vec2 t=(P.xz-vec2(.015,.044))/vec2(.611,1.222);
          vec2 cell=floor(t),d=min(fract(t),1.-fract(t))*vec2(.611,1.222);
          float joint=min(d.x,d.y),aa=max(.001,length(fwidth(P.xz))*.48);
          float seam=(1.-smoothstep(0.,.0014+aa,joint))*min(1.,.003/aa);
          vec2 st=P.xz*.48+cell*vec2(.21,.39);
          vec3 rock=texture2D(trav,st).rgb;
          c=energy*(vec3(.291,.257,.216)+rock*.402)*(1.-.42*seam);
          c+=warm*(.062*sw[50]*soft((x-818.)/4.)+.09*lamp*pow(max(.0,ray.y),4.));
        }else if(id<7.5){
          bool tall=x>810.;
          vec2 q=tall?vec2((1467.-y)/51.+.5,(h-1.071)/.96):vec2((731.-x)/91.+.5,(h-1.111)/.852);
          c=picture(q,tall)*energy*(.88+.19*texture2D(stucco,uv*3.).r);
        }else if(id<8.5){
          if(panel.x>.05&&abs(mirrorCenter.z-P.z)<.04){
            vec3 refl=texture2D(mirrorMap,.5+(P.xy-mirrorCenter.xy)/panel).rgb;
            c=pow(max(refl,vec3(0.)),vec3(2.2))*.93+vec3(.018,.019,.016);
          }else c=energy*vec3(.27,.26,.22);
        }else if(id<9.5)c=energy*vec3(.56,.46,.331)*(.68+.27*n.x+.16*n.y);
        else if(id<10.5)c=energy*vec3(.078,.132,.044);
        else if(id<11.5)c=energy*vec3(.037,.026,.024);
        else if(id<12.5)c=energy*vec3(.909,.827,.672);
        else c=energy*vec3(.48,.156,.071);
        if(film<.5)c=pow(max(c,vec3(0.)),vec3(.454545));
        gl_FragColor=vec4(c,1.);
      }`
  });
}

export function installPassage(root,plan,shared,maps){
  clearOld(root,plan);
  const b=kit();
  // Older base meshes were exported at 89 plan units per metre. Read the
  // actual face of the long return without rescaling adjacent rooms.
  let returnX=811;
  for(const o of root.children){
    if(o.userData.finish!=='lime'||o.userData.action!=='static'||o.userData.salon)continue;
    const pos=o.geometry.attributes.position;
    for(let i=0;i<pos.count;i++){
      const x=500+90*pos.getX(i),y=1174+90*pos.getZ(i);
      if(x>=810&&x<=815&&y>1419&&y<1432)returnX=Math.max(x,returnX);
    }
  }
  architecture(b,returnX);consoleWall(b);gallery(b,returnX);
  for(const i of [1,4,5,6,7])doorSet(b,plan.doors[i]);
  b.finish(root,material(shared,maps));
}
