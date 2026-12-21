import {installCeilingFixtures,setCeilingLightPositions} from './ceiling-fixtures.js?v=20261221-r8';
import {makePicker} from './pick.js?v=20261221-r4';
import {addTowels} from './towels.js?v=20261221-r2';
import {furnishPlan,installRooms} from './rooms.js?v=20261221-r8';
import {switches,circuits,panel,switchAt} from './circuits.js?v=20261221-r8';
import {installPassage} from './passage.js?v=20261221-r8';
import {installBedroom} from './bedroom.js?v=20261221-r7';
import {loadWorkside} from './kitchen-workside.js?v=20261221-r8';
import {installLoggiaDoor} from './loggia-door.js?v=20261221-r8';
import {loadDiningAssets} from './kitchen-asset-pilot.js?v=20261221-r8';
import {installKitchen} from './kitchen.js?v=20261221-r8';
import {entry} from './entry.js?v=rooms1';
import {makeGrade} from './grade.js?v=20261221-r7';
import {depthShell,interiorBatches} from './visibility.js?v=20261221-r7';
let film,shell,batches;
import {decorate} from './details.js?v=atelier10';
import * as T from 'three';
import {GLTFLoader} from '../vendor/loaders/GLTFLoader.js';
import {prepareSalon,insertSalon} from './salon.js?v=20261221-r7';
import {surfaces} from './finish.js?v=20261221-r8';

const $=id=>document.getElementById(id);
const svg={
  cube:'M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5M12 12v10',
  map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16',
  ruler:'M2 15L15 2l7 7L9 22zM6 11l3 3m1-7 3 3m1-7 3 3',
  pin:'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4L19 5',
  moon:'M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z',
  bulb:'M9 17c0-3-4-3-4-8a7 7 0 0 1 14 0c0 5-4 5-4 8H9ZM10 21h4',
  up:'M5 15l7-7 7 7',x:'M6 6l12 12M6 18 18 6',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 5 2l-2 2v1m0 3v.1',
  full:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  reset:'M4 4v6h6m-6 0a8 8 0 1 1 2 8',
  hand:'M8 12V4a2 2 0 0 1 4 0v6-2a2 2 0 0 1 4 0v2a2 2 0 0 1 4 0v6a6 6 0 0 1-6 6h-2c-3 0-4-1-6-4l-3-5q-1-4 3-2l2 3'
};
function icon(name){
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+svg[name]+'"/></svg>';
}
for(const el of document.querySelectorAll('[data-icon]')){
  el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon));
  if(el.ariaLabel) el.title=el.ariaLabel;
}

const rooms=[
  ['Гостиная','18,49',684,1121,0,[500,665,819,1175]],
  ['Кухня','13,64',434,1175,.48,[236,793,500,1280]],
  ['Спальня','16,12',1016,1076,.61,[819,665,1100,1175]],
  ['Детская','12,18',887,1705,-2.71,[800,1668,1100,2015]],
  ['Холл','8,08',605,1218,2.795,[401,1175,810,1440]],
  ['Коридор','6,76',867,1630,0,[810,1175,930,1668]],
  ['Гардеробная','2,16',688,1368,-1.70,[660,1290,810,1435]],
  ['Ванная','4,00',958,1467,-2.11,[930,1397,1100,1623]],
  ['Санузел','2,84',960,1203,-2.24,[930,1175,1100,1336]],
  ['Лоджия','2,72',333,749,-1.38,[240,666,500,793]]
];
const canvas=$('scene'),modal=$('modal'),content=$('content');
const scene=new T.Scene(),camera=new T.PerspectiveCamera(63,1,.025,50);
const ray=new T.Raycaster(),cursor=new T.Vector2();
const keys=new Set(),movement=new T.Vector2(),interactive=new Map();
let renderer,plan,shared,model,measuring=false,firstPoint,viewTarget,drag,joystick,day=true,lights=true;
const views=[
  ['wide','Широкий обзор','Осмотреть комнату целиком'],
  ['walk','Прогулка','На уровне глаз'],
  ['doll','Кукольный домик','Вращайте квартиру и выберите комнату'],
  ['top','Вид сверху','План с мебелью в 3D']
];
let view='wide',lastInterior='wide',overhead=false;
let azimuth=0,elevation=0,zoom=1;
let gtao;
// arena.py writes one left/right pair per window in facade order.
let curtainPairs;
let shadowsDirty=true,paintDirty=true,ready=false,queued=false;
// One pending frame at most. Resume on input, a scene change or a new viewport.
function wake(){
  if(!ready||queued||document.hidden)return;
  queued=true;
  requestAnimationFrame(frame);
}
function repaint(){
  paintDirty=true;
  wake();
}
function refresh(){
  shadowsDirty=true;
  repaint();
}
modal.addEventListener('close',wake);
addEventListener('pageshow',refresh);
document.addEventListener('visibilitychange',refresh);

const shadowCamera=new T.Matrix4();
canvas.addEventListener('webglcontextrestored',refresh);
const transparent=[];
let yaw=.073,pitch=-.06,player=[684,1121];
const radius=17;
const actionObjects=id=>interactive.get(id)||[];
const toWorld=(x,y,z=0)=>new T.Vector3((x-500)/plan.scale,z,(y-1174)/plan.scale);
const at=(x,y,[l,t,r,b])=>x>=l&&x<=r&&y>=t&&y<=b;
function currentRoom(){
  const [x,y]=player;
  if(at(x,y,rooms[6][5]))return rooms[6];
  return rooms.find(room=>at(x,y,room[5]))||rooms[4];
}
let fitHeight=1,fitWidth=1,shiftY=0;
let bufferDirty=true;
function resize(){
  camera.aspect=innerWidth/innerHeight;
  const narrow=camera.aspect<.8;
  const inSalon=!overhead&&currentRoom()===rooms[0];
  const walkingFov=inSalon?(narrow?79:camera.aspect>2?48:55):narrow?82:camera.aspect>2?55:63;
  camera.fov=overhead?24:walkingFov+(view==='wide'?(inSalon?(narrow?9:4):(narrow?14:11)):0);
  if(overhead){
    // Reserve the actual toolbar area, including mobile safe insets. A side
    // zoom control leaves the full height available above the bottom nav.
    const controls=$('zoomPanel').getBoundingClientRect();
    const side=controls.height>controls.width;
    const above=document.querySelector('header').getBoundingClientRect().bottom+12;
    const bar=document.querySelector('nav').getBoundingClientRect().top;
    const below=innerHeight-(side||!controls.height?bar:controls.top)+12;
    fitHeight=Math.max(.30,1-(above+below)/innerHeight);
    fitWidth=side?Math.max(.40,1-2*(innerWidth-controls.left+10)/innerWidth):.92;
    shiftY=(below-above)/(2*innerHeight);
  }
  applyZoom();
  bufferDirty=true;
}
function fitBuffer(){
  bufferDirty=false;
  // Keep the same resolution during movement and at rest, including on touch screens.
  const pixels=innerWidth*innerHeight;
  const scale=coarse.matches
    ?Math.min(Math.max(devicePixelRatio,1),1.25,Math.sqrt(3000000/pixels))
    :Math.min(Math.max(devicePixelRatio,1),2,Math.sqrt(Math.max(4000000,Math.min(pixels,8294400))/pixels));
  // Changing the canvas size clears the image. Only resize inside a draw.
  if(canvas.width!==Math.floor(innerWidth*scale)||canvas.height!==Math.floor(innerHeight*scale)||renderer.getPixelRatio()!==scale)
    renderer.setDrawingBufferSize(innerWidth,innerHeight,scale);
  if(gtao){
    const size=renderer.getDrawingBufferSize(shared.viewport.value);
    const maxPixels=320000;
    const factor=Math.min(1,Math.sqrt(maxPixels/(size.x*size.y)));
    shadowsDirty=true;
    gtao.setSize(Math.round(size.x*factor),Math.round(size.y*factor));
  }
}
function orient(){
  if(overhead){
    positionAbove();
    return;
  }
  camera.position.copy(toWorld(...player,view==='wide'?1.29:1.5));
  camera.rotation.set(pitch,yaw,0,'YXZ');
  camera.updateMatrixWorld();
  const name=currentRoom()[0];
  if($('room').textContent!==name){$('room').textContent=name;if(ready)resize();}
}
// Fit all eight corners of the apartment between the header and toolbar.
const center=new T.Vector3(),corner=new T.Vector3();
function positionAbove(){
  center.copy(toWorld(672,1340,1.35));
  camera.rotation.set(-elevation,azimuth,0,'YXZ');
  const inverse=camera.quaternion.clone().invert();
  const slope=Math.tan(T.MathUtils.degToRad(camera.fov/2));
  let distance=0;
  for(const x of [229,1114])for(const y of [655,2025])for(const h of [0,plan.height]){
    corner.copy(toWorld(x,y,h)).sub(center).applyQuaternion(inverse);
    const horizontal=Math.abs(corner.x)/(fitWidth*camera.aspect);
    const vertical=Math.abs(corner.y)/fitHeight;
    distance=Math.max(distance,corner.z+Math.max(horizontal,vertical)/slope);
  }
  camera.position.set(0,0,distance).applyQuaternion(camera.quaternion).add(center);
  camera.updateMatrixWorld();
}
function selectView(id){
  reset();
  if(measuring)$('ruler').click();
  view=id;
  overhead=id==='doll'||id==='top';
  if(!overhead)lastInterior=id;
  azimuth=id==='top'?0:innerWidth>innerHeight?1.16:.35;
  elevation=id==='top'?Math.PI/2:1.03;
  zoom=1;left=topOffset=0;
  camera.near=overhead?.5:.025;
  camera.far=overhead?200:50;
  for(const obj of actionObjects('roof'))obj.visible=!overhead;
  $('views').classList.toggle('active',overhead);
  document.body.classList.toggle('overview',overhead);
  $('room').textContent=overhead?'Комнаты':currentRoom()[0];
  $('use').hidden=true;
  viewTarget=null;
  modal.close();
  resize();
  orient();
}
$('views').onclick=()=>{
  show('Вид квартиры');
  for(const [id,label,description] of views){
    const row=document.createElement('button');
    row.className='view-option';
    row.classList.toggle('active',id===view);
    row.textContent=label;
    const detail=document.createElement('span');
    detail.textContent=description;
    row.append(detail);
    row.onclick=()=>selectView(id);
    content.append(row);
  }
};
// Crop the projection instead of moving through the roof when zooming.
// Offset is in fractions of the fitted view, independent of devicePixelRatio.
const fingers=new Map();
let pinch=null, left=0, topOffset=0;
const maxZoom=4;
function applyZoom(){
  if(overhead){
    camera.setViewOffset(innerWidth,innerHeight,left*innerWidth,(topOffset+shiftY)*innerHeight,
      innerWidth/zoom,innerHeight/zoom);
  }else camera.clearViewOffset();
  refresh();
  $('zoomReset').textContent=Number(zoom.toFixed(1)).toLocaleString('ru')+'×';
  $('zoomOut').disabled=zoom<=1;
  $('zoomIn').disabled=zoom>=maxZoom;
}
function zoomAt(value,x=.5,y=.5,anchorX=left+x/zoom,anchorY=topOffset+y/zoom){
  zoom=T.MathUtils.clamp(value,1,maxZoom);
  left=T.MathUtils.clamp(anchorX-x/zoom,0,1-1/zoom);
  topOffset=T.MathUtils.clamp(anchorY-y/zoom,0,1-1/zoom);
  applyZoom();
}
$('zoomIn').onclick=()=>zoomAt(zoom*1.35);
$('zoomOut').onclick=()=>zoomAt(zoom/1.35);
$('zoomReset').onclick=()=>zoomAt(1);
canvas.onwheel=e=>{
  if(!overhead)return;
  e.preventDefault();
  zoomAt(zoom*Math.exp(-e.deltaY*.0015),e.clientX/innerWidth,e.clientY/innerHeight);
};
function pair(){
  const [a,b]=fingers.values();
  return {x:(a.x+b.x)/(2*innerWidth),y:(a.y+b.y)/(2*innerHeight),
    span:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
}
function doorEdge(d,amount){
  const a=amount*d.turn*Math.PI/2;
  return [d.dx*Math.cos(a)-d.dy*Math.sin(a),d.dx*Math.sin(a)+d.dy*Math.cos(a)];
}
// One open bathroom leaf leaves 38 cm by the shallow artwork. The walking
// capsule can squeeze past without changing the wall or the swing.
function walkingRadius(x,y){
  return x>810&&x<921&&((Math.abs(y-1457.5)<34&&plan.doors[6].value>.94)||
    (Math.abs(y-1270.5)<34&&plan.doors[5].value>.94))?14:radius;
}
function touchesDoor(x,y,d,amount){
  const clearance=walkingRadius(x,y);
  const [vx,vy]=doorEdge(d,amount);
  const f=T.MathUtils.clamp(((x-d.x)*vx+(y-d.y)*vy)/(vx*vx+vy*vy),0,1);
  if(Math.hypot(x-d.x-vx*f,y-d.y-vy*f)<clearance+1.7)return true;
  // Both handles protrude beyond the leaf. Project the player's centre
  // into the door's local frame so the grip follows the animated swing.
  const span=Math.hypot(vx,vy);
  const along=((x-d.x)*vx+(y-d.y)*vy)/span;
  const across=Math.abs((y-d.y)*vx-(x-d.x)*vy)/span;
  if(d.id==='door2'||d.id==='door3'){
    return Math.hypot(Math.max(Math.abs(along-(span-2.66))-1.15,0),Math.max(across-7.15,0))<clearance;
  }
  return Math.hypot(Math.max(span-18.08-along,along-span+6.88,0),
                    Math.max(across-7.36,0))<clearance;
}
function blocked(x,y){
  const clearance=walkingRadius(x,y);
  if(plan.doors.some(d=>touchesDoor(x,y,d,d.value)))return true;
  if((plan.circles||[]).some(([cx,cy,r])=>Math.hypot(x-cx,y-cy)<r+radius))return true;
  return obstacles.some(([l,t,r,b])=>{
    const dx=Math.max(l-x,0,x-r),dy=Math.max(t-y,0,y-b);
    return dx*dx+dy*dy<clearance*clearance;
  });
}
let obstacles;
function walk(dt){
  const hit=code=>keys.has(code)?1:0;
  const dx=hit('KeyD')-hit('KeyA')+hit('ArrowRight')-hit('ArrowLeft')+movement.x;
  const dz=hit('KeyS')-hit('KeyW')+hit('ArrowDown')-hit('ArrowUp')+movement.y;
  const distance=plan.scale*dt*1.64/Math.max(1,Math.hypot(dx,dz));
  const x=player[0]+(dx*Math.cos(yaw)+dz*Math.sin(yaw))*distance;
  const y=player[1]+(dz*Math.cos(yaw)-dx*Math.sin(yaw))*distance;
  if(!blocked(x,player[1]))player[0]=x;
  if(!blocked(player[0],y))player[1]=y;
}
function animate(dt){
  for(const d of plan.doors){
    if(d.value===d.goal)continue;
    const next=d.value+T.MathUtils.clamp(d.goal-d.value,-dt*1.65,dt*1.65);
    if(touchesDoor(...player,d,next)){
      d.goal=d.value<d.goal?0:1;
      notice('Отступите от двери');
      continue;
    }
    shadowsDirty=true;
    d.value=next;
    const a=-d.turn*d.value*Math.PI/2;
    const pivot=toWorld(d.x,d.y);
    for(const obj of actionObjects(d.id)){
      obj.rotation.y=a;
      obj.position.copy(pivot).applyAxisAngle(new T.Vector3(0,1,0),a).negate().add(pivot);
    }
  }
  for(const c of plan.curtains){
    if(c.value===c.goal)continue;
    shadowsDirty=true;
    c.value+=T.MathUtils.clamp(c.goal-c.value,-dt,dt);
    const sx=1+c.value*(c.width/46.9-1);
    for(const obj of actionObjects(c.id)){
      obj.scale.x=sx;
      obj.position.x=(c.x-500)/plan.scale*(1-sx);
    }
  }
  if(shadowsDirty){
    // The bake excludes moving panels. Their soft floor contacts follow the
    // exact segments used for collisions and the animated fabric widths.
    // Door leaves 5 and 6 open into the corridor, admitting borrowed light.
    shared.wetDoors.value.set(plan.doors[5].value,plan.doors[6].value);
    const edges=shared.dynamicEdges.value;
    plan.doors.forEach((d,i)=>edges[i].set(d.x,d.y,...doorEdge(d,d.value)));
    plan.curtains.forEach((c,i)=>{
      const width=46.9+(c.width-46.9)*c.value;
      edges[plan.doors.length+i].set(c.x,c.y,-c.sign*width,0);
    });
  }
  const end=Number(day);
  if(shared.day.value!==end){
    const next=T.MathUtils.damp(shared.day.value,end,4,dt);
    shared.day.value=Math.abs(next-end)<.001?end:next;
    paintDirty=true;
  }
  curtainPairs.forEach(([a,b],i)=>shared.openings.value.setComponent(i,1-(a.value+b.value)/2));
}
let timer;
function notice(s){
  clearTimeout(timer);
  $('tip').hidden=false;
  $('tip').textContent=s;
  timer=setTimeout(()=>$('tip').hidden=true,2200);
}
function setLights(indices,on){
  for(const i of indices){
    switches.value[i]=Number(on);
    if(i<plan.lights.length)lamp(i,on);
  }
  // Legacy emitters merged in the base model take the mean of their actual bulbs.
  for(const [base,ids] of [[7,[7,11,12]],[8,[8,49]]])
    shared.bulbs.value[base]=ids.reduce((a,i)=>a+switches.value[i],0)/ids.length;
  const first=switches.value[21];
  shared.salonUniform.value=switches.value.subarray(21,36).every(v=>v===first)?first:-1;
  lights=switches.value.some(Boolean);
  shared.light.value=Number(lights);
  $('lights').classList.toggle('active',!lights);
  $('lights').ariaLabel=$('lights').title=lights?'Выключить весь свет':'Включить весь свет';
  repaint();
  if(modal.open)draw();
}
function lamp(index,on){
  repaint();
  plan.lights[index].on=on;
  for(const obj of actionObjects('lamp'+index)){
    obj.material.uniforms.power.value=Number(on);
  }
  shared.bulbs.value[index]=Number(on);
  if(index===0)shared.salonLamp.value=Number(on);
}
function activate(id){
  wake();
  if(id.startsWith('door')){
    const d=plan.doors.find(v=>v.id===id);
    d.goal=1-d.goal;
  }else if(id.startsWith('lamp')){
    const i=Number(id.slice(4));
    setLights([i],!switches.value[i]);
    notice(circuits[i][1]+(switches.value[i]?' · вкл':' · выкл'));
  }else if(id.startsWith('fold')||id==='sheers'){
    const pair=curtainPairs.find(group=>group.some(c=>c.id===id))||
      curtainPairs.reduce((a,b)=>{
        const distance=([l,r])=>Math.hypot((l.x+r.x)/2-player[0],l.y-player[1]);
        return distance(a)<distance(b)?a:b;
      });
    const goal=1-pair[0].goal;
    for(const f of pair)f.goal=goal;
  }else if(id==='television'){
    shared.television.value=1-shared.television.value;
    repaint();
  }
}
let pick,adapter='';
function identifyGPU(){
  const gl=renderer.getContext();
  const ext=gl.getExtension('WEBGL_debug_renderer_info');
  adapter=(ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER))||'Не указан браузером';
}
function target(x,y){
  cursor.set(2*x/innerWidth-1,1-2*y/innerHeight);
  ray.setFromCamera(cursor,camera);
  return pick?pick(ray):undefined;
}
function action(hit){
  if(!hit)return null;
  const light=switchAt(hit);
  if(light>=0&&light<circuits.length)return 'lamp'+light;
  const id=hit.object.userData.action;
  return id&&!['static','roof'].includes(id)?id:null;
}
const marks=new T.Group();
scene.add(marks);
function clearMeasure(){
  repaint();
  firstPoint=null;
  for(const child of marks.children){child.geometry.dispose();child.material.dispose();}
  marks.clear();
  $('length').textContent='Укажите первую точку';
}
function measure(point){
  repaint();
  if(!firstPoint)clearMeasure();
  const dot=new T.Mesh(new T.SphereGeometry(.018),new T.MeshBasicMaterial({color:0xf8be68,depthTest:false}));
  dot.position.copy(point);
  dot.renderOrder=5;
  marks.add(dot);
  if(!firstPoint){
    firstPoint=point.clone();
    $('length').textContent='Укажите вторую точку';
  }else{
    const line=new T.Line(new T.BufferGeometry().setFromPoints([firstPoint,point]),new T.LineBasicMaterial({color:0xffffff,depthTest:false}));
    line.renderOrder=4;
    marks.add(line);
    $('length').textContent='≈ '+firstPoint.distanceTo(point).toFixed(2).replace('.',',')+' м';
    firstPoint=null;
  }
}
function tap(x,y){
  const hit=target(x,y);
  if(!hit)return;
  if(measuring){measure(hit.point);return;}
  if(overhead){
    const px=hit.point.x*plan.scale+500,py=hit.point.z*plan.scale+1174;
    const room=rooms.slice().reverse().find(r=>at(px,py,r[5]));
    if(room)enter(room);
    return;
  }
  const id=action(hit);
  if(id)activate(id);
}
function reset(){
  keys.clear();
  fingers.clear();pinch=null;
  drag=joystick=null;
  movement.set(0,0);
  $('stick').firstElementChild.style.transform='';
}
addEventListener('blur',reset);
document.addEventListener('visibilitychange',reset);
addEventListener('keydown',e=>{
  if(modal.open)return;
  if(e.code==='Escape'&&measuring)$('ruler').click();
  if(e.code==='Escape'&&overhead){selectView(lastInterior);return;}
  if(e.code==='KeyE'&&!overhead&&!e.repeat&&model){
    const id=action(target(innerWidth/2,innerHeight/2));
    if(id)activate(id);
  }
  keys.add(e.code);
  wake();
});
addEventListener('keyup',e=>keys.delete(e.code));
// The canvas handles taps and drags via pointer events. Consume the native
// touch gesture here so it cannot swallow a toolbar tap just after a swipe.
canvas.addEventListener('touchstart',e=>e.preventDefault(),{passive:false});
canvas.onpointerdown=e=>{
  if(e.button!==0)return;
  if(overhead&&e.pointerType==='touch'){
    if(fingers.size>=2)return;
    fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(fingers.size===2){
      canvas.setPointerCapture(e.pointerId);
      const {x,y,span}=pair();
      pinch={span,zoom,u:left+x/zoom,v:topOffset+y/zoom};
      drag=null;
      return;
    }
  }
  if(drag)return;
  canvas.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch,azimuth,elevation,turned:false};
};
let hoverFrame=0,mouseX,mouseY;
function hover(){
  hoverFrame=0;
  if(!ready||drag||modal.open||document.hidden)return;
  canvas.style.cursor=measuring?'crosshair':overhead?'grab':action(target(mouseX,mouseY))?'pointer':'grab';
}
canvas.onpointermove=e=>{
  if(fingers.has(e.pointerId)){
    fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pinch){
      const {x,y,span}=pair();
      zoomAt(pinch.zoom*span/pinch.span,x,y,pinch.u,pinch.v);
      return;
    }
  }
  if(!drag||drag.id!==e.pointerId){
    if(e.pointerType==='mouse'&&!drag){
      mouseX=e.clientX;mouseY=e.clientY;
      if(!hoverFrame)hoverFrame=requestAnimationFrame(hover);
    }
    return;
  }
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(Math.hypot(dx,dy)>4)drag.turned=true;
  if(!drag.turned)return;
  wake();
  if(overhead){
    azimuth=drag.azimuth-dx*4/innerWidth;
    if(view==='doll')elevation=T.MathUtils.clamp(drag.elevation+dy*2/innerHeight,.45,1.52);
    return;
  }
  const gain=-3.1/Math.max(590,innerWidth);
  yaw=drag.yaw+dx*gain;
  pitch=T.MathUtils.clamp(drag.pitch+dy*gain,-1.42,1.42);
};
function releasePointer(e){
  if(fingers.delete(e.pointerId)&&pinch){
    pinch=null;
    // Continue rotation smoothly if one finger remains. Never interpret it as a tap.
    for(const [id,{x,y}] of fingers)drag={id,x,y,yaw,pitch,azimuth,elevation,turned:true};
    return;
  }
  if(drag?.id!==e.pointerId)return;
  const activate=e.type==='pointerup'&&!drag.turned;
  drag=null;
  if(activate)tap(e.clientX,e.clientY);
}
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=releasePointer;
const stick=$('stick');
stick.onpointerdown=e=>{
  joystick=e.pointerId;
  stick.setPointerCapture(joystick);
  stick.onpointermove(e);
};
stick.onpointermove=e=>{
  if(e.pointerId!==joystick)return;
  wake();
  const r=stick.getBoundingClientRect();
  movement.set((e.clientX-r.left-r.width/2)/33,(e.clientY-r.top-r.height/2)/33).clampLength(0,1);
  stick.firstElementChild.style.transform='translate('+movement.x*30+'px,'+movement.y*30+'px)';
};
stick.onpointerup=stick.onpointercancel=stick.onlostpointercapture=()=>{
  joystick=null;movement.set(0,0);stick.firstElementChild.style.transform='';
};
function show(title){
  reset();
  $('title').textContent=title;
  content.replaceChildren();
  modal.showModal();
}
function enter(room){
  if(overhead)selectView(lastInterior);
  player=[room[2],room[3]];
  yaw=room[4];
  pitch=room===rooms[7]||room===rooms[8]?-.36:room===rooms[9]||room===rooms[3]?-.22:-.12;
  clearMeasure();
  modal.close();
  orient();
}
$('rooms').onclick=()=>{
  show('Перейти в комнату');
  for(const room of rooms){
    const row=document.createElement('button');
    row.innerHTML=room[0]+'<span>'+room[1]+' м²</span>';
    if(room===currentRoom())row.className='active';
    row.onclick=()=>enter(room);
    content.append(row);
  }
};
$('plan').onclick=()=>{
  show('План квартиры');
  const map=document.createElement('canvas');
  map.width=972;map.height=1460;
  const ctx=map.getContext('2d');
  ctx.translate(-190,-600);
  for(const room of rooms){
    const [l,t,r,b]=room[5];
    ctx.fillStyle=room===currentRoom()?'#ebceaf':'#ede6da';
    ctx.fillRect(l,t,r-l,b-t);
  }
  ctx.fillStyle='#cfc2b1';
  for(const [l,t,r,b] of plan.furniture)ctx.fillRect(l,t,r-l,b-t);
  for(const [x,y,r] of plan.circles||[]){
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  }
  ctx.fillStyle='#504339';
  for(const [l,t,r,b] of plan.walls)ctx.fillRect(l,t,r-l,b-t);
  ctx.textAlign='center';ctx.font='bold 29px Arial';
  for(const [i,room] of rooms.entries()){
    const [l,t,r,b]=room[5];
    const x=i===4?551:(r+l)/2;
    const y=i===4?1340:i===5?1430:(t+b)/2;
    ctx.fillText(room[0],x,y,i===4?176:r-l-18);
  }
  if(!overhead){
    ctx.translate(...player);ctx.rotate(-yaw);
    ctx.beginPath();ctx.moveTo(0,-44);ctx.lineTo(24,25);ctx.lineTo(0,15);ctx.lineTo(-24,25);ctx.closePath();
    ctx.fillStyle='#a6491b';ctx.strokeStyle='#fff';ctx.lineWidth=7;ctx.stroke();ctx.fill();
  }
  map.onclick=e=>{
    const r=map.getBoundingClientRect();
    const k=Math.min(r.width/map.width,r.height/map.height);
    const x=(e.clientX-r.left-r.width/2)/k+map.width/2+190;
    const y=(e.clientY-r.top-r.height/2)/k+map.height/2+600;
    const room=rooms.slice().reverse().find(r=>at(x,y,r[5]));
    if(room)enter(room);
  };
  content.append(map);
  content.insertAdjacentHTML('beforeend','<p>Нажмите на комнату для перехода. План восстановлен по буклету застройщика.</p>');
};
$('help').onclick=()=>{
  show('Как осмотреть квартиру');
  content.innerHTML='<p><b>На компьютере.</b> Ходьба — WASD или стрелки. Зажмите левую кнопку мыши и потяните, чтобы осмотреться.</p><p><b>На телефоне.</b> Левый джойстик управляет шагом. Свайп вправо поворачивает взгляд вправо, вверх — вверх.</p><p>Нажмите на дверь, шторы, телевизор или светильник. Солнце меняет время суток, лампочка включает и выключает весь свет. Кнопка с ползунками открывает отдельные выключатели в каждой комнате.</p><p>В меню «Вид» доступны широкий обзор, прогулка, кукольный домик и вид сверху. Вращайте макет одним пальцем. Разведите два пальца для увеличения, сдвиньте оба для перемещения. Колёсико и кнопки − и + меняют масштаб. Нажмите на значение масштаба, чтобы увидеть всю квартиру. Нажмите на комнату, чтобы войти.</p><p>«План» и название комнаты позволяют перейти в любую точку маршрута. Для замера выберите две точки на поверхностях.</p><p>Интерьер по мотивам планировки Arena Towers. Вид из окон условный, этаж и соседние здания показаны для примера. Размеры восстановлены по площадям и пропорциям, для заказа мебели нужен обмер.</p>';
  const credit=document.createElement('p');
  const licenses=document.createElement('a');
  licenses.href='living/kitchen-assets/NOTICE.txt';
  licenses.target='_blank';licenses.rel='noopener';
  licenses.textContent='Авторы моделей кухни и лицензии';
  credit.append(licenses);content.append(credit);
  const gl=renderer.getContext();
  const info=document.createElement('p');
  info.textContent='Графика этой вкладки · '+adapter+' · '+gl.drawingBufferWidth+' × '+gl.drawingBufferHeight+' · 20261221-r8';
  info.style.cssText='border-top:1px solid #d9d1c7;padding-top:12px;font-size:13px;overflow-wrap:anywhere';
  content.prepend(info);
};
$('close').onclick=()=>modal.close();
modal.onclick=e=>{if(e.target===modal)modal.close();};
$('time').onclick=()=>{
  day=!day;
  wake();
  $('time').innerHTML=icon(day?'sun':'moon');
  $('time').ariaLabel=$('time').title=day?'Включить вечер':'Включить день';
  notice(day?'День':'Вечер');
};
$('circuits').onclick=()=>{
  if(!ready)return;
  show('Освещение');
  panel(content,rooms,rooms.indexOf(currentRoom()),setLights);
};
$('lights').onclick=()=>{
  if(!ready)return;
  setLights(circuits.map((_,i)=>i),!lights);
  notice(lights?'Свет включён':'Свет выключен');
};
$('use').onclick=()=>{if(viewTarget)activate(viewTarget);};
$('use').ariaLabel='Взаимодействовать';
$('ruler').onclick=()=>{
  measuring=!measuring;
  clearMeasure();
  $('measurement').hidden=!measuring;
  $('ruler').classList.toggle('active',measuring);
  document.body.classList.toggle('measuring',measuring);
  canvas.style.cursor=measuring?'crosshair':'grab';
  $('tip').hidden=true;
};
$('clear').onclick=clearMeasure;
$('expand').hidden=!document.fullscreenEnabled;
$('expand').onclick=async()=>{
  if(document.fullscreenElement)await document.exitFullscreen();
  else await document.documentElement.requestFullscreen();
};
const coarse=matchMedia('(pointer:coarse)');
let continuing=false,lastFrame=0;
// Three r170: use the two existing half-float targets as a ping-pong pair.
// Reject hits across silhouettes and let samples follow a sloping wall.
function configureShadows(pass){
  const filter=pass.pdMaterial;
  filter.uniforms.axis={value:new T.Vector2()};
  filter.fragmentShader=`
    varying vec2 vUv;
    uniform sampler2D tDiffuse,tNormal,tDepth;
    uniform mat4 cameraProjectionMatrixInverse;
    uniform vec2 resolution,axis;
    vec3 positionAt(vec2 uv,float depth){
      vec4 p=cameraProjectionMatrixInverse*vec4(uv*2.-1.,depth*2.-1.,1.);
      return p.xyz/p.w;
    }
    void main(){
      float depth=texture2D(tDepth,vUv).x;
      if(depth>=1.){gl_FragColor=vec4(1.);return;}
      vec3 center=positionAt(vUv,depth);
      vec3 n=normalize(texture2D(tNormal,vUv).xyz*2.-1.);
      float sum=texture2D(tDiffuse,vUv).r, weight=1.;
      for(int i=-4;i<=4;i++){
        if(i==0) continue;
        vec2 uv=vUv+axis*float(i)/resolution;
        vec3 neighbor=positionAt(uv,texture2D(tDepth,uv).x);
        vec3 normal=texture2D(tNormal,uv).xyz*2.-1.;
        float plane=abs(dot(neighbor-center,n));
        float w=exp(-.115*float(i*i))*smoothstep(.55,.97,dot(normal,n))
                *(1.-smoothstep(.008,.055,plane));
        sum+=w*texture2D(tDiffuse,uv).r;
        weight+=w;
      }
      gl_FragColor=vec4(vec3(sum/weight),1.);
    }`;
  shared.occlusion.value=pass.gtaoRenderTarget.texture;
}
function renderShadows(pass){
  const filter=pass.pdMaterial;
  filter.uniforms.axis.value.set(1,0);
  filter.uniforms.tDiffuse.value=pass.gtaoRenderTarget.texture;
  pass.render(renderer);
  filter.uniforms.axis.value.set(0,1);
  filter.uniforms.tDiffuse.value=pass.pdRenderTarget.texture;
  pass.renderPass(renderer,filter,pass.gtaoRenderTarget,0xffffff,1);
}
// Test each panel against the camera and actual openings. Several panels can
// be visible together. Keep their off-axis views independent across thresholds.
const mirrorCamera=new T.PerspectiveCamera();
const mirrorFrustum=new T.Frustum(),clipMatrix=new T.Matrix4();
const eyeOffset=new T.Vector3(),sightRay=new T.Ray(),hitPoint=new T.Vector3(),aim=new T.Vector3();
let panels;
function setupPanels(){
  panels=[];
  // Slot -1 is the hall mirror used by passage.js. Other faces are on X walls.
  for(const [slot,x,y,h,w,height] of [
    [0,802.85,890,1.32,132,.82],[-1,540,1419.25,1.635,78,1.47],
    [1,797.45,1384,1.165,62,2.01],[2,1081.6,1512,1.615,67,1.03],[3,1081.6,1220,1.615,41,1.03]
  ]){
    const side=slot!==-1,p=toWorld(x,y,h),width=w/plan.scale;
    const right=side?new T.Vector3(0,0,-1):new T.Vector3(1,0,0);
    const normal=side?new T.Vector3(-1,0,0):new T.Vector3(0,0,-1);
    const bounds=new T.Box3().setFromCenterAndSize(p,new T.Vector3(side?.03:width,height,side?width:.03));
    panels.push({slot,p,right,normal,width,height,bounds,side});
  }
  shared.panelCenter.value.copy(panels[1].p);
}
let sightWalls;
function throughOpening(panel){
  // Test both edges and interior points to pick up a partial view through a door.
  if(!sightWalls)sightWalls=plan.walls.map(([l,t,r,b])=>new T.Box3(toWorld(l,t,-1),toWorld(r,b,4)));
  sightRay.origin.copy(camera.position);
  for(const offset of [0,-.495,.495,-.25,.25,-.375,.375]){
    aim.copy(panel.p).addScaledVector(panel.right,offset*panel.width);
    sightRay.direction.subVectors(aim,camera.position);
    const len=sightRay.direction.length();
    sightRay.direction.normalize();
    if(sightWalls.some(box=>sightRay.intersectBox(box,hitPoint)&&hitPoint.distanceTo(camera.position)<len-.015))continue;
    const dx=aim.x-camera.position.x,dz=aim.z-camera.position.z;
    const blocked=plan.doors.some(d=>{
      const [u,v]=doorEdge(d,d.value),den=dx*v-dz*u;
      if(Math.abs(den)<1e-6)return false;
      const a=(d.x-player[0])/plan.scale,b=(d.y-player[1])/plan.scale;
      const t=(a*v-b*u)/den,s=(a*dz-b*dx)*plan.scale/den;
      return t>0&&t<1&&s>=0&&s<=1;
    });
    if(!blocked)return true;
  }
  return false;
}
function reflectRoom(){
  shared.reflected.value=null;
  shared.panelSize.value.set(0,0);
  shared.sideMaps.value.fill(null);
  for(const v of shared.sidePanels.value)v.set(0,0,0,0);
  if(overhead)return;
  mirrorFrustum.setFromProjectionMatrix(clipMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  const visible=panels.filter(a=>mirrorFrustum.intersectsBox(a.bounds)&&
    eyeOffset.subVectors(camera.position,a.p).dot(a.normal)>.06&&throughOpening(a));
  // No recursive mirror sampling or framebuffer feedback during auxiliary passes.
  // Off-axis mirror projections depend on eye position, not view rotation.
  // Cache only an exact match. Rebind every visible texture even on a hit.
  const key=visible.length?[camera.position.x,camera.position.y,camera.position.z,
    shared.day.value,shared.television.value,switches.value.join(''),
    ...plan.doors.map(d=>d.value),...plan.curtains.map(c=>c.value)].join('|'):'';
  const viewport=shared.viewport.value,sx=viewport.x,sy=viewport.y;
  try{
    viewport.set(0,0);marks.visible=false;
    for(const a of visible){
      const {slot,p,right,normal,width,height,side}=a;
      const res=slot===0?(coarse.matches?224:352):(coarse.matches?448:768);
      if(a.rt&&a.rt.height===res&&a.pose===key)continue;
      if(!a.rt)a.rt=new T.WebGLRenderTarget(1,1,{depthBuffer:true});
      a.rt.setSize(Math.round(res*width/height),res);
      eyeOffset.subVectors(camera.position,p);
      // A slightly wider view in the mirrors, keeping the centre ray anchored.
      const factor=slot===0?1:.90;
      const distance=eyeOffset.dot(normal)*factor;
      mirrorCamera.position.copy(p).addScaledVector(eyeOffset,factor).addScaledVector(normal,-2*distance);
      mirrorCamera.rotation.set(0,side?Math.PI/2:0,0);
      const u=-eyeOffset.dot(right)*factor,v=-eyeOffset.y*factor;
      mirrorCamera.near=distance+.002;
      mirrorCamera.far=25;
      mirrorCamera.projectionMatrix.makePerspective(u-width/2,u+width/2,v+height/2,v-height/2,mirrorCamera.near,mirrorCamera.far);
      mirrorCamera.projectionMatrixInverse.copy(mirrorCamera.projectionMatrix).invert();
      mirrorCamera.updateMatrixWorld();
      renderer.setRenderTarget(a.rt);
      batches.begin(mirrorCamera,false);
      try{renderer.render(scene,mirrorCamera);}finally{batches.end();}
      a.pose=key;
    }
  }finally{
    renderer.setRenderTarget(null);marks.visible=true;viewport.set(sx,sy);
  }
  for(const {slot,p,width,height,rt} of visible){
    if(slot===-1){
      shared.reflected.value=rt.texture;shared.panelSize.value.set(width,height);
    }else{
      shared.sideMaps.value[slot]=rt.texture;
      shared.sidePanels.value[slot].set(p.z,p.y,width,height);
    }
  }
}
function draw(){
  if(bufferDirty)fitBuffer();
  // Reuse the current AO map until geometry, projection or pose changes.
  // Every moving frame gets a fresh map, including the first frame of a turn.
  const moved=shadowsDirty||!shadowCamera.equals(camera.matrixWorld);
  if(!moved&&!paintDirty)return;
  if(gtao&&moved){
    for(const obj of transparent)obj.visible=false;
    marks.visible=false;
    try{
      renderShadows(gtao);
    }finally{
      renderer.setRenderTarget(null);
      for(const obj of transparent)obj.visible=true;
      marks.visible=true;
    }
  }
  reflectRoom();
  const graded=!overhead&&[rooms[0],rooms[1],rooms[4],rooms[5]].includes(currentRoom());
  shell.visible=!overhead;
  if(!overhead)batches.begin(camera,true);
  try{film(scene,camera,graded,!overhead&&[rooms[2],rooms[3]].includes(currentRoom()));}
  finally{shell.visible=false;if(!overhead)batches.end();}
  shadowCamera.copy(camera.matrixWorld);
  shadowsDirty=paintDirty=false;
}
const moveCodes=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'];
function frame(now){
  queued=false;
  const elapsed=Math.max(0,(now-lastFrame)/1000);
  lastFrame=now;
  const active=continuing||elapsed<.15;
  const dt=active?Math.min(.05,elapsed):1/60;
  continuing=false;
  if(!modal.open){
    const walking=!overhead&&(movement.lengthSq()>0||moveCodes.some(code=>keys.has(code)));
    if(walking)walk(dt);
    orient();
    animate(dt);
    if(!overhead&&coarse.matches){
      viewTarget=action(target(innerWidth/2,innerHeight/2));
      $('use').hidden=!viewTarget||measuring;
    }
    draw();
    if(walking||shared.day.value!==Number(day)||
       plan.doors.some(d=>d.goal!==d.value)||plan.curtains.some(c=>c.goal!==c.value)){
      continuing=true;
      wake();
    }
  }
}
// Static orthographic depth from the sun. The camera and hardware filtering
// stay fixed in world space while the viewer moves. The moving curtain masks
// are applied separately in the material, so they never need another pass.
const sunCamera=new T.OrthographicCamera(-5.9,5.9,3.35,-3.35,.1,26);
let daylightMap;
function captureSun(){
  const focus=new T.Vector3(1.93,1.23,-3.44);
  const w=coarse.matches?1152:1536,h=coarse.matches?654:872;
  if(!daylightMap){
    const depth=new T.DepthTexture(w,h,T.UnsignedIntType);
    depth.compareFunction=T.LessEqualCompare;
    depth.minFilter=depth.magFilter=T.LinearFilter;
    daylightMap=new T.WebGLRenderTarget(w,h,{depthTexture:depth,format:T.RedFormat});
  }
  sunCamera.position.copy(focus).addScaledVector(shared.sunVector.value,13);
  sunCamera.lookAt(focus);
  sunCamera.updateMatrixWorld();
  shared.sunMatrix.value.multiplyMatrices(sunCamera.projectionMatrix,sunCamera.matrixWorldInverse);
  const hidden=[];
  model.traverse(obj=>{
    if(!obj.isMesh||!obj.visible)return;
    const {finish,action}=obj.userData;
    if(!['static','roof','television'].includes(action)||['view','glass','water'].includes(finish)){
      hidden.push(obj);
      obj.visible=false;
    }
  });
  const depthOnly=new T.MeshDepthMaterial({side:T.DoubleSide,colorWrite:false});
  const roof=actionObjects('roof').filter(obj=>!obj.visible);
  try{
    for(const obj of roof)obj.visible=true;
    scene.overrideMaterial=depthOnly;
    marks.visible=false;
    renderer.setRenderTarget(daylightMap);
    renderer.render(scene,sunCamera);
    shared.sunDepth.value=daylightMap.depthTexture;
  }finally{
    renderer.setRenderTarget(null);
    scene.overrideMaterial=null;
    for(const obj of hidden)obj.visible=true;
    for(const obj of roof)obj.visible=false;
    marks.visible=true;
    depthOnly.dispose();
  }
}
async function run(){
  renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
  renderer.setClearColor(0xc0b5a9);
  identifyGPU();
  addEventListener('resize',resize);
  resize();
  const advance=()=>$('progress').value++;
  const response=await fetch('plan.json?v=20261221-r2');
  if(!response.ok)throw Error('Не загрузился план');
  plan=await response.json();
  advance();
  plan.circles.push([771,1104,18]);
  plan.furniture.push([692,690,783,759],[532,714,570,752]);plan.lights[0].z=.958;
  furnishPlan(plan);
  // The remodel moved the reading lamps to the back of the two bunk niches.
  Object.assign(plan.lights[3],{x:1074,y:1791,z:1.01});
  Object.assign(plan.lights[4],{x:1074,y:1791,z:2.16});
  obstacles=[...plan.walls,...plan.furniture,[811,1359,823,1383],[811,1550,823,1574],[678,1280,784,1288],[811,1434,818,1500]];
  setCeilingLightPositions(plan);
  const context=renderer.getContext();
  const maxSize=context.getParameter(context.MAX_3D_TEXTURE_SIZE);
  const [gltf,colors,salon,diningAssets,workside]=await Promise.all([
    new GLTFLoader().loadAsync('arena.glb?v=20261221-r2'),
    surfaces(plan,advance,maxSize),prepareSalon(),loadDiningAssets(),loadWorkside()
  ]);
  model=gltf.scene;
  shared=colors.common;film=makeGrade(renderer,shared);
  shared.salonUniform={value:1};shared.salonLamp={value:1};shared.panorama={value:salon.skyline};
  insertSalon(model,salon.geometry);
  entry(model,plan,shared,salon.entryMaps);
  installPassage(model,plan,shared,salon.entryMaps);
  installLoggiaDoor(model,plan,shared);
  installKitchen(model,shared,salon.entryMaps,diningAssets,workside);
  installBedroom(model,shared,salon.entryMaps);
  installRooms(model);
  addTowels(model,shared);
  installCeilingFixtures(model,shared);
  // The loggia is deliberately unchanged by the lighting pass.
  {
    const [x,y]=[365,731];
    const shade=new T.Mesh(new T.CylinderGeometry(.183,.178,.064,48),colors.material('led','roof'));
    shade.position.copy(toWorld(x,y,2.766));
    shade.userData={finish:'ceilingLamp',action:'roof',custom:true};
    model.add(shade);
  }
  setupPanels();
  model.traverse(obj=>{
    if(!obj.isMesh)return;
    const {action,finish}=obj.userData;
    if(!obj.userData.custom)obj.material=obj.userData.salon?salon.build(obj,shared):colors.material(finish,action);
    if(obj.material.transparent)transparent.push(obj);
    if(!interactive.has(action))interactive.set(action,[]);
    interactive.get(action).push(obj);
  });
  decorate(model,shared,salon.build);
  scene.add(model);
  pick=makePicker(model);
  captureSun();
  salon.reflect(renderer,scene);
  canvas.addEventListener('webglcontextrestored',()=>{for(const a of panels||[])a.pose=null;salon.reflect(renderer,scene);refresh()});
  canvas.addEventListener('webglcontextrestored',captureSun);
  shared.floorMask.value=colors.contactMap(plan,model);
  shell=depthShell(model,o=>['static','roof','television'].includes(o.userData.action));
  scene.add(shell);
  // The last four collision rectangles are window sills (arena.py).
  // Keep openings, reveals, glass, moving doors and curtains out of the wall list.
  const walls=plan.walls.slice(0,-4).map(([l,t,r,b])=>{
    const a=toWorld(l,t),z=toWorld(r,b),axis=r-l<b-t?'x':'z',along=axis==='x'?'z':'x';
    return {axis,along,at:(a[axis]+z[axis])/2,lo:a[along]+.035,hi:z[along]-.035,bottom:0,top:plan.height};
  });
  batches=interiorBatches(model,scene,{eligible:o=>o.userData.action==='static',walls});
  // Only the fallback needs a normal pass, GTAO and two denoising passes.
  if(!shared.baked.value&&(renderer.extensions.has('EXT_color_buffer_float')||
     renderer.extensions.has('EXT_color_buffer_half_float'))){
    try{
      const {GTAOPass}=await import('../vendor/postprocessing/GTAOPass.js');
      const pass=new GTAOPass(scene,camera,1,1);
      pass.output=GTAOPass.OUTPUT.Off;
      pass.updateGtaoMaterial({radius:.38,thickness:.65,distanceExponent:1.55,samples:9});
      configureShadows(pass);
      gtao=pass;
    }catch(error){
      // Even if both optional resources are unavailable, keep floor contacts.
      console.warn('Резервное затенение недоступно',error);
    }
  }
  resize();
  plan.doors.forEach(d=>{
    d.value=0;d.goal=['door2','door3'].includes(d.id)?0:Number(d.opened);
  });
  plan.curtains.forEach(c=>{c.value=c.goal=0;});
  curtainPairs=[0,2,4].map(i=>plan.curtains.slice(i,i+2));
  plan.lights.forEach((l,i)=>lamp(i,true));
  animate(1);orient();advance();
  $('stage').textContent='Готовим освещение';
  await new Promise(resolve=>requestAnimationFrame(resolve));
  draw();
  // WebGL commands are asynchronous. Let the GPU finish before accepting input.
  if(!context.isContextLost()){
    const fence=context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE,0);
    if(fence){
      context.flush();
      try{
        while(!context.isContextLost()&&context.clientWaitSync(fence,0,0)===context.TIMEOUT_EXPIRED)
          await new Promise(resolve=>requestAnimationFrame(resolve));
      }finally{context.deleteSync(fence);}
    }
  }
  await new Promise(resolve=>requestAnimationFrame(resolve));
  if(bufferDirty||paintDirty||shadowsDirty)draw();
  $('boot').hidden=true;
  ready=true;
  wake();
  colors.loadStone().then(changed=>{
    if(changed){
      repaint();
    }
  });
}
run().catch(err=>{
  console.error(err);
  $('stage').textContent='Не удалось открыть 3D. Проверьте WebGL и обновите страницу.';
  $('progress').hidden=true;
});
