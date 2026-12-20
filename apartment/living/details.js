// Adapted from Room at Dawn by Leon Lin. See NOTICE.txt for MIT terms.
// Leaf profiles: src/scene/parts/plants.js. Cable stitch field: src/scene/parts/bed.js.
import * as THREE from 'three';
import {clamp,smoothstep,hash2,RNG,normalTex,dataTex} from './dawn.js';
import {mergeGeometries} from '../vendor/utils/BufferGeometryUtils.js';
const TAU=Math.PI*2;
const D2R = Math.PI / 180;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const lin = (c) => Math.pow(c, 2.2);
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// ------------------------------------------------------------------------------------------------
// Leaf blade. Unit leaf: petiole joint at the origin, tip at (0,1,0), upper surface faces +Z.
// The outline is swept by "rows" (which are also the lateral veins) leaving the midrib point (0,t)
// at angle rowAng(t) with length rowLen(t): backwards at the base (the two heart lobes), square
// across the widest part, leaning forward towards the drip tip.
const A0 = -62 * D2R, AP = 3.6, A1 = 35 * D2R, AQ = 1.3;
const rowAng = (t) => A0 * Math.pow(1 - t, AP) + A1 * Math.pow(t, AQ);
const rowAngD = (t) => -A0 * AP * Math.pow(1 - t, AP - 1) + A1 * AQ * Math.pow(Math.max(t, 1e-4), AQ - 1);
const LA = 0.58, LB = 1.35, LK = 0.42 / 0.3074;
const rowLen = (t) => LK * Math.pow(t, LA) * Math.pow(1 - t, LB) * (1 - 0.28 * smoothstep(0.78, 1, t));   // slower start = shallow lobes, pinched end = drip tip
const LEAF_LEN = 1.12;                        // lobes-to-tip length of the unit leaf
const TS = 1.22, TY0 = 0.16, TN = 256;        // texture window (leaf units) and resolution
const ANCHOR_Y = 0.35;

/** Height of the blade over its flat outline: midrib fold, drooping halves, tip / lobe curl, twist, wavy margin. */
function leafH(P, x, y) {
  let h = P.fold * (Math.sqrt(x * x + 0.0006) - 0.024495) - P.cup * x * x;
  const yt = y - 0.45; if (yt > 0) h -= P.curl * yt * yt;
  const yb = 0.12 - y; if (yb > 0) h -= P.base * yb * yb;
  h += P.twist * x * (y - ANCHOR_Y);
  h += P.wave * (x * x * 6.9) * Math.sin(y * P.wf + P.wp + (x > 0 ? 0 : 1.7));
  return h;
}

function leafGeometry(P) {
  const TT = [0, 0.012, 0.04, 0.085, 0.15, 0.24, 0.35, 0.47, 0.6, 0.72, 0.83, 0.92, 1];
  const SS = [-1, -0.7, -0.36, 0, 0.36, 0.7, 1];
  const nT = TT.length, nS = SS.length;
  const pos = new Float32Array(nT * nS * 3), nor = new Float32Array(nT * nS * 3), uv = new Float32Array(nT * nS * 2), idx = [];
  for (let j = 0; j < nT; j++) {
    const t = TT[j], a = rowAng(t), l = rowLen(t), ca = Math.cos(a), sa = Math.sin(a);
    for (let i = 0; i < nS; i++) {
      const s = SS[i], sd = Math.sign(s), al = Math.abs(s) * l, x = sd * al * ca, y = t + al * sa, k = j * nS + i;
      pos[k * 3] = x * (1 + P.asym * sd); pos[k * 3 + 1] = y; pos[k * 3 + 2] = leafH(P, x, y);
      nor[k * 3 + 2] = 1;
      uv[k * 2] = x / TS + 0.5; uv[k * 2 + 1] = (y + TY0) / TS;
    }
  }
  for (let j = 0; j < nT - 1; j++) for (let i = 0; i < nS - 1; i++) {
    const a = j * nS + i, b = a + 1, c = a + nS + 1, d = a + nS;
    if (j > 0) idx.push(a, b, c);
    if (j < nT - 2) idx.push(a, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals(); return g;
}

const KN = { SW: 0.0115, RH: 0.0082, COLS: 14, ROWS: 8, W: 448, H: 256 };      // chunky yarn: stitches 11.5 mm wide
const K_ASP = KN.RH / KN.SW;
let capT = 0, capS = 0;
function cap(px, py, ax, ay, bx, by, r) {
  const vx = bx - ax, vy = by - ay, wx = px - ax, wy = py - ay;
  let t = (wx * vx + wy * vy) / (vx * vx + vy * vy); t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = wx - vx * t, dy = wy - vy * t, d2 = dx * dx + dy * dy;
  if (d2 >= r * r) return 0;
  capT = t; capS = (dx * vy - dy * vx) > 0 ? Math.sqrt(d2) / r : -Math.sqrt(d2) / r;
  return Math.sqrt(1 - d2 / (r * r));
}
/** Stockinette: a column of nested V stitches. fx across the stitch 0..1, y in rows. Height in stitch widths. */
function vst(fx, y) {
  const r0 = Math.floor(y), fy = y - r0, k0 = fy < 0.26 ? -1 : 0, k1 = fy > 0.37 ? 1 : 0; let h = 0;
  for (let k = k0; k <= k1; k++) {
    const yy = (y - (r0 + k)) * K_ASP;
    for (let s = 0; s < 2; s++) {
      const c = cap(fx, yy, s ? 0.56 : 0.44, -0.32 * K_ASP, s ? 0.85 : 0.15, 0.95 * K_ASP, 0.205);
      if (c > 0) {
        const env = 0.62 + 0.38 * Math.sin(Math.PI * capT), ply = 1 + 0.07 * Math.sin(TAU * (capT * 3.3 + capS * 0.34 * (s ? 1 : -1)));
        const v = 0.205 * c * env * ply; if (v > h) h = v;
      }
    }
  }
  return h;
}
/** Reverse stockinette: rows of interlocking purl bumps. x in stitches (continuous), y in rows. */
function pst(x, y) {
  const r0 = Math.floor(y), fx = x - Math.floor(x), dA = fx - 0.5, dB = fx - Math.round(fx); let h = 0;
  for (let k = -1; k <= 1; k++) {
    const yy = y - (r0 + k);
    let ex = Math.max(Math.abs(dA) - 0.33, 0), ey = (yy - (0.3 + 0.11 * (1 - dA * dA * 6.25))) * K_ASP, d2 = (ex * ex + ey * ey) / (0.195 * 0.195);
    if (d2 < 1) h = Math.max(h, 0.19 * Math.sqrt(1 - d2) * (1 + 0.07 * Math.sin(TAU * dA * 5.2)));
    ex = Math.max(Math.abs(dB) - 0.31, 0); ey = (yy - (0.81 - 0.1 * (1 - dB * dB * 6.25))) * K_ASP; d2 = (ex * ex + ey * ey) / (0.185 * 0.185);
    if (d2 < 1) h = Math.max(h, 0.165 * Math.sqrt(1 - d2) * (1 + 0.07 * Math.sin(TAU * dB * 5.2)));
  }
  return h;
}
let kYarn = 0;
function knitH(su, sv) {
  if (su < 2 || (su >= 8 && su < 10)) { const p = pst(su, sv); kYarn = 0.06 + 0.8 * p; return 0.05 + p; }
  if (su >= 10) { const x = su - 10; kYarn = vst(x - Math.floor(x), sv); return 0.17 + 0.07 * Math.sin((Math.PI * x) / 4) + kYarn; }
  const xc = su - 2, ph = clamp((sv - 2) / 4), S = ph * ph * (3 - 2 * ph), bell = Math.sin(Math.PI * ph);
  let best = -1, by = 0;
  for (let o = 0; o < 2; o++) {   // o = 0: the strand crossing over (left to right), 1: the one passing under
    const xl = xc - (o ? 4.5 - 3 * S : 1.5 + 3 * S) + 1.5;
    if (xl < 0 || xl >= 3) continue;
    const v = vst(xl - Math.floor(xl), sv), e = (xl - 1.5) / 1.56, hh = 0.36 + 0.3 * Math.sqrt(Math.max(0, 1 - e * e)) + (o ? -0.2 : 0.27) * bell + v;
    if (hh > best) { best = hh; by = v; }
  }
  if (best < 0) { const p = pst(su, sv); kYarn = 0.06 + 0.8 * p; return 0.05 + p; }
  kYarn = by; return best;
}

function yarn(){
 const {W,H}=KN, h=new Float32Array(W*H), rgb=new Uint8Array(W*H*4);
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){
   const k=j*W+i,x=(i+.5)*14/W,y=(j+.5)*8/H;
   const fuzz=hash2(i,j,52)-.5;
   h[k]=knitH(x,y)+.043*fuzz;
   const v=(.57+.35*smoothstep(-.02,.49,h[k])+.08*smoothstep(.0,.12,kYarn))*(1+.15*fuzz);
   rgb.set([v*242,v*236,v*227,255],4*k);
 }
 return {map:dataTex(rgb,W,H),normalMap:normalTex(h,W,H,6.5)};
}
function knittedThrow(sofa){
 const g=new THREE.BufferGeometry(), verts=[],uv=[],ids=[],colors=[];
 const m=106,n=125;
 // Follow the actual upholstery envelope at each section. The rolled hem
 // clears the leading edge and gathers under its own weight below the seat.
 const points=sofa.geometry.attributes.position.array, ix=sofa.geometry.index.array;
 const z0=-3.48,w=.435;
 for(let i=0;i<=m;i++){
   const u=i/m, z=z0+w*u;
   const cut=[];
   for(let l=0;l<ix.length;l+=3)for(let a=0;a<3;a++){
     const s=ix[l+a]*3,e=ix[l+(a+1)%3]*3;
     const f=(z-points[s+2])/(points[e+2]-points[s+2]);
     if(f>=0&&f<=1){
       const x=points[s]+f*(points[e]-points[s]),y=points[s+1]+f*(points[e+1]-points[s+1]);
       if(y>.20)cut.push([x,y]);
     }
   }
   const edge=Math.max(...cut.map(v=>v[0]));
   if(!Number.isFinite(edge))throw Error('Missing upholstery cross-section');
   const top=(x)=>Math.max(.415,...cut.filter(p=>Math.abs(p[0]-x)<.035).map(p=>p[1]));
   const path=new THREE.CatmullRomCurve3([
      V(.235,top(.24)+.015,z),V(.30,top(.287)+.013,z),V(.36,top(.346)+.025,z),
      V(.435,top(.426)+.025,z),V(.51,.492,z),V(.673,.486,z),
      V(edge-.065,.472,z),V(edge-.012,.45,z),V(edge+.013,.405,z),
      V(edge+.019,.28,z),V(edge+.031,.107+.018*Math.sin(8*u)+.045*u,z)
   ]);
   for(let j=0;j<=n;j++){
     const v=j/n, p=path.getPointAt(v),t=path.getTangentAt(v);
     const q=TAU*(u*4.13+.25*Math.sin(u*9+v*3)+.083*Math.cos(10*v+u*7)+.20*v*v);
     const ridge=.008*Math.sin(q)+.004*Math.sin(2*q+1.4)+.003*Math.sin(3*q+v*9);
     const fold=.003+(.009+ridge*.68)*(.50+.52*Math.cos(v*5)**2)+.004*Math.cos(v*34+u*8)**4;
     const fac=smoothstep(.65,1,v);
     p.x-=t.y*fold;p.y+=t.x*fold;p.z+=fac*(.018*Math.sin(u*13)-.044);
     p.y+=fac*fac*(.015*Math.sin(q)+.007*Math.cos(19*u));
     verts.push(p.x,p.y,p.z);uv.push(3.35*u,18.8*v);
     const hem=(i<2||i>=m-1||j>n-3||j<2), k=(hem?.69:1)*(.89+.084*Math.sin(q))*(.64+.36*smoothstep(0,.13,p.y));
     const border=(j>n-14&&j<n-9||j===n-17||i===5||i===m-5);
     colors.push(k*(border?.57:1),k*(border?.53:1),k*(border?.48:1));
     if(i&&j){const t=i*(n+1)+j;ids.push(t-n-2,t-1,t,t-n-2,t,t-n-1);}
   }
 }
 for(const [name,arr,num] of [['position',verts,3],['uv',uv,2],['color',colors,3]])g.setAttribute(name,new THREE.Float32BufferAttribute(arr,num));
 g.setIndex(ids);g.computeVertexNormals();return g;
}

export function decorate(model,common,build){
 const rng=new RNG(1987);
 const sofa=model.children.find(o=>o.name==='Salon_static_sofa');
 function add(geo,key,tint,paint=false){
   const o=new THREE.Mesh(geo);
   o.userData={action:'static',finish:key,salon:true};
   const m=build(o,common);o.material=m;m.color.set(tint);
   m.vertexColors=paint;m.side=THREE.DoubleSide;
   m.map=m.bumpMap=m.roughnessMap=m.normalMap=null;
   model.add(o);return m;
 }
 const cloth=add(knittedThrow(sofa),'cream','#b6aa96',true);
 // Bound wool fringe follows the actual hem, including the curved part.
 const tube=(pts,r,quality=10)=>new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),quality,r,6,false);
 const tassels=[];
 const hemMesh=model.children[model.children.length-1].geometry;
 const pos=hemMesh.attributes.position;
 for(let i=0;i<=106;i+=2){
    const p=V().fromBufferAttribute(pos,i*126+125);
    const end=p.clone().add(V(.003*Math.cos(i*.33),-.043-.009*Math.sin(i),.006*Math.sin(i*.55)));
    tassels.push(tube([p,p.clone().lerp(end,.46).add(V(.003,0,0)),end],.0021,5));
 }
 add(mergeGeometries(tassels),'cream','#b4a58c');
 Object.assign(cloth,yarn());cloth.normalScale.set(.51,.51);cloth.roughness=.93;
 // Printed covers follow the spine angle and page-block dimensions.
 function edition(x,y,z,w,h,angle,title,subtitle,ink,base){
   const paper=document.createElement('canvas');paper.width=512;paper.height=740;
   const ctx=paper.getContext('2d');ctx.fillStyle=base;ctx.fillRect(0,0,512,740);
   ctx.fillStyle=ink;ctx.font="57px Georgia";ctx.textAlign='center';ctx.fillText(title,256,103,453);
   ctx.font="17px Arial";ctx.fillText(subtitle,256,145);
   ctx.save();ctx.beginPath();ctx.rect(43,196,426,441);ctx.clip();
   ctx.fillStyle='#d9bf98';ctx.fillRect(43,196,426,441);
   ctx.fillStyle='#b65c3c';ctx.beginPath();ctx.arc(324,328,74,0,TAU);ctx.fill();
   for(let i=0;i<5;i++){
     ctx.fillStyle=['#af9376','#937959','#70554a','#4b4839','#273730'][i];
     ctx.beginPath();ctx.moveTo(0,710);
     for(let j=0;j<515;j+=4)ctx.lineTo(j,382+47*i+41*Math.sin(j*.009+i*1.7)+6*Math.cos(j*.035+.7*i));
     ctx.lineTo(520,710);ctx.fill();
   }
   ctx.restore();ctx.fillStyle=ink;ctx.font="16px Arial";ctx.fillText("S T U D I O    /    0 1",256,690);
   const t=new THREE.CanvasTexture(paper);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;
   const plane=new THREE.PlaneGeometry(w/90-.003,h/90-.003);
   plane.rotateX(-Math.PI/2);plane.rotateY(angle);plane.translate((x-500)/90,z+.00145,(y-1174)/90);
   const mat=add(plane,'paper','#fffefa');mat.map=t;
 }
 edition(676,885,.456,20,28,-.10,'SARYARQA','L A N D S C A P E S','#332518','#f3ead6');
 edition(785,975,.630,17,26,.18,'FORMA','A R T    &    D E S I G N','#f0e8d9','#39443c');
 const vines=[],leaves=[],cords=[];
 const mid=V(.892,1.925,-5.06);
 const pot=new THREE.LatheGeometry([[.003,0],[.076,.001],[.088,.008],[.093,.019],[.113,.144],[.112,.152],[.104,.153],[.099,.134],[.089,.08],[.001,.079]].map(v=>new THREE.Vector2(...v)),60);
 pot.translate(...mid.toArray());add(pot,'ivory','#dfceb4');
 const soil=new THREE.CylinderGeometry(.102,.1,.012,42).translate(mid.x,mid.y+.127,mid.z);
 add(soil,'twig','#2e2116');

 const top=V(mid.x,2.796,mid.z);
 for(let i=0;i<3;i++){
   const a=i*TAU/3;
   cords.push(tube([top,mid.clone().add(V(.116*Math.cos(a),.155,.116*Math.sin(a))),mid.clone().add(V(.09,.002,0).applyAxisAngle(UP,-a)),mid.clone().add(V(0,-.01,0))],.0036,28));
 }
 cords.push(new THREE.CylinderGeometry(.026,.026,.021,24).translate(top.x,2.789,top.z));
 add(mergeGeometries(cords),'oak','#8d6339');
 for(let k=0;k<14;k++){
   const a=k*2.39996,dr=V(Math.cos(a),0,Math.sin(a)),hang=k<8;
   const reach=rng.range(.12,.213),len=hang?rng.range(.35,.726):rng.range(.08,.26);
   const at=t=>mid.clone().addScaledVector(dr,reach*(1-Math.exp(-6*t))+.013*Math.sin(8*t+k))
     .add(V(.019*Math.sin(t*7+k),.13+(hang?.104*Math.sin(Math.min(t*4,1)*Math.PI*.74)-len*Math.pow(t,1.45):len*t),.01*Math.sin(t*11+k)));
   const count=hang?10:5;
   vines.push(tube(Array.from({length:count+1},(_,i)=>at(i/count)),.0022,24));
   for(let i=1;i<=count;i++){
     const t=i/count,p=at(t),dir=dr.clone().applyAxisAngle(UP,(i%2?1:-1)*rng.range(.34,1.35));
     const base=p.clone().addScaledVector(dir,.035).add(V(0,.027,0));
     vines.push(tube([p,p.clone().lerp(base,.45).add(V(0,.008,0)),base],.0013,4));
     const blade=leafGeometry({fold:-rng.range(.14,.42),cup:.32,curl:.76,base:1.16,twist:rng.range(-.4,.4),wave:.014,wf:17,wp:k,asym:.04});
     const size=rng.range(.087,.162)*(1-.23*t);
     const up=dir.clone().multiplyScalar(.61).add(V(0,hang?-.84:rng.range(-.4,.47),0)).normalize();
     const across=V().crossVectors(up,dir.clone().add(V(0,.83,0))).normalize();
     const face=V().crossVectors(across,up).normalize();
     blade.scale(.86*size,size,size);blade.applyMatrix4(new THREE.Matrix4().makeBasis(across,up,face));blade.translate(...base.toArray());
     const rgb=[],c=new THREE.Color().setHSL(rng.range(.219,.278),rng.range(.4,.64),rng.range(.059,.166));
     for(let j=0;j<blade.attributes.position.count;j++){
       const shade=(j%7===3?1.42:1)*(.52+.48*j/blade.attributes.position.count);
       rgb.push(c.r*shade,c.g*shade,c.b*shade);
     }
     blade.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));leaves.push(blade);
   }
 }
 add(mergeGeometries(vines),'twig','#617040');
 const leaf=add(mergeGeometries(leaves),'leaf','#ffffff',true);leaf.roughness=.51;
}

