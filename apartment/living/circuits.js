// One index per physical light. The first 11 indices still drive the GLB lamps.
// Keep the indices stable across the GLB and custom shader passes.
export const circuits=[
 [0,'Торшер'],[2,'Подвес у окна'],[2,'Подвес у двери'],[3,'Нижний ярус'],[3,'Верхний ярус'],
 [3,'Лампа левого стола'],[3,'Лампа правого стола'],[1,'Подвес по центру'],[4,'Большой подвес'],[8,'Потолочный свет'],[7,'Потолочный свет'],
 [1,'Подвес у гарнитура'],[1,'Подвес у стены'],[1,'Рабочая поверхность'],[1,'Панно · у лоджии'],[1,'Панно · у входа'],[1,'Свет над картиной'],
 ...[1,2,3,4].map(i=>[1,'Спот '+i+' от лоджии']),
 [0,'Подвес над диваном'],[0,'Верхний подвес'],[0,'Малый подвес'],
 [0,'Спот · окно слева'],[0,'Спот · окно справа'],[0,'Спот · вход слева'],[0,'Спот · вход справа'],
 [0,'Лента над диваном'],[0,'Лента над ТВ'],[0,'Карниз штор'],[0,'Под тумбой ТВ'],[0,'ТВ · у окна'],[0,'ТВ · у входа'],
 [0,'Бра со стороны дивана'],[0,'Бра со стороны ТВ'],[2,'Изголовье у окна'],[2,'Изголовье у двери'],
 ...[1,2,3,4,5,6].map(i=>[6,'Полка '+i+' снизу']),
 [8,'Зеркало'],[7,'Зеркало'],[4,'Зеркало'],[4,'Под консолью'],[4,'Картина'],[4,'Малый подвес'],
 [5,'Продольная лента'],[4,'Лента у гостиной'],[4,'Лента у картины'],[4,'Лента над консолью'],
 [5,'Бра у ванной'],[5,'Бра у детской'],
 ...['У спальни','У санузла','У ванной','У детской','У картины','У входа','У гардероба'].flatMap((s,i)=>[1,2].map(n=>[i<4?5:4,s+' · спот '+n])),
 [9,'Плафон'],[2,'Опаловый плафон'],[3,'Плафон-лепестки'],[7,'Дисплей стиральной машины'],
 [2,'Панно над кроватью'],[2,'Под консолью'],[2,'Лента у реек'],[2,'Над шкафом'],
 [9,'Бра у банкетки'],[6,'Зеркало в полный рост'],[7,'Подсветка над ванной'],[8,'Подсветка в душе']
];
export const switches={value:new Float32Array(circuits.length).fill(1)};
export const uniformCode='uniform float sw['+circuits.length+'];';
const spots=[[872,1230],[872,1354],[872,1478],[872,1602],[739,1231],[503,1351],[600,1351]];
// Resolve the visible hit only. No oversized invisible meshes between the eye and a door.
export function switchAt({object:o,point:p,face:f}){
 const {action:g,finish:k,salon}=o.userData;
 if(Number.isInteger(o.userData.circuit))return o.userData.circuit;
 const x=500+90*p.x,y=1174+90*p.z,h=p.y;
 const id=o.geometry.attributes.finishId?.getX(f.a);
 if(g==='lamp7')return x<406?11:x>440?12:7;
 if(g==='lamp8')return x<593?8:49;
 if(g.startsWith('lamp'))return Number(g.slice(4));
 if(g!=='static'&&g!=='roof')return -1;
 if(k==='bedroom'){
   if(x>831&&x<835&&Math.hypot((y-880)/90,h-1.878)<.61)return 74;
   if(id===5)return y>1100?77:x>1080?76:75;
 }
 if(k==='kitchen'){
   if(g==='roof'&&x<370)return 17+Math.round((y-865)/112);
   if(x>484&&h>2.6&&Math.abs(y-965)<30)return 16;
   if(x>487&&Math.abs(Math.abs(y-965)-74)<2)return y<965?14:15;
   if(x<289&&h>1.525&&h<1.59&&y>865)return 13;
 }
 if(k==='entry'&&h>1.13&&h<2.01&&y<1166&&Math.min(Math.abs(x-574),Math.abs(x-775))<8)return x<675?34:35;
 if(k==='passage'){
   if(g==='roof'&&id!==0){
     for(const [i,[a,b]] of spots.entries())if(Math.abs(x-a)<5.2&&Math.abs(y-b)<11)return 56+i*2+Number(y>b);
     if(id===14||id===3)return y>1290?(x>811?50:53):(y<1250?51:52);
   }
   if(x>813&&x<827&&h>1.12&&h<2.02&&Math.min(Math.abs(y-1371),Math.abs(y-1562))<9)return y<1465?54:55;
   if(x>492&&x<587&&y>1417&&h>.84&&h<2.44)return 46;
   if(x>465&&x<599&&y>1391&&h<.31)return 47;
   if(Math.abs(x-731)<34&&Math.abs(y-1271)<4&&Math.abs(h-2.12)<.05)return 48;
 }
 if(salon){
   if(g==='roof'&&h<2.54&&x>618&&x<705&&y>830&&y<912)return x<662?21:y>872?22:23;
   if(k==='led'||k==='smoke'||(k==='trim'&&g==='roof'&&y<704)){
     if(h<.3)return 31;
     if(y<705)return 30;
     if(x>805)return y<891?32:33;
     if(x<530||x>793)return x<660?28:29;
     return 24+Number(x>662)+2*Number(y>885);
   }
 }
 if(k==='mirror'&&x>795&&x<801&&y>1344)return 79;
 if((k==='mirror'||k==='led')&&x>1078&&y>1190)return y>1400?45:44;
 if(k==='led'&&x>826&&x<837&&y<1050)return y<880?36:37;
 if((k==='led'||k==='oak')&&x>680&&x<722&&y>1299&&y<1344&&h>.4)return Math.min(43,37+Math.round((h-.05)/.43));
 if((k==='led'||k==='ink')&&x>965&&x<989&&Math.abs(y-1443.4)<1.4&&h>.69&&h<.816)return 73;
 if(k==='ceilingLamp')return y>1600?72:x>800?71:70;
 return -1;
}
export function panel(content,rooms,roomIndex,toggle){
 const picker=document.createElement('select');
 picker.setAttribute('aria-label','Освещение комнаты');
 for(const [i,r] of rooms.entries())picker.add(new Option(r[0],String(i)));
 picker.value=String(roomIndex);
 const group=document.createElement('button'),list=document.createElement('div');
 const update=()=>{
   const visible=circuits.map((c,i)=>i).filter(i=>circuits[i][0]===+picker.value);
   const active=visible.filter(i=>switches.value[i]).length;
   group.textContent=active?'Выключить в комнате':'Включить в комнате';
   const count=document.createElement('span');count.textContent=active+' / '+visible.length;group.append(count);
   group.onclick=()=>{toggle(visible,!active);update()};
   for(const btn of list.children)btn.setAttribute('aria-checked',String(!!switches.value[btn.value]));
 };
 picker.onchange=()=>{
   list.replaceChildren();
   circuits.forEach(([room,name],i)=>{
     if(room!==+picker.value)return;
     const btn=document.createElement('button');
     btn.value=String(i);btn.textContent=name;btn.setAttribute('role','switch');
     btn.onclick=()=>{toggle([i],!switches.value[i]);update()};
     list.append(btn);
   });
   update();list.scrollTop=0;
 };
 list.className='light-list';group.className='light-room';picker.onchange();
 content.append(picker,group,list);
}
