import * as T from 'three';
import {kit,V} from './passage.js?v=rooms1';

// Same plan coordinates and vertical datum as the base GLB. The switches,
// reflections, daylight and shadows are shared with the original furniture.
export function furnishPlan(plan){
  plan.furniture=plan.furniture.filter(([x,y])=>!(y===1754&&x===815||y===1728.5));
  plan.furniture.push([1001,1745,1085,1924],[991,1869,1002,1908],
    [812,1756,849,1910],[937,1676,1085,1679],[666,1393,778,1426],[856,1849,904,1897],
    [796,1345,802,1426],[272,686,305,764],[382,702,412,732],
    [311,1206,364,1231],[364,1260,409,1275]);
  for(const i of [3,4])Object.assign(plan.lights[i],{x:1074,y:1791,z:i===3?1.01:2.16});
}
function refit(root){
  // Keep the draped duvet, pillows and seams of the former west bed together.
  // Transfer them to the top bunk, replacing the old base, headboards and prints.
  for(const o of [...root.children]){
    const {finish:k,action:g,custom,salon}=o.userData;
    if(!o.isMesh||custom||salon)continue;
    if(g==='lamp3'||g==='lamp4'){root.remove(o);continue}
    if(g!=='static'||!['oak','rose','sage','cream','welt','brass','canvas','rug','ceramic','bone','sand','ink'].includes(k))continue;
    const geo=o.geometry,p=geo.attributes.position,ix=geo.index.array;
    // Pull the edge of the fitted sheet under the draped teal cover.
    if(k==='cream'){
      for(let i=0;i<p.count;i++){
        const x=500+90*p.getX(i),y=1174+90*p.getZ(i);
        if(x>837&&x<1014&&Math.abs(y-880)<73&&p.getY(i)<.49&&p.getY(i)>.265){
          p.setZ(i,(880+(y-880)*.971-1174)/90);
        }
      }
      p.needsUpdate=true;
    }
    const keep=[],move=new Set();
    for(let i=0;i<ix.length;i+=3){
      const a=ix[i],b=ix[i+1],c=ix[i+2];
      const x=500+30*(p.getX(a)+p.getX(b)+p.getX(c));
      const y=1174+30*(p.getZ(a)+p.getZ(b)+p.getZ(c));
      // The duvet lip reaches 1923.4. The closest chair begins at 1927.
      if(y>1700&&y<1925.5&&x>810){
        if(['canvas','brass','rug','ceramic'].includes(k)||k==='ink'&&(x<950||y<1754)||y<1754&&['sage','rose','oak'].includes(k))continue;
        if(x<937){
          if(k==='oak'||k==='ink')continue;
          move.add(a);move.add(b);move.add(c);
        }
      }
      if(y>1674&&y<1680&&x>936&&['brass','bone'].includes(k))continue;
      keep.push(a,b,c);
    }
    for(const i of move)p.setXYZ(i,p.getX(i)+190/90,p.getY(i)+1.145,p.getZ(i));
    if(!keep.length)root.remove(o);
    else if(keep.length!==ix.length)geo.setIndex(keep);
    if(move.size){p.needsUpdate=true;geo.computeBoundingSphere();geo.computeBoundingBox()}
  }
}
function workshop(root){
  // Batch by finish and action. World-space grain on the added joinery.
  const keys='oak walnut brass metal sage rose moss clay cream sand ceramic ink bone paper olive twig rug mirror tile glow taupe stone caramel'.split(' ');
  const b=kit(keys,'Interior');
  const part=(k,geo,x,y,z,g='static')=>b.part(k,geo,V(x,y,z),g+':'+k);
  function box(k,x,y,z,w,d,h,r=0,g='static'){
    const a=w/180,t=h/2,c=d/180;
    r=Math.min(a,t,c,r)*.99;
    const geom=new T.BoxGeometry(2*a,h,2*c,...(r?[5,5,5]:[]));
    if(r){
      const p=geom.attributes.position,n=geom.attributes.normal;
      const limit=new T.Vector3(a-r,t-r,c-r),low=limit.clone().negate(),v=new T.Vector3(),u=v.clone();
      for(let i=0;i<p.count;i++){
        v.fromBufferAttribute(p,i);
        // Concentrate the edge loops at the fillet.
        for(const [axis,s] of [['x',a],['y',t],['z',c]]){
          const f=v[axis]/s;
          v[axis]=Math.sign(f)*(s-r*Math.round((1-Math.abs(f))*2.5)*.5);
        }
        u.copy(v).clamp(low,limit);v.sub(u).normalize();
        n.setXYZ(i,v.x,v.y,v.z);u.addScaledVector(v,r);p.setXYZ(i,u.x,u.y,u.z);
      }
    }
    part(k,geom,x,y,z+t,g);
  }
  const rod=(k,x,y,z,r,h,axis='y',g='static',top=r)=>b.rod(k,x,y,z,r,h,g+':'+k,axis,top);
  const line=(k,a,c,r)=>b.line(k,a,c,r,'static:'+k);
  const ball=(k,x,y,z,w,d,h,angle=0,g='static')=>b.ball(k,x,y,z,w,d,h,g+':'+k,angle);
  const ring=(k,x,y,z,r,t,axis='z')=>{
    const geo=new T.TorusGeometry(r,t,8,48);
    if(axis==='x')geo.rotateY(Math.PI/2);
    if(axis==='y')geo.rotateX(Math.PI/2);
    part(k,geo,x,y,z);
  };
  function plant(x,y,z,s=1,pot='clay'){
    rod(pot,x,y,z+.085*s,.078*s,.17*s,'y','static',.108*s);
    rod('ink',x,y,z+.17*s,.098*s,.006);
    ring(pot,x,y,z+.165*s,.107*s,.007*s,'y');
    for(let i=0;i<14;i++){
      const a=i*2.4+x*.73+z,l=s*(.12+.05*Math.cos(i*4+z)),h=s*(.22+i*.023);
      const dx=Math.cos(a)*l,dz=Math.sin(a)*l;
      line('twig',[x,y,z+.161*s],[x+dx*90,y+dz*90,z+h],.0027*s);
      const leaf=new T.SphereGeometry(1,10,6).scale(.106*s,.013*s,.041*s).rotateZ(.23+.49*Math.sin(i)).rotateY(-a);
      part(i%3?'olive':'moss',leaf,x+dx*100,y+dz*100,z+h);
    }
  }
  function finish(){
    const tmp=new T.Group();b.finish(tmp,null);
    for(const mesh of [...tmp.children]){
      const [action,finish]=mesh.userData.action.split(':');
      mesh.userData={action,finish};mesh.name='Interior_'+action+'_'+finish;
      const geo=mesh.geometry,p=geo.attributes.position,n=geo.attributes.normal;
      const uv=new Float32Array(p.count*2);
      for(let i=0;i<p.count;i++){
        uv[2*i]=Math.abs(n.getX(i))>.7?p.getZ(i):p.getX(i);
        uv[2*i+1]=Math.abs(n.getY(i))>.7?p.getZ(i):p.getY(i);
      }
      geo.deleteAttribute('finishId');geo.setAttribute('uv',new T.BufferAttribute(uv,2));
      root.add(mesh);
    }
  }
  return {part,box,line,rod,ball,ring,plant,finish};
}

function nursery({box,rod,ball,line,part,ring}){
  // Two reading niches, an open ladder bay and a rounded oak rail.
  box('sage',1085.6,1836,.02,2.6,179,2.57);
  for(const y of [1749,1925]){
    box('bone',1044,y,.01,84,5.4,2.21,.026);
    for(const x of [1004,1083])box('oak',x,y,0,5,6,2.23,.025);
  }
  box('oak',1044,1837,1.302,82,171,.113,.018);
  box('bone',1003,1837,1.295,4,170,.183,.017);
  for(const y of [1791,1878]){
    box('sage',1004,y,.047,2.3,83,.206,.01);
    box('oak',1002.5,y,.18,1.2,17,.029,.006);
  }
  for(let i=0;i<15;i++){
    const y=1755+i*7.94;
    box('bone',1003,y,1.443,3.4,4.35,.605,.015);
  }
  box('oak',1003,1810,2.035,4.4,122,.054,.021);
  box('bone',1003,1917,1.45,4,14,.60,.019);
  for(const y of [1870,1909])box('oak',997.7,y,0,6.8,4.5,2.096,.024);
  for(let i=0;i<6;i++)box('oak',997.7,1889.5,.18+.242*i,8.5,35,.041,.019);
  for(const [z,g] of [[1.01,'lamp3'],[2.16,'lamp4']]){
    rod('brass',1083,1791,z,.098,.035,'x',g);
    rod('brass',1079,1791,z,.012,.08,'x',g);
    ball('glow',1074,1791,z,.072,.082,.082,0,g);
  }
  // Rounded wardrobe fronts with oak and brass pulls.
  for(let i=0;i<4;i++){
    const x=955.5+i*37;
    box(i<2?'sage':'bone',x,1676.6,.052,36.55,2.6,2.034,.012);
    box('bone',x,1676.6,2.095,36.55,2.6,.55,.012);
    const sign=i%2?1:-1;
    rod('oak',x-sign*12,1679,1.03,.062,.035,'z');
    rod('brass',x-sign*12,1681,1.03,.017,.016,'z');
  }
  // Pedestals below the two existing shallow desk drawers.
  for(const x of [844,1054]){
    box('oak',x,1967,.04,34,44,.60);
    for(let j=0;j<3;j++){
      box(x<900?'rose':'sage',x,1944.2,.055+j*.193,33.5,2,.184,.009);
      box('bone',x,1942.7,.191+j*.193,11,1.4,.018,.007);
    }
  }
  // Play wall. A rainbow of curved mouldings over a cushioned reading seat.
  box('sage',812.1,1833,.082,2,155,2.67);
  for(let j=0;j<5;j++){
    const r=.715-j*.119,k=['clay','sand','cream','rose','moss'][j];
    part(k,new T.TorusGeometry(r,.054,10,56,Math.PI).rotateY(Math.PI/2),814.2,1833,1.45);
    for(const sign of [-1,1])rod(k,814.2,1833+sign*90*r,1.026,.054,.85);
  }
  box('oak',830,1833,0,36,154,.385,.02);
  for(let i=0;i<4;i++){
    const y=1776+i*38;
    box(i%2?'bone':'sage',848.4,y,.04,2.6,37,.316,.012);
    rod('oak',849.9,y,.276,.028,.018,'x');
  }
  box('cream',833.7,1833,.385,34,152,.108,.044);
  for(const [y,k] of [[1788,'rose'],[1817,'caramel'],[1887,'sage']]){
    const cushion=new T.BoxGeometry(.14,.316,.344,6,8,8);
    const v=cushion.attributes.position;
    for(let i=0;i<v.count;i++){
      const x=v.getX(i),h=v.getY(i),t=v.getZ(i);
      v.setXYZ(i,x*(1.35-.54*Math.pow(h/.158,2)-.57*Math.pow(t/.172,2)),h,t);
    }
    cushion.computeVertexNormals();
    part(k,cushion.rotateZ(.22).rotateX(.13*Math.cos(y)),828,y,.66);
  }
  // Round woven mat and soft bear, stacking rings on a little play table.
  rod('rug',918,1830,.011,.748,.019);
  for(const r of [.61,.645,.71])ring(r===.645?'rose':'sand',918,1830,.021,r,.006,'y');
  const x=880,y=1873;
  for(let j=0;j<3;j++){
    const a=j*2.094;
    line('oak',[x+19*Math.cos(a),y+19*Math.sin(a),.022],[x+13*Math.cos(a),y+13*Math.sin(a),.344],.021);
  }
  rod('bone',x,y,.36,.258,.042);ring('oak',x,y,.362,.254,.012,'y');
  rod('oak',879,1875,.496,.014,.232);
  for(let j=0;j<5;j++)ring(['sage','clay','sand','moss','rose'][j],879,1875,.402+j*.042,.085-j*.012,.021,'y');
  ball('oak',879,1875,.623,.03,.03,.03);
  for(const [a,b,k] of [[890,1866,'rose'],[867,1870,'sage'],[890,1878,'caramel']])box(k,a,b,.381,6.7,6.7,.074,.009);
  ball('caramel',834,1857,.629,.105,.119,.144);
  ball('caramel',834,1857,.821,.12,.131,.111);
  ball('sand',843,1857,.79,.042,.07,.046);
  ball('ink',846.6,1857,.806,.01,.02,.012);
  for(const s of [-1,1]){
    ball('caramel',833,1857+s*9,.903,.044,.051,.05);
    ball('ink',843.8,1857+s*4.6,.846,.009,.009,.012);
    ball('caramel',842,1857+s*8,.546,.083,.052,.054);
  }
}
function coffee({box,rod,ring,plant,ball}){
  // The last 57 plan units beside the sink. Leave room for door1 and its pull.
  box('walnut',337.5,1219,0,53,23,.912);
  box('stone',337.5,1218.2,.912,54,25.5,.036,.01);
  for(let i=0;i<2;i++){
    const x=324.5+26*i;
    box('moss',x,1207,.065,25.6,2,.832,.009);
    box('brass',x,1205.5,.85,11,1.5,.014);
  }
  box('tile',325,1230.1,.947,78,1.65,1.829);
  box('stone',309.8,1217.8,.893,1.8,24.5,.046);
  for(const z of [1.473,1.928]){
    box('walnut',337.5,1220,z,53,19,.037,.007);
    box('brass',337.5,1210.5,z+.005,52.8,.7,.011);
  }
  box('walnut',337.6,1219,2.4,53,23,.383);
  for(let j=0;j<19;j++)box('walnut',312.7+j*2.76,1207.1,2.401,1.9,1.77,.38);
  box('ink',325,1219,.948,22,18,.28,.023);
  box('metal',325,1210,1.137,21.6,4,.084,.012);
  for(const x of [320,325,330])rod('brass',x,1207.7,1.184,.012,.016,'z');
  box('metal',325,1209,.95,21,6,.025,.009);
  rod('ceramic',325,1209,1.017,.046,.086,'y','static',.052);
  ring('ceramic',330,1209,1.018,.029,.006);
  rod('ink',325,1209,1.062,.046,.003);
  rod('brass',325,1209,1.12,.022,.04);
  for(const [x,z,k,h] of [[349,.948,'cream',.187],[340,.948,'clay',.143],[321,1.51,'ceramic',.18],[335,1.51,'sand',.23],[348,1.51,'ceramic',.14]]){
    rod(k,x,1219,z+h/2,.055,h);rod('oak',x,1219,z+h+.011,.056,.022);
    box('bone',x,1214,z+.055,6,.24,.044);
  }
  plant(327,1219,1.965,.65,'cream');
  for(let j=0;j<4;j++)rod(j%2?'clay':'bone',350,1219,1.997+.05*j,.055,.065,'y','static',.086);
  // Fluted return with a tall terracotta amphora in the recess.
  box('walnut',365,1253,0,2,44,2.79);
  box('walnut',394,1274.22,.003,57,1.52,2.786);
  for(let i=0;i<16;i++)box('walnut',367.8+i*3.5,1272.6,.005,2.4,2.1,2.78);
  box('walnut',387,1268,0,42,13,.867);
  box('stone',387,1267,.867,43,15,.032);
  plant(387,1267,.899,.845);
  // Botanical relief on the blank return beside the dining area.
  box('walnut',493.7,1127,1.005,2.5,70,1.235);
  box('cream',492.2,1127,1.038,.7,65,1.169);
  rod('clay',491.7,1116,1.912,.165,.007,'x');
  for(let i=0;i<8;i++){
    const s=i%2?1:-1;
    ball('moss',491.3,1129+s*10,1.249+.083*i,.009,.113,.051);
  }
  box('brass',491,1129,1.103,.5,.7,.763);
}

function loggia({box,rod,ball,ring,plant}){
  box('moss',470.3,730,.08,1.4,110,2.715);
  for(let i=0;i<33;i++)box('oak',469,678+i*3.27,.086,1.6,1.84,2.701);
  box('sage',465.9,734,.505,4.5,68,.596,.024);
  ball('caramel',448,757,.675,.092,.137,.169,-.15);
  ball('sand',439.8,757,.679,.012,.018,.018);
  box('walnut',446,767,.064,43,1.4,.32);
  box('walnut',446,700,.064,43,1.4,.32);
  for(const z of [1.695,2.161]){
    box('oak',461,730,z,17,88,.036,.007);
    for(const y of [697,763])box('brass',461,y,z-.021,17,1.8,.022);
  }
  plant(460,706,1.731,.77,'cream');
  plant(460,749,2.197,.77);
  for(let j=0;j<6;j++)box(['sage','sand','clay','cream','moss','bone'][j],461,737+3.8*j,1.731,13,3.6,.17+.07*Math.abs(Math.sin(j)),.005);
  rod('brass',467,730,1.414,.132,.03,'x');
  ball('glow',461,730,1.414,.094,.097,.097,0,'lamp78');
  rod('walnut',397,717,.033,.15,.057);
  rod('brass',397,717,.32,.023,.54);
  rod('stone',397,717,.611,.189,.036);
  ring('brass',397,717,.611,.188,.008,'y');
  rod('cream',395,715,.677,.044,.098);
  rod('ink',395,715,.726,.042,.002);
  ring('cream',395,719.6,.681,.028,.006,'x');
  rod('rug',371,735,.011,.462,.013);
  for(const r of [.35,.38,.43])ring('sand',371,735,.017,r,.005,'y');
  box('moss',272,729,.083,1.84,109,2.71);
  for(const z of [.42,.995,1.584,2.15]){
    box('oak',284,730,z,23,80,.038,.009);
    if(z!==.995)plant(284,z>2?749:709,z+.038,.91,'sand');
    else for(let i=0;i<4;i++)box(['cream','moss','clay','bone'][i],284,749,1.033+i*.043,16,24,.042,.006);
    if(z<2)plant(284,z===.995?713:748,z+.038,.69,'clay');
    else {rod('cream',284,709,2.31,.107,.25,'y','static',.054);rod('cream',284,709,2.464,.054,.063);}
  }
  for(const y of [691,769])box('brass',294,y,.005,1.4,1.4,2.79);
}
function dressing({box,rod,ball,line}){
  // The entrance faces the narrow end of the room. Mirror faces the hall.
  box('walnut',800.55,1385,.01,2.75,82,2.785);
  box('brass',798.84,1384,.137,.88,65.4,2.052);
  box('mirror',798,1384,.16,1.1,62,2.01);
  for(const y of [1350,1418])box('glow',798.2,y,.14,1.62,1.21,2.036,0,'lamp79');
  box('walnut',739.8,1321,2.651,121,43,.144);
  box('walnut',722,1425,.055,112,2,2.733);
  for(const x of [667,777])box('walnut',x,1409,.016,2,32,2.773);
  box('walnut',722,1409,0,109,32,.63);
  for(const x of [695,749])for(let i=0;i<3;i++){
    box('bone',x,1393,.036+i*.194,53,1.7,.184,.007);
    box('brass',x,1391.6,.166+i*.194,14,1.8,.013);
  }
  for(const z of [.63,2.138,2.56])box('oak',722,1409,z,109,32,.029);
  for(const x of [696,749]){
    box('sand',x,1409,2.167,46,27,.294,.026);
    box('ink',x,1395.3,2.32,10,.83,.026);
  }
  rod('brass',722,1408,2.018,.014,1.21,'x');
  const colors=['sand','taupe','moss','cream','rose','cream','sage','clay','taupe','sand'];
  for(let i=0;i<10;i++){
    const x=677+i*9.87,k=colors[i],z=.77+.14*(i%3);
    line('brass',[x,1408,2.03],[x,1408,1.93],.005);
    for(const s of [-1,1]){
      line('oak',[x,1408,1.938],[x,1408+s*14,1.827],.012);
      ball(k,x,1408+s*12,1.5,.046,.054,.36);
      box(k,x,1408+s*6.3,z,7,13,1.842-z,.036);
      rod(k,x,1408+s*11,z+(1.825-z)*.5,.037,1.825-z);
    }
    // Cuff seams and buttons on the sleeve facing the aisle.
    box(k,x,1394,1.109,6.3,2.2,.074,.009);
    box(i%2?'sand':'taupe',x,1392.82,1.17,6,.32,.006);
    rod('bone',x+1.5,1392.62,1.142,.007,.004,'z');
    ball(k,x,1408,1.814,.048,.174,.098);
    rod(k,x,1408,1.914,.053,.059);
  }
}
function bathrooms({box,rod,ring,plant}){
  for(const [y,w] of [[1512,68],[1220,42]]){
    for(const s of [-1,1]){
      box('brass',1081.52,y+s*(w/2-.36),1.099,.5,.64,1.034);
      box('brass',1081.53,y,1.615+s*.515,.5,w-.2,.007);
    }
    const x=y===1512?1040:1054;
    for(let i=0;i<2;i++){
      const z=.288+i*.23;
      box('walnut',x,y,z,1.24,w-.6,.203,.006);
      for(let j=0;j<Math.floor(w/1.9);j++)
        box('walnut',x-.85,y-w/2+1.65+j*1.9,z+.004,1,1.13,.194);
      box('brass',x-1.66,y,z+.157,.96,w*.57,.013);
    }
  }
  // Towel ladders reflect in the mirrors. Folded returns and stitched hems.
  for(const [y,x] of [[1179,1004],[1402,1020]]){
    for(const s of [-1,1])rod('brass',x+s*21,y+3,1.56,.015,.066,'z');
    rod('brass',x,y+6,1.56,.014,.51,'x');
    for(const s of [-1,1]){
      const k=s===1?'cream':'sage';
      box(k,x+10*s,y+6,1.079,18,5,.513,.026);
      for(const h of [1.12,1.14])box('sand',x+10*s,y+8.56,h,17.5,.3,.01);
    }
  }
  box('stone',1011,1612,2.256,151,9,.071);
  box('glow',1011,1609,2.244,149,1.3,.012,0,'lamp80');
  box('stone',1046,1326,2.416,78,8,.068);
  box('glow',1046,1323,2.404,76,1.3,.012,0,'lamp81');
  box('brass',1078,1279,1.35,14,39,.018);
  for(const [i,k] of ['moss','bone','clay'].entries()){
    const y=1268+i*10,h=.14+i*.042;
    rod(k,1078,y,1.368+h/2,.046,h);
    rod('brass',1078,y,1.386+h,.022,.036);
    box('paper',1074,y,1.412,.5,5,.063);
  }
  plant(950,1416,.874,.74,'cream');
  for(let i=0;i<3;i++)box(i===1?'sage':'cream',974,1426,.874+i*.081,24,29,.081,.035);
  box('brass',965,1324,1.418,55,12,.02);
  plant(954,1323,1.438,.578,'sand');
  for(const x of [969,979])rod('cream',x,1323,1.488,.047,.10);
}
function suite({box,ball,rod}){
  // Deep teal velvet channels, preserving the reading strips and sewn pillows.
  for(let j=0;j<13;j++)box('sage',837.5,810.4+j*11.6,.308,5.3,11.46,.881,.027);
  for(const x of [941,984,1027,1070]){
    box('sage',x,1112,.082,42.55,1.66,2.528,.009);
    box('brass',x+12,1110.7,.738,1.3,1.81,.78);
  }
}
export function installRooms(root){
  refit(root);
  const b=workshop(root);
  nursery(b);coffee(b);loggia(b);dressing(b);bathrooms(b);suite(b);
  b.finish();
}
