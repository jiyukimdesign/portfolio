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
  // 투명 비닐 케이스
  const sleeve = new THREE.Mesh(
    new THREE.BoxGeometry(CW + 0.16, CH + 0.3, 0.03),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, roughness: 0.15, metalness: 0, clearcoat: 1, depthWrite: false })
  );
  sleeve.position.y = 0.07;
  // 케이스 위 구멍 + 금속 클립
  const clip = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.2, 0.04),
    new THREE.MeshStandardMaterial({ color: 0xb9bcc2, metalness: 0.9, roughness: 0.3 })
  );
  clip.position.y = CH / 2 + 0.3;
  const group = new THREE.Group();
  group.add(card, sleeve, clip);
  scene.add(group);

  // ---- 줄 ----
  const strapMat = new THREE.MeshStandardMaterial({ color: 0x1d1d1f, roughness: 0.8 });
  let strap = null;

  // ---- 물리 (verlet) ----
  const N = 13, SEG = 0.2, GRAV = -9.8, DAMP = 0.975;
  const HANG = CH / 2 + 0.4;               // 줄 끝에서 카드 중심까지
  let pts = [], anchor = new THREE.Vector3();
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
      ax = (right - 120) / w;
    }
    anchor.set((ax - 0.5) * view.w, view.h / 2 + 0.2, 0);
    if (pts.length) { pts[0].p.copy(anchor); pts[0].o.copy(anchor); }
    if (!pts.length) {
      for (let i = 0; i < N; i++) {
        const p = new THREE.Vector3(anchor.x + i * 0.012, anchor.y - i * SEG, 0);
        pts.push({ p, o: p.clone() });
      }
    }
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
  function step(dt) {
    // 줄 마디: 중력 + 관성
    for (let i = 1; i < N; i++) {
      const q = pts[i], v = q.p.clone().sub(q.o).multiplyScalar(DAMP);
      q.o.copy(q.p);
      q.p.add(v).add(new THREE.Vector3(0, GRAV * dt * dt, 0));
    }
    pts[0].p.copy(anchor); pts[0].o.copy(anchor);
    // 잡고 있으면 줄 끝을 마우스 쪽으로 끌어요
    if (drag && drag.target) {
      const end = drag.target.clone().sub(drag.offset);
      end.y += HANG;
      pts[N - 1].p.lerp(end, 0.5);
    }
    // 마디 길이 유지
    for (let k = 0; k < 24; k++) {
      for (let i = 0; i < N - 1; i++) {
        const a = pts[i].p, b = pts[i + 1].p;
        const d = b.clone().sub(a), len = d.length() || 1e-6;
        const diff = (len - SEG) / len;
        if (i === 0) b.sub(d.multiplyScalar(diff));
        else { d.multiplyScalar(diff * 0.5); a.add(d); b.sub(d); }
      }
      pts[0].p.copy(anchor);
    }
    for (const q of pts) q.p.z *= 0.9; // 앞뒤로는 거의 안 움직이게

    // 카드: 줄 끝에 매달린 진자
    const end = pts[N - 1].p, prev = pts[N - 2].p;
    const vx = (end.x - pts[N - 1].o.x) / Math.max(dt, 1e-3);
    const ropeA = Math.atan2(end.x - prev.x, prev.y - end.y);
    cardAV += (-(cardA - ropeA) * 60 - cardAV * 7 - vx * 2.2) * dt;
    cardA += cardAV * dt;
    twistV += (-twist * 22 - twistV * 2.4 + vx * 3.2) * dt;
    twist += twistV * dt;
    twist = THREE.MathUtils.clamp(twist, -1.2, 1.2);

    group.rotation.set(0, twist, cardA);
    const down = new THREE.Vector3(Math.sin(cardA), -Math.cos(cardA), 0).multiplyScalar(HANG);
    group.position.copy(end).add(down);
  }

  function drawStrap() {
    if (strap) { strap.geometry.dispose(); scene.remove(strap); }
    const curve = new THREE.CatmullRomCurve3(pts.map((q) => q.p.clone()));
    strap = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.045, 8, false), strapMat);
    scene.add(strap);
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
  pts.forEach((q, i) => { q.o.x -= i * 0.004; });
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

function round(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
