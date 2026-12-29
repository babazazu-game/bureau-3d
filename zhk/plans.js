// Floor plans drawn as architects draw them: solid walls, door swings, glazing, fittings in thin line, dimensions in millimetres, numbered rooms.
let P;export const setPlan=p=>{P=p;};
const K=100,n1=v=>+v.toFixed(1),INK='#1d282e',THIN='#8b989e',GAP='#ffffff',WET=/Сан|Туал/,LIVE=/Кух|Спал|Комн/;
export const roomsOf=t=>P.rooms.filter(r=>r[0]===t),area=r=>(r[4]-r[2])*(r[5]-r[3]);
// Fittings: u runs from the window side of a room inwards, v along the facade. E is flat D turned over.
const HEAD_V=(U,V,x=.95)=>[['bed',x,V-2,x+1.6,V,1],['stand',x-.45,V-.4,x-.05,V],['stand',x+1.65,V-.4,x+2.05,V]],COOK=U=>[['cook',.85,0,U-.68,.6],['fridge',U-.65,0,U,.65]];
const ROOM3=[(U,V)=>[...COOK(U),['table',1.9,1.65,3.1,2.45],['sofa',.85,V-.92,3.05,V]],(U,V)=>[...HEAD_V(U,V),['ward',U-.6,1.4,U,V]],(U,V)=>[['bed',.95,0,2.55,2,-1],['stand',.5,0,.9,.4],['stand',2.6,0,3,.4],['ward',U-.6,1.4,U,V]],()=>[['ward',0,0,1.1,.6]],()=>[],(U,V)=>[['tub',0,0,U,.72],['basin',U-.48,1.05,U,1.65,1],['wash',U-.6,V-.6,U,V]],U=>[['wc',U-.68,.5,U,.88,1]],U=>[['ward',U-.5,0,U,4]]];
const ROOM2=[ROOM3[0],(U,V)=>[...HEAD_V(U,V),['ward',U-.6,1.2,U,V]],U=>[['ward',U-.6,0,U,1.2]],(U,V)=>[['tub',0,0,1.7,.72],['wash',0,.8,.6,1.4],['basin',U-.48,.95,U,1.55,1],['wc',U-.68,1.95,U,2.33,1]],(U,V)=>[['ward',U-.5,0,U,V],['ward',0,V-.5,U-.5,V]]];
const ROOM1=[(U,V)=>[...HEAD_V(U,V),['ward',U-.6,1.85,U,V]],(U,V)=>[...COOK(U),['table2',1.2,V-.75,2.2,V]],(U,V)=>[['ward',0,V-.6,U,V]],(U,V)=>[['tub',0,0,.72,1.7],['basin',.95,0,1.5,.46,0],['wc',1.7,0,2.08,.68,0]]];
const SET={A:ROOM3,G:ROOM3,B:ROOM2,C:ROOM2,D:ROOM1,E:ROOM1};
/** fittings of a flat in house metres: [kind,x0,y0,x1,y1,room,dir] */
export function fittings(t){const w=P.bays[t][0]==='w',turn=t==='E',out=[];roomsOf(t).forEach((r,i)=>{const U=r[4]-r[2],V=r[5]-r[3];for(const [k,u0,v0,u1,v1,d] of SET[t][i]?.(U,V)||[]){const X=u=>w?r[2]+u:r[4]-u,Y=v=>turn?r[5]-v:r[3]+v;out.push([k,Math.min(X(u0),X(u1)),Math.min(Y(v0),Y(v1)),Math.max(X(u0),X(u1)),Math.max(Y(v0),Y(v1)),r,d]);}});return out;}
/** doors of a flat: opening, the room the leaf opens into, hinge, free end, tip of the open leaf */
export function doors(t){const rs=roomsOf(t),hit=(x,y)=>rs.find(r=>x>r[2]-.02&&x<r[4]+.02&&y>r[3]-.02&&y<r[5]+.02),out=[];for(const o of P.open){if(o[0]!=='door'&&o[0]!=='entry')continue;const ax=o[3]-o[1]<.3,mx=(o[1]+o[3])/2,my=(o[2]+o[4])/2,lo=ax?hit(o[1]-.05,my):hit(mx,o[2]-.05),hi=ax?hit(o[3]+.05,my):hit(mx,o[4]+.05);if(!lo&&!hi||o[0]==='door'&&!(lo&&hi))continue;
  const rank=r=>!r?-9:WET.test(r[1])||/Гард/.test(r[1])?0:/Прих|Корид/.test(r[1])?1:r[1]==='Комната'?2:3,into=rank(lo)>rank(hi)?lo:hi,s=into===lo?-1:1,e=s<0?(ax?o[1]:o[2]):(ax?o[3]:o[4]),a=ax?o[2]:o[1],b=ax?o[4]:o[3],ra=ax?into[3]:into[2],rb=ax?into[5]:into[4],h=a-ra<=rb-b?a:b,f=h===a?b:a,tip=e+s*(b-a);out.push({o,ax,s,e,h,f,tip,into,entry:o[0]==='entry'});}return out;}
/** kind: card (small, bare) | panel (numbers and areas) | sheet (with dimensions) */
export function planSVG(t,kind='card',mirror=false){
 const rs=roomsOf(t),by=P.bays[t],w=by[0]==='w',E=P.EXT,D=P.D,L=P.L,sheet=kind==='sheet',card=kind==='card',xs=rs.flatMap(r=>[r[2],r[4]]),ys=rs.flatMap(r=>[r[3],r[5]]),rx=[Math.min(...xs),Math.max(...xs)],ry=[Math.min(...ys),Math.max(...ys)],th=(r,i)=>{const v=r[i];return i===2&&v<=E+.01||i===4&&v>=D-E-.01||i===5&&v>=L-E-.01?E:i===3&&v<.2?.125:.12;};
 const depth0=w?0:D,out=w?-1:1,front=depth0+out*P.DEEP,padT=sheet?1.75:.12,padB=sheet?.95:card?.12:.62,padS=sheet?1.35:.12;
 // the picture: the window side is on top
 const V0=ry[0]-.2,V1=ry[1]+(ry[1]>=L-E-.01?E:.2),X=y=>n1((mirror?V1-y:y-V0)*K),Y=x=>n1((w?x-front:front-x)*K),U1=Math.abs((w?rx[1]+.12:rx[0]-.12)-front);
 const box=(x0,y0,x1,y1,a)=>{const p=X(y0),q=X(y1),r=Y(x0),s=Y(x1);return `<rect x="${Math.min(p,q)}" y="${Math.min(r,s)}" width="${n1(Math.abs(p-q))}" height="${n1(Math.abs(r-s))}" ${a}/>`;},ln=(x0,y0,x1,y1)=>`M${X(y0)} ${Y(x0)}L${X(y1)} ${Y(x1)}`,G=(c,s)=>`<g ${c}>${s}</g>`;
 const chainAt=t==='A'||t==='G'||t==='C'||t==='E'?ry[1]-.6:ry[0]+.6,right=X(chainAt)>X((ry[0]+ry[1])/2),L0=right?-.12:-padS,vw=(V1-V0+.12+padS),vh=U1+padT+padB;
 let s=`<svg class="plan" viewBox="${n1(L0*K)} ${n1(-padT*K)} ${n1(vw*K)} ${n1(vh*K)}" role="img" aria-label="План квартиры">`;
 // walls
 let wall='';for(const r of rs)wall+=box(r[2]-th(r,2),r[3]-th(r,3),r[4]+th(r,4),r[5]+th(r,5),'');
 const f1=front-out*.12,pier=.42;wall+=box(depth0,by[1]-.15,front,by[1],'')+box(depth0,by[2],front,by[2]+.15,'')+box(front,by[1]-.15,f1,by[1]-.15+pier,'')+box(front,by[2]+.15-pier,f1,by[2]+.15,'');s+=G(`fill="${INK}"`,wall);
 let fl='';for(const r of rs)fl+=box(r[2],r[3],r[4],r[5],WET.test(r[1])?'fill="#eef2f3"':'');fl+=box(depth0,by[1],f1,by[2],'fill="#f6f7f7"');s+=G(`fill="${GAP}"`,fl);
 // glazing: the hole, the two faces of the wall, the panes
 let hole='',lines='';const glass=(x0,y0,x1,y1,al)=>{hole+=box(x0,y0,x1,y1,'');if(al){for(const q of [0,.38,.62,1])lines+=ln(x0+(x1-x0)*q,y0,x0+(x1-x0)*q,y1);lines+=ln(x0,y0,x1,y0)+ln(x0,y1,x1,y1);}else{for(const q of [0,.38,.62,1])lines+=ln(x0,y0+(y1-y0)*q,x1,y0+(y1-y0)*q);lines+=ln(x0,y0,x0,y1)+ln(x1,y0,x1,y1);}};
 for(const o of P.open){if(o[0]!=='win'&&o[0]!=='slide')continue;const mx=(o[1]+o[3])/2,my=(o[2]+o[4])/2;if(!rs.some(r=>mx>r[2]-E&&mx<r[4]+E&&my>r[3]-E&&my<r[5]+E))continue;glass(o[1],o[2],o[3],o[4],o[3]-o[1]<E+.02&&o[4]-o[2]>E+.02);}
 glass(front,by[1]-.15+pier,f1,by[2]+.15-pier,true);
 let leaf='',arc='',tri='';for(const d of doors(t)){hole+=box(d.o[1],d.o[2],d.o[3],d.o[4],'');const p=(a,b)=>d.ax?[a,b]:[b,a],[hx,hy]=p(d.e,d.h),[tx,ty]=p(d.tip,d.h),[fx,fy]=p(d.e,d.f),R=n1(Math.abs(d.f-d.h)*K),A=[X(ty),Y(tx)],B=[X(fy),Y(fx)],H=[X(hy),Y(hx)],cr=(A[0]-H[0])*(B[1]-H[1])-(A[1]-H[1])*(B[0]-H[0]);leaf+=`M${H}L${A}`;arc+=`M${A}A${R} ${R} 0 0 ${cr>0?1:0} ${B}`;
  if(d.entry){const g=Y((d.o[1]+d.o[3])/2),c=X((d.o[2]+d.o[4])/2),far=Math.max(Y(d.o[1]),Y(d.o[3]));tri=`<path d="M${c} ${far+8}l-17 30h34z" fill="${INK}"/>`;}}
 s+=G(`fill="${GAP}"`,hole);const sw=card?5:sheet?1.6:2.2;s+=`<path d="${lines}" fill="none" stroke="${INK}" stroke-width="${card?3:sw}"/>`;
 // fittings
 if(!card){let q='';const rc=(x0,y0,x1,y1,r=3)=>box(x0,y0,x1,y1,`rx="${r}"`),el=(x0,y0,x1,y1)=>`<ellipse cx="${n1((X(y0)+X(y1))/2)}" cy="${n1((Y(x0)+Y(x1))/2)}" rx="${n1(Math.abs(X(y1)-X(y0))/2)}" ry="${n1(Math.abs(Y(x1)-Y(x0))/2)}"/>`,path=d=>`<path d="${d}"/>`;
  for(const [k,x0,y0,x1,y1,r,d] of fittings(t)){const U=x1-x0,V=y1-y0,mx=(x0+x1)/2,my=(y0+y1)/2,inw=w?1:-1,low=y0-r[3]<r[5]-y1;
   if(k==='bed'){const up=low?1:-1,h=low?y0:y1;q+=rc(x0,y0,x1,y1,5)+rc(x0+.1,h+up*.1,mx-.05,h+up*.5,6)+rc(mx+.05,h+up*.1,x1-.1,h+up*.5,6)+path(ln(x0,h+up*.68,x1,h+up*.68));}
   else if(k==='sofa'){const h=low?y0:y1,up=low?1:-1;q+=rc(x0,y0,x1,y1,8)+rc(x0+.2,h+up*.24,x1-.2,h+up*V,5)+path(ln(mx,h+up*.24,mx,h+up*V));}
   else if(k==='table'){for(const c of [.27,.73])for(const z of [-1,1]){const cx=x0+U*c,cy=z<0?y0-.2:y1+.2;q+=rc(cx-.2,cy-.21,cx+.2,cy+.21,7);}q+=rc(x0,y0,x1,y1,4).replace('/>',` fill="${GAP}"/>`);}
   else if(k==='table2'){const fy=low?y1+.2:y0-.2;for(const c of [.27,.73])q+=rc(x0+U*c-.2,fy-.21,x0+U*c+.2,fy+.21,7);q+=rc(x0,y0,x1,y1,4).replace('/>',` fill="${GAP}"/>`);}
   else if(k==='cook'){q+=rc(x0,y0,x1,y1,0);const a=x0+U*.30,b=x0+U*.72;q+=rc(a-.25,y0+.1,a+.25,y1-.1,6)+rc(b-.28,y0+.06,b+.28,y1-.06,2);for(const i of [-.13,.13])for(const j of [-.12,.12])q+=el(b+i-.085,my+j-.085,b+i+.085,my+j+.085);}
   else if(k==='fridge')q+=rc(x0,y0,x1,y1,0)+path(ln(x0,y0,x1,y1)+ln(x0,y1,x1,y0));
   else if(k==='ward'){q+=rc(x0,y0,x1,y1,0);const al=V>U,nn=Math.floor((al?V:U)/.22);q+=path(al?ln(mx,y0,mx,y1):ln(x0,my,x1,my));for(let i=1;i<nn;i++){const c=(al?y0:x0)+(al?V:U)*i/nn;q+=path(al?ln(x0+.1,c,x1-.1,c+.03):ln(c,y0+.1,c+.03,y1-.1));}}
   else if(k==='tub')q+=rc(x0,y0,x1,y1,3)+rc(x0+.07,y0+.07,x1-.07,y1-.07,24)+(U>V?el(x0+.2,my-.03,x0+.26,my+.03):el(mx-.03,y0+.2,mx+.03,y0+.26));
   else if(k==='basin')q+=rc(x0,y0,x1,y1,5)+el(x0+.07,y0+.07,x1-.07,y1-.07);
   else if(k==='wash')q+=rc(x0,y0,x1,y1,3)+el(x0+.1,y0+.1,x1-.1,y1-.1);
   else if(k==='wc'){if(d){const h=w?x1:x0,g=-inw;q+=rc(h,y0,h+g*.2,y1,3)+el(h+g*.2,y0+.02,h+g*.68,y1-.02);}else{const h=low?y0:y1,g=low?1:-1;q+=rc(x0,h,x1,h+g*.2,3)+el(x0+.02,h+g*.2,x1-.02,h+g*.68);}}
   else q+=rc(x0,y0,x1,y1,2);}
  s+=G(`fill="none" stroke="${THIN}" stroke-width="${sheet?1.3:1.7}"`,q);}
 s+=`<path d="${arc}" fill="none" stroke="${INK}" stroke-width="${card?2.4:sheet?1.1:1.5}"/><path d="${leaf}" fill="none" stroke="${INK}" stroke-width="${card?6:4.5}"/>`;
 if(!card){s+=tri;
  // number in a ring, the area underlined
  const fs=sheet?27:35,rr=sheet?19:25;rs.forEach((r,i)=>{const c=label(t,i,r),cx=X(c[1]),cy=Y(c[0]),a=area(r).toFixed(1).replace('.',','),tall=c[2],ww=a.length*fs*.52,all=rr*2+8+ww;const bg=tall?`<rect x="${n1(cx-ww/2-6)}" y="${n1(cy-rr*1.85)}" width="${n1(ww+12)}" height="${n1(rr*3.8)}" rx="8" fill="${WET.test(r[1])?'#eef2f3':GAP}"/>`:`<rect x="${n1(cx-all/2-4)}" y="${n1(cy-rr-3)}" width="${n1(all+8)}" height="${n1(rr*2+6)}" rx="8" fill="${GAP}"/>`;
   const nx=tall?cx:cx-all/2+rr,ny=tall?cy-rr*.8:cy,tx=tall?cx:nx+rr+8+ww/2,ty=tall?cy+rr*1.55:cy+fs*.34;s+=bg+`<circle cx="${n1(nx)}" cy="${n1(ny)}" r="${rr}" fill="none" stroke="${INK}" stroke-width="1.8"/><text x="${n1(nx)}" y="${n1(ny+fs*.34)}" font-size="${fs*.95}" font-weight="600" text-anchor="middle" fill="${INK}">${i+1}</text><text x="${n1(tx)}" y="${n1(ty)}" font-size="${fs}" text-anchor="middle" fill="${INK}">${a}</text><path d="M${n1(tx-ww/2)} ${n1(ty+5)}h${n1(ww)}" stroke="${INK}" stroke-width="1.5"/>`;});
  const lc=X((by[1]+by[2])/2),ly=Y((depth0+f1)/2);s+=`<circle cx="${lc}" cy="${ly}" r="${rr}" fill="${GAP}" stroke="${INK}" stroke-width="1.8"/><text x="${lc}" y="${n1(ly+fs*.34)}" font-size="${fs*.95}" font-weight="600" text-anchor="middle" fill="${INK}">${rs.length+1}</text>`;}
 if(sheet){ // dimensions, millimetres, clear sizes between walls
  let d='',tx='';const mm=v=>String(Math.round(v*1000)),tick=(x,y)=>`M${x-7} ${y+7}l14 -14`;
  const hor=(list,y)=>{for(const [a,b] of list){const p=Math.min(X(a),X(b)),q=Math.max(X(a),X(b));d+=`M${p-10} ${y}H${q+10}`+tick(p,y)+tick(q,y)+`M${p} ${y-12}V${y+26}M${q} ${y-12}V${y+26}`;tx+=`<text x="${n1((p+q)/2)}" y="${y-9}" text-anchor="middle">${mm(b-a)}</text>`;}};
  hor(rs.filter(r=>w?r[2]<=E+.01:r[4]>=D-E-.01).map(r=>[r[3],r[5]]),-55);hor([[ry[0],ry[1]]],-115);
  const x=right?n1((V1-V0)*K+55):-55;for(const r of rs.filter(r=>chainAt>r[3]&&chainAt<r[5])){const p=Math.min(Y(r[2]),Y(r[4])),q=Math.max(Y(r[2]),Y(r[4])),m=n1((p+q)/2);d+=`M${x} ${p-10}V${q+10}`+tick(x,p)+tick(x,q)+`M${x-12} ${p}H${x+12}M${x-12} ${q}H${x+12}`;tx+=`<text x="${x-9}" y="${m}" text-anchor="middle" transform="rotate(-90 ${x-9} ${m})">${mm(r[4]-r[2])}</text>`;}
  s+=`<path d="${d}" fill="none" stroke="${INK}" stroke-width="1.1"/>`+G(`font-size="25" fill="${INK}"`,tx);
  const cy=n1((U1+.5)*K),nx=right?n1((V1-V0)*K-40):40,dir=w?1:-1;s+=`<circle cx="${nx}" cy="${cy}" r="24" fill="none" stroke="${INK}" stroke-width="1.4"/><path d="M${nx+dir*34} ${cy}l${-dir*46} -11v22z" fill="${INK}"/><text x="${nx+dir*52}" y="${cy+9}" text-anchor="middle" font-size="25" font-weight="600" fill="${INK}">С</text>`;}
 return s+'</svg>';}
// where the number stands: a free spot between the fittings; third value: number above the area (narrow rooms)
function label(t,i,r){const w=P.bays[t][0]==='w',U=r[4]-r[2],V=r[5]-r[3],at=(u,v)=>[w?r[2]+u:r[4]-u,t==='E'?r[5]-v:r[3]+v],n=P.flats[t].n,pos=n===3?[[3.2,3.56],[3.36,1.95],[3.36,1.95],[.75,1.35,1],[.6,2.55],[.55,2.3,1],[.5,1.0,1],[.6,2.9,1]]:n===2?[[2.4,3.56],[3.25,1.3],[.85,1.65,1],[.95,1.85,1],[.9,1.35,1]]:[[3.05,.85],[2.75,1.25],[.75,2.2,1],[1.25,1.05,1]],p=pos[i];const q=at(p[0],p[1]);return [q[0],q[1],p[2]];}
/** list of rooms for the table under the plan */
export function rooms(t){const by=P.bays[t],l=roomsOf(t).map((r,i)=>[i+1,r[1],area(r)]);l.push([l.length+1,'Лоджия, коэф. 0,3',(by[2]-by[1])*P.DEEP*.3]);return l;}
