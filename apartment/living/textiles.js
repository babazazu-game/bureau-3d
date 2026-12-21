import * as T from 'three';

// Local X is the seam width. Two curved panels meet at a pinched welt.
// Dimensions in metres, plan conversion remains with the parent builder.
export function cushion({part},color,trim,x,y,base,w,h,depth,lean,yaw,roll,seed){
 const {sin,cos,PI,pow,abs}=Math, count=24, stride=count+1;
 const vertices=[],triangles=[],edge=[];
 const orientation=new T.Euler(-lean,yaw,roll,'YXZ');
 const sample=(u,v,side)=>{
   const eu=1-u*u,ev=1-v*v;
   const rim=Math.max(0,eu*ev);
   const tuck=.014*Math.exp(-28*(u+.18*cos(seed))**2)*Math.max(0,v)**5;
   const crease=.012*sin(u*17+seed+v*4)*v**6+.009*sin(v*20+3*u-seed)*u**6;
   const fill=.5*depth*pow(rim,.39)+crease*pow(rim,.21);
   const a=.5*w*u*(.943+.057*v*v+.023*sin(4*v+seed));
   const b=.5*h*v*(.95+.05*u*u+.021*sin(5*u+seed))-tuck;
   const z=side*fill+.012*sin(3*u+seed)*v*v+.008*sin(5*v+seed)*u*u;
   return new T.Vector3(a,b,z).applyEuler(orientation);
 };
 const axis=i=>sin(PI*(i/count-.5));
 let bottom=Infinity;
 for(const side of [1,-1]){
   const start=vertices.length/3;
   for(let j=0;j<=count;j++)for(let i=0;i<=count;i++){
     const pt=sample(axis(i),axis(j),side);
     bottom=Math.min(bottom,pt.y);
     vertices.push(pt.x,pt.y,pt.z);
     if(!i||!j)continue;
     const a=start+(j-1)*stride+i-1,b=a+1,c=b+stride,d=c-1;
     triangles.push(...(side>0?[a,b,c,a,c,d]:[a,d,c,a,c,b]));
   }
 }
 const hem=new T.BufferGeometry();
 hem.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 hem.setIndex(triangles);hem.computeVertexNormals();
 // A lightly compressed bottom edge keeps the cushion seated, even with roll.
 const level=base-bottom-.012;
 const p=hem.attributes.position;
 for(let i=0;i<p.count;i++)p.setY(i,Math.max(p.getY(i),base-level-.001));
 hem.computeVertexNormals();
 part(color,hem,x,y,level);
 for(let s=0;s<4;s++)for(let j=0;j<count;j++){
   const t=axis(j);
   const pt=sample([t,1,-t,-1][s],[-1,t,1,-t][s],1);
   pt.y=Math.max(pt.y,base-level);
   if(!edge.length||pt.distanceToSquared(edge.at(-1))>1e-8)edge.push(pt);
 }
 const piping=new T.CatmullRomCurve3(edge,true);
 part(trim,new T.TubeGeometry(piping,104,.0023,5,true),x,y,level);
}

export function teddy({part,ball,line,ring},x,y,base){
 const bulb=(k,dx,dy,h,w,d,t,angle=0)=>ball(k,x+dx,y+dy,base+h,w,d,t,angle);
 bulb('caramel',0,0,.14,.111,.12,.145);
 bulb('sand',7.3,0,.137,.039,.086,.096);
 bulb('caramel',0,0,.337,.135,.148,.127);
 bulb('sand',10.6,0,.309,.045,.078,.054);
 bulb('ink',14.1,0,.325,.011,.022,.014);
 const stitch=(a,b)=>line('walnut',[x+a[0],y+a[1],base+a[2]],[x+b[0],y+b[1],base+b[2]],.0018);
 stitch([14.65,0,.321],[14.55,0,.296]);
 for(const s of [-1,1]){
   bulb('caramel',-.8,s*10.7,.43,.046,.061,.061);
   bulb('sand',2.5,s*10.7,.432,.016,.041,.04);
   bulb('ink',10.48,s*5.27,.362,.013,.012,.013);
   bulb('paper',11.42,s*5.14,.367,.0026,.0026,.0026);
   stitch([14.55,0,.296],[14.32,s*1.13,.29]);
   stitch([14.32,s*1.13,.29],[14.03,s*2.26,.298]);
   bulb('caramel',3.5,s*10.7,.16,.052,.051,.09,.48);
   bulb('sand',6.45,s*10.95,.112,.032,.037,.033);
   bulb('caramel',7.2,s*6.6,.063,.084,.061,.061,.13);
   bulb('sand',13.6,s*6.6,.071,.018,.044,.044);
   bulb('caramel',15,s*6.6,.063,.005,.023,.018);
   for(const d of [-1,0,1])bulb('caramel',14.9,s*6.6+1.62*d,.089-.006*d*d,.004,.007,.007);
   bulb('sage',8.4,s*2.76,.233,.018,.036,.024,.16);
 }
 bulb('moss',9.9,0,.233,.017,.017,.017);
 ring('sage',x,y,base+.231,.093,.011,'y');
}
