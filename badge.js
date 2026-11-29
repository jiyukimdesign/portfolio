// 목걸이 ID 카드 (Three.js)
// 두 갈래 끈은 늘어나면 당기는 스프링으로 계산해서, 카드를 끌었다 놓으면 팽팽하게 튕겨 올라와요.
// 카드는 끈이 만나는 지점에 매달린 진자처럼 흔들리고 비틀려요.
// 카드를 마우스(손가락)로 잡아 끌 수 있어요. WebGL이 안 되면 HTML 카드(.badge-fallback)가 그대로 보여요.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const wrap = document.getElementById('badge');
const canvas = document.getElementById('badge-canvas');
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function hasWebGL() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; }
}

if (wrap && canvas && hasWebGL()) start();

async function start() {
  // 카드 앞면에 쓰는 글꼴이 다 불러와진 뒤에 그려요
  try {
    await Promise.all([
      document.fonts.load('600 140px Inter'),
      document.fonts.load('400 28px "Geist Mono"'),
      document.fonts.load('500 40px "Pretendard Variable"'),
    ]);
  } catch (e) { /* 글꼴이 없어도 기본 글꼴로 그려요 */ }

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0, 10);

  // 반사용 주변 환경 (금속 고리와 비닐 케이스에 빛이 비쳐요)
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  scene.add(new THREE.AmbientLight(0xffffff, 0.4));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(-3, 5, 6);
  scene.add(key);

  // ---- 크기 ----
  const CW = 1.3, CH = 1.84;                // 카드
  const SW = CW + 0.16, SH = CH + 0.46;      // 투명 케이스 (위쪽 칸에 구멍·홈)
  const STRAP_W = 0.1;                      // 끈 너비
  const TAIL = 0.26;                        // 두 갈래가 만난 뒤 한 줄로 내려오는 끈 길이
  const HW = 0.25;                          // 고리 부품 전체 높이 (D링 ~ 고리 끝)
  const SLEEVE_TOP = -(TAIL + HW);          // 끈 만나는 점 기준 케이스 윗변 위치

  // ---- 카드 + 케이스 ----
  const face = new THREE.CanvasTexture(drawFront());
  face.colorSpace = THREE.SRGBColorSpace; face.anisotropy = 8;
  const back = new THREE.CanvasTexture(drawBack());
  back.colorSpace = THREE.SRGBColorSpace;
  const edge = new THREE.MeshBasicMaterial({ color: 0xe6e6e6 });
  const card = new THREE.Mesh(
    new THREE.BoxGeometry(CW, CH, 0.012),
    [edge, edge, edge, edge, new THREE.MeshBasicMaterial({ map: face, toneMapped: false }), new THREE.MeshBasicMaterial({ map: back, toneMapped: false })]
  );
  card.position.y = SLEEVE_TOP - SH + CH / 2 + 0.08;

  const sleeveTex = new THREE.CanvasTexture(drawSleeve(true)); sleeveTex.colorSpace = THREE.SRGBColorSpace;
  const sleeveBackTex = new THREE.CanvasTexture(drawSleeve(false)); sleeveBackTex.colorSpace = THREE.SRGBColorSpace;
  // 앞면: 반들반들한 비닐 (주변 환경이 비쳐서 움직일 때 빛이 흘러요)
  const sleeve = new THREE.Mesh(
    new THREE.PlaneGeometry(SW, SH),
    new THREE.MeshPhysicalMaterial({ map: sleeveTex, transparent: true, depthWrite: false, roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.0, specularIntensity: 1 })
  );
  sleeve.position.set(0, SLEEVE_TOP - SH / 2, 0.022);
  const sleeveBack = new THREE.Mesh(
    new THREE.PlaneGeometry(SW, SH),
    new THREE.MeshPhysicalMaterial({ map: sleeveBackTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.1, envMapIntensity: 0.8 })
  );
  sleeveBack.position.set(0, SLEEVE_TOP - SH / 2, -0.022);
  sleeveBack.renderOrder = -1;

  // ---- 고리: 한 줄 끈 → D링 → 회전 고리 → 납작한 걸쇠 → 케이스 홈에 걸린 갈고리 ----
  const metal = new THREE.MeshStandardMaterial({ color: 0xe9ecef, metalness: 1, roughness: 0.22, envMapIntensity: 1.3 });
  const strapMat = new THREE.MeshStandardMaterial({ color: 0x2b2d2a, roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
  const tailTex = new THREE.CanvasTexture(drawStitch()); tailTex.colorSpace = THREE.SRGBColorSpace;
  const tail = new THREE.Mesh(new THREE.PlaneGeometry(STRAP_W, TAIL + 0.04),
    new THREE.MeshStandardMaterial({ map: tailTex, roughness: 0.85, side: THREE.DoubleSide }));
  tail.position.set(0, -TAIL / 2 + 0.02, -0.005);
  // D링 (둥근 모서리 네모 고리)
  const dShape = new THREE.CurvePath();
  const dw = 0.075, dh = 0.055, dr = 0.02, dy = -TAIL - dh + 0.015;
  const rr = (x, y, w, h, r) => {
    const sh = new THREE.Shape();
    sh.moveTo(x - w + r, y + h); sh.lineTo(x + w - r, y + h); sh.quadraticCurveTo(x + w, y + h, x + w, y + h - r);
    sh.lineTo(x + w, y - h + r); sh.quadraticCurveTo(x + w, y - h, x + w - r, y - h); sh.lineTo(x - w + r, y - h);
    sh.quadraticCurveTo(x - w, y - h, x - w, y - h + r); sh.lineTo(x - w, y + h - r); sh.quadraticCurveTo(x - w, y + h, x - w + r, y + h);
    return sh;
  };
  const dPts = rr(0, dy, dw, dh, dr).getSpacedPoints(64).map((v) => new THREE.Vector3(v.x, v.y, 0));
  const dRing = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(dPts, true), 96, 0.011, 10, true), metal);
  // 끈이 D링을 감아 돌아가는 부분
  const wrapStrap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, STRAP_W * 0.98, 12, 1, true), strapMat);
  wrapStrap.rotation.z = Math.PI / 2; wrapStrap.position.set(0, dy + dh - 0.005, 0);
  // 회전 고리(마디 두 개) + 걸쇠 + 갈고리
  const swivelY = dy - dh - 0.012;
  const sw1 = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.03, 20), metal); sw1.position.y = swivelY;
  const sw2 = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.025, 20), metal); sw2.position.y = swivelY - 0.026;
  const stemTop = swivelY - 0.04, stemBot = SLEEVE_TOP - 0.11;
  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.032, stemTop - stemBot, 0.012), metal);
  stem.position.y = (stemTop + stemBot) / 2;
  const gate = new THREE.Mesh(new THREE.BoxGeometry(0.008, (stemTop - stemBot) * 0.55, 0.014), metal);
  gate.position.set(0.02, stemTop - (stemTop - stemBot) * 0.45, 0.004);
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.009, 10, 24, Math.PI), metal);
  hook.rotation.set(Math.PI / 2, 0, 0); hook.position.set(0, stemBot, 0);

  const group = new THREE.Group();
  group.add(sleeveBack, card, sleeve, tail, dRing, wrapStrap, sw1, sw2, stem, gate, hook);
  scene.add(group);

  // ---- 두 갈래 끈 (납작한 리본) ----
  const SAMPLES = 32;
  const strapGeo = new THREE.BufferGeometry();
  const strapPos = new Float32Array(2 * (SAMPLES + 1) * 2 * 3);
  const idx = [];
  for (let side = 0; side < 2; side++) {
    const o = side * (SAMPLES + 1) * 2;
    for (let k = 0; k < SAMPLES; k++) { const a = o + k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  strapGeo.setIndex(idx);
  strapGeo.setAttribute('position', new THREE.BufferAttribute(strapPos, 3));
  const strap = new THREE.Mesh(strapGeo, strapMat);
  strap.frustumCulled = false;
  scene.add(strap);

  // ---- 물리: 끈 = 늘어날 때만 당기는 스프링, 카드 = 진자 ----
  const SPREAD = 0.5, DEPTH = 2.15;         // 위쪽 끈 간격(반), 평소 매달린 깊이
  const G = 9.8, K = 260, C = 5.5;          // 중력, 끈 탄성, 끈 감쇠
  const PEND = 1.45;                        // 진자 길이 (끈 만나는 점 ~ 카드 중심)
  let anchorL = new THREE.Vector3(), anchorR = new THREE.Vector3(), L0 = 1;
  const J = new THREE.Vector3(), V = new THREE.Vector3();   // 끈이 만나는 점, 속도
  let phi = 0, phiV = 0, twist = 0, twistV = 0;
  let view = { w: 1, h: 1 }, ready = false;

  function layout() {
    const r = wrap.getBoundingClientRect();
    const w = Math.max(1, r.width), h = Math.max(1, r.height);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const vh = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    view = { w: vh * camera.aspect, h: vh };
    // 넓은 화면: 콘텐츠 오른쪽 끝 근처에 매달고, 좁은 화면: 가운데
    let ax = 0.5;
    if (getComputedStyle(wrap).position === 'absolute') {
      const right = Math.min(w, (w + 1024) / 2) - 32;
      ax = (right - 220) / w;
    }
    const cx = (ax - 0.5) * view.w, top = view.h / 2 + 0.15;
    anchorL.set(cx - SPREAD, top, 0);
    anchorR.set(cx + SPREAD, top, 0);
    L0 = Math.hypot(SPREAD, DEPTH) - 0.02;
    if (!ready) { J.set(cx + 0.35, top - DEPTH + 0.55, 0); V.set(0, 0, 0); ready = true; } // 처음엔 살짝 들린 채 시작해서 통 튕기며 자리잡아요
  }
  layout();
  new ResizeObserver(layout).observe(wrap);

  // ---- 잡아끌기 ----
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let drag = null; // { offset, target }
  function setRay(e) {
    const r = wrap.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return r;
  }
  function toWorld(e) {
    setRay(e);
    const t = -ray.ray.origin.z / ray.ray.direction.z;
    return ray.ray.origin.clone().add(ray.ray.direction.clone().multiplyScalar(t));
  }
  function hit(e) {
    const r = wrap.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return false;
    setRay(e);
    return ray.intersectObjects([card, sleeve], false).length > 0;
  }
  window.addEventListener('pointerdown', (e) => {
    if (!hit(e)) return;
    e.preventDefault();
    const w = toWorld(e);
    drag = { offset: w.clone().sub(J), target: w };
    document.body.classList.add('badge-grabbing');
  });
  window.addEventListener('pointermove', (e) => {
    if (drag) { drag.target = toWorld(e); return; }
    document.body.classList.toggle('badge-hover', hit(e));
  });
  const release = () => { drag = null; document.body.classList.remove('badge-grabbing'); };
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);

  // ---- 계산 ----
  const F = new THREE.Vector3(), d = new THREE.Vector3();
  function pull(anchor) {
    d.copy(J).sub(anchor);
    const len = d.length(), stretch = len - L0;
    if (stretch <= 0) return;                // 느슨하면 당기지 않아요 (끈은 밀 수 없으니까)
    d.divideScalar(len);
    const vAlong = V.dot(d);
    // 많이 늘어날수록 훨씬 세게 당겨서 끈이 거의 안 늘어나요
    const k = K * (1 + stretch * 40);
    F.addScaledVector(d, -(k * stretch + C * vAlong));
  }
  function step(dt) {
    const ax0 = V.x;
    F.set(0, -G * 1.0, 0);
    pull(anchorL); pull(anchorR);
    if (drag && drag.target) {
      const T = drag.target.clone().sub(drag.offset);
      F.addScaledVector(T.sub(J), 140).addScaledVector(V, -14);
    }
    F.addScaledVector(V, -1.1);              // 공기 저항
    V.addScaledVector(F, dt);
    V.z *= 0.9;
    J.addScaledVector(V, dt);
    J.z *= 0.9;
    const accX = (V.x - ax0) / dt;

    // 카드 흔들림 (진자) + 비틀림
    phiV += (-(G / PEND) * Math.sin(phi) - (accX / PEND) * Math.cos(phi) - phiV * 3.2) * dt;
    phi += phiV * dt;
    twistV += (-twist * 18 - twistV * 1.6 + accX * 0.035) * dt;
    twist = THREE.MathUtils.clamp(twist + twistV * dt, -1.1, 1.1);
  }

  // 끈 모양: 팽팽하면 곧게, 느슨하면 아래로 처지게
  const A = new THREE.Vector3(), B = new THREE.Vector3(), Q = new THREE.Vector3(), P = new THREE.Vector3(), Tn = new THREE.Vector3();
  function drawStrap() {
    let o = 0;
    for (const anchor of [anchorL, anchorR]) {
      A.copy(anchor); B.copy(J);
      const len = A.distanceTo(B), slack = Math.max(0, L0 - len);
      Q.copy(A).add(B).multiplyScalar(0.5);
      Q.y -= Math.sqrt(slack * L0) * 0.75;
      for (let k = 0; k <= SAMPLES; k++) {
        const t = k / SAMPLES, u = 1 - t;
        P.set(u * u * A.x + 2 * u * t * Q.x + t * t * B.x, u * u * A.y + 2 * u * t * Q.y + t * t * B.y, -0.01);
        Tn.set(2 * u * (Q.x - A.x) + 2 * t * (B.x - Q.x), 2 * u * (Q.y - A.y) + 2 * t * (B.y - Q.y), 0).normalize();
        const nx = -Tn.y * STRAP_W / 2, ny = Tn.x * STRAP_W / 2;
        strapPos.set([P.x - nx, P.y - ny, P.z, P.x + nx, P.y + ny, P.z], o);
        o += 6;
      }
    }
    strapGeo.attributes.position.needsUpdate = true;
    strapGeo.computeVertexNormals();
    group.position.copy(J);
    group.rotation.set(0, twist, phi);
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    const sub = 8;
    for (let s = 0; s < sub; s++) step(dt / sub);
    drawStrap();
    renderer.render(scene, camera);
    if (!reduce) requestAnimationFrame(frame);
  }
  if (reduce) { J.set((anchorL.x + anchorR.x) / 2, anchorL.y - DEPTH, 0); drawStrap(); renderer.render(scene, camera); }
  else requestAnimationFrame(frame);
  wrap.classList.add('is-3d');
}

// ---- 한 줄로 내려오는 끈 (박음질 두 줄) ----
function drawStitch() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 192;
  const g = c.getContext('2d');
  g.fillStyle = '#2b2d2a'; g.fillRect(0, 0, 64, 192);
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2; g.setLineDash([6, 5]);
  for (const y of [40, 58]) { g.beginPath(); g.moveTo(6, y); g.lineTo(58, y); g.stroke(); }
  return c;
}

// ---- 카드 앞면 그리기 ----
function drawFront() {
  const W = 1040, H = Math.round(1040 * 1.84 / 1.3);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
  const P = 90;
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#1e1e1e';
  g.font = '600 230px Inter, "Pretendard Variable", sans-serif';
  if ('letterSpacing' in g) g.letterSpacing = '-6px';
  g.fillText('Jiyu', P - 8, 330);
  g.fillStyle = '#9a9a9a';
  g.fillText('Kim', P - 8, 530);
  if ('letterSpacing' in g) g.letterSpacing = '2px';

  const label = (t, y) => {
    g.fillStyle = '#8a8a8a';
    g.font = '400 40px "Geist Mono", ui-monospace, monospace';
    g.fillText(t.toUpperCase(), P, y);
  };
  const chip = (t, x, y) => {
    g.font = '500 48px "Pretendard Variable", Inter, sans-serif';
    if ('letterSpacing' in g) g.letterSpacing = '0px';
    const w = g.measureText(t).width + 56, h = 78;
    g.fillStyle = '#1e1e1e';
    round(g, x, y - h + 18, w, h, 39); g.fill();
    g.fillStyle = '#ffffff'; g.fillText(t, x + 28, y - 4);
    return w;
  };
  label('Currently', H - 470);
  g.fillStyle = '#1e1e1e';
  g.font = '500 56px "Pretendard Variable", Inter, sans-serif';
  if ('letterSpacing' in g) g.letterSpacing = '-0.5px';
  g.fillText('Product Designer, Seoul', P, H - 395);
  label('Previously', H - 265);
  chip('VCD @ SAIC', P, H - 165);
  return c;
}

function drawBack() {
  const W = 520, H = Math.round(520 * 1.84 / 1.3);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#f6f6f6'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#9a9a9a';
  g.font = '400 22px "Geist Mono", ui-monospace, monospace';
  g.textAlign = 'center';
  g.fillText('JIYUKIM.COM', W / 2, H / 2);
  return c;
}

// ---- 투명 케이스 그리기 (앞면: 테두리·구멍·홈·반사광 / 뒷면: 흐린 판) ----
function drawSleeve(front) {
  const SW = 1.3 + 0.16, SH = 1.84 + 0.46, S = 700;
  const W = Math.round(S * SW), H = Math.round(S * SH);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const r = 26;
  // 비닐 바탕
  round(g, 3, 3, W - 6, H - 6, r);
  g.fillStyle = front ? 'rgba(255,255,255,0.04)' : 'rgba(238,240,243,0.3)';
  g.fill();
  if (front) {
    // 반사광
    const sh = g.createLinearGradient(0, 0, W, H);
    sh.addColorStop(0, 'rgba(255,255,255,0.35)'); sh.addColorStop(0.35, 'rgba(255,255,255,0)');
    sh.addColorStop(0.62, 'rgba(255,255,255,0)'); sh.addColorStop(0.7, 'rgba(255,255,255,0.18)'); sh.addColorStop(0.78, 'rgba(255,255,255,0)');
    g.save(); round(g, 3, 3, W - 6, H - 6, r); g.clip(); g.fillStyle = sh; g.fillRect(0, 0, W, H); g.restore();
  }
  // 바깥 테두리 + 안쪽 용착선
  g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.16)';
  round(g, 3, 3, W - 6, H - 6, r); g.stroke();
  g.lineWidth = 2; g.strokeStyle = 'rgba(0,0,0,0.08)';
  round(g, 16, 16, W - 32, H - 32, r - 10); g.stroke();
  // 위쪽 칸: 구멍 두 개 + 가운데 클립 홈 + 칸 나누는 선
  const head = Math.round(S * 0.3);
  g.beginPath(); g.moveTo(16, head); g.lineTo(W - 16, head); g.stroke();
  // 구멍: 두꺼운 고리 모양
  for (const x of [W * 0.15, W * 0.85]) {
    g.lineWidth = 9; g.strokeStyle = 'rgba(0,0,0,0.07)'; g.beginPath(); g.arc(x, head * 0.5, 24, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 2.5; g.strokeStyle = 'rgba(0,0,0,0.22)'; g.beginPath(); g.arc(x, head * 0.5, 29, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(x, head * 0.5, 19, 0, Math.PI * 2); g.stroke();
  }
  // 클립 홈
  g.lineWidth = 2.5; g.strokeStyle = 'rgba(0,0,0,0.22)';
  round(g, W / 2 - 100, head * 0.5 - 16, 200, 32, 16); g.stroke();
  // 칸 아래 지퍼처럼 눌린 이음 띠 (반짝이는 점)
  g.lineWidth = 2; g.strokeStyle = 'rgba(0,0,0,0.12)';
  for (const y of [head + 10, head + 22]) { g.beginPath(); g.moveTo(16, y); g.lineTo(W - 16, y); g.stroke(); }
  g.fillStyle = 'rgba(255,255,255,0.9)';
  for (let x = 40; x < W - 30; x += 37 + (x * 7) % 23) { g.fillRect(x, head + 14 + (x % 3), 5, 2); }
  return c;
}

function round(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
