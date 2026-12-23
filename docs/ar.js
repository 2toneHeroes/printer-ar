// スキャンできた面を色分けしながら実寸で置くWebXR画面。
// iPhone は Needle Go(App Clip)、Android は Chrome で動く。
import * as T from './vendor/three-ar.min.js';
const $ = i => document.getElementById(i), V = '?v=2';
const COL = {floor: 0x1fbf75, desk: 0x3b93ff, wall: 0xb18cff}, WARN = 0xff9d2e;
const UP = new T.Vector3(0, 1, 0), clip = /NeedleAppClip/i.test(navigator.userAgent);
window.NEEDLE_ENGINE_APPCLIP_DISABLE_MENU = true;
const v = () => new T.Vector3();

// ---- 場面 ----
const renderer = new T.WebGLRenderer({alpha: true, antialias: true});
renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setSize(innerWidth, innerHeight);
renderer.setClearColor(0, 0); renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local');
renderer.domElement.hidden = true; document.body.prepend(renderer.domElement);
const scene = new T.Scene(), camera = new T.PerspectiveCamera(60, 1, .02, 30);
const sun = new T.DirectionalLight(0xffffff, 2.2); sun.position.set(1, 3, 2);
scene.add(new T.HemisphereLight(0xffffff, 0x8a8f8d, 2), sun);
const surf = new T.Group(), item = new T.Group(); scene.add(surf, item); item.visible = false;

// 面の塗り。10cmの方眼(50cmごとに太線)を重ねて距離感の目安にする
const paint = c => new T.ShaderMaterial({
  transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  uniforms: {c: {value: new T.Color(c)}, k: {value: 1}},
  vertexShader: 'varying vec3 p;varying vec2 q;void main(){q=position.xz;p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform vec3 c;uniform float k;varying vec2 q;
   float g(float s,float w){vec2 a=q/s;vec2 d=abs(fract(a-.5)-.5)/max(fwidth(a),vec2(1e-5));return 1.-min(min(d.x,d.y)/w,1.);}
   void main(){float l=max(g(.1,1.2)*.35,g(.5,2.2)*.8);gl_FragColor=vec4(mix(c,vec3(1.),l*.6),(.3+l*.45)*k);
   #include <colorspace_fragment>
   }`});

// 置く場所の枠
const foot = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI/2), new T.MeshBasicMaterial({transparent: true, opacity: .6, depthWrite: false}));
const ring = new T.Mesh(new T.RingGeometry(.035, .05, 32).rotateX(-Math.PI/2), new T.MeshBasicMaterial({color: 0xffffff, depthTest: false}));
item.add(foot); scene.add(ring); ring.visible = false; ring.renderOrder = 5;

// ---- 機種 ----
let model, box, loading = 0;
async function pick(id) {
  const me = ++loading; $('go').disabled = true; $('go').textContent = '準備中'; $('err').hidden = true;
  try {
    const g = await new T.GLTFLoader().loadAsync(`models/${id}.glb${V}`);
    if (me !== loading) return;
    if (model) item.remove(model);
    model = g.scene; box = new T.Box3().setFromObject(model); item.add(model);  // 前に置いた位置が混ざらないよう、足す前に測る
    foot.scale.set(box.max.x-box.min.x+.12, 1, box.max.z-box.min.z+.12);  // 本体に隠れないよう6cmずつ外へ
    foot.position.set((box.max.x+box.min.x)/2, .003, (box.max.z+box.min.z)/2);
    await ready();
  } catch (e) { if (me === loading) fail('モデルを読み込めませんでした。通信を確認して、機種を選び直してください。', e); }
}
function fail(t, e) { if (e) console.error(e); $('err').hidden = false; $('err').textContent = t + (e ? `（${e.name}: ${e.message}）` : ''); }
async function ready() {
  // App Clip では navigator.xr が少し遅れて用意されることがある
  let ok = false;
  for (let i = 0; i < 12 && !ok; i++) {
    ok = !!await navigator.xr?.isSessionSupported('immersive-ar').catch(() => false);
    if (!ok) await new Promise(r => setTimeout(r, 300));
  }
  $('go').disabled = !ok; $('go').textContent = ok ? 'スキャンを始める' : 'ここではARを使えません';
  if (!ok) fail('最初のページに戻り、「部屋に置く」から開き直してください。');
}

// ---- セッション ----
let session, hitSrc, planes, cells, placed, yaw, tint, lost, t0, lastScan, aim, floorY, sawPlanes;
async function start() {
  $('go').disabled = true; $('err').hidden = true;
  try {
    session = await navigator.xr.requestSession('immersive-ar', {requiredFeatures: ['local'],
      optionalFeatures: ['hit-test', 'plane-detection', 'dom-overlay', 'local-floor'], domOverlay: {root: $('ui')}});
  } catch (e) { $('go').disabled = false; return fail('ARを開始できませんでした。カメラの使用を許可して、もう一度押してください。', e); }
  planes = new Map(); cells = new Map(); placed = null; yaw = 0; tint = true; lost = false; aim = null; floorY = null; sawPlanes = false;
  t0 = performance.now(); lastScan = 0; hitSrc = null; item.visible = false; surf.visible = true;
  session.addEventListener('end', stop, {once: true});
  document.documentElement.classList.add('xr');
  $('start').hidden = true; $('ui').hidden = false; renderer.domElement.hidden = false; buttons();
  try {
    await renderer.xr.setSession(session);
    if (clip) requestAnimationFrame(() => {  // App Clip はcanvasの画素数がそのまま描画解像度になる
      const d = Math.min(2, devicePixelRatio);
      renderer.domElement.width = Math.floor(innerWidth*d); renderer.domElement.height = Math.floor(innerHeight*d);
    });
    try { hitSrc = await session.requestHitTestSource({space: await session.requestReferenceSpace('viewer')}); }
    catch (e) { console.warn('hit-test なし', e); }
    // 1コマの失敗で止めず、原因を画面に出す
    renderer.setAnimationLoop((t, f) => { try { tick(t, f); } catch (e) { console.error(e); $('diag').textContent = `エラー: ${e.message}`; } });
  } catch (e) { session.end().catch(stop); fail('ARの準備に失敗しました。もう一度押してください。', e); }
}
function stop() {
  renderer.setAnimationLoop(null); document.documentElement.classList.remove('xr');
  for (const p of planes.values()) drop(p);
  for (const c of cells.values()) surf.remove(c.mesh);
  planes.clear(); cells.clear(); session = null; ring.visible = item.visible = false;
  $('ui').hidden = true; $('start').hidden = false; renderer.domElement.hidden = true; $('go').disabled = false;
}

// ---- 面 ----
function drop(p) { surf.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh.material.dispose(); p.line.geometry.dispose(); p.line.material.dispose(); }
function shape(p, poly) {
  const pts = poly.map(q => new T.Vector2(q.x, q.z)); p.poly = pts;
  p.area = Math.abs(T.ShapeUtils.area(pts));
  const at = new T.Float32BufferAttribute(poly.flatMap(q => [q.x, 0, q.z]), 3);
  p.mesh.geometry.dispose(); p.line.geometry.dispose();
  p.mesh.geometry = new T.BufferGeometry().setAttribute('position', at);
  // triangulateShape は末尾の重複点を消すことがあるので複製を渡す
  p.mesh.geometry.setIndex(T.ShapeUtils.triangulateShape(pts.slice(), []).flat());
  p.line.geometry = new T.BufferGeometry().setAttribute('position', at.clone());
}
function scan(frame, ref, eye) {
  const now = frame.detectedPlanes ?? frame.worldInformation?.detectedPlanes;
  if (!now) return;
  for (const [k, p] of planes) if (!now.has(k)) { drop(p); planes.delete(k); }
  for (const k of now) {
    const pose = frame.getPose(k.planeSpace, ref); if (!pose || k.polygon.length < 3) continue;
    let p = planes.get(k);
    if (!p) {
      p = {mesh: new T.Mesh(new T.BufferGeometry(), paint(COL.wall)), line: new T.LineLoop(new T.BufferGeometry(), new T.LineBasicMaterial({transparent: true})), inv: new T.Matrix4(), seen: -1};
      p.mesh.matrixAutoUpdate = false; p.mesh.frustumCulled = p.line.frustumCulled = false; p.mesh.add(p.line); surf.add(p.mesh); planes.set(k, p);
    }
    if (p.seen !== k.lastChangedTime) { p.seen = k.lastChangedTime; shape(p, [...k.polygon]); }
    p.mesh.matrix.fromArray(pose.transform.matrix); p.mesh.matrixWorldNeedsUpdate = true; p.inv.copy(p.mesh.matrix).invert();
    const e = p.mesh.matrix.elements; p.y = e[13]; p.flat = Math.abs(e[5]) > .9 && p.y < eye.y - .1;  // 天井は除く
    p.ceil = Math.abs(e[5]) > .9 && !p.flat;
  }
  sawPlanes ||= planes.size > 0;
  // いちばん低い水平面を床とみなす。小さい面の誤検出は無視
  const flats = [...planes.values()].filter(p => p.flat && p.area > .12);
  const low = flats.filter(p => p.y < eye.y - .6).map(p => p.y);
  floorY = low.length ? Math.min(...low) : null;
  for (const p of planes.values()) {
    p.kind = !p.flat ? 'wall' : floorY !== null && p.y < floorY + .12 ? 'floor' : 'desk';
    p.mesh.visible = !p.ceil;
    p.mesh.material.uniforms.c.value.set(COL[p.kind]); p.mesh.material.uniforms.k.value = p.flat ? 1 : .55;
    p.line.material.color.set(COL[p.kind]);
  }
}
function inside(p, x, y, z) {
  const q = v().set(x, y, z).applyMatrix4(p.inv), a = p.poly; let r = false;
  if (Math.abs(q.y) > .04) return false;
  for (let i = 0, j = a.length-1; i < a.length; j = i++)
    if ((a[i].y > q.z) !== (a[j].y > q.z) && q.x < (a[j].x-a[i].x)*(q.z-a[i].y)/(a[j].y-a[i].y)+a[i].x) r = !r;
  return r;
}
// 平面検出が使えない端末用: 当たった場所の周囲30cmを塗りためる
const cellGeo = new T.PlaneGeometry(.1, .1).rotateX(-Math.PI/2);
const key = (x, y, z) => [Math.round(x*10), Math.round(y*20), Math.round(z*10)].join();
function dab(h) {
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) {
    const x = Math.round(h.x*10+i)/10, z = Math.round(h.z*10+j)/10, k = key(x, h.y, z);
    if (cells.has(k) || cells.size > 3000) continue;
    const mesh = new T.Mesh(cellGeo, paint(COL.floor)); mesh.position.set(x, h.y, z); surf.add(mesh); cells.set(k, {mesh});
  }
}
const known = (x, y, z) => sawPlanes ? [...planes.values()].some(p => p.flat && inside(p, x, y, z))
  : [-.05, 0, .05].some(d => cells.has(key(x, y+d, z)));

// 設置面のうちスキャン済みの割合
function coverage(o) {
  let n = 0; const N = 7, c = Math.cos(o.yaw), s = Math.sin(o.yaw);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = box.min.x+(box.max.x-box.min.x)*i/(N-1), z = box.min.z+(box.max.z-box.min.z)*j/(N-1);
    if (known(o.pos.x+x*c+z*s, o.pos.y, o.pos.z-x*s+z*c)) n++;
  }
  return n/N/N;
}
// 画面中央の先にある水平面。色の付いた面を優先し、無ければ推定の当たりを使う
function target(frame, ref, eye, dir) {
  let best = null;
  for (const p of planes.values()) {
    if (!p.flat || dir.y > -.02) continue;
    const t = (p.y-eye.y)/dir.y, q = eye.clone().addScaledVector(dir, t);
    if (t > .15 && t < 8 && (!best || t < best.t) && inside(p, q.x, p.y, q.z)) best = {t, pos: q, sure: true};
  }
  if (best) return best;
  for (const h of hitSrc ? frame.getHitTestResults(hitSrc) : []) {
    const m = h.getPose(ref)?.transform.matrix;
    if (m && Math.abs(m[5]) > .85 && m[13] < eye.y-.1) return {pos: v().set(m[12], m[13], m[14]), sure: false};
  }
  return null;
}

// ---- 毎フレーム ----
function tick(time, frame) {
  if (!frame || !session) return;
  const ref = renderer.xr.getReferenceSpace(), vp = frame.getViewerPose(ref);
  lost = !vp || !!vp.emulatedPosition;
  if (vp) {
    const o = vp.transform.orientation, p = vp.transform.position;
    const eye = v().set(p.x, p.y, p.z), dir = v().set(0, 0, -1).applyQuaternion(new T.Quaternion(o.x, o.y, o.z, o.w));
    scan(frame, ref, eye);
    const hit = target(frame, ref, eye, dir);
    if (!lost && hit && !sawPlanes) dab(hit.pos);
    if (!placed) {
      if (hit) {
        const a = Math.atan2(eye.x-hit.pos.x, eye.z-hit.pos.z)+yaw;
        if (!aim) aim = {pos: hit.pos.clone(), yaw: a};
        aim.pos.lerp(hit.pos, .25); aim.yaw += Math.atan2(Math.sin(a-aim.yaw), Math.cos(a-aim.yaw))*.2; aim.sure = hit.sure;
      } else aim = null;
    } else {
      // スキャンが進んで面の高さが補正されたら、置いた物も追従させる
      const under = [...planes.values()].filter(q => q.flat && Math.abs(q.y-placed.pos.y) < .1 && inside(q, placed.pos.x, q.y, placed.pos.z)).sort((x, y) => y.area-x.area)[0];
      if (under) placed.pos.y += (under.y-placed.pos.y)*.1;
    }
    const cur = placed || aim;
    item.visible = !!cur; ring.visible = !!aim && !placed;
    if (cur) { item.position.copy(cur.pos); item.rotation.y = cur.yaw; if (aim) ring.position.copy(aim.pos).y += .006; }
    if (performance.now()-lastScan > 200) { lastScan = performance.now(); report(cur, eye); }
  } else if (performance.now()-lastScan > 200) { lastScan = performance.now(); report(placed || aim, null); }
  surf.visible = tint; renderer.render(scene, camera);
}
let cov = 0;
function report(cur, eye) {
  cov = cur ? coverage(cur) : 0; const full = cov > .97, pc = Math.round(cov*100);
  foot.material.color.set(full ? COL.floor : WARN); foot.visible = tint || !placed;
  const h = cur && floorY !== null ? cur.pos.y-floorY : null;
  $('ih').textContent = h === null ? '–' : h < .12 ? '床' : `床+${Math.round(h*100)}cm`;
  $('id').textContent = cur && eye ? `${eye.distanceTo(cur.pos).toFixed(2)}m` : '–';
  $('ic').textContent = cur ? pc+'%' : '–'; $('fill').style.width = pc+'%'; $('info').classList.toggle('ok', full);
  $('put').disabled = !placed && (!cur || lost);
  const wait = performance.now()-t0 > 12000;
  $('msg').textContent = lost ? '位置を見失いました。床や机を写して、ゆっくり動かしてください'
    : placed ? (full ? '置きました。近づいたり回り込んだりして確認できます' : '置きました。色のない部分も写すと、位置がより正確になります')
    : !cur ? (planes.size || cells.size ? '色の付いた床か机に、画面の中央を向けてください'
        : wait ? '見つかりにくいようです。明るくして、模様や物のある場所を写してください' : 'スマホをゆっくり左右に動かして、床や机を写してください')
    : full ? 'この場所は読み取れています。「ここに置く」を押せます'
    : 'オレンジの枠の周りも写してください。色で埋まらない所は、面からはみ出しています';
  $('kw').hidden = !sawPlanes;
  $('diag').textContent = `面 ${planes.size}・${sawPlanes ? '平面検出' : hitSrc ? '簡易検出' : '検出待ち'}${lost ? '・追跡なし' : ''}`;
}
function buttons() {
  $('put').textContent = placed ? '置き直す' : 'ここに置く'; $('tint').textContent = tint ? '色を消す' : '色を出す';
}
$('put').onclick = () => { if (placed) { yaw = 0; placed = null; aim = null; } else if (aim) placed = {pos: aim.pos.clone(), yaw: aim.yaw}; buttons(); };
$('rot').onclick = () => { if (placed) placed.yaw += Math.PI/4; else yaw += Math.PI/4; };
$('tint').onclick = () => { tint = !tint; buttons(); };
$('quit').onclick = () => session?.end().catch(stop);
$('go').onclick = start;
addEventListener('resize', () => { if (clip && session) { const d = Math.min(2, devicePixelRatio); renderer.domElement.width = innerWidth*d; renderer.domElement.height = innerHeight*d; } });

// ---- 開始 ----
try {
  const P = await fetch('printers.json'+V).then(r => r.json()), want = new URLSearchParams(location.search).get('m') || 'h3c-combo';
  for (const p of P) for (const [k, n] of [['combo', ' Combo'], ['solo', ''], ['combo-space', ' Combo＋必要スペース'], ['solo-space', '＋必要スペース']])
    $('sel').add(new Option(p.name+n, `${p.id}-${k}`));
  $('sel').value = want; if (!$('sel').value) $('sel').selectedIndex = 0;
  $('sel').onchange = () => pick($('sel').value);
  pick($('sel').value);
} catch (e) { fail('読み込めませんでした。通信を確認して開き直してください。', e); }
