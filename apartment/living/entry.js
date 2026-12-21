import {switches,uniformCode} from './circuits.js?v=20261221-r8';
import * as T from 'three';

// Build in the same world frame as the hinged leaves in the floor plan.
// All profiles, rods and fixing plates belonging to a leaf share its pivot.
export function entry(root,plan,shared,maps){
  const batches=new Map();
  function part(kind,action,geo,x,y,h){
    const key=action+'/'+kind;
    if(!batches.has(key))batches.set(key,{kind,action,pos:[],norm:[]});
    const {pos,norm}=batches.get(key);
    geo.translate((x-500)/90,h,(y-1174)/90);
    const attr=geo.toNonIndexed().attributes;
    pos.push(...attr.position.array);norm.push(...attr.normal.array);
    geo.dispose();
  }
  const panel=(k,x,y,h,w,d,t,g='static')=>part(k,g,new T.BoxGeometry(w/90,t,d/90),x,y,h+t/2);
  const rod=(k,x,y,h,r,t,g='static')=>part(k,g,new T.CylinderGeometry(r,r,t,32),x,y,h);
  const post=(k,x,y,h,r,t,g='static')=>part(k,g,new T.CylinderGeometry(r,r,t,32).rotateX(Math.PI/2),x,y,h);
  for(const mesh of [...root.children])if(['door2','door3'].includes(mesh.userData.action))root.remove(mesh);

  // Align the head of the doorway with the panelling above it.
  panel('walnut',684,1167.3,2.246,127,2.8,.548);
  panel('bronze',684,1165.58,2.22,126,.8,.031);
  panel('bronze',684,1165.58,2.766,126,.8,.028);
  panel('bronze',684,1165.75,2.25,.43,.52,.52);
  panel('bronze',684,1173.99,2.209,113,12.25,.012);
  for(const [i,outer,axis] of [[2,518,574],[3,806,775]]){
    const door=plan.doors[i],sign=Math.sign(door.dx),g=door.id;
    const edge=door.x-sign*6.4,center=(outer+edge)/2,w=Math.abs(edge-outer);
    panel('bronze',center,1167.1,.003,w,2.65,2.791);
    panel('plaster',center,1165.8,.062,w-.82,1.1,2.695);
    panel('walnut',center,1165.4,.003,w-.58,1.2,.05);
    panel('walnut',door.x-sign*3.39,1166.6,.003,6.21,2.58,2.244);
    panel('bronze',door.x-sign*.77,1173.8,.005,1.54,12.64,2.216);
    panel('brass',edge-sign*.47,1164.9,.054,.48,.4,2.701);
    // Continue the panel around the return, leaving a narrow bronze shadow gap.
    panel('walnut',outer+sign*.94,1155.88,.004,1.72,19,2.79);
    panel('bronze',outer+sign*.81,1145.28,.004,1.59,2.26,2.79);
    panel('brass',outer+sign*.86,1145.51,.014,1.69,.4,2.77);
    panel('plaster',outer+sign*.92,1109.86,.065,1.84,68.6,2.69);
    panel('walnut',outer+sign*.94,1109.86,.004,1.85,68.6,.051);
    panel('bronze',outer+sign*.87,1075.38,.004,1.73,.37,2.79);
    const seam=(axis+outer)/2;
    panel('bronze',seam,1165.21,.062,.36,.15,2.695);
    // Reeded outer return, long travertine field and warm opaline wall light.
    for(let j=0;j<(i===2?12:5);j++){
      const xx=outer+sign*(1.55+j*2.22);
      panel('walnut',xx,1164.58,.062,2.22,1.48,2.696);
      panel('walnut',xx,1163.37,.062,1.69,1.12,2.696);
    }
    post('bronze',axis,1164,1.574,.084,.03);
    post('brass',axis,1161.5,1.574,.013,.054);
    rod('brass',axis,1159,1.574,.016,.84);
    for(const s of [-1,1]){
      rod('opal',axis,1159,1.574+s*.207,.022,.335);
      rod('brass',axis,1159,1.574+s*.378,.023,.009);
    }
    const mid=door.x+door.dx/2+sign*.26;
    const span=Math.abs(door.dx)+.25;
    panel('glass',mid,1174,.097,span-10.2,1.06,2.04,g);
    for(const s of [-1,1]){
      const x=mid+s*(span/2-2.65);
      panel('walnut',x,1174,.012,5.3,3.58,2.19,g);
      panel('bronze',x-s*2.65,1174,.082,.59,3.33,2.068,g);
      for(const side of [-1,1])panel('brass',x-s*2.02,1174+side*1.81,.084,.17,.09,2.053,g);
    }
    panel('walnut',mid,1174,.012,span-10.6,3.58,.116,g);
    panel('walnut',mid,1174,2.125,span-10.6,3.58,.077,g);
    for(const z of [.126,2.12])panel('bronze',mid,1174,z,span-10.46,3.38,.008,g);
    for(const side of [-1,1]){
      const x=mid+sign*(span/2-3.05);
      rod('brass',x,1174+side*6,1.079,.0118,.57,g);
      for(const h of [.872,1.286]){
        post('bronze',x,1174+side*2,h,.018,.009,g);
        post('brass',x,1174+side*4,h,.0085,.046,g);
      }
    }
  }
  const material=new T.ShaderMaterial({
    uniforms:{sw:switches,day:shared.day,lamp:shared.light,openings:shared.openings,film:shared.film,
      veneer:{value:maps.wood},lime:{value:maps.plaster},stone:{value:maps.stone}},
    vertexShader:`
      attribute float surfaceId;
      varying vec3 P,Q,N;
      varying float kind;
      void main(){
        kind=surfaceId;Q=position;
        P=(modelMatrix*vec4(position,1.)).xyz;
        N=mat3(modelMatrix)*normal;
        gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
      }`,
    fragmentShader:`
      varying vec3 P,Q,N;
      varying float kind;
      uniform sampler2D veneer,lime,stone;
      uniform vec3 openings;
      ${uniformCode}
      uniform float day,film;
      float soft(float x){return 1./(1.+x*x);}
      void main(){
        vec3 n=normalize(N),v=normalize(cameraPosition-P);
        float u=Q.x+Q.z*.78, y=Q.y, side=max(0.,-n.z);
        float ax=min(abs(Q.x-74./90.),abs(Q.x-275./90.));
        float dy=max(0.,abs(y-1.574)-.32);
        float wallOn=Q.x<1.9?sw[34]:sw[35];
        float lamp=.22*(sw[34]+sw[35])+.14*(sw[26]+sw[27]+sw[28]+sw[29]);
        float halo=soft(length(vec2(ax,dy))/.145);
        float edge=min(mix(.29,min(Q.x-.20,3.40-Q.x),side),min(y,2.8-y));
        float dusk=day*mix(.20,1.,openings.x);
        float facing=.71+.26*abs(n.z)+.21*n.y;
        if(abs(n.x)>.98&&Q.z<-.108)facing*=1.04+.29*smoothstep(.0,.68,-Q.z);
        vec3 wash=vec3(.048,.057,.088)+vec3(.51,.62,.77)*dusk+
          vec3(.42,.282,.161)*lamp+vec3(1.93,.91,.30)*halo*wallOn*side;
        wash*=facing*(.65+.35*smoothstep(0.,.235,edge))*(.78+.22*smoothstep(.0,1.8,y));
        float glint=pow(max(.0,dot(reflect(-v,n),normalize(vec3(.22,.25,-1.)))),18.);
        float rim=pow(1.-abs(dot(v,n)),3.);
        vec3 c;
        if(kind<.5){
          vec2 uv=vec2(y*.32+.11,u*.62);
          vec3 grain=texture2D(veneer,uv).rgb;
          c=wash*(.36*grain+.64*vec3(.29,.131,.056))*vec3(.54,.44,.35)+.017*glint;
        }else if(kind<2.5){
          float brightness=.35+.16*n.y+.25*abs(n.x)+.78*glint+.68*rim+
            .32*pow(max(0.,dot(n,normalize(vec3(-.45,.1,-1.)))),12.);
          c=(.24+wash)*brightness*(kind<1.5?vec3(.072,.045,.03):vec3(.64,.39,.15));
        }else if(kind<3.5){
          vec2 uv=vec2(u*.56,y*.41);
          vec3 t=texture2D(lime,uv).rgb;
          c=wash*(vec3(.65,.555,.444)+.17*(t-.74)+.105*(texture2D(stone,uv).rgb-.52));
        }else if(kind<4.5){
          float x=Q.x*464.;
          float aa=1.-smoothstep(.8,3.8,fwidth(x));
          float rib=(.15*sin(x)+.076*cos(2.*x+.6))*aa;
          vec3 reflected=reflect(-v,n);
          float lit=soft((reflected.x+.18+.48*rib)*3.5)*soft((reflected.y-.04)*2.5);
          float stripe=soft((reflected.x-.16+.57*rib)*19.);
          float border=min(abs(abs(Q.x-184./90.)-.067),abs(abs(Q.x-184./90.)-.56));
          c=(.32+wash)*vec3(.127,.098,.069)*(.61+.24*y+rib);
          c+=vec3(.20,.245,.26)*dusk*(lit+.22*stripe)*(.97+rib);
          c+=vec3(.072,.041,.015)*lamp*(soft((Q.x-2.29)*7.)+.43)*(1.+rib);
          c*=.74+.26*smoothstep(.0,.071,min(border,min(y-.12,2.12-y)));
        }else{
          c=vec3(.79,.66,.48)*wash+vec3(1.2,.81,.43)*wallOn;
        }
        if(film<.5)c=pow(max(c,vec3(0.)),vec3(.45455));
        gl_FragColor=vec4(c,1.);
      }`
  });
  const ids=['walnut','bronze','brass','plaster','glass','opal'];
  for(const g of ['static','door2','door3']){
    const a=[],n=[],id=[];
    for(const b of batches.values())if(b.action===g){
      a.push(...b.pos);n.push(...b.norm);
      for(let i=0;i<b.pos.length;i+=3)id.push(ids.indexOf(b.kind));
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(a,3));
    geo.setAttribute('normal',new T.Float32BufferAttribute(n,3));
    geo.setAttribute('surfaceId',new T.Float32BufferAttribute(id,1));
    const obj=new T.Mesh(geo,material);
    obj.userData={action:g,finish:'entry',custom:true};
    root.add(obj);
  }
}
