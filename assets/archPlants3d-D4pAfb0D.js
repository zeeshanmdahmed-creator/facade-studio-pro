import{D as e}from"./index-Bp7_hOr1.js";import{B as t,C as n,F as r,Jt as i,K as a,M as o,bt as s,gt as c,k as l,kt as u,m as d,nt as f,ot as p,p as m,qt as h,tt as g,v as _,w as v,yt as y}from"./pathtracer-ZhbH2RXN.js";import{s as b}from"./three-Dg9miPeP.js";var x=3,S=3,ee=9e4,te=new Set([`BoxGeometry`,`CylinderGeometry`,`ConeGeometry`,`SphereGeometry`,`IcosahedronGeometry`,`TorusGeometry`,`CircleGeometry`,`PlaneGeometry`,`RingGeometry`]),C=/^(Shrub|ShrubLeafCluster|TreeCanopy|TreeCanopyCore|TreeCanopyTop|TropicalLeaf|PlanterShrub|VineLeaf)$/,w=new Set([`SiteGround`,`__suBackface`,`SheetBackdrop`]);function T(e,t){if(t.has(e))return`shared:${e.uuid}`;if(!te.has(e.type))return null;let n=e.parameters;if(!n)return null;let r=e.getAttribute(`position`);return r?`${e.type}:${JSON.stringify(n)}:${r.count}:${e.getIndex()?.count??0}:${e.groups.length}`:null}function E(e){let t=0x811c9dc5,n=e=>{t^=e&65535,t=Math.imul(t,16777619),t^=e>>16&65535,t=Math.imul(t,16777619)};for(let t of[`position`,`normal`,`uv`]){let r=e.getAttribute(t);if(!r)continue;let i=r.array;for(let e=0;e<i.length;e++)n(Math.round(i[e]*4096))}let r=e.getIndex();if(r){let e=r.array;for(let t=0;t<e.length;t++)n(e[t]+1)}return(t>>>0).toString(36)}function D(e){if(e.isInstancedMesh||!e.visible||e.children.length>0||w.has(e.name)||Object.keys(e.userData).length>0)return!1;let t=e.material;if(!t||Array.isArray(t)||t.transparent)return!1;let n=e.geometry;return!(!n||!n.getAttribute(`position`)||Object.keys(n.morphAttributes).length>0||e.isSkinnedMesh)}function O(e,n=new Set){let r=0,i=[];e.traverse(e=>{let t=e;t.isMesh&&(r+=1,t.parent&&D(t)&&i.push(t))});let a=new Map,o=e=>{let t=a.get(e);return t===void 0&&(t=a.size,a.set(e,t)),t},s=e=>[o(e.parent),e.material.uuid,e.name,+!!e.castShadow,+!!e.receiveShadow,e.renderOrder,+!!e.frustumCulled].join(`|`),c=new Map,l=new Map,u=[];for(let e of i){if(C.test(e.name)&&!n.has(e.geometry)){u.push(e);continue}let t=T(e.geometry,n);if(t){let n=`${s(e)}|${t}`,r=c.get(n);r||(r={parent:e.parent,meshes:[],kind:`instance`},c.set(n,r)),r.meshes.push(e)}else{let t=e.geometry.getAttribute(`position`),n=`${s(e)}|${e.geometry.type}|${t.count}|${e.geometry.getIndex()?.count??0}`,r=l.get(n);r?r.push(e):l.set(n,[e])}}for(let e of l.values()){if(e.length<x){u.push(...e);continue}let t=new Map;for(let n of e){let e=E(n.geometry),r=t.get(e);r?r.push(n):t.set(e,[n])}for(let[e,n]of t)n.length>=x?c.set(`hash|${e}|${n[0].uuid}`,{parent:n[0].parent,meshes:n,kind:`instance`}):u.push(...n)}let d={enabled:!0,meshesBefore:r,meshesAfter:r,instancedGroups:0,instancedInstances:0,mergedGroups:0,mergedMeshes:0,topGroups:[]},p=[],m=new Set,h=(e,t,n)=>{let r=new Set(t),i=-1,a=[];for(let t=0;t<e.children.length;t++){let n=e.children[t];r.has(n)?(i===-1&&(i=a.length),n.parent=null):a.push(n)}n.parent=e,a.splice(i===-1?a.length:i,0,n),e.children=a};for(let e of c.values()){if(e.meshes.length<x)continue;let[r,...i]=e.meshes,a=new t(r.geometry,r.material,e.meshes.length);a.name=r.name,a.castShadow=r.castShadow,a.receiveShadow=r.receiveShadow,a.renderOrder=r.renderOrder,a.frustumCulled=r.frustumCulled,a.userData.__instancedFrom=e.meshes.length,e.meshes.forEach((e,t)=>{e.updateMatrix(),a.setMatrixAt(t,e.matrix),m.add(e)}),a.instanceMatrix.needsUpdate=!0,a.computeBoundingBox(),a.computeBoundingSphere(),h(e.parent,e.meshes,a);for(let e of i)e.geometry!==r.geometry&&!n.has(e.geometry)&&e.geometry.dispose();d.instancedGroups+=1,d.instancedInstances+=e.meshes.length,p.push({label:`${r.name||`(unnamed)`}×${e.meshes.length}`,count:e.meshes.length})}let g=new Map;for(let e of u){if(m.has(e)||!C.test(e.name))continue;let t=`${s(e)}|${e.geometry.type}`,n=g.get(t);n||(n={parent:e.parent,meshes:[],kind:`merge`},g.set(t,n)),n.meshes.push(e)}for(let e of g.values()){if(e.meshes.length<S||e.meshes.reduce((e,t)=>e+t.geometry.getAttribute(`position`).count,0)>ee)continue;let t=e.meshes.some(e=>e.geometry.getAttribute(`uv`)),r=e.meshes.every(e=>e.geometry.getAttribute(`uv`));if(t&&!r||!e.meshes.every(e=>e.geometry.getAttribute(`normal`)))continue;let i=[],a=!0;for(let t of e.meshes)try{let e=t.geometry.clone();if(e.getIndex()){let t=e.toNonIndexed();e.dispose(),e=t}for(let t of Object.keys(e.attributes))t!==`position`&&t!==`normal`&&t!==`uv`&&e.deleteAttribute(t);t.updateMatrix(),e.applyMatrix4(t.matrix),i.push(e)}catch{a=!1;break}if(!a||i.length!==e.meshes.length){i.forEach(e=>e.dispose());continue}let o=b(i,!1);if(i.forEach(e=>e.dispose()),!o)continue;let[s,...c]=e.meshes,l=new f(o,s.material);l.name=s.name,l.castShadow=s.castShadow,l.receiveShadow=s.receiveShadow,l.renderOrder=s.renderOrder,l.frustumCulled=s.frustumCulled,l.userData.__mergedFrom=e.meshes.length,e.meshes.forEach(e=>m.add(e)),h(e.parent,e.meshes,l);for(let e of[s,...c])n.has(e.geometry)||e.geometry.dispose();d.mergedGroups+=1,d.mergedMeshes+=e.meshes.length,p.push({label:`${s.name} (merged)×${e.meshes.length}`,count:e.meshes.length})}let _=0;return e.traverse(e=>{e.isMesh&&(_+=1)}),d.meshesAfter=_,d.topGroups=p.sort((e,t)=>t.count-e.count).slice(0,14).map(e=>e.label),d}function k(e){e.updateWorldMatrix(!0,!1);let t=e;if(!t.isInstancedMesh)return[e.matrixWorld.clone()];let n=[],r=new g;for(let i=0;i<t.count;i++)t.getMatrixAt(i,r),n.push(new g().multiplyMatrices(e.matrixWorld,r));return n}function A(e){let t=[];e.traverse(e=>{e.isInstancedMesh&&t.push(e)});let n=0,a=new g,o=new i,s=new y,c=new i,l=new _;for(let e of t){let t=e.parent;if(!t)continue;let i=t.children.indexOf(e);t.remove(e);let u=e.userData?.__designBatchSources,d=new Map,p=[],m=new Map,h=t=>{if(!e.instanceColor||Array.isArray(e.material)||(e.getColorAt(t,l),Math.abs(l.r-1)<.001&&Math.abs(l.g-1)<.001&&Math.abs(l.b-1)<.001))return e.material;let n=l.getHexString(),r=m.get(n);if(!r){r=e.material.clone();let t=r;t.color&&t.color.multiply(l),r.userData={...e.material.userData},m.set(n,r)}return r};for(let t=0;t<e.count;t++){e.getMatrixAt(t,a),a.decompose(o,s,c);let i=new f(e.geometry,h(t));i.name=u?.[t]??e.name,i.castShadow=e.castShadow,i.receiveShadow=e.receiveShadow,i.renderOrder=e.renderOrder,i.position.copy(o),i.quaternion.copy(s),i.scale.copy(c);let l=u?.[t];if(l&&l!==`scene`){let e=d.get(l);e||(e=new r,e.name=l,d.set(l,e)),e.add(i)}else p.push(i);n+=1}let g=[...p,...d.values()];t.children.splice(Math.max(0,i),0,...g);for(let e of g)e.parent=t}return n}function j(e,t=[]){e.updateMatrixWorld(!0);let n=[],r=e=>{if(e.visible){e.isMesh&&n.push(e);for(let t of e.children)r(t)}};r(e);let i={meshesBefore:n.length,meshesAfter:n.length,mergedGroups:0,mergedMeshes:0,triangles:0},a=new Map;for(let e of n){let t=e.material;if(!t||Array.isArray(e.material)||t.transparent||t.alphaTest>0||t.vertexColors||e.isSkinnedMesh||e.morphTargetInfluences||!e.geometry?.getAttribute(`position`))continue;let n=t.uuid,r=a.get(n);r?r.push(e):a.set(n,[e])}let o=e=>{try{let t=e.geometry.clone();for(let e of Object.keys(t.attributes))e!==`position`&&e!==`normal`&&e!==`uv`&&t.deleteAttribute(e);let n=t.getAttribute(`position`);if(t.getAttribute(`uv`)||t.setAttribute(`uv`,new m(new Float32Array(n.count*2),2)),t.getAttribute(`normal`)||t.computeVertexNormals(),t.applyMatrix4(e.matrixWorld),e.matrixWorld.determinant()<0){let e=t.getIndex();if(e){let t=e.array;for(let e=0;e+2<t.length;e+=3){let n=t[e+1];t[e+1]=t[e+2],t[e+2]=n}e.needsUpdate=!0}else for(let e of[`position`,`normal`,`uv`]){let n=t.getAttribute(e),r=n.itemSize,i=n.array,a=new Float32Array(r);for(let e=0;e+2<n.count;e+=3){let t=(e+1)*r,n=(e+2)*r;a.set(i.subarray(t,t+r)),i.copyWithin(t,n,n+r),i.set(a,n)}n.needsUpdate=!0}}return t}catch{return null}},s=0;for(let n of a.values()){if(n.length<2)continue;let r=[],a=!0;for(let e of n){let t=o(e);if(!t){a=!1;break}r.push(t)}if(!a){for(let e of r)e.dispose();continue}let c=r.some(e=>!e.getIndex())?r.map(e=>{if(!e.getIndex())return e;let t=e.toNonIndexed();return e.dispose(),t}):r,l=b(c,!1);for(let e of c)e.dispose();if(!l)continue;let u=new f(l,n[0].material);u.name=`PathMerged_${n[0].name||`mesh`}x${n.length}`,u.castShadow=n.some(e=>e.castShadow),u.receiveShadow=n.some(e=>e.receiveShadow);for(let e of n)e.parent?.remove(e);e.add(u),t.push(l),i.mergedGroups+=1,i.mergedMeshes+=n.length,s+=n.length-1}return i.meshesAfter=i.meshesBefore-s,e.traverse(e=>{let t=e;if(!t.isMesh||!t.geometry)return;let n=t.geometry.getIndex(),r=t.geometry.getAttribute(`position`);i.triangles+=Math.floor((n?n.count:r.count)/3)}),i}var ne={"sheer-drapes":0,sheer:1,drapes:2,"open-drapes":3,blinds:4,"open-interior":5},M={uOrtho:{value:0},uWarm:{value:0},uDaylight:{value:1},uStreak:{value:e()===`desktop`?1.7:2.5}};function re(e,t){let n=e.isOrthographicCamera;M.uOrtho.value=+!!n,M.uWarm.value=t,M.uDaylight.value=1-t*.45}var ie=`
varying vec2 vUv;
varying vec3 vLocal;
varying vec3 vCamLocal;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
void main() {
  vUv = uv;
  vLocal = position;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  // Camera in pane-local feet (handles side/rear rotation + mirroring).
  vCamLocal = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`,ae=`
precision highp float;
varying vec2 vUv;
varying vec3 vLocal;
varying vec3 vCamLocal;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
uniform vec2 uSize;      // pane width/height, feet
uniform float uDepth;    // virtual room depth, feet
uniform float uStyle;    // 0 sheer+drapes 1 sheer 2 drapes 3 open 4 blinds 5 open-interior
uniform float uSeed;
uniform vec3 uDrape;
uniform vec3 uWall;
uniform float uOrtho;
uniform float uWarm;
uniform float uDaylight;
uniform float uStreak;

float hash(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
float box2(vec2 p, vec2 b) {
  vec2 d = abs(p) - b;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}
float rectMask(vec2 p, vec2 c, vec2 half_) {
  return 1.0 - smoothstep(-0.015, 0.015, box2(p - c, half_));
}

void main() {
  vec2 uv = vUv;
  float W = uSize.x;
  float H = uSize.y;

  // Ray through pane into virtual room (safe divisor prevents NaN/Inf in ortho)
  vec3 p = vec3(vLocal.xy, 0.0);
  vec3 dir = normalize(p - vCamLocal);
  dir = normalize(mix(dir, vec3(0.0, 0.0, -1.0), uOrtho));
  vec3 safeDir = vec3(
    abs(dir.x) < 1e-4 ? (dir.x < 0.0 ? -1e-4 : 1e-4) : dir.x,
    abs(dir.y) < 1e-4 ? (dir.y < 0.0 ? -1e-4 : 1e-4) : dir.y,
    abs(dir.z) < 1e-4 ? -1e-4 : dir.z
  );

  vec3 bmin = vec3(-W * 0.5, -H * 0.5, -uDepth);
  vec3 bmax = vec3(W * 0.5, H * 0.5, 0.0);
  vec3 t1 = (bmin - p) / safeDir;
  vec3 t2 = (bmax - p) / safeDir;
  vec3 tmax = max(t1, t2);
  float t = min(min(tmax.x, tmax.y), tmax.z);
  vec3 hit = p + dir * t;

  float face = 0.0;
  if (t == tmax.x) face = 1.0;
  else if (t == tmax.y) face = dir.y > 0.0 ? 3.0 : 2.0;

  float seedA = hash(uSeed);
  float seedB = hash(uSeed + 17.0);
  // Linearized indoor room wall albedo
  vec3 wall = uWall * 0.86;
  vec3 col = wall;

  if (face < 0.5) {
    // ---- Back wall: wainscoting, panel mouldings, framed art, sofa ----
    vec2 q = hit.xy;
    col = wall * (0.90 + 0.10 * smoothstep(-H * 0.5, H * 0.5, q.y));
    col = mix(col, wall * 0.78, rectMask(q, vec2(0.0, -H * 0.30), vec2(W * 0.5, 0.035)));
    col = mix(col, wall * 0.66, rectMask(q, vec2(0.0, -H * 0.47), vec2(W * 0.5, H * 0.03)));
    for (int i = 0; i < 3; i++) {
      float cx = (float(i) - 1.0) * W * 0.32;
      float d = abs(box2(q - vec2(cx, H * 0.02), vec2(W * 0.13, H * 0.34)));
      col = mix(col, wall * 0.80, (1.0 - smoothstep(0.008, 0.03, d)) * 0.7);
    }
    vec2 picC = vec2((seedA - 0.5) * W * 0.34, H * (0.10 + seedB * 0.08));
    vec2 picH = vec2(min(W * 0.17, 1.15), H * 0.17);
    col = mix(col, vec3(0.09, 0.05, 0.03), rectMask(q, picC, picH));
    vec3 art = mix(vec3(0.55, 0.46, 0.34), vec3(0.18, 0.28, 0.26), seedB);
    vec2 aq = (q - picC) / max(picH, vec2(0.001));
    art *= 0.88 + 0.20 * sin(aq.x * 3.1 + seedA * 6.0) * cos(aq.y * 2.3);
    art = mix(art, vec3(0.45, 0.20, 0.09), smoothstep(0.25, -0.35, aq.y + aq.x * 0.4) * 0.55);
    col = mix(col, art, rectMask(q, picC, picH * 0.86));
    if (H > 3.4) {
      vec3 sofa = mix(vec3(0.32, 0.21, 0.14), vec3(0.22, 0.26, 0.24), seedA);
      float sofaM = rectMask(q, vec2(0.0, -H * 0.40), vec2(W * 0.30, H * 0.10));
      col = mix(col, sofa, sofaM);
      float cush = rectMask(q, vec2(-W * 0.15, -H * 0.385), vec2(W * 0.135, H * 0.075))
                 + rectMask(q, vec2(W * 0.15, -H * 0.385), vec2(W * 0.135, H * 0.075));
      col = mix(col, sofa * 1.18, clamp(cush, 0.0, 1.0) * 0.85);
      col = mix(col, sofa * 0.72, rectMask(q, vec2(0.0, -H * 0.315), vec2(W * 0.30, 0.02)));
    }
  } else if (face < 1.5) {
    // ---- Side walls ----
    float side = hit.x < 0.0 ? 0.62 : 0.78;
    col = wall * side;
    vec2 q = vec2(hit.z, hit.y);
    col = mix(col, wall * side * 0.74, rectMask(q, vec2(-uDepth * 0.5, -H * 0.47), vec2(uDepth * 0.5, H * 0.03)));
    float sconce = exp(-pow(length(q - vec2(-uDepth * 0.55, H * 0.18)) * 1.5, 2.0));
    col += vec3(1.4, 0.78, 0.32) * sconce * (0.06 + uWarm * 1.15);
  } else if (face < 2.5) {
    // ---- Timber floor + woven rug (linearized wood tones) ----
    float plank = fract(hit.x * 1.7 + floor(-hit.z * 0.9) * 0.37);
    vec3 wood = mix(vec3(0.22, 0.12, 0.06), vec3(0.32, 0.19, 0.09), plank);
    float seam = smoothstep(0.0, 0.05, plank) * smoothstep(1.0, 0.95, plank);
    col = wood * (0.78 + 0.22 * seam);
    float rug = rectMask(hit.xz, vec2(0.0, -uDepth * 0.58), vec2(W * 0.30, uDepth * 0.26));
    vec3 rugCol = mix(vec3(0.34, 0.23, 0.15), vec3(0.18, 0.22, 0.24), seedB);
    float rugBorder = rectMask(hit.xz, vec2(0.0, -uDepth * 0.58), vec2(W * 0.26, uDepth * 0.22));
    col = mix(col, rugCol * 0.80, rug);
    col = mix(col, rugCol, rugBorder);
  } else {
    // ---- Ceiling + warm architectural cove ----
    col = wall * 0.96;
    float cove = exp(-pow((hit.z + uDepth * 0.86) * 1.4, 2.0));
    col += vec3(1.3, 0.82, 0.42) * cove * (0.04 + uWarm * 0.95);
  }

  // Pendant lamp glow
  vec3 pend = vec3((seedA - 0.5) * W * 0.2, H * 0.30, -uDepth * 0.52);
  vec3 oc = p - pend;
  float bq = dot(oc, dir);
  float cq = dot(oc, oc) - 0.30 * 0.30;
  float disc = bq * bq - cq;
  if (disc > 0.0 && -bq > 0.0) {
    col = mix(col, vec3(0.08, 0.05, 0.03), 0.88);
  }
  float glowD = length(oc - dir * max(-bq, 0.0));
  col += vec3(1.5, 0.85, 0.36) * exp(-glowD * glowD * 2.2) * (0.04 + uWarm * 1.25);

  // Realistic room depth falloff + corner ambient occlusion
  float depthF = clamp(t / max(uDepth, 0.001), 0.0, 1.0);
  col *= 1.0 - depthF * 0.44;
  vec2 vc = uv - 0.5;
  col *= 1.0 - dot(vc, vc) * 0.32;

  // ---- Curtain / blind layer (linearized fabric tones) ----
  vec2 viewOff = clamp(vCamLocal.xy / max(vCamLocal.z, 2.0), vec2(-0.7), vec2(0.7));
  vec2 cuv = uv + viewOff * 0.035 * (1.0 - uOrtho);
  float style = uStyle;
  if (style > 3.5 && style < 4.5) {
    float slats = max(10.0, H * 5.5);
    float sy = fract(cuv.y * slats);
    float slatShade = 0.65 + 0.35 * smoothstep(0.0, 0.75, sy);
    slatShade *= 0.45 + 0.55 * smoothstep(0.92, 1.0, sy);
    vec3 blind = vec3(0.76, 0.70, 0.60) * slatShade;
    float cord = smoothstep(0.012, 0.0, abs(fract(cuv.x * 3.0 + 0.5) - 0.5) / 3.0);
    blind *= 1.0 - cord * 0.22;
    float head = smoothstep(0.965, 0.985, cuv.y);
    blind = mix(blind, vec3(0.55, 0.50, 0.43), head);
    col = mix(col, blind, 0.94);
  } else {
    bool closed = style > 1.5 && style < 2.5;
    bool sheerOnly = style > 0.5 && style < 1.5;
    bool open = style > 2.5;
    if (!closed && !open) {
      float fold = 0.5 + 0.5 * sin(cuv.x * W * 14.0 + sin(cuv.y * 3.0) * 0.6);
      vec3 sheer = vec3(0.76, 0.70, 0.60) * (0.74 + fold * 0.26);
      col = mix(col, sheer, sheerOnly ? 0.56 : 0.42);
    }
    if (!sheerOnly && style < 4.5) {
      float baseW = closed ? 0.52 : open ? 0.11 : 0.15;
      float pinch = 1.0 - 0.38 * exp(-pow((cuv.y - 0.36) * 4.5, 2.0)) * (closed ? 0.0 : 1.0);
      float edge = baseW * pinch * (0.92 + 0.08 * sin(cuv.y * 9.0 + uSeed));
      float inL = smoothstep(edge, edge - 0.012, cuv.x);
      float inR = smoothstep(1.0 - edge, 1.0 - edge + 0.012, cuv.x);
      float foldL = 0.5 + 0.5 * sin(cuv.x * W * 22.0);
      float foldR = 0.5 + 0.5 * sin((1.0 - cuv.x) * W * 22.0 + 1.7);
      vec3 drapeL = uDrape * (0.68 + foldL * 0.52);
      vec3 drapeR = uDrape * (0.68 + foldR * 0.52);
      drapeL *= 0.80 + 0.20 * smoothstep(0.0, 0.25, cuv.y);
      drapeR *= 0.80 + 0.20 * smoothstep(0.0, 0.25, cuv.y);
      col = mix(col, drapeL, inL);
      col = mix(col, drapeR, inR);
      col *= 1.0 - smoothstep(0.975, 1.0, cuv.y) * 0.32;
    }
  }

  // ---- Physically grounded daylight exposure & low-E architectural glass ----
  // Daytime rooms sit darker than sunlit exterior plaster; dusk rooms glow warm.
  float indoorExposure = mix(0.36, 0.82, uWarm); // v17.90: rooms not flat-dark vs sunlit plaster
  vec3 indoor = col * indoorExposure;
  indoor = mix(indoor, indoor * vec3(1.18, 0.90, 0.66), uWarm * 0.72);

  // World-space Fresnel sky/horizon reflection (shifts naturally as you orbit)
  vec3 wViewDir = normalize(cameraPosition - vWorldPos);
  vec3 wNorm = normalize(vWorldNormal);
  if (dot(wNorm, wViewDir) < 0.0) wNorm = -wNorm;
  vec3 reflDir = reflect(-wViewDir, wNorm);
  reflDir = normalize(mix(reflDir, vec3(0.0, 0.24, 0.97), uOrtho));

  vec3 daySkyZenith = vec3(0.04, 0.19, 0.62);
  vec3 daySkyHorizon = vec3(0.40, 0.61, 0.86);
  vec3 duskSkyZenith = vec3(0.03, 0.06, 0.14);
  vec3 duskSkyHorizon = vec3(0.24, 0.18, 0.16);
  vec3 skyZ = mix(daySkyZenith, duskSkyZenith, uWarm);
  vec3 skyH = mix(daySkyHorizon, duskSkyHorizon, uWarm);
  vec3 groundRefl = mix(vec3(0.06, 0.08, 0.07), vec3(0.02, 0.025, 0.03), uWarm);

  vec3 envRefl = reflDir.y >= 0.0
    ? mix(skyH, skyZ, smoothstep(0.0, 0.58, reflDir.y))
    : mix(skyH * 0.55, groundRefl, smoothstep(0.0, 0.14, -reflDir.y));

  // Soft cloud bands in upper sky reflection
  if (reflDir.y > 0.04) {
    float cWave = sin(reflDir.x * 5.2 + reflDir.z * 3.1 + seedA * 4.0)
                * cos(reflDir.y * 8.0 - reflDir.x * 2.4);
    float cloud = smoothstep(0.25, 0.85, cWave) * smoothstep(0.04, 0.25, reflDir.y);
    envRefl = mix(envRefl, mix(vec3(0.92, 0.94, 0.98), vec3(0.32, 0.22, 0.18), uWarm), cloud * 0.35);
  }

  // Schlick Fresnel (F0 = 0.05 straight-on, crisp sheen at grazing angles, never a mirror)
  float ndotv = clamp(dot(wNorm, wViewDir), 0.0, 1.0);
  float fres = 0.10 + 0.66 * pow(1.0 - ndotv, 4.0);
  float streak = exp(-pow((uv.x + uv.y * 0.55 - 0.85 - seedA * 0.3) * 3.4, 2.0)) * 0.11 * uDaylight * uStreak;

  // Low-E cool glass transmittance + outer Fresnel sky reflection
  vec3 glassTint = vec3(0.60, 0.77, 0.93); /* deeper blue balcony glass */
  vec3 finalCol = indoor * glassTint * (1.0 - fres * 0.65) + envRefl * (fres + streak) * (0.45 + 0.55 * uDaylight);

  gl_FragColor = vec4(finalCol, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;function N(e){let t=e.seed??1,n=new _([`#E3D5BC`,`#DCCDB2`,`#E8DCC4`,`#D8C8AC`][Math.abs(Math.round(t))%4]),r=new u({vertexShader:ie,fragmentShader:ae,uniforms:{uSize:{value:new h(e.widthFt,e.heightFt)},uDepth:{value:Math.max(3.5,Math.min(11,e.heightFt*1.35))},uStyle:{value:ne[e.style]},uSeed:{value:t},uDrape:{value:new _(e.drapeColor??`#C9A27E`)},uWall:{value:n},uOrtho:M.uOrtho,uWarm:M.uWarm,uDaylight:M.uDaylight,uStreak:M.uStreak},side:2});return r.userData.__fenestra=!0,r.userData.__exactHex=`#B9CFE2`,r.userData.__exactOpacity=1,r}function oe(e){let t=new c(e.widthFt,e.heightFt),n=new f(t,N(e));return n.name=`FenestraGlass`,n.castShadow=!1,n.receiveShadow=!1,n}function se(e,t){let n=new f(e,N(t));return n.name=`FenestraGlass`,n.castShadow=!1,n.receiveShadow=!1,n}function ce(e,t,n){let r=0x811c9dc5;for(let t=0;t<e.length;t++)r^=e.charCodeAt(t),r=Math.imul(r,16777619);return Math.abs(r)%997+Math.round(t)*.01+Math.round(n)*.001}var P=e=>Math.min(1,Math.max(0,e)),F=(e,t,n)=>{let r=P((n-e)/(t-e));return r*r*(3-2*r)},I=(e,t,n)=>e+(t-e)*n,L=(e,t,n)=>[I(e[0],t[0],n),I(e[1],t[1],n),I(e[2],t[2],n)];function R(e,t,n){let r=Math.imul(e|0,374761393)^Math.imul(t|0,668265263)^Math.imul(n|0,0x7fffffff);return r=Math.imul(r^r>>>13,0x4bf19f61),((r^r>>>16)>>>0)/4294967296}function z(e,t,n){let r=Math.floor(e),i=Math.floor(t),a=Math.floor(n),o=e-r,s=t-i,c=n-a,l=o*o*(3-2*o),u=s*s*(3-2*s),d=c*c*(3-2*c),f=R(r,i,a),p=R(r+1,i,a),m=R(r,i+1,a),h=R(r+1,i+1,a),g=R(r,i,a+1),_=R(r+1,i,a+1),v=R(r,i+1,a+1),y=R(r+1,i+1,a+1);return I(I(I(f,p,l),I(m,h,l),u),I(I(g,_,l),I(v,y,l),u),d)}function B(e,t,n){let r=0,i=.55,a=e,o=t,s=n;for(let e=0;e<4;e++)r+=i*z(a,o,s),a=a*2.03+11.3,o=o*2.03+7.1,s=s*2.03+5.7,i*=.5;return r}var V={day:{zenith:[.12,.34,.78],mid:[.34,.58,.92],horizon:[.88,.94,1.02],paving:[.22,.19,.15],lawn:[.09,.2,.08],road:[.08,.09,.1],tree:[.06,.13,.07],building:[.22,.24,.28],cloudBoost:[2.1,2.15,2.25],sunDisc:[28,21,12],sunGlow:[6,4.4,2.4]},"golden-hour":{zenith:[.1,.2,.48],mid:[.55,.42,.36],horizon:[1.15,.68,.34],paving:[.18,.13,.09],lawn:[.07,.12,.05],road:[.06,.06,.07],tree:[.05,.08,.05],building:[.18,.15,.14],cloudBoost:[2.2,1.45,.85],sunDisc:[24,12,4.5],sunGlow:[6.2,3,1.1]},dusk:{zenith:[.02,.04,.12],mid:[.06,.1,.22],horizon:[.22,.18,.26],paving:[.04,.04,.05],lawn:[.02,.04,.03],road:[.02,.02,.03],tree:[.02,.03,.03],building:[.05,.06,.08],cloudBoost:[.35,.28,.36],sunDisc:[3.2,1.8,1],sunGlow:[.9,.55,.35]}};function H(e){let t=e.width??1024,n=t/2,r=V[e.lightingMode??`day`],i=new Float32Array(t*n*4),c=Math.hypot(e.sunDirection.x,e.sunDirection.y,e.sunDirection.z)||1,l=[e.sunDirection.x/c,Math.max(.03,e.sunDirection.y/c),e.sunDirection.z/c],u=new Float32Array(t),d=new Float32Array(t);for(let e=0;e<t;e++){let n=((e+.5)/t-.5)*Math.PI*2;u[e]=Math.cos(n),d[e]=Math.sin(n)}let f=0,p=0;for(let e=0;e<n;e++){let a=((e+.5)/n-.5)*Math.PI,o=Math.sin(a),s=Math.cos(a);for(let n=0;n<t;n++){let a=(n+.5)/t,c=u[n]*s,m=d[n]*s,h;if(o>=0){h=o>.12?L(r.mid,r.zenith,F(.12,.65,o)):L(r.horizon,r.mid,F(-.08,.12,o));let e=Math.floor(a*72)%72,t=R(e,37,91),n=.015+t*.075;if(o<n){let i=R(e,83,19)>.42?r.tree:r.building,a=n*(.82+.36*z(c*26,4.2,m*26)),s=1-F(a*.86,a,o),l=.85+t*.35;h=L(h,[i[0]*l,i[1]*l,i[2]*l],s)}if(o>.04){let e=F(.56,.8,B(c*3.1+7.7,o*5.2,m*3.1+2.9))*F(.04,.2,o);if(e>0){let t=.72+.52*Math.max(0,c*l[0]+m*l[2]),n=[r.cloudBoost[0]*t,r.cloudBoost[1]*t,r.cloudBoost[2]*t];h=L(h,n,e*.62)}}}else{let e=P(-o*2.6),t=F(.52,.72,B(c*4.4+1.3,.8,m*4.4+6.1))*(1-e*.55);h=L(r.paving,r.lawn,t);let n=F(.1,.22,-o)*(1-F(.34,.55,-o));h=L(h,r.road,n*.5),h=L(r.horizon,h,F(0,.045,-o)),h=L(h,[r.paving[0]*.65,r.paving[1]*.65,r.paving[2]*.65],e*.45)}let g=c*l[0]+o*l[1]+m*l[2];if(g>.99972)h=[...r.sunDisc];else if(g>.88){let e=Math.max(0,g)**420,t=Math.max(0,g)**10;h=[h[0]+r.sunGlow[0]*e+r.sunGlow[0]*.055*t,h[1]+r.sunGlow[1]*e+r.sunGlow[1]*.055*t,h[2]+r.sunGlow[2]*e+r.sunGlow[2]*.055*t]}let _=(e*t+n)*4;i[_]=h[0],i[_+1]=h[1],i[_+2]=h[2],i[_+3]=1;let v=.2126*h[0]+.7152*h[1]+.0722*h[2];v>f&&(f=v),p+=v}}let m=new v(i,t,n,s,o);return m.mapping=303,m.colorSpace=``,m.minFilter=a,m.magFilter=a,m.generateMipmaps=!1,m.needsUpdate=!0,{texture:m,stats:{width:t,height:n,peak:f,mean:p/(t*n)}}}function U(e){let t=e>>>0;return()=>{t|=0,t=t+0x6d2b79f5|0;let e=Math.imul(t^t>>>15,1|t);return e=e+Math.imul(e^e>>>7,61|e)^e,((e^e>>>14)>>>0)/4294967296}}var W=new Map;function G(e){if(W.has(e))return W.get(e);let t=new p({color:new _(`#FFFFFF`),roughness:.88,metalness:0,side:2,envMapIntensity:.35});return t.userData.__exactHex=e,W.set(e,t),t}function K(e=`#5C4E40`){let t=`bark|${e}`;if(W.has(t))return W.get(t);let n=new p({color:new _(e),roughness:.98,envMapIntensity:.3});return n.userData.__exactHex=e,W.set(t,n),n}function le(){for(let e of W.values())e.dispose();W.clear()}function q(e,t){let n=b(e)??t;for(let t of e)t!==n&&t.dispose();return t!==n&&!e.includes(t)&&t.dispose(),n}function J(e,t,n){let r=new Float32Array([0,0,0,-e/2,t*.4,n,0,t*.5,-n*.2,e/2,t*.4,n,0,t,n*1.5]),i=[0,1,2,0,2,3,1,4,2,2,4,3],a=new d;return a.setAttribute(`position`,new m(r,3)),a.setAttribute(`uv`,new m(new Float32Array([.5,0,0,.4,.5,.5,1,.4,.5,1]),2)),a.setIndex(i),a.computeVertexNormals(),a}function ue(e,t,n){let r=new Float32Array([0,0,0,-e/2,t*.5,n*.5,e/2,t*.5,n*.5,0,t,n]),i=[0,1,2,1,3,2],a=new d;return a.setAttribute(`position`,new m(r,3)),a.setAttribute(`uv`,new m(new Float32Array([.5,0,0,.5,1,.5,.5,1]),2)),a.setIndex(i),a.computeVertexNormals(),a}function de(e){let t=[],n=J(e*.3,e,e*.1),r=new g,a=new y,o=new i,s=new i(1,1,1);for(let i=0;i<7;i++){o.set(0,i*e*.15,0),a.setFromEuler(new l(1,i*Math.PI/3,0,`YXZ`)),r.compose(o,a,s);let c=n.clone();c.applyMatrix4(r),t.push(c)}return q(t,n)}function fe(e){let t=[],r=new n(.015,.03,e,5);r.translate(0,e/2,0),r.rotateX(Math.PI/2),t.push(r);let a=J(.08,e*.25,.04);a.rotateX(Math.PI/2);let o=new g,s=new y,c=new i,u=new i(1,1,1);for(let n=1;n<22;n++){let r=n/22;c.set(0,0,r*e),s.setFromEuler(new l(0,-Math.PI/3,Math.PI/6)),o.compose(c,s,u);let i=a.clone();i.applyMatrix4(o),t.push(i),s.setFromEuler(new l(0,Math.PI/3,-Math.PI/6)),o.compose(c,s,u);let d=a.clone();d.applyMatrix4(o),t.push(d)}let d=q(t,r);return a!==d&&a.dispose(),d}function pe(e){let t=[],n=J(e*.8,e,e*.2),r=new g,a=new y,o=new i,s=new i(1,1,1);for(let e=0;e<3;e++){a.setFromEuler(new l(.5,Math.PI*2/3*e,0,`YXZ`)),r.compose(o,a,s);let i=n.clone();i.applyMatrix4(r),t.push(i)}return q(t,n)}function Y(e,n,r,a){let o=new t(a,n,Math.max(1,r.length)),s=new g,c=new y,l=new i;return r.forEach((e,t)=>{c.setFromEuler(e.euler),l.setScalar(e.scale),s.compose(e.pos,c,l),o.setMatrixAt(t,s),o.setColorAt(t,e.tint)}),o.count=r.length,o.name=e,o.castShadow=!0,o.receiveShadow=!0,o.instanceColor&&(o.instanceColor.needsUpdate=!0),o}function X(e,t,r,a){let o=new i().subVectors(t,e),s=Math.max(.01,o.length()),c=new n(a,r,s,5,1);c.translate(0,s/2,0);let l=new y().setFromUnitVectors(new i(0,1,0),o.clone().normalize());return c.applyQuaternion(l),c.translate(e.x,e.y,e.z),c}function Z(e,t,n){let r=b(t,!1)??t[0];t.forEach(e=>{e!==r&&e.dispose()});let i=new f(r,n);return i.name=e,i.castShadow=!0,i.receiveShadow=!0,i}function Q(e,t){let n=0,r=0;return e.traverse(e=>{let t=e;t.isInstancedMesh?(n+=t.count,r+=1):e.isMesh&&(r+=1)}),e.userData.plantStats={species:t,leafInstances:n,drawCalls:r},e.name=`Plant_${t}`,e}function me(e,t,n=1){let a=U(n*7919+13),o=new r,s=[],c=[],u=e*.42,d=de(Math.max(1.2,t*.52)*.4),f=(e,t,n,r,o)=>{let u=e.clone().addScaledVector(t,n);if(s.push(X(e,u,r,r*.68)),o<=0||r<.035){for(let e=0;e<10;e++)c.push({pos:u.clone().add(new i((a()-.5)*.5,(a()-.5)*.4,(a()-.5)*.5)),euler:new l(.5+a()*.9,a()*Math.PI*2,(a()-.5)*.7,`YXZ`),scale:.85+a()*.5,tint:new _(a()>.5?`#576B4B`:`#788C68`)});return}let d=o>=3?3:2+ +(a()>.45);for(let e=0;e<d;e++){let e=t.clone();e.x+=(a()-.5)*1.15,e.z+=(a()-.5)*1.15,e.y+=.25+a()*.45,e.normalize(),f(u,e,n*(.68+a()*.14),r*.66,o-1)}},p=new i((a()-.5)*.14*u,u*.55,(a()-.5)*.2),m=new i((a()-.5)*.14*u,u,p.z);s.push(X(new i(0,-.1,0),p,Math.max(.16,e*.022),Math.max(.12,e*.017))),s.push(X(p,m,Math.max(.12,e*.017),Math.max(.09,e*.013)));for(let t=0;t<5;t++){let n=t/5*Math.PI*2+a()*.8;f(m,new i(Math.cos(n)*(.55+a()*.3),.85+a()*.4,Math.sin(n)*(.55+a()*.3)).normalize(),e*.2,Math.max(.07,e*.011),3)}return o.add(Z(`NeemBranches`,s,K(`#5C4E40`))),o.add(Y(`NeemLeaves`,G(`#576B4B`),c,d)),Q(o,`neem`)}function he(e,t,n=1){let a=U(n*104729+7),o=new r,s=[],c=a()*Math.PI*2,u=.1+a()*.1,d=new i(0,-.1,0),f=Math.max(.14,e*.016);for(let t=1;t<=9;t++){let n=t/9,r=u*e*n*n,a=new i(Math.cos(c)*r,e*.82*n,Math.sin(c)*r);s.push(X(d,a,f*(1-n*.45)*(t%2?1.06:.96),f*(1-(n+.1)*.45))),d=a}o.add(Z(`PalmTrunk`,s,K(`#6A5A4A`)));let p=fe(Math.max(2.2,Math.min(t*.62,e*.34))),m=[];for(let e=0;e<30;e++){let t=e/30*Math.PI*2+a()*.35,n=.52-e%3*.36+a()*.16;m.push({pos:d.clone(),euler:new l(0,-t,n,`YZX`),scale:.88+a()*.26,tint:new _(a()>.5?`#576B4B`:`#788C68`)})}return m.push({pos:d.clone(),euler:new l(0,a()*Math.PI,1.15,`YZX`),scale:.72,tint:new _(`#9BAE86`)}),o.add(Y(`PalmFronds`,G(`#576B4B`),m,p)),Q(o,`palm`)}function ge(e,t,n=1,a=!1){let o=U(n*31337+3),s=new r,c=[],u=[],d=[],f=J(.15,.3,.05),p=pe(.25),m=Math.max(4,Math.round(e/.55));for(let n=0;n<m;n++){let r=(n/Math.max(1,m-1)-.5)*e*.9,s=(o()-.5)*.7,f=t*(.72+o()*.3),p=new i(r,a?0:-t/2,(o()-.5)*.3);for(let e=1;e<=5;e++){let m=e/5,h=new i(r+Math.sin(m*4+n)*.22+s*m,a?-f*m:-t/2+f*m,(o()-.5)*.35+m*.25);c.push(X(p,h,.045,.03)),p=h;let g=a?1-m*.35:.45+m*.55;o()<g+.25&&u.push({pos:h.clone(),euler:new l((o()-.5)*1.4,o()*Math.PI*2,(o()-.5)*1.2,`YXZ`),scale:.85+o()*.7,tint:new _(o()>.5?`#3D4E35`:`#576B4B`)}),o()<g&&d.push({pos:h.clone().add(new i((o()-.5)*.4,(o()-.5)*.3,.18+o()*.2)),euler:new l((o()-.5)*1.1,o()*Math.PI*2,o()-.5,`YXZ`),scale:.8+o()*.75,tint:new _(o()>.6?`#B8295C`:`#CF4574`)})}}return s.add(Z(`BougainvilleaStems`,c,K(`#5C4E40`))),s.add(Y(`BougainvilleaLeaves`,G(`#3D4E35`),u,f)),s.add(Y(`BougainvilleaBracts`,G(`#B8295C`),d,p)),Q(s,`bougainvillea`)}function $(e,t=1){let n=U(t*0xec4ba7+5),a=new r,o=[],s=[],c=J(e*.25,e*.5,e*.08),u=Math.round(60+e*50);for(let t=0;t<u;t++){let r=t*2.39996+n()*.5,a=1-t/Math.max(1,u-1)*1.55+(n()-.5)*.25,c=Math.sqrt(Math.max(0,1-a*a)),d=e*(.7+n()*.3),f=new i(Math.cos(r)*c*d,a*d,Math.sin(r)*c*d);t%5==0&&o.push(X(new i(0,0,0),f,.02,.01));let p=a>.3?n()>.5?`#788C68`:`#9BAE86`:n()>.5?`#576B4B`:`#3D4E35`;s.push({pos:f,euler:new l((n()-.5)*1.5,r+Math.PI/2+(n()-.5)*.8,(n()-.5)*1.2,`YXZ`),scale:.7+n()*.4,tint:new _(p)})}return o.length>0&&a.add(Z(`ShrubTwigs`,o,K(`#3E352B`))),a.add(Y(`ShrubLeaves`,G(`#576B4B`),s,c)),Q(a,`shrub`)}function _e(e,t=1){let n=U(t*271828+11),a=new r,o=[],s=[],c=J(e*.6,e*1.2,e*.15);for(let t=0;t<12;t++){let r=t/12*Math.PI*2+n()*.5,a=e*(1.2+n()*.8),c=new i(Math.cos(r)*a*.4,a*.7,Math.sin(r)*a*.4);o.push(X(new i(0,0,0),c,.04*e,.02*e)),s.push({pos:c,euler:new l(.4+n()*.3,-r+Math.PI/2,0,`YZX`),scale:1,tint:new _(n()>.5?`#576B4B`:`#788C68`)})}return a.add(Z(`TropicalStems`,o,K(`#576B4B`))),a.add(Y(`TropicalLeaves`,G(`#576B4B`),s,c)),Q(a,`tropical`)}function ve(e,t=1){let n=U(t),a=new r,o=J(e*.2,e,e*.1),s=[];for(let e=0;e<18;e++){let t=e<6?0:e<13?1:2,r=e/18*Math.PI*2+n()*.1,a=1.2-t*.3+n()*.2;s.push({pos:new i(0,0,0),euler:new l(a,r,0,`YXZ`),scale:1-t*.2,tint:new _(t===0?`#3D4E35`:t===1?`#576B4B`:`#788C68`)})}return a.add(Y(`AgaveLeaves`,G(`#576B4B`),s,o)),Q(a,`agave`)}function ye(e,t=1){let n=U(t*42+1),a=new r,o=ue(e*.08,e,e*.4),s=[];for(let e=0;e<24;e++){let t=e/24*Math.PI*2+n()*.2,r=.3+n()*.4;s.push({pos:new i(0,0,0),euler:new l(r,t,0,`YXZ`),scale:.7+n()*.4,tint:new _(n()>.5?`#788C68`:`#9BAE86`)})}return a.add(Y(`GrassBlades`,G(`#788C68`),s,o)),Q(a,`grass`)}export{O as _,he as a,le as c,oe as d,ce as f,k as g,j as h,me as i,H as l,A as m,ge as n,$ as o,re as p,ye as r,_e as s,ve as t,se as u};