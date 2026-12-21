import {placeWorkside} from './kitchen-workside.js?v=20261221-r8';
import {placeDiningAssets} from './kitchen-asset-pilot.js?v=20261221-r8';
import {probeGL} from './field.js?v=20261221-r7';
import {switches,uniformCode} from './circuits.js?v=20261221-r8';
import * as T from 'three';
import {kit,V} from './passage.js?v=20261221-r8';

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
function cabinetry({box,rod,line,lathe,part,slab}, workside){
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
      slab(k,284.5,y,z,2.78,58.9,h,.006);
    if(i===3)continue;
    const rows=i<3?3:1;
    for(let j=0;j<rows;j++)slab('wood',306,y,.10+j*.78/rows,2.85,58.9,.78/rows-.012,.006);
    // Dark finger channel under the counter, aligned by module.
    box('iron',306.85,y,.870,.38,57.8,.017);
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
  if(!workside?.hob){
  slab('glass',283,1077,.934,43,54,.012,.025);
  for(const x of [273,292])for(const y of [1065,1089]){
    part('iron',new T.TorusGeometry(.088,.0015,5,36).rotateX(Math.PI/2),V(x,y,.947));
  }
  }
  box('wood',306,1077,.099,3,59.9,.108);
  if(!workside?.oven){
  box('glass',306,1077,.213,3.3,59.9,.659);
  box('iron',307.7,1077,.303,.2,50,.332);
  for(const y of [1057,1097]){
    rod('brass',308.8,y,.777,.024,.026,'static','x');
    rod('iron',308.8,y,.683,.012,.026,'static','x');
  }
  rod('brass',310,1077,.683,.012,.487,'static','z');
  box('glass',307.97,1077,.754,.19,13,.052);
  // Oven control fascia, inner glass, gasket and enamel racks.
  box('iron',307.72,1077,.722,.2,58,.143);
  box('glass',307.9,1077,.312,.22,48,.31);
  for(const y of [1057,1097]){
    rod('iron',310.05,y,.777,.016,.002,'static','x');
    box('brass',310.19,y,.782,.16,.23,.01);
  }
  for(const y of [1073,1075,1079,1081])for(const h of [.77,.782,.794])
    box('linen',308.12,y,h,.12,1.18,.002);
  for(const h of [.38,.418,.456,.494])box('iron',308.07,1077,h,.11,38,.003);
  }
  // Coffee station, espresso cups and a pair of boards against the backsplash.
  if(!workside?.coffee){
  slab('iron',273,895,.934,33,29,.035,.03);
  slab('iron',262,895,.969,11,29,.279,.023);
  slab('coffee',272,895,1.171,31,29,.11,.026);
  }
  for(const y of [888,902]){
    if(!workside?.coffee){
    rod('brass',287.7,y,1.229,.018,.011,'static','x');
    rod('iron',280,y,1.15,.012,.047);
    }
    const cupX=workside?.coffee?297:280, cupY=workside?.coffee?y+24:y;
    lathe('cream',cupX,cupY,.950,[[0,0],[.029,0],[.041,.069],[.04,.073],[.036,.073],[.032,.019],[0,.018]]);
    part('cream',new T.TorusGeometry(.019,.004,6,16),V(cupX+3.8,cupY,.993));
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
function dining({box,part,slab,line,lathe,rod,ball}, assetDining){
  if(!assetDining){
  slab('stone',423,965,.74,127,65,.055,.21);
  slab('wood',423,965,.71,118,54,.03,.18);
  }
  for(const x of [388,458]){
    if(!assetDining){
    rod('wood',x,965,.369,.134,.682,'static','y',.114);
    rod('brass',x,965,.014,.131,.028);
    for(let i=0;i<28;i++){
      const a=i*Math.PI/14,at=(r,h)=>[x+r*Math.cos(a),965+r*Math.sin(a),h];
      line('wood',at(11.96,.028),at(10.16,.71),.011);
    }
    }
    for(const side of [-1,1]){
      const y=965+51*side;
      if(!assetDining){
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
      // Shape the same upholstered shell: dip at the sides, narrower crown and
      // slight lean. Keep seat, legs, footprint, and the original batch.
      const pos=back.attributes.position;
      for(let i=0;i<pos.count;i++){
        const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
        const t=T.MathUtils.smoothstep(z,.03,.319);
        const edge=T.MathUtils.clamp(Math.abs(x)/.225,0,1);
        pos.setXYZ(i,x*(1.-.075*t),y+.046*t,z-(.018+.067*edge**2)*t);
      }
      back.computeVertexNormals();
      back.rotateX(-Math.PI/2).rotateY(side===1?Math.PI:0);
      part('moss',back,V(x,y+1.1*side,.485));
      // Seams are part of the existing upholstery material batch.
      const top=new T.CubicBezierCurve3(new T.Vector3(-.192,.720,side*.047),new T.Vector3(-.187,.821,side*.27),
        new T.Vector3(.187,.821,side*.27),new T.Vector3(.192,.720,side*.047));
      part('moss',new T.TubeGeometry(top,30,.0029,6,false),V(x,y+1.1*side,0));
      for(const i of [-1,1])line('wood',[x+13*i,y+side*9,.403],[x+i*13,y+side*10,.61],.012);
      }
      const py=965+side*16;
      // Small glazed espresso cups, with a rolled lip and a curved handle.
      const cx=x+(x<423?23:-23),cy=py-6*side;
      lathe('cream',cx,cy,.795,[[0,0],[.027,0],[.037,.012],[.04,.074],[.039,.078],[.036,.078],[.034,.024],[0,.022]]);
      rod('coffee',cx,cy,.858,.035,.003);
      part('cream',new T.TorusGeometry(.018,.004,8,24),V(cx+(x<423?3.8:-3.8),cy,.839));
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
      if(j>1){
        const az=a+j*1.84,tilt=.49+.3*Math.sin(i+j);
        const leaf=new T.SphereGeometry(1,9,6).scale(.049,.004,.016).rotateZ(tilt).rotateY(az);
        part('leaf',leaf,V(p[0]+3.3*Math.cos(az),p[1]-3.3*Math.sin(az),p[2]+.039*Math.sin(tilt)));
      }
    }
  }
  // The three pendants share one geometry batch. Each globe has its own switch.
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
// A mipmapped occupancy field from the rendered triangles. Sampling its
// increasingly wide cones in the shader gives stable contact shading on
// both sides of cushions, crockery and cabinetry, even with GTAO off.
function volume(root){
  const step=matchMedia('(pointer:coarse)').matches?3:2;
  const w=288/step,h=270/step,d=480/step,data=new Uint8Array(w*h*d);
  for(const mesh of root.children){
    if(mesh.userData.finish!=='kitchen')continue;
    const a=mesh.geometry.attributes.position.array;
    for(let i=0;i<a.length;i+=9){
      const x=(a[i]*90+270)/step,y=(a[i+1]*90+6)/step,z=(a[i+2]*90+384)/step;
      const ax=(a[i+3]-a[i])*90/step,ay=(a[i+4]-a[i+1])*90/step,az=(a[i+5]-a[i+2])*90/step;
      const bx=(a[i+6]-a[i])*90/step,by=(a[i+7]-a[i+1])*90/step,bz=(a[i+8]-a[i+2])*90/step;
      const count=Math.max(1,Math.ceil(1.5*Math.max(Math.hypot(ax,ay,az),Math.hypot(bx,by,bz))));
      for(let j=0;j<=count;j++)for(let k=0;k<=count-j;k++){
        const X=Math.floor(x+(ax*j+bx*k)/count),Y=Math.floor(y+(ay*j+by*k)/count),Z=Math.floor(z+(az*j+bz*k)/count);
        if(X>=0&&X<w&&Y>=0&&Y<h&&Z>=0&&Z<d)data[X+w*(Y+h*Z)]=255;
      }
    }
  }
  const tex=new T.Data3DTexture(data,w,h,d);
  tex.format=T.RedFormat;tex.generateMipmaps=true;
  tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
  return tex;
}
function shader(shared,maps,wood){
  return new T.ShaderMaterial({
    defines:wood?{REAL_VENEER:1}:{},
    uniforms:{sw:switches,roomRadiance:shared.roomRadiance,field:{value:null},sunMatrix:shared.sunMatrix,sunDepth:shared.sunDepth,sunVector:shared.sunVector,leafEdge:shared.loggiaLeaf,day:shared.day,lamp:shared.light,power:{value:1},film:shared.film,
      woodColor:{value:wood?.[0]??null},woodNormal:{value:wood?.[1]??null},woodARM:{value:wood?.[2]??null},veneer:{value:maps.wood},stucco:{value:maps.plaster},trav:{value:maps.stone}},
    vertexShader:`
      attribute float finishId;
      varying float id;
      varying vec3 P,N;
      void main(){
        id=finishId;P=position;N=normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(P,1.);
      }`,
    fragmentShader:`
      ${uniformCode}
      ${probeGL}
      uniform float day,film;
      uniform highp sampler3D field;
      uniform highp sampler2DShadow sunDepth;
      uniform mat4 sunMatrix;
      uniform vec3 sunVector;
      uniform vec4 leafEdge;
      uniform sampler2D trav,veneer,stucco,woodColor,woodNormal,woodARM;
      varying vec3 P,N;
      varying float id;
      float soft(float x){return 1./(1.+x*x);}
      float contact(vec3 n){
        vec3 scale=vec3(288.,270.,480.);
        vec3 uv=(P*90.+vec3(270.,6.,384.))/scale;
        float stride=288./float(textureSize(field,0).x);
        vec3 stepN=n*stride/scale;
        float a=textureLod(field,uv+stepN*1.57,1.10).r;
        float b=textureLod(field,uv+stepN*3.35,2.27).r;
        float c=textureLod(field,uv+stepN*6.8,3.33).r;
        return max(.29,exp(-1.12*a-1.53*b-1.85*c));
      }
      float sun(vec3 n,vec2 s){
        float nd=dot(sunVector,n);
        if(day<.001)return 0.;
        vec2 axis=leafEdge.zw,normal=normalize(vec2(-axis.y,axis.x));
        float denom=dot(sunVector.xz,normal);
        float aperture=1.;
        if(abs(denom)>.0001){
          float t=dot(leafEdge.xy-s,normal)/denom;
          float u=dot(s+sunVector.xz*t-leafEdge.xy,normalize(axis));
          float z=P.y+t*sunVector.y/90.;
          float f=.85+.011*max(t,0.);
          float hitLeaf=smoothstep(2.,4.,t)*(1.-smoothstep(-f,f,max(max(-u,u-length(axis)),(z-2.207)*90.)));
          float glazing=1.-smoothstep(-1.,1.,max(max(2.5-u,u-length(axis)+2.5),max(.072-z,z-2.15)*90.));
          aperture-=hitLeaf*(1.-.79*glazing);
        }
        vec3 q=(sunMatrix*vec4(P+n*.009,1.)).xyz*.5+.5;
        q.z-=.00043;
        vec2 texel=1./vec2(textureSize(sunDepth,0));
        float v=0.;
        for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)v+=textureLod(sunDepth,q+vec3(vec2(i,j)*texel*1.35,0.),0.);
        return aperture*day*max(0.,nd)*v/9.;
      }
      float bulb(vec3 n,vec3 source){
        vec3 delta=source-vec3(P.x*90.+500.,P.y*90.,P.z*90.+1174.);
        float d=dot(delta,delta);
        return (.17+.83*max(0.,dot(n,delta)*inversesqrt(4.+d)))/(1.+d*.000187);
      }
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
        vec3 toward=normalize(vec3(410.-x,139.-90.*h,788.-y));
        float sky=(.27+.78*soft((y-803.)/174.))*(.38+.62*max(dot(n,toward),0.)+.12*n.y);
        vec4 room=probeRoom(P,n,2);
        float daylight=day*sky*(.63+.63*room.r);
        float strip=soft((x-271.)/33.)*soft((h-1.51)/.45)*sw[13]*(1.-smoothstep(1.529,1.56,h))*(1.-smoothstep(1.46,1.557,h)*smoothstep(280.,285.,x));
        float art=soft((x-491.)/22.)*soft((y-965.)/49.)*soft((h-2.14)/.71)*sw[16];
        float edge=soft((x-491.)/9.)*soft((abs(y-965.)-74.)/7.)*(y<965.?sw[14]:sw[15]);
        float pool=sw[7]*bulb(n,vec3(423.,151.,965.))+sw[11]*bulb(n,vec3(389.,163.,965.))+sw[12]*bulb(n,vec3(457.,169.,965.));
        float spots=0.;
        for(int i=0;i<4;i++){
          vec3 src=vec3(339.,248.,865.+112.*float(i));
          vec2 r=s-src.xz;
          spots+=sw[17+i]*bulb(n,src)*(.23+exp(-dot(r,r)/(.34*pow(max(.0,248.-h*90.),2.)+48.)));
        }
        float lamp=.13*(sw[7]+sw[11]+sw[12])+.08*(sw[17]+sw[18]+sw[19]+sw[20])+.05*(sw[14]+sw[15]+sw[16])+.14*sw[13];
        float ao=mix(contact(n),.82,id>6.5&&id<7.5?.54:0.)*mix(.66,1.,smoothstep(0.,.22,min(h,2.8-h)));
        if(x<310.&&h<.91)ao*=.68+.32*smoothstep(.0,.108,.91-h);
        if(x<311.&&h>.937&&h<1.565)ao*=.71+.29*smoothstep(0.,.1,h-.934);
        if(h<.74)ao*=1.-.56*soft((x-423.)/81.)*soft((y-965.)/35.);
        if(abs(h-.795)<.004)ao*=1.-.52*soft(length(s-vec2(423.,965.))/14.);
        vec3 e=(vec3(.032,.048,.089)+daylight*vec3(.92,1.,1.12)+day*vec3(.085,.068,.048)
          +lamp*vec3(.22,.161,.115)*(.84+.26*n.y+.113*n.x)
          +warm*(strip*1.23+.73*art+.91*edge+.69*pool*(.47+.53*room.g)+1.18*spots))*ao;
        e*=.76+.31*smoothstep(.1,.97,room.a);
        e+=day*room.r*vec3(.095,.118,.139)*(.48+.52*max(0.,n.y));
        e+=lamp*vec3(.076,.045,.021)*room.b*ao;
        float worksideMask=1.-smoothstep(308.,330.,x);
        float windowBounce=day*worksideMask*soft((y-929.)/198.)
          *(.25+.75*max(0.,dot(n,normalize(vec3(.50,.28,-.81)))));
        // Local bounced sky from the broad glazed opening, not a new lamp.
        float fromOpening=soft((y-840.)/186.)*soft((x-386.)/96.)*(.48+.52*max(0.,n.y));
        e+=vec3(.17,.187,.214)*windowBounce*mix(.68,1.,room.a);
        e+=vec3(.061,.076,.095)*day*fromOpening*(.53+.47*room.a);
        e+=sun(n,s)*vec3(1.45,1.17,.85)*mix(1.,.82,worksideMask);
        float rim=pow(max(0.,1.-abs(dot(n,v))),3.);
        float spec=pow(max(0.,dot(ray,normalize(vec3(.23,.45,-.83)))),12.);
        float light=(day*.67+lamp*.29+pool*.32)*ao;
        vec3 win=P+ray*clamp((-4.2-P.z)/min(-.001,ray.z),0.,12.);
        vec2 q=abs(win.xy-vec2(-.83,1.3));
        float windowSpec=(1.-smoothstep(.3,.58,q.x))*(1.-smoothstep(.87,1.24,q.y))*step(ray.z,-.01)*day;
        float streak=soft((ray.y-.19)*23.)+.55*soft((ray.y+.18)*35.);
        float reflection=windowSpec+.42*lamp*streak+.36*spec*light;
        vec3 c;
        if(id<.5){
          #ifdef REAL_VENEER
            if(x<311.&&abs(n.x)>.68&&h<2.8){
              // X-facing cabinet panels: metre-based veneer mapping, separate leaf
              // offsets, and the actual normal / satin roughness of the source.
              float module=floor((y-865.)/60.5);
              vec2 woodUV=vec2(P.z*.83+.231*module,h*.91+.071*module);
              vec3 al=texture2D(woodColor,woodUV).rgb;
              vec3 relief=texture2D(woodNormal,woodUV).xyz*2.-1.;
              vec3 detail=texture2D(woodARM,woodUV).rgb;
              vec3 nn=normalize(n+.21*vec3(0.,relief.y,relief.x));
              vec3 rv=reflect(-v,nn);
              float varnish=pow(max(0.,dot(rv,normalize(vec3(.55,.47,-.69)))),mix(39.,8.,detail.g));
              vec3 albedo=vec3(.064,.044,.027)+pow(al,vec3(1.55))*vec3(.66,.59,.50);
              vec3 coat=albedo*e*mix(.8,1.,detail.r)+varnish*.044*light
                +reflection*vec3(.023,.026,.028)*(1.-.48*detail.g);
              coat=coat/(1.+.29*coat);
              if(film<.5)coat=pow(max(coat,vec3(0.)),vec3(.454545));
              gl_FragColor=vec4(coat,1.);return;
            }
          #endif
          vec3 grain=texture2D(veneer,uv.yx*vec2(.43,.91)+.22*floor((y-865.)/60.5)).rgb;
          grain=mix(grain,vec3(dot(grain,vec3(.299,.587,.114))),.25);
          c=(vec3(.039,.022,.012)+pow(grain,vec3(.95))*vec3(.54,.416,.294))*e+.027*light*(spec+rim)+vec3(.026,.029,.032)*reflection;
        }else if(id<1.5){
          vec3 vein=texture2D(trav,uv*.61).rgb;
          // Distinguish honed vertical stone from the work surface without another map.
          bool wallStone=x<258.&&h>.943&&h<1.57&&abs(n.y)<.36;
          vec3 base=wallStone?vec3(.173,.156,.133)+.69*vein:vec3(.218,.195,.162)+.71*vein;
          float spread=soft((ray.y-.25)*7.);
          if(wallStone){
            // Large fitted slabs in the current backsplash footprint, with
            // one vertical joint per 120 cm and a matte wall finish.
            float f=abs(fract((y-848.)/108.+.5)-.5)*108.;
            float joint=1.-smoothstep(.09,.25,f);
            base=mix(base*vec3(.95,1.01,1.06),vec3(.31,.27,.22),joint*.57);
          }
          c=base*e+light*(wallStone?.026:.059)*(spec+rim)+reflection*(wallStone?.028:.062)*(.69+.31*spread);
        }else if(id<2.5){
          c=(vec3(.74,.679,.562)+.064*(texture2D(stucco,uv).rgb-.65))*e+.039*light*(spec+rim);
        }else if(id<5.5){
          float reflectance=.438+.246*n.y+.18*abs(n.x)+.261*cos(ray.y*8.)+.66*rim+1.6*spec;
          c=(id<3.5?vec3(.82,.5,.176):id<4.5?vec3(.083,.066,.055):vec3(.023,.027,.029))*(.038+.107*light+e)*reflectance;
          c+=reflection*(id>4.5?vec3(.116,.129,.146):id<3.5?vec3(.58,.38,.174):vec3(.068));
          if(id>4.5)c+=light*vec3(.028,.035,.039)*smoothstep(.2,.63,-ray.z);
        }else if(id<7.5){
          vec3 textile=id<6.5?vec3(.759,.617,.469):vec3(.181,.21,.134);
          vec2 thread=uv*vec2(1160.,1740.);
          vec2 weave=sin(thread)*(1.-smoothstep(vec2(1.),vec2(4.),fwidth(thread)));
          float nap=.81+.128*n.x-.15*n.z+.09*n.y;
          c=(textile*(.78+.49*texture2D(stucco,uv*3.).r+.055*(weave.x+weave.y))*nap+rim*(id>6.5?.12:.16))*e;
          if(id>6.5)c*=.93+.12*smoothstep(.50,.72,h);
        }else if(id<8.5){
          vec2 printUV=vec2((965.-y)/103.+.5,(h-1.115)/.936);
          vec3 ink=coast(printUV);
          // Retain the picture composition; model matte fine-art paper and a
          // quieter pigment range instead of adding a new texture.
          float paper=texture2D(stucco,printUV*1.7).r;
          float luminance=dot(ink,vec3(.299,.587,.114));
          ink=mix(ink,vec3(luminance)*vec3(1.07,1.,.91),.32);
          c=(ink*.89+vec3(.062,.044,.023))*(.89+.19*paper)*e;
        }else if(id<10.5){
          float glow;
          if(id<9.5)glow=x<406.?sw[11]:x>440.?sw[12]:sw[7];
          else if(x<310.)glow=sw[13];
          else if(x<370.)glow=sw[17+int(clamp(floor((y-865.)/112.+.5),0.,3.))];
          else glow=abs(y-965.)<30.?sw[16]:y<965.?sw[14]:sw[15];
          if(id<9.5){
            // Keep the actual light switches and spill. Shape the glowing shade
            // so it reads as a diffuser with a soft highlight, not a flat disc.
            float center=x<406.?1.81:x>440.?1.88:1.68;
            float tones=.64+.24*smoothstep(.16,.84,dot(normalize(vec3(-.37,.73,-.46)),n)*.5+.5)
              +.16*(1.-smoothstep(.0,.115,abs(h-center+.023)));
            c=(vec3(.76,.655,.49)*glow*tones+.48*e)*(.69+.31*abs(dot(n,v)));
          }else c=(vec3(1.53,1.08,.62)*glow+.43*e)*(.49+.51*abs(dot(n,v)));
        }else if(id<11.5)c=vec3(.084,.174,.047)*e;
        else if(id<12.5)c=vec3(.092,.063,.035)*e+.047*light*(spec+rim);
        else c=vec3(.397,.103,.041)*e*(.88+.16*texture2D(stucco,uv*3.).r)+.04*reflection;
        // Compress hot highlights without flattening shadows or switching off the opal glow.
        if(id<8.5||id>10.5)c=c/(1.+.29*c);
        if(film<.5)c=pow(max(c,vec3(0.)),vec3(.454545));
        gl_FragColor=vec4(c,1.);
      }`
  });
}
export function installKitchen(root,shared,maps,assets,workside){
  unfit(root);
  const b=tools(kit(palette,'Kitchen'));
  cabinetry(b,workside);dining(b,!!assets);
  const material=shader(shared,maps,workside?.wood);
  b.finish(root,material);
  material.uniforms.field.value=volume(root);
  placeDiningAssets(root,assets,shared);
  placeWorkside(root,workside,shared);
}
