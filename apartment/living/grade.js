// Room at Dawn film curve, adapted for the Three r170 tour. MIT, Leon Lin, see NOTICE.txt.
import * as T from 'three';
const AO_FS = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform sampler2D tDepth; uniform mat4 uProj; uniform mat4 uProjInv; uniform vec2 uRes; uniform float uRadius; uniform float uFrame; uniform float uNear; uniform float uFar;
vec3 viewPos(vec2 uv){ float d = texture2D(tDepth, uv).x; vec4 c = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return c.xyz / c.w; }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main(){
  float d0 = texture2D(tDepth, vUv).x;
  if (d0 >= 0.99999) { gl_FragColor = vec4(1.0); return; }
  vec3 P = viewPos(vUv);
  vec2 px = 1.0 / uRes;
  vec3 dxa = viewPos(vUv + vec2(px.x, 0.0)) - P, dxb = P - viewPos(vUv - vec2(px.x, 0.0));
  vec3 dya = viewPos(vUv + vec2(0.0, px.y)) - P, dyb = P - viewPos(vUv - vec2(0.0, px.y));
  vec3 dx = abs(dxa.z) < abs(dxb.z) ? dxa : dxb, dy = abs(dya.z) < abs(dyb.z) ? dya : dyb;
  vec3 N = normalize(cross(dx, dy));
  float n1 = ign(gl_FragCoord.xy + uFrame * 5.588238), n2 = ign(gl_FragCoord.yx * 1.37 + 31.7 + uFrame * 3.17);
  vec3 rv = normalize(vec3(cos(n1 * 6.2831853), sin(n1 * 6.2831853), 0.0));
  vec3 T = normalize(rv - N * dot(rv, N)), B = cross(N, T);
  float occ = 0.0, wsum = 0.0;
  // Rotate the tangent basis once. The 20 golden-angle taps remain fixed.
  vec3 U=T*rv.x+B*rv.y, V=B*rv.x-T*rv.y;
  vec2 focal=.5*vec2(uProj[0][0],uProj[1][1]);
  vec2 centre=.5-.5*uProj[2].xy;
  const int NS = 20;
  #pragma unroll_loop_start
  for ( int i = 0; i < 20; i ++ ) {
   {
    float fi = (float(UNROLLED_LOOP_INDEX) + n2) / float(NS);
    float a = float(UNROLLED_LOOP_INDEX) * 2.399963;
    float cz = sqrt(1.0 - fi * 0.92), sr = sqrt(1.0 - cz * cz);
    vec3 dir = (U*cos(a)+V*sin(a))*sr+N*cz;
    float rad = uRadius * mix(0.12, 1.0, fract(fi * 7.31 + n1) * fract(fi * 7.31 + n1));
    vec3 S = P + dir * rad + N * 0.004;
    vec2 suv=centre-focal*S.xy/S.z;
    float d=texture2D(tDepth,suv).x;
    float sz=uProjInv[3][2]/(uProjInv[2][3]*(d*2.-1.)+uProjInv[3][3]);
    cz*=float(all(greaterThanEqual(suv,vec2(0.)))&&all(lessThanEqual(suv,vec2(1.))));
    float diff = sz - S.z;                       // >0: geometry in front of the sample
    float range = smoothstep(0.0, 1.0, uRadius / max(1e-4, abs(P.z - sz)));
    occ += step(0.0025, diff) * range * cz; wsum += cz;
   }
  }
  #pragma unroll_loop_end
  float ao = 1.0 - occ / max(wsum, 1e-4);
  gl_FragColor = vec4(ao, min(-P.z*.12,1.), 0.0, 1.0);
}`;

const AOBLUR_FS = /* glsl */`
precision highp float;
varying vec2 vUv; uniform sampler2D tAO; uniform vec2 uDir;
void main(){
  vec4 c = texture2D(tAO, vUv); float z = c.y; float s = c.x, w = 1.0;
  for (int i = -3; i <= 3; i++) { if (i == 0) continue;
    vec4 t = texture2D(tAO, vUv + uDir * float(i) * 1.3);
    float k = exp(-abs(t.y - z) / (0.023 * z + 0.0035)) * (1.0 - abs(float(i)) * 0.18);
    s += t.x * k; w += k; }
  gl_FragColor = vec4(s / w, z, 0.0, 1.0);
}`;


export function makeGrade(renderer,common){
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1),size=new T.Vector2();
 const rt=new T.WebGLRenderTarget(2,2,{samples:4,generateMipmaps:true,minFilter:T.LinearMipMapLinearFilter});
 rt.depthTexture=new T.DepthTexture(2,2,T.UnsignedIntType);
 const ao1=new T.WebGLRenderTarget(2,2,{depthBuffer:false});
 const ao2=ao1.clone();
 const material=new T.ShaderMaterial({depthTest:false,depthWrite:false,
  uniforms:{mode:{value:2},tAO:{value:ao1.texture},tColor:{value:rt.texture},inSalon:{value:0},day:common.day,uRes:{value:size},lamp:common.light},
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`varying vec2 vUv;
   uniform sampler2D tColor,tAO;
   uniform float inSalon,mode;
   uniform vec2 uRes;
   uniform float day,lamp;
   float luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
   float uchi(float x, float P){
  const float a = 1.0, m = 0.22, l = 0.4, c = 1.33, b = 0.0;
  float l0 = ((P - m) * l) / a, S0 = m + l0, S1 = m + a * l0, C2 = (a * P) / (P - S1), CP = -C2 / P;
  float w0 = 1.0 - smoothstep(0.0, m, x), w2 = step(m + l0, x), w1 = 1.0 - w0 - w2;
  float T = m * pow(x / m, c) + b, Lc = m + a * (x - m), Sc = P - (P - S1) * exp(CP * (x - S0));
  return T * w0 + Lc * w1 + Sc * w2;
}
vec3 tonemap(vec3 c, float P){
  float l = max(luma(c), 1e-5), lt = uchi(l, P);
  vec3 byLum = c * (lt / l);
  vec3 byCh = vec3(uchi(c.r, P), uchi(c.g, P), uchi(c.b, P));
  vec3 o = mix(byLum, byCh, 0.55);
  // roll saturated highlights towards white instead of clipping to a primary
  float over = smoothstep(0.75 * P, 1.05 * P, max(o.r, max(o.g, o.b)));
  return mix(o, vec3(min(luma(o), P)), over * 0.6);
}

   vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
   vec3 glow(float level){
     vec3 h=textureLod(tColor,vUv,level).rgb;
     return h*smoothstep(.36,.85,luma(h));
   }
   void main(){
    vec3 c=texture2D(tColor,vUv).rgb;
    if(mode<.5){gl_FragColor=vec4(c,1.);return;}
    float ao=mode>1.5?texture2D(tAO,vUv).r:1.;
    if(mode>3.5){
      // Path-traced room: contacts are in the light layers. Add only lens glow, a light vignette and dither.
      vec3 g=textureLod(tColor,vUv,3.2).rgb*.45+textureLod(tColor,vUv,5.).rgb*.55;
      c+=max(g-.70,0.)*vec3(.42,.36,.29)*(1.-c);
      vec2 q=vUv-.5;c*=1.-.11*smoothstep(.12,.60,dot(q,q));
      float d=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      gl_FragColor=vec4(c+(d-.5)/255.,1.);return;
    }
    if(mode>2.5){
      // The existing bedroom and nursery textures are already display-referred. Darken
      // contacts without applying a second gamma transform or clipping whites.
      c*=1.-.57*(1.-ao)*(1.-smoothstep(.72,.995,luma(c)));
      vec3 haze=textureLod(tColor,vUv,4.5).rgb;
      c+=vec3(1.,.78,.54)*.075*smoothstep(.67,.98,luma(haze))*(1.-c);
      gl_FragColor=vec4(c,1.);return;
    }
    c*=mix(1.,ao,mix(.78,.44,inSalon)*(1.-smoothstep(.55,.93,luma(c))));
    vec3 bloom=mode>1.5?glow(2.5)*.18+glow(4.)*.35+glow(5.8)*.32+glow(7.)*.15:vec3(0.);
    c=c*(1.-.09*smoothstep(.45,.9,luma(c)))+.24*bloom;
    vec2 q=vUv-.5;
    c*=1.-.31*smoothstep(.044,.56,dot(q,q));
    vec3 tint=mix(vec3(.986,.986,1.07),vec3(.93,.982,1.033),day);
    float l=luma(c);
    c*=mix(tint,vec3(1.),smoothstep(.2,.91,l));
    c*=mix(.93,1.05,day);
    c=mix(vec3(luma(c)),c,1.045);
    c=tonemap(max(c,vec3(0.)),1.12);
    c=srgb(c)+vec3(.011,.017,.023)*(1.-smoothstep(.014,.18,l));
    gl_FragColor=vec4(c,1.);
   }`});
 const mesh=new T.Mesh(new T.PlaneGeometry(2,2),material);
 mesh.frustumCulled=false;scene.add(mesh);
 const ao=new T.ShaderMaterial({depthWrite:false,depthTest:false,vertexShader:material.vertexShader,fragmentShader:AO_FS,
   uniforms:{tDepth:{value:rt.depthTexture},uRes:{value:new T.Vector2()},uProj:{value:null},uProjInv:{value:null},uFrame:{value:0},uRadius:{value:.119}}});
 const blur=new T.ShaderMaterial({depthWrite:false,depthTest:false,vertexShader:material.vertexShader,fragmentShader:AOBLUR_FS,
   uniforms:{tAO:{value:null},uDir:{value:new T.Vector2()}}});
 function pass(m,dst){mesh.material=m;renderer.setRenderTarget(dst);renderer.render(scene,camera);}
 return (world,eye,graded=true,localShadows=false,baked=false)=>{
   const full=graded||localShadows||baked;
   material.uniforms.mode.value=baked?4:localShadows?3:graded?2:0;
   if(rt.texture.generateMipmaps!==full)rt.dispose();
   rt.texture.generateMipmaps=full;
   rt.texture.minFilter=full?T.LinearMipMapLinearFilter:T.LinearFilter;
   const {x,z}=eye.position;
   material.uniforms.inSalon.value=Number(x>.04&&x<3.57&&z<0&&z>-5.65);
   renderer.getDrawingBufferSize(size);
   rt.setSize(size.x,size.y);
   renderer.setRenderTarget(rt);common.film.value=graded?1:-1;
   try{renderer.render(world,eye)}finally{renderer.setRenderTarget(null);common.film.value=0;}
   if(!full||baked){pass(material,null);return;}
   ao.uniforms.uRadius.value=localShadows?.17:.119;
   const k=Math.min(.8,Math.sqrt(875000/(size.x*size.y)));
   const w=Math.max(1,Math.floor(size.x*k)),h=Math.max(1,Math.floor(size.y*k));
   ao1.setSize(w,h);ao2.setSize(w,h);
   ao.uniforms.uProj.value=eye.projectionMatrix;ao.uniforms.uProjInv.value=eye.projectionMatrixInverse;
   ao.uniforms.uRes.value.set(w,h);
   pass(ao,ao1);
   blur.uniforms.tAO.value=ao1.texture;blur.uniforms.uDir.value.set(1/w,0);pass(blur,ao2);
   blur.uniforms.tAO.value=ao2.texture;blur.uniforms.uDir.value.set(0,1/h);pass(blur,ao1);
   pass(material,null);
 };
}

