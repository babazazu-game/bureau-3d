// Sun, sky and film. The sky is one scattering pass through a dusty seaside atmosphere, kept in a small picture.
import * as T from 'three';
export const rad=Math.PI/180;
export function sunAt(h,c){   // east, up, south (page axes)
 const d=2*Math.PI*(c.day-1+(h-17)/24)/365,eq=229.18*(.000075+.001868*Math.cos(d)-.032077*Math.sin(d)-.014615*Math.cos(2*d)-.040849*Math.sin(2*d)),q=.006918-.399912*Math.cos(d)+.070257*Math.sin(d)-.006758*Math.cos(2*d)+.000907*Math.sin(2*d);
 const ha=((h*60+eq+4*c.lon-300)/4-180)*rad,la=c.lat*rad;
 return new T.Vector3(-Math.cos(q)*Math.sin(ha),Math.sin(q)*Math.sin(la)+Math.cos(q)*Math.cos(ha)*Math.cos(la),-(Math.sin(q)*Math.cos(la)-Math.cos(q)*Math.cos(ha)*Math.sin(la)));
}
const R=6371e3,TOP=6431e3,BR=[5.8e-6,13.5e-6,33.1e-6],BM=4.2e-6,BO=[.65e-6,1.88e-6,.085e-6],G=.78;
const dens=h=>[Math.exp(-h/8000),Math.exp(-h/1300),Math.max(0,1-Math.abs(h-25000)/15000)];
function depth(h,mu,n){   // optical depth to the edge of the atmosphere
 const r=R+Math.max(h,0),b=r*mu,g=b*b-r*r+R*R;if(mu<0&&g>0)return null;
 const L=-b+Math.sqrt(b*b-r*r+TOP*TOP),s=[0,0,0];let a=0;
 for(let i=0;i<n;i++){const e=L*((i+1)/n)**2,t=(a+e)/2,q=dens(Math.sqrt(r*r+t*t+2*r*t*mu)-R);for(let k=0;k<3;k++)s[k]+=q[k]*(e-a);a=e;}
 return s;
}
// how much of each colour survives on the way to the sun: a table over height and angle, made once
const LH=40,LM=96,LUT=new Float32Array(LH*LM*3);
export function prepare(){for(let i=0;i<LH;i++)for(let j=0;j<LM;j++){const s=depth((i/(LH-1))**2*60000,(j/(LM-1))*1.3-.3,16);for(let k=0;k<3;k++)LUT[(i*LM+j)*3+k]=s?pass(s,k):0;}}
function toSun(h,mu,k){const y=Math.sqrt(Math.min(Math.max(h,0)/60000,1))*(LH-1),x=Math.min(Math.max((mu+.3)/1.3,0),1)*(LM-1),i=Math.min(y|0,LH-2),j=Math.min(x|0,LM-2),u=y-i,v=x-j,a=(i*LM+j)*3+k,b=a+LM*3;return (LUT[a]*(1-v)+LUT[a+3]*v)*(1-u)+(LUT[b]*(1-v)+LUT[b+3]*v)*u;}
const pass=(s,k)=>Math.exp(-(BR[k]*s[0]+BM*1.1*s[1]+BO[k]*s[2]));
export const SW=128,SH=48;
export function makeSky(sun){
 const E0=10,px=new Uint16Array(SW*SH*4),W=[0,0,0,0],E=[0,0,0,0],half=T.DataUtils.toHalfFloat,lum=[];
 const d0=depth(0,sun.y,24),disc=T.MathUtils.smoothstep(sun.y,-.012,.012);const sunE=[0,1,2].map(k=>(d0?E0*pass(d0,k):0)*disc);
 for(let j=0;j<SH;j++){
  const el=((j+.5)/SH)**2*Math.PI/2,mu=Math.sin(el),ce=Math.cos(el),b=R*mu,L=-b+Math.sqrt(b*b-R*R+TOP*TOP),steps=[];let a=0;const o=[0,0,0];
  for(let i=0;i<14;i++){const e=L*((i+1)/14)**2.4,t=(a+e)/2,r=Math.sqrt(R*R+t*t+2*R*t*mu),q=dens(r-R);for(let k=0;k<3;k++)o[k]+=q[k]*(e-a)/2;steps.push([t,r,e-a,q,o.slice()]);for(let k=0;k<3;k++)o[k]+=q[k]*(e-a)/2;a=e;}
  for(let i=0;i<SW;i++){
   const az=(i+.5)/SW*2*Math.PI-Math.PI,x=Math.cos(az)*ce,z=Math.sin(az)*ce,c=x*sun.x+mu*sun.y+z*sun.z,pr=3/(16*Math.PI)*(1+c*c),pm=3/(8*Math.PI)*(1-G*G)*(1+c*c)/((2+G*G)*(1+G*G-2*G*c)**1.5),col=[0,0,0];
   for(const [t,r,dl,q,od] of steps){const m=(R*sun.y+t*c)/r;for(let k=0;k<3;k++){const tv=pass(od,k);col[k]+=tv*dl*(toSun(r-R,m,k)*(BR[k]*q[0]*pr+BM*q[1]*pm)+.085*(BR[k]*q[0]+BM*q[1])*Math.max(0,Math.min(1,sun.y*3+.25))*[1.05,1.0,1.35][k]);}}
   const p=(j*SW+i)*4,night=[.0011,.0017,.0034];
   for(let k=0;k<3;k++){const v=col[k]*E0+night[k]*(1.4-.8*mu);px[p+k]=half(v);const w=ce*mu*2*((j+.5)/SH);W[k]+=v*w*(.5-.5*x);E[k]+=v*w*(.5+.5*x);if(k===0){W[3]+=w*(.5-.5*x);E[3]+=w*(.5+.5*x);}}
   px[p+3]=half(1);
  }
 }
 const t=new T.DataTexture(px,SW,SH,T.RGBAFormat,T.HalfFloatType);t.wrapS=T.RepeatWrapping;t.minFilter=t.magFilter=T.LinearFilter;t.needsUpdate=true;
 return{tex:t,west:new T.Vector3(...W.slice(0,3).map(v=>v/W[3])),east:new T.Vector3(...E.slice(0,3).map(v=>v/E[3])),sunE:new T.Vector3(...sunE)};
}
export const COMMON=/* glsl */`precision highp float;precision highp int;precision highp sampler2DArray;precision highp sampler2DShadow;
 uniform mat4 viewMatrix;uniform vec3 cameraPosition;
 uniform sampler2D skyT;uniform vec3 sun,sunE,west,east,gnd;uniform float expo,night,time,haze,xr,raw;
 uniform sampler2DShadow far_,near_,wide_;uniform mat4 farM,nearM,wideM;uniform vec2 shp;
 vec3 agx(vec3 c){
  const mat3 A=mat3(.842479062,.042328242,.042375655,.0784336,.878468636,.0784336,.079223745,.079166127,.879142974);
  const mat3 B=mat3(1.196879005,-.052896852,-.052971636,-.098020881,1.15190313,-.09804345,-.099029744,-.098961177,1.151073673);
  vec3 x=clamp((log2(max(A*c,vec3(1e-6)))+12.47393)/16.5,0.,1.),y=x*x,z=y*y;
  x=15.5*z*y-40.14*z*x+31.96*z-6.868*y*x+.4298*y+.1191*x-.00232;
  x=pow(max(x,0.),vec3(1.24));x=mix(vec3(dot(x,vec3(.2126,.7152,.0722))),x,1.24);
  return clamp(B*x,0.,1.);
 }
 vec3 film(vec3 c){if(raw>.5)return min(c*expo,vec3(60.));c=agx(c*expo);if(xr>0.)c=mix(c,vec3(.016,.045,.068)+dot(c,vec3(.2126,.7152,.0722))*vec3(.10,.19,.25),xr);return c+(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;}
 float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
 vec3 sky(vec3 d){d.y=max(d.y,.0005);return texture(skyT,vec2(atan(d.z,d.x)/6.2831853+.5,sqrt(asin(min(d.y,1.))/1.5707963))).rgb;}
 vec3 air(vec3 c,vec3 P){vec3 d=P-cameraPosition;float l=length(d);d/=l;float h=max((cameraPosition.y+P.y)*.5,0.),k=1.-exp(-max(l-60.,0.)*haze*(.35+1.1*exp(-h/45.)));vec3 fog=sky(normalize(vec3(d.x,.035,d.z)))*.92;fog+=sunE*.010*pow(max(dot(d,sun),0.),6.)*smoothstep(-.02,.08,sun.y);return mix(c,fog,k);}
 float tap(sampler2DShadow m,vec3 q,float r){return .2*(texture(m,q)+texture(m,q+vec3(r,r*.4,0.))+texture(m,q+vec3(-r*.4,r,0.))+texture(m,q+vec3(-r,-r*.4,0.))+texture(m,q+vec3(r*.4,-r,0.)));}
 float shade(vec3 P,vec3 n){
  float nl=dot(n,sun);if(nl<=0.||sun.y<-.02)return 0.;
  if(shp.y>0.){vec3 q=(nearM*vec4(P+n*.012,1.)).xyz;if(all(greaterThan(q,vec3(.004)))&&all(lessThan(q,vec3(.996))))return tap(near_,q-vec3(0.,0.,.00012),.0007);}
  vec3 q=(farM*vec4(P+n*(.05+.10*(1.-nl)),1.)).xyz;if(any(lessThan(q,vec3(.002)))||any(greaterThan(q,vec3(.998)))){q=(wideM*vec4(P+n*(.25+.6*(1.-nl)),1.)).xyz;if(any(lessThan(q,vec3(.002)))||any(greaterThan(q,vec3(.998))))return 1.;return tap(wide_,q-vec3(0.,0.,.0004),.00045);}
  return tap(far_,q-vec3(0.,0.,.00025),.00034);
 }
 float ggx(float nh,float a){float a2=a*a,d=nh*nh*(a2-1.)+1.;return a2/(3.14159*d*d);}
`;
