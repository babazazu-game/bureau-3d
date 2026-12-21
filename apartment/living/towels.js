import * as T from 'three';
import {switches,uniformCode} from './circuits.js?v=20261221-r8';

// Plan points are 90 units per metre. All cloth offsets below are metres.
// Draw the seven pieces as one mesh, with separate front, back, selvage and fold.
export function addTowels(root,shared){
  const xyz=[],uv=[],style=[],faces=[];
  const {sin,cos,PI}=Math;
  function patch(m,n,colour,point){
    const k=xyz.length/3;
    for(let j=0;j<=n;j++)for(let i=0;i<=m;i++){
      const [x,h,z,u,v,ao]=point(i/m,j/n);
      xyz.push(x,h,z);uv.push(u,v);style.push(colour,ao);
      const b=k+j*(m+1)+i;
      if(i&&j)faces.push(b-m-2,b-1,b,b-m-2,b,b-m-1);
    }
  }
  for(const [wall,centre] of [[1179,1004],[1402,1020]]){
    for(const sign of [-1,1]){
      const c=(centre+10*sign-500)/90,bar=(wall+6-1174)/90;
      const dye=sign<0?1:0,len=sign<0?.509:.441,rad=.019;
      const phase=sign*1.3+wall*.02;
      const ripple=u=>sin(14*u+phase)+.43*sin(27*u-.64*phase)+.25*sin(36*u+2.);
      const shape=(u,t,face,layer)=>{
        const edge=2*u-1,amplitude=t*t*(3-2*t);
        const wave=ripple(u+.026*sin(t*5+phase));
        const width=.193-.016*amplitude;
        const x=c+edge*width*.5+.004*amplitude*sin(phase+t*6);
        const length=len-(face<0?.092:0)+.012*edge*sign+.005*sin(u*7+phase);
        const dy=t*length;
        const depth=face*(rad+layer*.003)+amplitude*(face*.006+wave*(face>0?.014:.006))+.004*sin(t*PI);
        return [x,1.56-dy,bar+depth,u*.193,length-dy,
          (face<0?.66:.945)+.061*wave*amplitude-.12*Math.exp(-dy*36)];
      };
      for(const f of [-1,1]){
        for(const layer of [-1,1])patch(36,24,dye,(u,t)=>shape(u,t,f,layer));
        for(const u of [0,1])patch(2,24,dye,(v,t)=>shape(u,t,f,2*v-1));
        patch(36,2,dye,(u,v)=>shape(u,1,f,2*v-1));
      }
      function roll(u,t,layer){
        const r=rad+layer*.003,a=PI*t;
        return [c+(u-.5)*.193,1.56+r*sin(a),bar+r*cos(a),u*.193,len+r*a,.833+.14*sin(a)];
      }
      for(const k of [-1,1])patch(36,14,dye,(u,t)=>roll(u,t,k));
      for(const u of [0,1])patch(2,14,dye,(v,t)=>roll(u,t,v*2-1));
    }
  }
  // A folded towel runs across the counter and back. The double return
  // is visible at both ends and the upper fold casts a shadow on the lower.
  for(let j=0;j<3;j++){
    const midX=(974-500)/90+.003*sin(j*5),midZ=(1426-1174)/90-.003*j;
    const base=.874+j*.0736,turn=.036*j-.026;
    function stack(u,t,s){
      const edge=2*u-1,dx=.127*edge;
      const a=t*Math.PI,bulge=1-.13*edge**6;
      const start=.151,stop=.123;
      const round=t<0?0:t>1?PI:a;
      const x=dx*(1-.027*cos(2*round))+.0015*sin(6*t+3*j);
      const r=.019+s*.0178;
      const depth=t<0?stop+(stop+start)*t:t>1?stop-(stop+start-.009)*(t-1):stop+r*sin(a);
      const hem=.0008*sin(11*u+2*t+j)*sin(PI*t)*(s<0?1:sin(round));
      const height=base+.0368-r*cos(round)*bulge+hem;
      return [midX+x*cos(turn)+depth*sin(turn),height,midZ+depth*cos(turn)-x*sin(turn),
        u*.254,t<0?(t+1)*.274:t>1?.274+PI*r+(t-1)*.265:.274+a*r,
        (s<0?.48:.94)-.11*edge*edge-.22*Math.max(0,cos(round))-.18*Math.max(0,-cos(round))*(j<2?1.:0.)];
    }
    for(const start of [-1,0,1]){
      for(const side of [-1,1])patch(22,14,j%2,(u,t)=>stack(u,start+t,side));
      for(const u of [0,1])patch(3,14,j%2,(v,t)=>stack(u,start+t,v*2-1));
    }
    for(const t of [-1,2])patch(22,2,j%2,(u,v)=>stack(u,t,v*2-1));
  }
  const geo=new T.BufferGeometry();
  for(const [k,a,n] of [['position',xyz,3],['uv',uv,2],['fabric',style,2]])
    geo.setAttribute(k,new T.Float32BufferAttribute(a,n));
  geo.setIndex(faces);geo.computeVertexNormals();geo.computeBoundingSphere();
  const mat=new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{day:shared.day,sw:switches,film:shared.film,wetDoors:shared.wetDoors},
    vertexShader:`
      attribute vec2 fabric;
      varying vec3 P,N; varying vec2 st,cloth;
      void main(){
        st=uv;cloth=fabric;P=position;N=normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      ${uniformCode}
      uniform float day,film;
      uniform vec2 wetDoors;
      varying vec3 P,N; varying vec2 st,cloth;
      float fibre(vec2 v){
        vec3 q=fract(vec3(v.xyx)*vec3(.1031,.103,.0973));
        q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
      }
      float stripe(float y,float h){
        float aa=max(.0004,fwidth(st.y)*.65);
        return 1.-smoothstep(h-aa,h+aa,abs(st.y-y));
      }
      void main(){
        vec3 eye=normalize(cameraPosition-P);
        vec3 n=normalize(N);if(dot(n,eye)<0.)n=-n;
        bool bath=P.z>2.;
        vec3 light=vec3(5.678,2.44,bath?3.189:.711)-P;
        float mainLamp=bath?sw[10]:sw[9],mirror=bath?sw[45]:sw[44];
        float niche=bath?sw[80]:sw[81],gap=bath?wetDoors.y:wetDoors.x;
        float incidence=max(0.,dot(n,normalize(light)));
        vec3 ambient=mix(vec3(.119,.137,.186),vec3(.36,.374,.388),day)+.105*gap;
        vec3 lit=ambient*(.87+.13*n.y)+vec3(1.,.85,.68)*mainLamp*(.13+.77*incidence/(1.+.52*dot(light,light)));
        lit+=vec3(1.,.91,.80)*(.077*niche+mirror*(.12+.146*max(0.,n.x+.46*n.z)));
        vec3 dye=mix(vec3(.954,.914,.833),vec3(.45,.62,.586),cloth.x);
        float trim=stripe(.049,.009);
        float piping=stripe(.004,.002)+stripe(.034,.0014)+stripe(.064,.0014);
        float rib=sin(st.x*2190.)*(1.-smoothstep(.9,3.3,fwidth(st.x)*2190.));
        dye*=1.-.105*trim+.038*rib*trim-.18*piping;
        // Filter the cotton loops at distance to avoid crawling when walking.
        vec2 fibreUV=st*655.;
        float fade=1.-smoothstep(.6,2.3,max(fwidth(fibreUV.x),fwidth(fibreUV.y)));
        float pile=(fibre(floor(fibreUV))-.5)*(.165*fade+.032);
        pile+=.039*(fibre(floor(st*225.))-.5);
        float rim=pow(1.-min(1.,abs(dot(n,eye))),3.);
        vec3 col=lit*(dye*(1.+pile*(1.-.83*trim))+.085*rim)*cloth.y;
        col=min(col,vec3(.78))+.22*(1.-exp(-max(vec3(0.),col-.78)*4.55));
        gl_FragColor=vec4(film>.5?pow(max(col,vec3(0.)),vec3(2.18)):col,1.);
      }`
  });
  const o=new T.Mesh(geo,mat);
  o.name='Bath_Terry';o.userData={custom:true,action:'static',finish:'terry'};
  root.add(o);
}
