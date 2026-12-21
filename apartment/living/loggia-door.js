import * as T from 'three';
import {kit,V} from './passage.js?v=20261221-r8';

const palette=['aluminum','seal','handle','threshold'];
// Clip only the original models inside the existing balcony opening. The
// limestone lintel, adjacent walls and window sill are not replaced.
function removeOld(root){
  for(const mesh of [...root.children]){
    const {action,finish,salon,custom}=mesh.userData;
    if(!mesh.isMesh||salon||custom)continue;
    if(action==='door0'){root.remove(mesh);continue;}
    if(action!=='static'||!['oak','trim','glass'].includes(finish))continue;
    const g=mesh.geometry,ix=g.index,p=g.attributes.position;
    if(!ix)continue;
    const keep=[];
    for(let i=0;i<ix.count;i+=3){
      const a=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)];
      const test=(l,r,t,b)=>a.every(k=>{
        const x=500+90*p.getX(k),y=1174+90*p.getZ(k);
        return x>=l&&x<=r&&y>=t&&y<=b;
      });
      const old=finish==='oak'?test(313.4,382.6,783.8,804.2):
        finish==='trim'?test(379.9,384.1,788.4,797.6):
        test(380.9,471.1,790.9,795.1);
      if(!old)keep.push(...a);
    }
    if(!keep.length)root.remove(mesh);
    else if(keep.length!==ix.count)g.setIndex(keep);
  }
}
function metal(shared){
  return new T.ShaderMaterial({uniforms:{day:shared.day,film:shared.film},
    vertexShader:`
      attribute float finishId; varying float id; varying vec3 P,N;
      void main(){id=finishId;P=(modelMatrix*vec4(position,1.)).xyz;N=mat3(modelMatrix)*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      uniform float day,film; varying float id; varying vec3 P,N;
      void main(){
        vec3 n=normalize(N),v=normalize(cameraPosition-P),r=reflect(-v,n);
        vec3 w=normalize(vec3(-1.18,1.43,-4.6)-P);
        float f=pow(1.-max(0.,dot(v,n)),4.);
        float stripe=pow(max(0.,dot(r,normalize(vec3(.15,.71,.68)))),23.);
        float sky=day*max(dot(n,w),0.);
        vec3 a=id<.5?vec3(.19,.151,.112):id<1.5?vec3(.065,.059,.051):
          id<2.5?vec3(.36,.272,.174):vec3(.31,.285,.248);
        vec3 c=a*(.49+.32*sky+.12*max(n.y,0.))+(stripe*.098+.08*f)*vec3(.87,.90,.94);
        if(film<.5)c=pow(max(c,vec3(0.)),vec3(.454545));
        gl_FragColor=vec4(c,1.);
      }`
  });
}
function glazing(shared){
  return new T.ShaderMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,uniforms:{day:shared.day,film:shared.film},
    vertexShader:`
      varying vec3 P,N;
      void main(){P=(modelMatrix*vec4(position,1.)).xyz;N=mat3(modelMatrix)*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      uniform float day,film; varying vec3 P,N;
      void main(){
        vec3 v=normalize(cameraPosition-P);
        vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.);
        float f=pow(1.-abs(dot(v,n)),4.);
        vec3 reflected=reflect(-v,n);
        float wash=pow(max(0.,dot(reflected,normalize(vec3(.24,.66,.71)))),18.);
        vec3 c=mix(vec3(.36,.43,.44),vec3(.73,.81,.91),.3+.55*day);
        if(film>.5)c=pow(c,vec3(2.18));
        gl_FragColor=vec4(c,.046+.17*f+.11*wash);
      }`
  });
}
export function installLoggiaDoor(root,plan,shared){
  const d=plan.doors[0];
  if(d?.id!=='door0'||Math.abs(d.dy)>.01||Math.abs(d.x-316.5)>.6)
    throw Error('Проверьте границы остекления лоджии перед сборкой');
  removeOld(root);
  const mat=metal(shared),glass=glazing(shared),b=kit(palette,'LoggiaJoinery');
  const box=(k,x,z,w,depth,h,g='static',y=d.y)=>b.box(k,x,y,z,w,depth,h,g);
  const middle=d.x+d.dx/2,end=d.x+d.dx;
  // Fixed frame is a single quiet anodised finish with an inner dark gasket.
  for(const x of [314.4,381.1,470.55]){
    const height=x<316?2.24:2.515;
    box('aluminum',x,.016,2.65,9.1,height-.016);
    box('seal',x+(x<316?1.16:x>460?-1.17:0),.046,.55,4.7,height-.082);
  }
  box('aluminum',347.65,2.207,68.2,9.1,.032);
  box('threshold',347.65,.005,68.2,8.7,.020);
  box('aluminum',425.92,.087,91.6,7.1,.038);
  box('aluminum',425.92,2.486,91.6,7.1,.034);
  box('aluminum',425.92,2.197,89.4,7.1,.032);
  box('seal',425.92,.127,88.6,3.8,.009);
  // The leaf is rebuilt, retaining the original hinge, width and swing.
  for(const x of [d.x+1.49,end-1.49]){
    box('aluminum',x,.022,2.42,4.24,2.172,'door0');
    box('seal',x+(x<middle?1.17:-1.17),.069,.56,2.13,2.075,'door0');
  }
  box('aluminum',middle,.022,d.dx-3.7,4.24,.052,'door0');
  box('aluminum',middle,2.150,d.dx-3.7,4.24,.044,'door0');
  // Straight hardware and a shallow escutcheon; no geometry outside the
  // old movement-test envelope at the handle.
  const hx=end-6.25;
  for(const side of [-1,1]){
    const y=d.y+side*2.63;
    box('seal',hx,.929,2.63,.68,.102,'door0',y);
    b.rod('handle',hx,y+side*1.18,.993,.0095,.0272,'door0','z');
    b.line('handle',[hx,y+side*2.23,.993],[hx-8.6,y+side*2.23,.993],.0105,'door0');
    b.rod('seal',hx,y+side*.55,.949,.0072,.009,'door0','z');
  }
  b.finish(root,mat);
  function pane(x,z0,z1,width,action){
    const h=z1-z0;
    const o=new T.Mesh(new T.PlaneGeometry(width/90,h).translate(...V(x,d.y,(z0+z1)/2).toArray()),glass);
    o.name='LoggiaPane_'+action+'_'+Math.round(z0*100);
    o.userData={action,finish:'glass',custom:true};
    root.add(o);
  }
  pane(middle,.072,2.15,d.dx-5.22,'door0');
  pane(425.92,.133,2.196,86.4,'static');
  pane(425.92,2.229,2.486,86.4,'static');
}
