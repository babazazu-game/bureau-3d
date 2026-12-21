import {probeGL} from './field.js?v=20261221-r7';
import * as T from 'three';
import {kit,V} from './passage.js?v=20261221-r8';
import {switches,uniformCode} from './circuits.js?v=20261221-r8';

// Keep the baked bedding, slats, reading strips, furniture and their contact masks.
function clearPrint(root){
  for(const o of [...root.children]){
    const {action,finish,custom,salon}=o.userData;
    if(!o.isMesh||custom||salon)continue;
    if(action==='lamp1'||action==='lamp2'){root.remove(o);continue}
    if(action!=='static'||!['brass','canvas'].includes(finish))continue;
    const geo=o.geometry,idx=geo.index.array,p=geo.attributes.position,keep=[];
    for(let i=0;i<idx.length;i+=3){
      const a=idx[i],b=idx[i+1],c=idx[i+2];
      const x=500+30*(p.getX(a)+p.getX(b)+p.getX(c));
      const y=1174+30*(p.getZ(a)+p.getZ(b)+p.getZ(c));
      if(x>828&&x<833&&Math.abs(y-880)<58)continue;
      keep.push(a,b,c);
    }
    if(!keep.length)root.remove(o);
    else if(keep.length!==idx.length)geo.setIndex(keep);
  }
}
const palette=['wood','stone','bronze','brass','opal','light','hills','leaf','paper'];
function pendant({part,rod,ball},x,y,h,g){
  rod('bronze',x,y,2.782,.065,.036,g);
  rod('bronze',x,y,(2.77+h+.22)/2,.005,2.77-h-.22,g);
  rod('brass',x,y,h+.2,.024,.11,g);
  rod('brass',x,y,h+.086,.009,.143,g);
  // A satin brass orbit and a flattened, cased glass globe.
  part('brass',new T.TorusGeometry(.196,.009,10,64).rotateY(1.11),V(x,y,h),g);
  ball('opal',x,y,h,.133,.133,.111,g);
  rod('brass',x,y,h+.108,.042,.021,g);
  rod('brass',x,y,h-.108,.034,.015,g);
}
function headboard({part,box,rod}){
  box('stone',829.66,880,.085,1.32,153.95,2.708);
  for(const side of [-1,1]){
    box('brass',830.44,880+side*75.9,.085,.34,1.25,2.709);
    box('bronze',830.38,880+side*63,.085,.17,.41,2.709);
  }
  rod('bronze',830.94,880,1.878,.532,.014,'static','x');
  part('brass',new T.CylinderGeometry(.597,.597,.021,96).rotateZ(Math.PI/2),V(832.28,880,1.878));
  part('hills',new T.CylinderGeometry(.585,.585,.005,96).rotateZ(Math.PI/2),V(833.34,880,1.878));
  part('brass',new T.TorusGeometry(.591,.0065,8,128).rotateY(Math.PI/2),V(833.6,880,1.878));
}
function consoleSet({box,rod,ball,line}){
  // Keep the original print, ceramic pot and shelf. Add a shadow gap below the stone fascia.
  box('stone',1054.35,1018,.789,1,95.2,.058);
  box('bronze',1071,1018,.775,31,91,.015);
  box('wood',1072,1018,.656,33,94,.119);
  for(const y of [994.5,1041.5]){
    box('wood',1054.8,y,.661,1.6,46.55,.106);
    box('brass',1053.64,y,.732,.9,16,.012);
  }
  box('light',1058,1018,.652,1.4,88,.005);
  box('wood',1094,1006,.098,3.98,170,2.692);
  box('wood',1090.26,1018,.656,3.52,93,.19);
  for(let i=0;i<19;i++)box('wood',1091.92,1048+i*2.18,.098,1.91,1.42,2.692);
  box('brass',1091.8,1045,.098,2.1,.9,2.692);
  box('light',1091,1044.28,.11,.3,.48,2.656);
  // The east wall steps out by nine plan units behind the original print.
  box('wood',1088.75,963,1.142,7.1,68,1.24);
  for(const [z,w,k] of [[.847,25,'bronze'],[.88,23,'leaf']]){
    box(k,1071,993,z,17,w,.033);
    box('paper',1070.85,993,z+.005,17.09,w-.92,.022);
  }
  rod('brass',1070,993,.924,.074,.022);
  rod('paper',1070,993,.986,.057,.103);
  for(let i=-1;i<=1;i++){
    const end=[1068+i*4,1047+i*17,1.61-.094*Math.abs(i)];
    line('bronze',[1070,1047,1.14],end,.003);
    for(let j=0;j<7;j++){
      const t=.25+j*.116,sign=j%2?1:-1;
      const x=1070+(end[0]-1070)*t,y=1047+i*17*t,z=1.14+t*(end[2]-1.14);
      line('leaf',[x,y,z],[x-1,y+sign*4,z+.044],.002);
      ball('leaf',x-1,y+sign*4,z+.046,.018,.047,.023,'static',.3*sign);
    }
  }
  // Fill the reveal over the existing wardrobe without crossing the door jamb.
  box('wood',1006,1140,2.651,172.9,52.9,.143);
  box('light',1006,1113.15,2.665,171,.78,.012);
  for(const x of [922,1090])box('brass',x,1112.35,.083,.83,.47,2.538);
}
function surface(s,m){
  return new T.ShaderMaterial({
    uniforms:{roomRadiance:s.roomRadiance,power:{value:1},bulbs:s.bulbs,day:s.day,openings:s.openings,sw:switches,film:s.film,
      trav:{value:m.stone},wood:{value:m.wood},paper:{value:m.plaster}},
    vertexShader:`
      attribute float finishId;
      varying vec3 P,N;
      varying float id;
      void main(){
        P=position;N=normal;id=finishId;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(P,1.);
      }`,
    fragmentShader:`
      varying vec3 P,N;
      varying float id;
      uniform float bulbs[${s.bulbs.value.length}],day,film;
      ${uniformCode}
      ${probeGL}
      uniform vec3 openings;
      uniform sampler2D trav,wood,paper;
      float fall(float x){return 1./(1.+x*x);}
      vec3 relief(vec2 q){
        // Moon over a brushed brass horizon, inlaid on blue-black plaster.
        float grain=texture2D(paper,q*1.7).r;
        float d=length(q-vec2(.07,.103));
        vec3 c=mix(vec3(.026,.058,.092),vec3(.075,.189,.22),.5-q.y);
        float cloud=texture2D(trav,q*1.2).r;
        vec3 moon=vec3(.98,.761,.44)*(.58+.68*cloud);
        c=mix(c,moon,1.-smoothstep(.265,.268,d));
        float a=max(.001,fwidth(q.y));
        for(int i=0;i<12;i++){
          float f=float(i);
          float y=-.153-.027*f+.068*cos(6.*q.x+f*.16)+.048*sin(q.x*10.-.11*f);
          c=mix(c,vec3(.86,.51,.203),1.-smoothstep(.001,.002+a,abs(q.y-y)));
        }
        return c*(.85+.23*grain);
      }
      void main(){
        vec3 n=normalize(N),eye=normalize(cameraPosition-P),r=reflect(-eye,n);
        vec2 p=P.xz*90.+vec2(500.,1174.);
        float x=p.x,y=p.y,h=P.y;
        vec2 uv=abs(n.y)>.7?P.xz:vec2(P.x+P.z,h);
        vec2 q=vec2((880.-y)/90.,h-1.878);
        float d=length(q)-.597;
        float sun=day*(.145+.855*openings.y)*(.26+.76*fall((y-687.)/226.));
        float local=y<880.?bulbs[1]:bulbs[2];
        float lamp=local*fall((x-853.)/49.)*fall((abs(y-880.)-100.)/46.)*fall((h-1.37)/.79);
        float halo=(.73*exp(-18.*abs(d))+.27*exp(-5.8*abs(d)))*fall((x-830.)/2.);
        float strip=sw[76]*fall((y-1044.)/7.)*fall((x-1091.)/9.)+sw[77]*fall((h-2.67)/.09)*fall((y-1113.)/11.);
        strip+=sw[75]*fall((h-.63)/.07)*fall((x-1058.)/13.)*fall((y-1018.)/45.);
        float fill=.4*sw[71]+.21*(bulbs[1]+bulbs[2])+.045*(sw[74]+sw[75]+sw[76]+sw[77]);
        vec3 warm=vec3(1.,.651,.329);
        vec3 e=vec3(.041,.054,.092)+vec3(.923,.984,1.09)*sun*(.78+.2*n.y-.26*n.z)
          +warm*(lamp*.87+1.72*halo*sw[74]+.64*strip)+
          fill*vec3(.39,.284,.208)*(.95+.19*n.y);
        vec3 towardWindow=normalize(vec3((957.5-x)/90.,1.73-h,(665.-y)/90.));
        e*=.89+.12*max(0.,n.y);
        e+=sun*vec3(.34,.397,.46)*max(dot(n,towardWindow),0.);
        float behindBed=fall((x-830.)/3.)*exp(-max(h-1.13,0.)*10.)*(1.-smoothstep(71.,80.,abs(y-880.)));
        e*=1.-.39*behindBed;
        vec4 room=probeRoom(P,n,0);
        if(id<3.5||id>5.5)e*=(.78+.29*room.a)*(.86+.21*room.r);
        float rim=pow(1.-clamp(abs(dot(n,eye)),0.,1.),3.);
        float spec=pow(max(0.,dot(r,normalize(vec3(.14,.4,-.91)))),14.);
        vec3 c;
        if(id<.5)c=(vec3(.074,.029,.013)+texture2D(wood,uv.yx*vec2(.45,.71)).rgb*vec3(.37,.219,.13))*e;
        else if(id<1.5)c=(.093*texture2D(trav,uv*.67).rgb+vec3(.019,.088,.103))*e;
        else if(id<3.5){
          float polish=.57+.19*n.y+.32*cos(10.*r.y)+1.91*spec+.8*rim;
          c=(id<2.5?vec3(.096,.071,.048):vec3(.88,.524,.203))*polish*(e+.14);
        }else if(id<5.5){
          float glow=id<4.5?local:(y>1100.?sw[77]:x>1080.?sw[76]:sw[75]);
          float roundness=clamp(abs(dot(n,eye)),0.,1.);
          if(id<4.5){
            float shade=.70+.29*roundness+.092*n.y;
            c=mix(e*vec3(.73,.69,.61)*(.66+.28*roundness+.11*n.y),
                  vec3(1.40,1.03,.635)*shade*shade+vec3(.21,.164,.104)*pow(roundness,7.),glow);
          }else c=(glow*vec3(2.9,1.92,.95)+.54*e)*(.62+.38*roundness);
        }else if(id<6.5)c=relief(q)*e;
        else if(id<7.5)c=vec3(.11,.17,.061)*e;
        else c=vec3(.82,.748,.617)*e;
        if(id<3.5||id>5.5)c=c/(1.+.28*c);
        if(film<.5)c=pow(max(c,vec3(0.)),vec3(.454545));
        gl_FragColor=vec4(c,1.);
      }`
  });
}
export function installBedroom(root,shared,maps){
  clearPrint(root);
  const b=kit(palette,'Bedroom');
  headboard(b);consoleSet(b);
  pendant(b,853,780,1.37,'lamp1');
  pendant(b,853,980,1.37,'lamp2');
  b.finish(root,surface(shared,maps));
}
