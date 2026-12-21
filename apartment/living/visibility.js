import * as T from 'three';

// Choose the large, opaque triangles of a static interior once, and write
// depth before costly materials. The visible pass still draws the original
// meshes. Use the same vertex transforms for both passes to keep seams exact.
export function depthShell(root,eligible,minArea=.025){
 const shell=new T.Group(),cache=new Map();
 shell.name='Interior depth';shell.renderOrder=-100;
 root.updateWorldMatrix(true,true);
 const a=new T.Vector3(),b=a.clone(),c=a.clone();
 root.traverse(o=>{
   if(!o.isMesh||!o.visible||!eligible(o)||o.isSkinnedMesh||o.isInstancedMesh||o.morphTargetInfluences)return;
   const g=o.geometry,m=o.material;
   if(Array.isArray(m)||!m.depthWrite||!m.depthTest||m.transparent||m.alphaTest||m.polygonOffset||m.displacementMap||m.wireframe||
      g.drawRange.start!==0||Number.isFinite(g.drawRange.count))return;
   const p=g.attributes.position,index=g.index,ids=[];
   for(let i=0,n=index?index.count:p.count;i<n;i+=3){
     const u=index?index.getX(i):i,v=index?index.getX(i+1):i+1,w=index?index.getX(i+2):i+2;
     a.fromBufferAttribute(p,u);b.fromBufferAttribute(p,v);c.fromBufferAttribute(p,w);
     if(b.sub(a).cross(c.sub(a)).lengthSq()>4*minArea*minArea)ids.push(u,v,w);
   }
   if(!ids.length)return;
   const geo=new T.BufferGeometry();
   for(const [name,attribute] of Object.entries(g.attributes))geo.setAttribute(name,attribute);
   geo.setIndex(ids);
   const key=m.side+'|'+(m.vertexShader||'');
   if(!cache.has(key)){
     const props={side:m.side,colorWrite:false};
     cache.set(key,m.isShaderMaterial?new T.ShaderMaterial({...props,vertexShader:m.vertexShader,
       uniforms:m.uniforms,defines:m.defines,fragmentShader:'void main(){gl_FragColor=vec4(0.);}'}):new T.MeshBasicMaterial(props));
   }
   const mesh=new T.Mesh(geo,cache.get(key));
   mesh.matrixAutoUpdate=false;mesh.matrix.copy(o.matrixWorld);
   shell.add(mesh);
 });
 shell.visible=false;
 return shell;
}

// Pinhole camera, upright wall rectangles in world metres. A rectangle's
// shadow behind it is convex. Reject a complete box only if all four
// horizontal corners lie inside that SAME shadow and the height fits.
function hidden(box,eye,walls){
 const {min:a,max:b}=box;
 for(const w of walls){
   if(eye.y<w.bottom||eye.y>w.top||a.y<w.bottom||b.y>w.top)continue;
   const {axis:u,along:v,at,lo,hi}=w;
   if(eye[u]<at?a[u]<=at:b[u]>=at)continue;
   const k0=(at-eye[u])/(a[u]-eye[u]),k1=(at-eye[u])/(b[u]-eye[u]);
   const left=a[v]-eye[v],right=b[v]-eye[v];
   if(eye[v]+Math.min(k0*left,k1*left)>lo&&eye[v]+Math.max(k0*right,k1*right)<hi)return true;
 }
 return false;
}

export function interiorBatches(root,scene,{eligible,walls=[],cellSize=2.4}){
 const proxies=new T.Group(),sources=[],chunks=[];
 const frustum=new T.Frustum(),clip=new T.Matrix4();
 proxies.visible=false;
 root.updateWorldMatrix(true,true);
 root.traverse(o=>{
   if(!o.isMesh||!eligible(o)||o.material.transparent||Array.isArray(o.material)||o.isSkinnedMesh||o.isInstancedMesh||o.morphTargetInfluences)return;
   const g=o.geometry,p=g.attributes.position,ix=g.index,count=ix?ix.count:p.count;
   if(count<900||g.drawRange.start||Number.isFinite(g.drawRange.count))return;
   const groups=new Map(),centre=new T.Vector3();
   for(let i=0;i<count;i+=3){
     const a=ix?ix.getX(i):i,b=ix?ix.getX(i+1):i+1,c=ix?ix.getX(i+2):i+2;
     centre.set((p.getX(a)+p.getX(b)+p.getX(c))/3,0,(p.getZ(a)+p.getZ(b)+p.getZ(c))/3).applyMatrix4(o.matrixWorld);
     const id=Math.floor(centre.x/cellSize)*65536+Math.floor(centre.z/cellSize);
     if(!groups.has(id))groups.set(id,[]);
     groups.get(id).push(a,b,c);
   }
   sources.push(o);
   for(const ids of groups.values()){
     const part=new T.BufferGeometry(),box=new T.Box3();
     for(const [k,a] of Object.entries(g.attributes))part.setAttribute(k,a);
     part.setIndex(ids);
     for(const i of ids)box.expandByPoint(centre.fromBufferAttribute(p,i));
     box.applyMatrix4(o.matrixWorld).expandByScalar(.002);
     const mesh=new T.Mesh(part,o.material);
     mesh.frustumCulled=false;mesh.matrixAutoUpdate=false;mesh.matrix.copy(o.matrixWorld);
     mesh.renderOrder=o.renderOrder;
     proxies.add(mesh);
     chunks.push({mesh,box,o});
   }
 });
 scene.add(proxies);
 const saved=[];
 return {
   begin(camera,occlude){
     frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
     proxies.visible=true;
     for(const {mesh,box,o} of chunks)mesh.visible=o.visible&&frustum.intersectsBox(box)&&
       !(occlude&&hidden(box,camera.position,walls));
     for(const o of sources)if(o.visible){saved.push(o);o.visible=false}
   },
   end(){
     proxies.visible=false;
     for(const o of saved)o.visible=true;
     saved.length=0;
   }
 };
}
