import * as T from 'three';

// Local-space index. Rigid transforms (doors and curtains) change the ray,
// never the triangles. Preserve original vertex indices for switchAt().
export function makePicker(root){
  const entries=[],inverse=new T.Matrix4(),local=new T.Ray();
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),hit=new T.Vector3();
  const index=new WeakMap();
  function build(g){
    if(index.has(g))return index.get(g);
    const p=g.attributes.position,ix=g.index;
    const count=Math.floor((ix?ix.count:p.count)/3);
    const ids=new Uint32Array(count),centres=new Float32Array(count*3);
    const at=i=>ix?ix.getX(i):i;
    for(let i=0;i<count;i++){
      ids[i]=i;
      a.fromBufferAttribute(p,at(i*3));b.fromBufferAttribute(p,at(i*3+1));c.fromBufferAttribute(p,at(i*3+2));
      a.add(b).add(c).multiplyScalar(1/3).toArray(centres,i*3);
    }
    function split(start,end,depth){
      const box=new T.Box3(),node={box,start,end};
      if(end-start>36&&depth<26){
        for(let j=start;j<end;j++)box.expandByPoint(a.fromArray(centres,ids[j]*3));
        const dim=box.getSize(b),axis=dim.x>=dim.y&&dim.x>=dim.z?0:dim.y>=dim.z?1:2;
        const pivot=box.getCenter(a).getComponent(axis);
        let mid=start;
        for(let j=start;j<end;j++)if(centres[3*ids[j]+axis]<pivot){
          const tmp=ids[mid];ids[mid++]=ids[j];ids[j]=tmp;
        }
        if(mid>start&&mid<end){
          node.left=split(start,mid,depth+1);node.right=split(mid,end,depth+1);
          box.copy(node.left.box).union(node.right.box);
          return node;
        }
      }
      for(let j=start;j<end;j++)for(let i=3*ids[j];i<3*ids[j]+3;i++)
        box.expandByPoint(a.fromBufferAttribute(p,at(i)));
      return node;
    }
    const data={tree:split(0,count,0),ids,p,ix};
    index.set(g,data);return data;
  }
  root.traverse(o=>{
    if(!o.isMesh)return;
    const g=o.geometry;
    if(o.isInstancedMesh||o.isSkinnedMesh||o.morphTargetInfluences||Array.isArray(o.material)||g.drawRange.count!==Infinity)
      entries.push({o});
    else entries.push({o,...build(g)});
  });
  let best,dist,current;
  function test(node){
    if(!local.intersectsBox(node.box))return;
    if(node.left){test(node.left);test(node.right);return;}
    const {o,p,ids,ix}=current,side=o.material.side;
    for(let k=node.start;k<node.end;k++){
      const i=ids[k]*3,ia=ix?ix.getX(i):i,ib=ix?ix.getX(i+1):i+1,ic=ix?ix.getX(i+2):i+2;
      a.fromBufferAttribute(p,ia);b.fromBufferAttribute(p,ib);c.fromBufferAttribute(p,ic);
      const r=side===T.BackSide?local.intersectTriangle(c,b,a,true,hit):local.intersectTriangle(a,b,c,side!==T.DoubleSide,hit);
      if(!r)continue;
      hit.applyMatrix4(o.matrixWorld);
      const d=hit.distanceTo(world.origin);
      if(d<dist){dist=d;best={object:o,point:hit.clone(),face:{a:ia,b:ib,c:ic},faceIndex:ids[k],distance:d};}
    }
  }
  let world;
  return caster=>{
    best=undefined;dist=Infinity;world=caster.ray;
    for(const entry of entries){
      const {o,tree}=entry;
      if(!o.visible||!o.layers.test(caster.layers))continue;
      if(!tree){
        const h=caster.intersectObject(o,false)[0];
        if(h&&h.distance<dist){best=h;dist=h.distance;}
        continue;
      }
      current=entry;
      local.copy(world).applyMatrix4(inverse.copy(o.matrixWorld).invert());
      test(tree);
    }
    return best;
  };
}
