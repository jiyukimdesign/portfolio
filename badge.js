// 목걸이 ID 카드 (Three.js)
// 줄은 마디를 이은 밧줄처럼 물리 계산(verlet)을 하고, 카드는 그 끝에 매달려 흔들려요.
// 카드를 마우스(손가락)로 잡아 끌 수 있어요. WebGL이 안 되면 HTML 카드(.badge-fallback)가 그대로 보여요.
import * as THREE from 'three';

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

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0, 10);

  scene.add(new THREE.AmbientLight(0xffffff, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 1.4);
  key.position.set(-3, 4, 6);
  scene.add(key);

  // ---- 카드 ----
  const CW = 1.3, CH = 1.84;               // 카드 크기 (월드 단위)
  const SW = CW + 0.16, SH = CH + 0.46;     // 투명 케이스 크기 (위쪽에 구멍 자리)
  const RING = 0.26;                       // 고리에서 케이스 윗변까지
  const face = new THREE.CanvasTexture(drawFront());
  face.colorSpace = THREE.SRGBColorSpace;
  face.anisotropy = 8;
  const back = new THREE.CanvasTexture(drawBack());
  back.colorSpace = THREE.SRGBColorSpace;
  const edge = new THREE.MeshBasicMaterial({ color: 0xe6e6e6 });
  const card = new THREE.Mesh(
    new THREE.BoxGeometry(CW, CH, 0.012),
    [edge, edge, edge, edge,
      new THREE.MeshBasicMaterial({ map: face }),
      new THREE.MeshBasicMaterial({ map: back })]
  );
  card.position.y = -RING - SH + CH / 2 + 0.08;
  // 투명 비닐 케이스: 앞·뒤 두 장 (테두리, 구멍 두 개, 클립 넣는 홈, 반사광)
  const sleeveTex = new THREE.CanvasTexture(drawSleeve(true));
  sleeveTex.colorSpace = THREE.SRGBColorSpace;
  const sleeveBackTex = new THREE.CanvasTexture(drawSleeve(false));
  sleeveBackTex.colorSpace = THREE.SRGBColorSpace;
  const sleeve = new THREE.Mesh(
    new THREE.PlaneGeometry(SW, SH),
    new THREE.MeshBasicMaterial({ map: sleeveTex, transparent: true, depthWrite: false })
  );
  sleeve.position.set(0, -RING - SH / 2, 0.02);
  const sleeveBack = new THREE.Mesh(
    new THREE.PlaneGeometry(SW, SH),
    new THREE.MeshBasicMaterial({ map: sleeveBackTex, transparent: true, depthWrite: false, side: THREE.DoubleSide })
  );
  sleeveBack.position.set(0, -RING - SH / 2, -0.02);
  sleeveBack.renderOrder = -1;
  // 금속 고리 + 클립
  const metal = new THREE.MeshStandardMaterial({ color: 0xc9cdd3, metalness: 0.55, roughness: 0.3 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 8, 20), metal);
  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.02), metal);
  stem.position.y = -0.11;
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.01, 8, 16, Math.PI * 1.4), metal);
  hook.position.y = -0.22; hook.rotation.z = Math.PI * 0.8;
  const group = new THREE.Group();
  group.add(sleeveBack, card, sleeve, ring, stem, hook);
  scene.add(group);

  // ---- 목걸이 줄: 위에서 두 갈래로 내려와 고리에서 만나는 V자 납작한 끈 ----
  const strapMat = new THREE.MeshStandardMaterial({ color: 0x2a2a28, roughness: 0.9, side: THREE.DoubleSide });
  const SAMPLES = 40, STRAP_W = 0.1;
  const strapGeo = new THREE.BufferGeometry();
  const strapPos = new Float32Array(2 * (SAMPLES + 1) * 2 * 3);
  const idx = [];
  for (let side = 0; side < 2; side++) {
    const o = side * (SAMPLES + 1) * 2;
    for (let k = 0; k < SAMPLES; k++) {
      const a = o + k * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, b, c, b, d, c);
    }
  }
  strapGeo.setIndex(idx);
  strapGeo.setAttribute('position', new THREE.BufferAttribute(strapPos, 3));
  const strap = new THREE.Mesh(strapGeo, strapMat);
  strap.frustumCulled = false;
  scene.add(strap);

  // ---- 물리 (verlet) ----
  const M = 10, SEG = 0.26, GRAV = -9.8, DAMP = 0.975, SPREAD = 0.5;
  const N = 2 * M + 1;                     // 왼쪽 끝 … 고리(가운데) … 오른쪽 끝
  let pts = [], anchorL = new THREE.Vector3(), anchorR = new THREE.Vector3();
  let cardA = 0, cardAV = 0;                // 카드 흔들림 각도(z축)
  let twist = 0, twistV = 0;                // 카드 좌우 비틀림(y축)
  let view = { w: 1, h: 1 };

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
    if (!pts.length) {
      for (let i = 0; i < N; i++) {
        const t = i / (N - 1), depth = 1 - Math.abs(t - 0.5) * 2;
        const p = new THREE.Vector3(cx + (t - 0.5) * 2 * SPREAD * (1 - depth), top - depth * M * SEG * 0.97, 0);
        pts.push({ p, o: p.clone() });
      }
    }
    pin();
  }
  function pin() {
    pts[0].p.copy(anchorL); pts[0].o.copy(anchorL);
    pts[N - 1].p.copy(anchorR); pts[N - 1].o.copy(anchorR);
  }
  layout();
  new ResizeObserver(layout).observe(wrap);

  // ---- 잡아끌기 ----
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let drag = null; // { offset }
  function toWorld(e) {
    const r = wrap.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const t = -ray.ray.origin.z / ray.ray.direction.z;
    return ray.ray.origin.clone().add(ray.ray.direction.clone().multiplyScalar(t));
  }
  function hit(e) {
    const r = wrap.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return false;
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObjects([card, sleeve], false).length > 0;
  }
  window.addEventListener('pointerdown', (e) => {
    if (!hit(e)) return;
    e.preventDefault();
    const w = toWorld(e);
    drag = { offset: w.sub(group.position) };
    document.body.classList.add('badge-grabbing');
  });
  window.addEventListener('pointermove', (e) => {
    if (drag) { drag.target = toWorld(e); return; }
    document.body.classList.toggle('badge-hover', hit(e));
  });
  const release = () => { drag = null; document.body.classList.remove('badge-grabbing'); };
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);

  // ---- 매 프레임 ----
  let last = performance.now();
  const g = new THREE.Vector3();
  function step(dt) {
    for (let i = 1; i < N - 1; i++) {
      const q = pts[i], v = q.p.clone().sub(q.o).multiplyScalar(DAMP);
      q.o.copy(q.p);
      // 가운데(고리)는 카드 무게만큼 더 세게 당겨져요
      g.set(0, GRAV * dt * dt * (i === M ? 6 : 1), 0);
      q.p.add(v).add(g);
    }
    pin();
    if (drag && drag.target) pts[M].p.lerp(drag.target.clone().sub(drag.offset), 0.5);
    for (let k = 0; k < 24; k++) {
      for (let i = 0; i < N - 1; i++) {
        const a = pts[i].p, b = pts[i + 1].p;
        const d = b.clone().sub(a), len = d.length() || 1e-6;
        const diff = (len - SEG) / len;
        const wa = i === 0 ? 0 : (i === M ? 0.15 : 0.5);
        const wb = i + 1 === N - 1 ? 0 : (i + 1 === M ? 0.15 : 0.5);
        const sum = wa + wb || 1;
        a.add(d.clone().multiplyScalar(diff * wa / sum));
        b.sub(d.clone().multiplyScalar(diff * wb / sum));
      }
      pin();
    }
    for (const q of pts) q.p.z *= 0.9;

    // 카드: 고리에 매달린 진자
    const mid = pts[M];
    const vx = (mid.p.x - mid.o.x) / Math.max(dt, 1e-3);
    cardAV += (-cardA * 55 - cardAV * 6.5 - vx * 2.4) * dt;
    cardA += cardAV * dt;
    twistV += (-twist * 22 - twistV * 2.4 + vx * 3.2) * dt;
    twist += twistV * dt;
    twist = THREE.MathUtils.clamp(twist, -1.2, 1.2);
    group.position.copy(mid.p);
    group.rotation.set(0, twist, cardA);
  }

  const tmp = new THREE.Vector3();
  function drawStrap() {
    let o = 0;
    for (const half of [pts.slice(0, M + 1), pts.slice(M).reverse()]) {
      const curve = new THREE.CatmullRomCurve3(half.map((q) => q.p.clone()));
      const sp = curve.getPoints(SAMPLES);
      for (let k = 0; k <= SAMPLES; k++) {
        const t = curve.getTangent(k / SAMPLES, tmp);
        const nx = -t.y * STRAP_W / 2, ny = t.x * STRAP_W / 2;
        const p = sp[k];
        strapPos.set([p.x - nx, p.y - ny, p.z - 0.03, p.x + nx, p.y + ny, p.z - 0.03], o);
        o += 6;
      }
    }
    strapGeo.attributes.position.needsUpdate = true;
    strapGeo.computeVertexNormals();
  }

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    const sub = 3;
    for (let s = 0; s < sub; s++) step(dt / sub);
    drawStrap();
    renderer.render(scene, camera);
    if (!reduce) requestAnimationFrame(frame);
  }
  // 처음엔 살짝 흔들리며 등장
  pts.forEach((q, i) => { q.o.x -= Math.max(0, M - Math.abs(i - M)) * 0.006; });
  if (reduce) { for (let i = 0; i < 400; i++) step(1 / 180); frame(performance.now()); }
  else requestAnimationFrame(frame);
  wrap.classList.add('is-3d');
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
  g.fillStyle = front ? 'rgba(255,255,255,0.10)' : 'rgba(240,242,245,0.55)';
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
  g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.2)';
  for (const x of [W * 0.15, W * 0.85]) { g.beginPath(); g.arc(x, head * 0.52, 22, 0, Math.PI * 2); g.stroke(); }
  round(g, W / 2 - 90, head * 0.52 - 14, 180, 28, 14); g.stroke();
  return c;
}

function round(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
