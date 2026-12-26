import{B as e,Jt as t,gt as n,kt as r,nt as i,p as a,qt as o,tt as s,v as c,yt as l}from"./pathtracer-ZhbH2RXN.js";import{s as u}from"./three-Dg9miPeP.js";var d=3,f=3,p=9e4,m=new Set([`BoxGeometry`,`CylinderGeometry`,`ConeGeometry`,`SphereGeometry`,`IcosahedronGeometry`,`TorusGeometry`,`CircleGeometry`,`PlaneGeometry`,`RingGeometry`]),h=/^(Shrub|ShrubLeafCluster|TreeCanopy|TreeCanopyCore|TreeCanopyTop|TropicalLeaf|PlanterShrub|VineLeaf)$/,g=new Set([`SiteGround`,`__suBackface`,`SheetBackdrop`]);function _(e,t){if(t.has(e))return`shared:${e.uuid}`;if(!m.has(e.type))return null;let n=e.parameters;if(!n)return null;let r=e.getAttribute(`position`);return r?`${e.type}:${JSON.stringify(n)}:${r.count}:${e.getIndex()?.count??0}:${e.groups.length}`:null}function v(e){let t=0x811c9dc5,n=e=>{t^=e&65535,t=Math.imul(t,16777619),t^=e>>16&65535,t=Math.imul(t,16777619)};for(let t of[`position`,`normal`,`uv`]){let r=e.getAttribute(t);if(!r)continue;let i=r.array;for(let e=0;e<i.length;e++)n(Math.round(i[e]*4096))}let r=e.getIndex();if(r){let e=r.array;for(let t=0;t<e.length;t++)n(e[t]+1)}return(t>>>0).toString(36)}function y(e){if(e.isInstancedMesh||!e.visible||e.children.length>0||g.has(e.name)||Object.keys(e.userData).length>0)return!1;let t=e.material;if(!t||Array.isArray(t)||t.transparent)return!1;let n=e.geometry;return!(!n||!n.getAttribute(`position`)||Object.keys(n.morphAttributes).length>0||e.isSkinnedMesh)}function b(t,n=new Set){let r=0,a=[];t.traverse(e=>{let t=e;t.isMesh&&(r+=1,t.parent&&y(t)&&a.push(t))});let o=new Map,s=e=>{let t=o.get(e);return t===void 0&&(t=o.size,o.set(e,t)),t},c=e=>[s(e.parent),e.material.uuid,e.name,+!!e.castShadow,+!!e.receiveShadow,e.renderOrder,+!!e.frustumCulled].join(`|`),l=new Map,m=new Map,g=[];for(let e of a){if(h.test(e.name)&&!n.has(e.geometry)){g.push(e);continue}let t=_(e.geometry,n);if(t){let n=`${c(e)}|${t}`,r=l.get(n);r||(r={parent:e.parent,meshes:[],kind:`instance`},l.set(n,r)),r.meshes.push(e)}else{let t=e.geometry.getAttribute(`position`),n=`${c(e)}|${e.geometry.type}|${t.count}|${e.geometry.getIndex()?.count??0}`,r=m.get(n);r?r.push(e):m.set(n,[e])}}for(let e of m.values()){if(e.length<d){g.push(...e);continue}let t=new Map;for(let n of e){let e=v(n.geometry),r=t.get(e);r?r.push(n):t.set(e,[n])}for(let[e,n]of t)n.length>=d?l.set(`hash|${e}|${n[0].uuid}`,{parent:n[0].parent,meshes:n,kind:`instance`}):g.push(...n)}let b={enabled:!0,meshesBefore:r,meshesAfter:r,instancedGroups:0,instancedInstances:0,mergedGroups:0,mergedMeshes:0,topGroups:[]},x=[],S=new Set,C=(e,t,n)=>{let r=new Set(t),i=-1,a=[];for(let t=0;t<e.children.length;t++){let n=e.children[t];r.has(n)?(i===-1&&(i=a.length),n.parent=null):a.push(n)}n.parent=e,a.splice(i===-1?a.length:i,0,n),e.children=a};for(let t of l.values()){if(t.meshes.length<d)continue;let[r,...i]=t.meshes,a=new e(r.geometry,r.material,t.meshes.length);a.name=r.name,a.castShadow=r.castShadow,a.receiveShadow=r.receiveShadow,a.renderOrder=r.renderOrder,a.frustumCulled=r.frustumCulled,a.userData.__instancedFrom=t.meshes.length,t.meshes.forEach((e,t)=>{e.updateMatrix(),a.setMatrixAt(t,e.matrix),S.add(e)}),a.instanceMatrix.needsUpdate=!0,a.computeBoundingBox(),a.computeBoundingSphere(),C(t.parent,t.meshes,a);for(let e of i)e.geometry!==r.geometry&&!n.has(e.geometry)&&e.geometry.dispose();b.instancedGroups+=1,b.instancedInstances+=t.meshes.length,x.push({label:`${r.name||`(unnamed)`}×${t.meshes.length}`,count:t.meshes.length})}let w=new Map;for(let e of g){if(S.has(e)||!h.test(e.name))continue;let t=`${c(e)}|${e.geometry.type}`,n=w.get(t);n||(n={parent:e.parent,meshes:[],kind:`merge`},w.set(t,n)),n.meshes.push(e)}for(let e of w.values()){if(e.meshes.length<f||e.meshes.reduce((e,t)=>e+t.geometry.getAttribute(`position`).count,0)>p)continue;let t=e.meshes.some(e=>e.geometry.getAttribute(`uv`)),r=e.meshes.every(e=>e.geometry.getAttribute(`uv`));if(t&&!r||!e.meshes.every(e=>e.geometry.getAttribute(`normal`)))continue;let a=[],o=!0;for(let t of e.meshes)try{let e=t.geometry.clone();if(e.getIndex()){let t=e.toNonIndexed();e.dispose(),e=t}for(let t of Object.keys(e.attributes))t!==`position`&&t!==`normal`&&t!==`uv`&&e.deleteAttribute(t);t.updateMatrix(),e.applyMatrix4(t.matrix),a.push(e)}catch{o=!1;break}if(!o||a.length!==e.meshes.length){a.forEach(e=>e.dispose());continue}let s=u(a,!1);if(a.forEach(e=>e.dispose()),!s)continue;let[c,...l]=e.meshes,d=new i(s,c.material);d.name=c.name,d.castShadow=c.castShadow,d.receiveShadow=c.receiveShadow,d.renderOrder=c.renderOrder,d.frustumCulled=c.frustumCulled,d.userData.__mergedFrom=e.meshes.length,e.meshes.forEach(e=>S.add(e)),C(e.parent,e.meshes,d);for(let e of[c,...l])n.has(e.geometry)||e.geometry.dispose();b.mergedGroups+=1,b.mergedMeshes+=e.meshes.length,x.push({label:`${c.name} (merged)×${e.meshes.length}`,count:e.meshes.length})}let T=0;return t.traverse(e=>{e.isMesh&&(T+=1)}),b.meshesAfter=T,b.topGroups=x.sort((e,t)=>t.count-e.count).slice(0,14).map(e=>e.label),b}function x(e){e.updateWorldMatrix(!0,!1);let t=e;if(!t.isInstancedMesh)return[e.matrixWorld.clone()];let n=[],r=new s;for(let i=0;i<t.count;i++)t.getMatrixAt(i,r),n.push(new s().multiplyMatrices(e.matrixWorld,r));return n}function S(e){let n=[];e.traverse(e=>{e.isInstancedMesh&&n.push(e)});let r=0,a=new s,o=new t,c=new l,u=new t;for(let e of n){let t=e.parent;if(!t)continue;let n=t.children.indexOf(e);t.remove(e);let s=[];for(let t=0;t<e.count;t++){e.getMatrixAt(t,a),a.decompose(o,c,u);let n=new i(e.geometry,e.material);n.name=e.name,n.castShadow=e.castShadow,n.receiveShadow=e.receiveShadow,n.renderOrder=e.renderOrder,n.position.copy(o),n.quaternion.copy(c),n.scale.copy(u),s.push(n),r+=1}t.children.splice(Math.max(0,n),0,...s);for(let e of s)e.parent=t}return r}function C(e,t=[]){e.updateMatrixWorld(!0);let n=[],r=e=>{if(e.visible){e.isMesh&&n.push(e);for(let t of e.children)r(t)}};r(e);let o={meshesBefore:n.length,meshesAfter:n.length,mergedGroups:0,mergedMeshes:0,triangles:0},s=new Map;for(let e of n){let t=e.material;if(!t||Array.isArray(e.material)||t.transparent||t.alphaTest>0||t.vertexColors||e.isSkinnedMesh||e.morphTargetInfluences||!e.geometry?.getAttribute(`position`))continue;let n=t.uuid,r=s.get(n);r?r.push(e):s.set(n,[e])}let c=e=>{try{let t=e.geometry.clone();for(let e of Object.keys(t.attributes))e!==`position`&&e!==`normal`&&e!==`uv`&&t.deleteAttribute(e);let n=t.getAttribute(`position`);if(t.getAttribute(`uv`)||t.setAttribute(`uv`,new a(new Float32Array(n.count*2),2)),t.getAttribute(`normal`)||t.computeVertexNormals(),t.applyMatrix4(e.matrixWorld),e.matrixWorld.determinant()<0){let e=t.getIndex();if(e){let t=e.array;for(let e=0;e+2<t.length;e+=3){let n=t[e+1];t[e+1]=t[e+2],t[e+2]=n}e.needsUpdate=!0}else for(let e of[`position`,`normal`,`uv`]){let n=t.getAttribute(e),r=n.itemSize,i=n.array,a=new Float32Array(r);for(let e=0;e+2<n.count;e+=3){let t=(e+1)*r,n=(e+2)*r;a.set(i.subarray(t,t+r)),i.copyWithin(t,n,n+r),i.set(a,n)}n.needsUpdate=!0}}return t}catch{return null}},l=0;for(let n of s.values()){if(n.length<2)continue;let r=[],a=!0;for(let e of n){let t=c(e);if(!t){a=!1;break}r.push(t)}if(!a){for(let e of r)e.dispose();continue}let s=r.some(e=>!e.getIndex())?r.map(e=>{if(!e.getIndex())return e;let t=e.toNonIndexed();return e.dispose(),t}):r,d=u(s,!1);for(let e of s)e.dispose();if(!d)continue;let f=new i(d,n[0].material);f.name=`PathMerged_${n[0].name||`mesh`}x${n.length}`,f.castShadow=n.some(e=>e.castShadow),f.receiveShadow=n.some(e=>e.receiveShadow);for(let e of n)e.parent?.remove(e);e.add(f),t.push(d),o.mergedGroups+=1,o.mergedMeshes+=n.length,l+=n.length-1}return o.meshesAfter=o.meshesBefore-l,e.traverse(e=>{let t=e;if(!t.isMesh||!t.geometry)return;let n=t.geometry.getIndex(),r=t.geometry.getAttribute(`position`);o.triangles+=Math.floor((n?n.count:r.count)/3)}),o}var w={"sheer-drapes":0,sheer:1,drapes:2,"open-drapes":3,blinds:4,"open-interior":5},T={uOrtho:{value:0},uWarm:{value:0},uDaylight:{value:1}};function E(e,t){let n=e.isOrthographicCamera;T.uOrtho.value=+!!n,T.uWarm.value=t,T.uDaylight.value=1-t*.45}var D=`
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
`,O=`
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
  float indoorExposure = mix(0.28, 0.82, uWarm);
  vec3 indoor = col * indoorExposure;
  indoor = mix(indoor, indoor * vec3(1.18, 0.90, 0.66), uWarm * 0.72);

  // World-space Fresnel sky/horizon reflection (shifts naturally as you orbit)
  vec3 wViewDir = normalize(cameraPosition - vWorldPos);
  vec3 wNorm = normalize(vWorldNormal);
  if (dot(wNorm, wViewDir) < 0.0) wNorm = -wNorm;
  vec3 reflDir = reflect(-wViewDir, wNorm);
  reflDir = normalize(mix(reflDir, vec3(0.0, 0.24, 0.97), uOrtho));

  vec3 daySkyZenith = vec3(0.09, 0.26, 0.58);
  vec3 daySkyHorizon = vec3(0.56, 0.72, 0.86);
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
  float fres = 0.05 + 0.52 * pow(1.0 - ndotv, 4.0);
  float streak = exp(-pow((uv.x + uv.y * 0.55 - 0.85 - seedA * 0.3) * 3.4, 2.0)) * 0.07 * uDaylight;

  // Low-E cool glass transmittance + outer Fresnel sky reflection
  vec3 glassTint = vec3(0.76, 0.87, 0.93);
  vec3 finalCol = indoor * glassTint * (1.0 - fres * 0.65) + envRefl * (fres + streak) * (0.45 + 0.55 * uDaylight);

  gl_FragColor = vec4(finalCol, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;function k(e){let t=e.seed??1,n=new c([`#E3D5BC`,`#DCCDB2`,`#E8DCC4`,`#D8C8AC`][Math.abs(Math.round(t))%4]),i=new r({vertexShader:D,fragmentShader:O,uniforms:{uSize:{value:new o(e.widthFt,e.heightFt)},uDepth:{value:Math.max(3.5,Math.min(11,e.heightFt*1.35))},uStyle:{value:w[e.style]},uSeed:{value:t},uDrape:{value:new c(e.drapeColor??`#C9A27E`)},uWall:{value:n},uOrtho:T.uOrtho,uWarm:T.uWarm,uDaylight:T.uDaylight},side:2});return i.userData.__fenestra=!0,i.userData.__exactHex=`#B9CFE2`,i.userData.__exactOpacity=1,i}function A(e){let t=new n(e.widthFt,e.heightFt),r=new i(t,k(e));return r.name=`FenestraGlass`,r.castShadow=!1,r.receiveShadow=!1,r}function j(e,t){let n=new i(e,k(t));return n.name=`FenestraGlass`,n.castShadow=!1,n.receiveShadow=!1,n}function M(e,t,n){let r=0x811c9dc5;for(let t=0;t<e.length;t++)r^=e.charCodeAt(t),r=Math.imul(r,16777619);return Math.abs(r)%997+Math.round(t)*.01+Math.round(n)*.001}export{S as a,b as c,E as i,A as n,C as o,M as r,x as s,j as t};