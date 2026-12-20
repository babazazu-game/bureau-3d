import * as T from 'three';
import {kit,V} from './passage.js?v=kitchen1';

// Coordinates use the same 90 units/m and heights in metres as the hall.
// Keep the shell, glazing, doors, floor, skirtings and all collision rectangles.
const palette=['wood','stone','cream','brass','iron','glass','linen','moss','art','opal','led','leaf','coffee','clay'];
function unfit(root){
  for(const o of [...root.children]){
    const {action,finish,custom,salon}=o.userData;
    if(!o.isMesh||custom||salon)continue;
    if(action==='lamp7'){root.remove(o);continue}
    if(action!=='static'||!['oak','walnut','stone','led','bone','metal','brass','moss','glass','screen','ink','cream','ceramic','taupe','welt'].includes(finish))continue;
    const geo=o.geometry,idx=geo.index.array,p=geo.attributes.position;
    const keep=[];
    for(let i=0;i<idx.length;i+=3){
      const a=idx[i],b=idx[i+1],c=idx[i+2];
      const x=500+30*(p.getX(a)+p.getX(b)+p.getX(c)),y=1174+30*(p.getZ(a)+p.getZ(b)+p.getZ(c));
      if((x>243&&x<314&&y>804&&y<1232)||(x>351&&x<489&&y>881&&y<1041))continue;
      keep.push(a,b,c);
    }
    if(!keep.length)root.remove(o);
    else if(keep.length!==idx.length)geo.setIndex(keep);
  }
}
function tools(b){
  function lathe(k,x,y,z,profile,group){
    b.part(k,new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),40),V(x,y,z),group);
  }
  function slab(k,x,y,z,w,d,h,r,angle=0){
    const a=w/180,l=d/180;
    const s=new T.Shape();
    s.moveTo(-a+r,-l);s.lineTo(a-r,-l);s.quadraticCurveTo(a,-l,a,-l+r);
    s.lineTo(a,l-r);s.quadraticCurveTo(a,l,a-r,l);
    s.lineTo(-a+r,l);s.quadraticCurveTo(-a,l,-a,l-r);
    s.lineTo(-a,-l+r);s.quadraticCurveTo(-a,-l,-a+r,-l);
    const bevel=Math.min(h*.2,.006);
    const geom=new T.ExtrudeGeometry(s,{depth:h-2*bevel,bevelThickness:bevel,bevelSize:bevel,bevelSegments:3,curveSegments:6});
    b.part(k,geom.rotateX(-Math.PI/2).rotateY(angle),V(x,y,z+bevel));
  }
  return {...b,lathe,slab};
}
function cabinetry({box,rod,line,lathe,part,slab}){
  // Tall fridge and concealed extractor. Recess the plinth under the walnut fronts.
  box('iron',277,1019,.002,49,421,.095);
  box('wood',278,837,.095,54,56,2.685);
  for(const [h,t] of [[.099,.632],[.741,1.344],[2.095,.677]])box('wood',306.5,837,h,2.9,55.4,t);
  box('brass',308.6,856,.798,1.4,1.25,.591);
  box('iron',278,1047,.097,53,364,.641);
  box('iron',278,1011.5,.738,53,293,.155);
  box('iron',278,1216,.738,53,28,.155);
  box('stone',253,1047,.934,4.4,364,.653);
  box('wood',267,1047,1.565,32,364,1.22);
  box('led',278,1047,1.553,2.2,359,.012);
  for(let i=0;i<6;i++){
    const y=895.5+i*60.5;
    for(const [z,h,k] of [[1.568,.779,'cream'],[2.355,.425,'wood']])
      box(k,284.5,y,z,2.9,59.95,h);
    if(i===3)continue;
    const rows=i<3?3:1;
    for(let j=0;j<rows;j++)box('wood',306,y,.10+j*.78/rows,2.94,59.89,.78/rows-.009);
    box('brass',307.52,y,.851,.53,21,.006);
  }
  box('wood',269,1228.6,1.564,35,1.1,1.22);
  // Continuous slab with opening and a recessed, four-sided basin.
  for(const [x,y,w,d] of [[280,1011.5,58,293],[280,1216,58,28],[258,1180,14,44],[303,1180,12,44]])
    box('stone',x,y,.893,w,d,.041);
  box('iron',281,1180,.747,32,44,.012);
  for(const s of [-1,1]){
    box('iron',281+s*15.65,1180,.756,.7,44,.179);
    box('iron',281,1180+s*21.65,.756,31,.7,.179);
  }
  rod('brass',277,1180,.761,.032,.004);
  rod('brass',260,1180,1.057,.013,.246);
  rod('brass',260,1180,.976,.023,.084);
  part('brass',new T.TorusGeometry(.103,.013,10,32,Math.PI),V(269.27,1180,1.18));
  rod('brass',278.54,1180,1.154,.013,.052);
  rod('brass',278.54,1180,1.122,.016,.024);
  line('brass',[260,1180,1.01],[260,1173,1.055],.009);
  // Induction and oven, in the same bay.
  slab('glass',283,1077,.934,43,54,.012,.025);
  for(const x of [273,292])for(const y of [1065,1089]){
    part('iron',new T.TorusGeometry(.088,.0015,5,36).rotateX(Math.PI/2),V(x,y,.947));
  }
  box('wood',306,1077,.099,3,59.9,.108);
  box('glass',306,1077,.213,3.3,59.9,.659);
  box('iron',307.7,1077,.303,.2,50,.332);
  for(const y of [1057,1097]){
    rod('brass',308.8,y,.777,.024,.026,'static','x');
    rod('iron',308.8,y,.683,.012,.026,'static','x');
  }
  rod('brass',310,1077,.683,.012,.487,'static','z');
  box('iron',307.75,1077,.754,.26,13,.052);
  // Coffee station, espresso cups and a pair of boards against the backsplash.
  slab('iron',273,895,.934,33,29,.035,.03);
  slab('iron',262,895,.969,11,29,.279,.023);
  slab('coffee',272,895,1.171,31,29,.11,.026);
  for(const y of [888,902]){
    rod('brass',287.7,y,1.229,.018,.011,'static','x');
    rod('iron',280,y,1.15,.012,.047);
    lathe('cream',280,y,.969,[[0,0],[.029,0],[.041,.069],[.04,.073],[.036,.073],[.032,.019],[0,.018]]);
    part('cream',new T.TorusGeometry(.019,.004,6,16),V(283.8,y,1.012));
  }
  for(const [y,h,k] of [[928,.189,'cream'],[943,.147,'moss'],[958,.162,'cream']]){
    rod(k,266,y,.934+h/2,.069,h);rod('wood',266,y,.942+h,.07,.016);
  }
  box('wood',257,997,.934,2.1,30,.327);
  rod('wood',257,997,1.261,.165,.023,'static','x');
  rod('clay',259.3,984,1.071,.137,.023,'static','x');
  lathe('iron',283,1020,.934,[[0,0],[.04,0],[.054,.018],[.054,.168],[.015,.221],[.015,.258],[0,.258]]);
  rod('brass',283,1020,1.196,.014,.013);
}
function dining({box,part,slab,line,lathe,rod,ball}){
  slab('stone',423,965,.74,127,65,.055,.21);
  slab('wood',423,965,.71,118,54,.03,.18);
  for(const x of [388,458]){
    rod('wood',x,965,.369,.134,.682,'static','y',.114);
    rod('brass',x,965,.014,.131,.028);
    for(let i=0;i<28;i++){
      const a=i*Math.PI/14,at=(r,h)=>[x+r*Math.cos(a),965+r*Math.sin(a),h];
      line('wood',at(11.96,.028),at(10.16,.71),.011);
    }
    for(const side of [-1,1]){
      const y=965+51*side;
      for(const i of [-1,1])for(const j of [-1,1]){
        const pos=(r,h)=>[x+i*r,y+j*(r-1.5),h];
        line('brass',pos(16,.001),pos(15.8,.034),.014);
        line('wood',pos(15.8,.034),pos(13.4,.429),.018);
      }
      slab('wood',x,y,.392,37,32,.042,.14);
      slab('moss',x,y,.434,39,33,.072,.15);
      // Curved upholstered back, including the end caps.
      const shape=new T.Shape();
      shape.moveTo(-.216,0);shape.bezierCurveTo(-.206,.234,.206,.234,.216,0);
      shape.quadraticCurveTo(.194,-.047,.169,0);shape.bezierCurveTo(.158,.17,-.158,.17,-.169,0);
      shape.quadraticCurveTo(-.194,-.047,-.216,0);
      const back=new T.ExtrudeGeometry(shape,{depth:.319,bevelThickness:.018,bevelSize:.009,bevelSegments:4,curveSegments:20});
      back.rotateX(-Math.PI/2).rotateY(side===1?Math.PI:0);
      part('moss',back,V(x,y+1.1*side,.485));
      for(const i of [-1,1])line('wood',[x+13*i,y+side*9,.403],[x+i*13,y+side*10,.61],.012);
      const py=965+side*16;
      slab('linen',x,py,.795,40,29,.006,.073);
      lathe('cream',x,py,.801,[[0,0],[.081,0],[.14,.022],[.14,.026],[.125,.026],[.077,.009],[0,.009]]);
      lathe('coffee',x,py,.811,[[0,0],[.061,0],[.098,.023],[.097,.027],[.058,.006],[0,.006]]);
      box('linen',x,py,.838,7.5,15,.009,'static',side*.21);
      for(const s of [-1,1])rod('brass',x+s*15.45,py,.807,.005,.193,'static','z');
      rod('brass',x+15.45,py-side*6,.808,.009,.071,'static','z');
      ball('brass',x-15.45,py-side*7,.81,.016,.027,.004);
    }
  }
  lathe('clay',423,965,.795,[[0,0],[.06,0],[.089,.029],[.103,.112],[.097,.163],[.05,.209],[.038,.229],[.038,.266],[.032,.266],[.032,.219]]);
  for(let i=0;i<6;i++){
    const a=i*2.4,dx=19*Math.cos(a),dy=12*Math.sin(a);
    const at=t=>[423+dx*t*t,965+dy*t,1.049+(.247+.119*Math.sin(a))*t];
    for(let j=1;j<=7;j++){
      const p=at(j/7),s=j%2?1:-1;
      line('wood',at((j-1)/7),p,.0018);
      if(j>1)ball('leaf',p[0]+s*2.7,p[1],p[2]+.014,.041,.013,.006,'static',s*(.39+.22*Math.sin(a+j)));
    }
  }
  // Low-profile opal pendants share the original lamp7 action and power.
  const g='lamp7';
  box('iron',423,965,2.748,80,5,.052,g);
  for(const [x,z,r] of [[389,1.81,.152],[423,1.68,.192],[457,1.88,.146]]){
    rod('iron',x,965,(2.748+z)/2,.0038,2.748-z,g);
    rod('brass',x,965,z+.112,.018,.121,g);
    ball('opal',x,965,z,r,r,r*.61,g);
    rod('brass',x,965,z+.069,r*.94,.026,g,'y',r*.52);
    rod('iron',x,965,z+.095,r*.53,.027,g,'y',.034);
  }
  // Spandrel and framed coastal landscape on the dining wall.
  box('wood',493.7,965,.078,2.36,222,2.72);
  for(const side of [-1,1]){
    for(let i=0;i<12;i++)box('wood',491.87,965+side*(76+i*3),.08,1.5,2.05,2.715);
    box('led',491.74,965+side*73.8,.098,1.62,.48,2.662);
  }
  box('cream',491.49,965,.081,2.1,145.6,2.716);
  box('iron',489.72,965,1.024,1.55,119,1.119);
  box('brass',488.79,965,1.031,.48,117.7,1.105);
  box('linen',488.41,965,1.042,.39,115.7,1.083);
  box('art',488.14,965,1.115,.22,103,.936);
  box('iron',489.6,965,2.669,1.9,53,.028,'roof');
  box('led',489.4,965,2.662,1.12,50,.007,'roof');
  for(const y of [865,977,1089,1201]){
    rod('iron',339,y,2.785,.047,.029,'roof');rod('led',339,y,2.769,.031,.006,'roof');
  }
}
function shader(shared,maps){
  return new T.ShaderMaterial({
    uniforms:{day:shared.day,lamp:shared.light,power:{value:1},film:shared.film,
      veneer:{value:maps.wood},stucco:{value:maps.plaster},trav:{value:maps.stone}},
    vertexShader:`
      attribute float finishId;
      varying float id;
      varying vec3 P,N;
      void main(){
        id=finishId;P=position;N=normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(P,1.);
      }`,
    fragmentShader:`
      uniform float lamp,day,film,power;
      uniform sampler2D trav,veneer,stucco;
      varying vec3 P,N;
      varying float id;
      float soft(float x){return 1./(1.+x*x);}
      vec3 coast(vec2 q){
        vec3 paper=vec3(.88,.731,.52);
        vec3 c=mix(paper,vec3(.52,.582,.546),smoothstep(.36,1.,q.y));
        c=mix(c,vec3(.73,.197,.066),1.-smoothstep(.164,.168,length((q-vec2(.35,.65))*vec2(1.22,1.))));
        float ridge=.42+.052*sin(6.*q.x)+.012*sin(19.*q.x)+.003*sin(99.*q.x);
        if(q.y<ridge+.06)c=vec3(.59,.381,.209);
        if(q.y<.38+.29*q.x*q.x+.013*sin(31.*q.x))c=vec3(.278,.166,.112);
        if(q.y<.373)c=vec3(.105,.227,.217)+.026*sin(131.*q.y+sin(q.x*19.));
        if(q.y<.25-.19*sin(q.x*4.1)+.015*sin(22.*q.x))c=vec3(.053,.094,.087);
        return c;
      }
      void main(){
        vec3 n=normalize(N),v=normalize(cameraPosition-P),ray=reflect(-v,n);
        vec2 s=P.xz*90.+vec2(500.,1174.);
        float x=s.x,y=s.y,h=P.y;
        float u=P.x+P.z;
        vec2 uv=abs(n.y)>.62?P.xz:vec2(u,h);
        vec3 warm=vec3(1.,.711,.442);
        float daylight=(.38+.57*soft((y-804.)/181.))*(.63+.24*n.y+.25*max(-n.z,0.));
        float strip=soft((x-267.)/34.)*soft((h-1.51)/.52);
        float art=soft((x-491.)/23.)*soft((y-965.)/77.)*soft((h-1.95)/.95);
        float edge=soft((x-491.)/9.)*soft((abs(y-965.)-74.)/7.);
        float pool=soft((x-423.)/78.)*soft((y-965.)/48.)*soft((h-1.4)/1.1);
        vec3 e=vec3(.051,.067,.108)+daylight*day*vec3(.89,.975,1.08)
          +lamp*(vec3(.33,.244,.186)*(.89+.175*n.y+.154*n.x)+warm*(strip*.72+.28*art+.48*edge))
          +power*warm*pool*(.42+.26*n.y);
        float ao=mix(.54,1.,smoothstep(.0,.21,min(h,2.8-h)));
        if(x<311.&&h>.937&&h<1.565)ao*=.72+.28*smoothstep(0.,.1,h-.934);
        if(h<.74)ao*=1.-.46*soft((x-423.)/81.)*soft((y-965.)/35.);
        if(abs(h-.795)<.004)ao*=1.-.52*soft(length(s-vec2(423.,965.))/14.);
        e*=ao;
        float rim=pow(max(0.,1.-abs(dot(n,v))),3.);
        float spec=pow(max(0.,dot(ray,normalize(vec3(.23,.45,-.83)))),12.);
        float light=day*.6+lamp*.34+power*pool*.4;
        vec3 c;
        if(id<.5){
          vec3 grain=texture2D(veneer,uv.yx*vec2(.41,.78)).rgb;
          c=(vec3(.082,.035,.017)+grain*vec3(.391,.255,.161))*e+.029*light*(spec+rim);
        }else if(id<1.5){
          vec3 vein=texture2D(trav,uv*.61).rgb;
          c=(vec3(.31,.257,.211)+.606*vein)*e+.056*light*(spec+rim);
        }else if(id<2.5){
          c=(vec3(.74,.679,.562)+.064*(texture2D(stucco,uv).rgb-.65))*e+.039*light*(spec+rim);
        }else if(id<5.5){
          float reflectance=.438+.246*n.y+.18*abs(n.x)+.261*cos(ray.y*8.)+.66*rim+1.6*spec;
          c=(id<3.5?vec3(.82,.5,.176):id<4.5?vec3(.083,.066,.055):vec3(.023,.027,.029))*(.14+e)*reflectance;
          if(id>4.5)c+=light*vec3(.061,.067,.071)*smoothstep(.2,.63,-ray.z);
        }else if(id<7.5){
          vec3 textile=id<6.5?vec3(.759,.617,.469):vec3(.181,.21,.134);
          c=(textile*(.84+.29*texture2D(stucco,uv*3.).r)+rim*.105)*e;
        }else if(id<8.5){
          c=coast(vec2((965.-y)/103.+.5,(h-1.115)/.936))*e*(.88+.215*texture2D(stucco,uv*3.).r);
        }else if(id<10.5){
          float glow=id<9.5?power:lamp;
          c=(vec3(1.98,1.456,.946)*glow+.39*e)*(.63+.37*abs(dot(n,v)));
        }else if(id<11.5)c=vec3(.084,.174,.047)*e;
        else if(id<12.5)c=vec3(.092,.063,.035)*e+.047*light*(spec+rim);
        else c=vec3(.53,.171,.081)*e;
        // Compress hot highlights without flattening shadows or switching off the opal glow.
        if(id<8.5||id>10.5)c=c/(1.+.29*c);
        if(film<.5)c=pow(max(c,vec3(0.)),vec3(.454545));
        gl_FragColor=vec4(c,1.);
      }`
  });
}
export function installKitchen(root,shared,maps){
  unfit(root);
  const b=tools(kit(palette,'Kitchen'));
  cabinetry(b);dining(b);
  b.finish(root,shader(shared,maps));
}

