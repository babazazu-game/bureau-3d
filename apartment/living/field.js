import * as T from 'three';

// Each Z slab contains a separate room. RGBA stores the visible fractions of
// the window, two local sources, and the unoccluded neighbourhood.
export async function lightField(){
  const W=72,H=120,D=192;
  try{
    const r=await fetch('living/indirect.bin?v=20261221-r7',{signal:AbortSignal.timeout(12000)});
    if(!r.ok)throw Error('HTTP '+r.status);
    const raw=await new Response(r.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
    if(raw.byteLength!==W*H*D*4)throw Error('Unexpected grid size');
    const map=new T.Data3DTexture(new Uint8Array(raw),W,H,D);
    map.format=T.RGBAFormat;map.minFilter=map.magFilter=T.LinearFilter;
    map.unpackAlignment=1;map.needsUpdate=true;
    return map;
  }catch(e){
    console.warn('Дополнительные тени недоступны',e);
    const map=new T.Data3DTexture(new Uint8Array([205,205,205,216]),1,1,1);
    map.format=T.RGBAFormat;map.needsUpdate=true;return map;
  }
}
export const probeGL=`
 uniform highp sampler3D roomRadiance;
 vec4 probeRoom(vec3 w,vec3 n,int room){
   vec2 low=room==0?vec2(816.,660.):room==1?vec2(806.,1650.):vec2(229.,789.);
   vec3 s=(w+n*.069).xzy*90.+vec3(500.,1174.,0.);
   vec3 uv=clamp((s-vec3(low,0.))/vec3(288.,480.,256.),vec3(.009),vec3(.991));
   uv.z=(uv.z+float(room))/3.;
   return texture(roomRadiance,uv);
 }
`;
