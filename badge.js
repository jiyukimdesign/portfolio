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

if (wrap && canvas && hasWebGL()) start().catch(() => wrap.classList.add('no-3d'));
else if (wrap) wrap.classList.add('no-3d');

async function start() {
  // 카드 앞면에 쓰는 글꼴이 다 불러와진 뒤에 그려요
  try {
    await Promise.all([
      document.fonts.load('600 140px Inter'),
      document.fonts.load('400 28px "Geist Mono"'),
      document.fonts.load('500 40px "Pretendard Variable"'),
      document.fonts.load('600 140px "Pretendard Variable"', '김지유'),
    ]);
  } catch (e) { /* 글꼴이 없어도 기본 글꼴로 그려요 */ }

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0, 7.6);      // 가까울수록 카드가 커 보여요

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
  const STRAP_W = 0.13;                     // 끈 너비
  const TAIL = 0.26;                        // 두 갈래가 만난 뒤 한 줄로 내려오는 끈 길이
  const HW = 0.25;                          // 고리 부품 전체 높이 (D링 ~ 고리 끝)
  const SLEEVE_TOP = -(TAIL + HW);          // 끈 만나는 점 기준 케이스 윗변 위치

  // ---- 카드 + 케이스 ----
  const face = new THREE.CanvasTexture(drawFront());
  face.colorSpace = THREE.SRGBColorSpace; face.anisotropy = 8;
  // 언어·화면 모드를 바꾸면 카드 앞면과 끈 색을 다시 칠해요
  const applySite = () => {
    const site = window.SITE || {};
    face.image = drawFront(site.lang); face.needsUpdate = true;
    if (typeof strapMat !== 'undefined') strapMat.color.set(site.theme === 'dark' ? 0x5d6160 : 0x2b2d2a);
  };
  window.addEventListener('site:change', () => { applySite(); if (typeof renderAll === 'function') renderAll(); });
  const back = new THREE.CanvasTexture(drawBack());
  back.colorSpace = THREE.SRGBColorSpace;
  // 모서리가 둥근 판 (그림이 0~1로 딱 맞게 붙도록 UV를 다시 잡아요)
  const roundedPlane = (W, H, r) => {
    const w = W / 2, h = H / 2, sh = new THREE.Shape();
    sh.moveTo(-w + r, h); sh.lineTo(w - r, h); sh.quadraticCurveTo(w, h, w, h - r); sh.lineTo(w, -h + r);
    sh.quadraticCurveTo(w, -h, w - r, -h); sh.lineTo(-w + r, -h); sh.quadraticCurveTo(-w, -h, -w, -h + r);
    sh.lineTo(-w, h - r); sh.quadraticCurveTo(-w, h, -w + r, h);
    const geo = new THREE.ShapeGeometry(sh, 10), uv = geo.attributes.uv, pos = geo.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + w) / W, (pos.getY(i) + h) / H);
    return geo;
  };
  const CARD_R = 0.09, SLEEVE_R = 0.13;     // 카드·케이스 모서리 둥글기
  const card = new THREE.Group();
  const cardFront = new THREE.Mesh(roundedPlane(CW, CH, CARD_R), new THREE.MeshBasicMaterial({ map: face, toneMapped: false }));
  cardFront.position.z = 0.006;
  const cardBack = new THREE.Mesh(roundedPlane(CW, CH, CARD_R), new THREE.MeshBasicMaterial({ map: back, toneMapped: false }));
  cardBack.rotation.y = Math.PI; cardBack.position.z = -0.006;
  card.add(cardFront, cardBack);
  card.position.y = SLEEVE_TOP - SH + CH / 2 + 0.08;

  const sleeveTex = new THREE.CanvasTexture(drawSleeve(true)); sleeveTex.colorSpace = THREE.SRGBColorSpace;
  const sleeveBackTex = new THREE.CanvasTexture(drawSleeve(false)); sleeveBackTex.colorSpace = THREE.SRGBColorSpace;
  // 앞면: 반들반들한 비닐 (주변 환경이 비쳐서 움직일 때 빛이 흘러요)
  const sleeve = new THREE.Mesh(
    roundedPlane(SW, SH, SLEEVE_R),
    new THREE.MeshPhysicalMaterial({ map: sleeveTex, transparent: true, depthWrite: false, roughness: 0.45, metalness: 0, envMapIntensity: 0.25, specularIntensity: 0.4 })  // 방 안 물체가 또렷하게 비치면 경계선이 생겨서 흐리고 약하게
  );
  sleeve.position.set(0, SLEEVE_TOP - SH / 2, 0.022);
  const sleeveBack = new THREE.Mesh(
    roundedPlane(SW, SH, SLEEVE_R),
    new THREE.MeshPhysicalMaterial({ map: sleeveBackTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.5, envMapIntensity: 0.2 })
  );
  sleeveBack.position.set(0, SLEEVE_TOP - SH / 2, -0.022);
  sleeveBack.renderOrder = -1;
  // 케이스 뒤로 지는 부드러운 그림자
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(SW * 1.45, SH * 1.3),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(drawShadow()), transparent: true, depthWrite: false, toneMapped: false })
  );
  shadow.position.set(0.42, SLEEVE_TOP - SH / 2 - 0.3, -0.6);   // 샘 청 것처럼 오른쪽 아래로 길게 지는 그림자
  shadow.renderOrder = -2;
  // 비닐 광택: 카드가 기울고 비틀릴 때마다 빛 줄기가 표면을 미끄러지듯 지나가요
  // 흰색 빛만 쓰고, 빛의 세기는 흑백 그림(alphaMap)으로 정해요 → 회색 테두리가 안 생겨요
  const sheenTex = new THREE.CanvasTexture(drawSheen());
  sheenTex.wrapS = sheenTex.wrapT = THREE.ClampToEdgeWrapping;  // 반복하면 이음새에 경계선이 생겨요
  const sheenShape = roundedPlane(SW, SH, SLEEVE_R);
  const sheen = new THREE.Mesh(
    sheenShape,
    new THREE.MeshBasicMaterial({ color: 0xffffff, alphaMap: sheenTex, transparent: true, depthWrite: false, toneMapped: false })
  );
  sheen.position.set(0, SLEEVE_TOP - SH / 2, 0.026);
  sheen.renderOrder = 2;

  // ---- 고리: 한 줄 끈 → D링 → 회전 고리 → 납작한 걸쇠 → 케이스 홈에 걸린 갈고리 ----
  const metal = new THREE.MeshStandardMaterial({ color: 0xe9ecef, metalness: 1, roughness: 0.22, envMapIntensity: 1.3 });
  const strapMat = new THREE.MeshStandardMaterial({ color: (window.SITE && window.SITE.theme === 'dark') ? 0x5d6160 : 0x2b2d2a, roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
  const tailTex = new THREE.CanvasTexture(drawStitch()); tailTex.colorSpace = THREE.SRGBColorSpace;
  const tail = new THREE.Mesh(new THREE.PlaneGeometry(STRAP_W * 0.85, TAIL + 0.04),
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

  // 고리 부품(한 줄 끈~걸쇠) 뒤 그림자: 끈 그림자와 같은 방향·진하기로 이어지게
  const hwTop = 0.34, hwBot = SLEEVE_TOP + 0.02;   // 끈이 모이는 지점 위부터 슬리브 윗변까지
  const hwH = hwTop - hwBot;
  const hwShadowTex = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 64, 0);
    gr.addColorStop(0, '#000'); gr.addColorStop(0.5, '#fff'); gr.addColorStop(1, '#000');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 128);
    // 위·아래 끝을 부드럽게 흐려 끈 그림자와 자연스럽게 겹치게
    g.globalCompositeOperation = 'multiply';
    const v = g.createLinearGradient(0, 0, 0, 128);
    const f = 0.34 / hwH;
    v.addColorStop(0, '#000'); v.addColorStop(f, '#fff'); v.addColorStop(1 - 0.06 / hwH, '#fff'); v.addColorStop(1, '#000');
    g.fillStyle = v; g.fillRect(0, 0, 64, 128);
    return new THREE.CanvasTexture(c);
  })();
  const hwShadow = new THREE.Mesh(new THREE.PlaneGeometry(STRAP_W * 2.4, hwH),
    new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: hwShadowTex, transparent: true, opacity: 0.13, depthWrite: false }));
  hwShadow.position.set(0.24, (hwTop + hwBot) / 2 - 0.14, -0.6);
  hwShadow.renderOrder = -2;

  const group = new THREE.Group();
  group.add(sleeveBack, card, sleeve, sheen, tail, dRing, wrapStrap, sw1, sw2, stem, gate, hook);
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
  // 끈 그림자: 끈보다 넓은 띠에 가장자리가 흐려지는 그림을 씌워서 부드럽게
  const shadowGeo = new THREE.BufferGeometry();
  const shadowPos = new Float32Array(strapPos.length);
  const shadowUV = new Float32Array((strapPos.length / 3) * 2);
  // u: 끈 폭 방향(가장자리 흐리게), v: 끈 길이 방향(고리 쪽 끝을 흐리게)
  for (let v = 0; v < shadowUV.length / 2; v++) { shadowUV[v * 2] = v % 2; shadowUV[v * 2 + 1] = Math.floor((v % ((SAMPLES + 1) * 2)) / 2) / SAMPLES; }
  shadowGeo.setIndex(idx);
  shadowGeo.setAttribute('position', new THREE.BufferAttribute(shadowPos, 3));
  shadowGeo.setAttribute('uv', new THREE.BufferAttribute(shadowUV, 2));
  const softEdge = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 64, 0);
    gr.addColorStop(0, '#000'); gr.addColorStop(0.5, '#fff'); gr.addColorStop(1, '#000');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    // 캔버스 위쪽(= v 1, 고리 쪽)으로 갈수록 검게 덮어서 사라지게
    const fade = g.createLinearGradient(0, 0, 0, 64);
    fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(0.22, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,0)');   // 끝은 고리 그림자와 겹치며 자연스럽게 넘어가요
    g.fillStyle = fade; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.flipY = true;
    return t;
  })();
  const strapShadow = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: softEdge, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide }));
  strapShadow.position.set(0.24, -0.14, -0.6);
  strapShadow.frustumCulled = false;

  // ---- 물리: 끈 = 늘어날 때만 당기는 스프링, 카드 = 진자 ----
  const SPREAD = 0.75, DEPTH = 0.95;         // 위쪽 끈 간격(반), 평소 매달린 깊이
  const G = 9.8, K = 260, C = 5.5;          // 중력, 끈 탄성, 끈 감쇠
  const PEND = 1.45;                        // 진자 길이 (끈 만나는 점 ~ 카드 중심)

  // ── 그림자: 샘 청처럼 '보이는 모양 그대로' 흐리게 깔아요 ──
  // 끈·고리·카드 실루엣을 작은 해상도로 그린 뒤 블러 → 오른쪽 아래로 밀어 장면 뒤에 깔아요
  const SH_SCALE = 0.25, SH_OPACITY = 0.2, SH_OFF = new THREE.Vector2(0.2, -0.22);   // 그림자 방향(오른쪽 아래)
  const rtS = new THREE.WebGLRenderTarget(1, 1, { samples: 4 }), rtC = new THREE.WebGLRenderTarget(1, 1), rtA = new THREE.WebGLRenderTarget(1, 1), rtB = new THREE.WebGLRenderTarget(1, 1);
  const silMat = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide });
  const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  fsQuad.frustumCulled = false;
  const fsScene = new THREE.Scene(); fsScene.add(fsQuad);
  const fsVert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
  const blurMat = new THREE.ShaderMaterial({
    uniforms: { tex: { value: null }, dir: { value: new THREE.Vector2() } },
    vertexShader: fsVert,
    fragmentShader: `uniform sampler2D tex; uniform vec2 dir; varying vec2 vUv;
      void main(){
        float w0 = .227027, w1 = .1945946, w2 = .1216216, w3 = .054054, w4 = .016216;
        float a = texture2D(tex, vUv).a * w0;
        a += (texture2D(tex, vUv + dir).a + texture2D(tex, vUv - dir).a) * w1;
        a += (texture2D(tex, vUv + dir * 2.).a + texture2D(tex, vUv - dir * 2.).a) * w2;
        a += (texture2D(tex, vUv + dir * 3.).a + texture2D(tex, vUv - dir * 3.).a) * w3;
        a += (texture2D(tex, vUv + dir * 4.).a + texture2D(tex, vUv - dir * 4.).a) * w4;
        gl_FragColor = vec4(0., 0., 0., a);
      }`,
    depthTest: false, depthWrite: false, blending: THREE.NoBlending
  });
  const compMat = new THREE.ShaderMaterial({
    uniforms: { tex: { value: null }, sil: { value: null }, off: { value: new THREE.Vector2() }, op: { value: SH_OPACITY } },
    vertexShader: fsVert,
    // 화면 위 끝 밖은 맨 윗줄을 이어 써서 끈 그림자가 위에서 끊기지 않아요
    // 투명 슬리브 너머로 그림자가 비쳐 카드가 탁해 보이지 않게, 물체가 있는 자리는 그림자를 빼요
    fragmentShader: `uniform sampler2D tex; uniform sampler2D sil; uniform vec2 off; uniform float op; varying vec2 vUv;
      void main(){
        float a = texture2D(tex, vUv).a;
        a *= 1. - texture2D(sil, vUv).a;
        gl_FragColor = vec4(0., 0., 0., a * op);
      }`,
    depthTest: false, depthWrite: false, transparent: true
  });
  const dbs = new THREE.Vector2();
  function sizeShadow(ppu) {
    renderer.getDrawingBufferSize(dbs);
    const sw = Math.max(1, Math.round(dbs.x * SH_SCALE)), sh = Math.max(1, Math.round(dbs.y * SH_SCALE));
    rtS.setSize(Math.max(1, Math.round(dbs.x * 0.5)), Math.max(1, Math.round(dbs.y * 0.5))); rtC.setSize(sw, sh); rtA.setSize(sw, sh); rtB.setSize(sw, sh);
    // 그림자 거리(오른쪽·아래)는 카드 크기에 비례
    const cssW = dbs.x / renderer.getPixelRatio(), cssH = dbs.y / renderer.getPixelRatio();
    compMat.uniforms.off.value.set(0.2 * ppu / cssW, -0.22 * ppu / cssH);
    shadowStep = 1.7;
  }
  let shadowStep = 1.7;
  function renderAll() {
    // 1) 실루엣
    scene.overrideMaterial = silMat;
    renderer.setRenderTarget(rtS); renderer.render(scene, camera);
    // 그림자용 실루엣은 카메라를 반대로 밀어서 그려요 → 화면 위 밖에 있던 끈도 그대로 이어져 들어와 꺾이지 않아요
    const cx0 = camera.position.x, cy0 = camera.position.y;
    camera.position.x -= SH_OFF.x; camera.position.y -= SH_OFF.y; camera.updateMatrixWorld();
    renderer.setRenderTarget(rtC); renderer.render(scene, camera);
    camera.position.x = cx0; camera.position.y = cy0; camera.updateMatrixWorld();
    scene.overrideMaterial = null;
    // 2) 블러 두 번 (가로·세로)
    fsQuad.material = blurMat;
    for (let i = 0; i < 2; i++) {
      blurMat.uniforms.tex.value = i ? rtA.texture : rtC.texture; blurMat.uniforms.dir.value.set(shadowStep / rtA.width, 0);
      renderer.setRenderTarget(rtB); renderer.render(fsScene, fsCam);
      blurMat.uniforms.tex.value = rtB.texture; blurMat.uniforms.dir.value.set(0, shadowStep / rtA.height);
      renderer.setRenderTarget(rtA); renderer.render(fsScene, fsCam);
    }
    // 3) 그림자 깔고 그 위에 장면
    renderer.setRenderTarget(null);
    fsQuad.material = compMat; compMat.uniforms.tex.value = rtA.texture; compMat.uniforms.sil.value = rtS.texture;
    renderer.render(fsScene, fsCam);
    renderer.autoClear = false; renderer.render(scene, camera); renderer.autoClear = true;
  }

  let anchorL = new THREE.Vector3(), anchorR = new THREE.Vector3(), L0 = 1;
  const J = new THREE.Vector3(), V = new THREE.Vector3();   // 끈이 만나는 점, 속도
  let phi = 0, phiV = 0, twist = 0, twistV = 0, pitch = 0, pitchV = 0;
  const CARD_CY = SLEEVE_TOP - SH / 2;      // 끈 만나는 점 기준 카드 중심 높이
  let view = { w: 1, h: 1 }, ready = false;

  function layout() {
    const r = wrap.getBoundingClientRect();
    const w = Math.max(1, r.width), h = Math.max(1, r.height);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // 영역 높이가 바뀌어도 카드 크기(1단위당 픽셀)는 그대로 유지: 넓은 화면 201px, 좁은 화면은 폭에 맞춰 줄여요
    const ppu = Math.min(201, w * 0.4);
    camera.position.z = (h / ppu) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    camera.updateProjectionMatrix();
    sizeShadow(ppu);
    const vh = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    view = { w: vh * camera.aspect, h: vh };
    // 넓은 화면: 콘텐츠 오른쪽 끝 근처에 매달고, 좁은 화면: 가운데
    const cx = 0, top = view.h / 2 + 0.15;   // 가운데에서 내려와요
    const sp = Math.min(SPREAD, view.w * 0.16);   // 좁은 화면에선 위쪽 간격을 줄여 메뉴를 안 가려요
    anchorL.set(cx - sp, top, 0);
    anchorR.set(cx + sp, top, 0);
    L0 = Math.hypot(sp, DEPTH) - 0.02;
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
    return ray.intersectObjects([cardFront, cardBack, sleeve], false).length > 0;
  }
  window.addEventListener('pointerdown', (e) => {
    if (!hit(e)) return;
    e.preventDefault();
    const w = toWorld(e);
    // 카드의 어느 쪽을 잡았는지 (-1 ~ 1). 잡은 쪽이 앞으로 튀어나와서 비닐에 빛이 비쳐요
    const off = w.clone().sub(J), c = Math.cos(-phi), sn = Math.sin(-phi);
    const lx = off.x * c - off.y * sn, ly = off.x * sn + off.y * c;
    drag = { offset: off, target: w, gx: THREE.MathUtils.clamp(lx / (SW / 2), -1, 1), gy: THREE.MathUtils.clamp((ly - CARD_CY) / (SH / 2), -1, 1) };
    document.body.classList.add('badge-grabbing');
  });
  // 샘 청처럼: 마우스로 스치면 그 방향으로 살짝 흔들려요
  let lastHover = null;
  window.addEventListener('pointermove', (e) => {
    if (drag) { drag.target = toWorld(e); lastHover = null; return; }
    const over = hit(e);
    document.body.classList.toggle('badge-hover', over);
    if (e.pointerType === 'touch') return;
    const w = toWorld(e), now = performance.now();
    if (over && lastHover && now - lastHover.t < 80) {
      const dt = Math.max(8, now - lastHover.t) / 1000;
      const vx = THREE.MathUtils.clamp((w.x - lastHover.p.x) / dt, -12, 12);
      const vy = THREE.MathUtils.clamp((w.y - lastHover.p.y) / dt, -12, 12);
      // 스친 위치가 카드 중심에서 얼마나 떨어졌는지에 따라 비틀림 방향이 달라져요
      const off = w.clone().sub(J), c = Math.cos(-phi), sn = Math.sin(-phi);
      const ly = off.x * sn + off.y * c, lx = off.x * c - off.y * sn;
      const lever = THREE.MathUtils.clamp((CARD_CY - ly) / (SH / 2), -1, 1);   // 아래쪽을 칠수록 크게 흔들려요
      // 아주 살짝만: 카드 위치는 그대로 두고 기울기·비틀림만 조금 더해요
      phiV += THREE.MathUtils.clamp(vx * 0.012 * (0.6 + 0.4 * Math.max(0, lever)), -0.06, 0.06);
      twistV += THREE.MathUtils.clamp(vx * 0.02 * THREE.MathUtils.clamp(-ly / SH, -1, 1) + vy * 0.008 * THREE.MathUtils.clamp(lx / (SW / 2), -1, 1), -0.1, 0.1);
    }
    lastHover = over ? { p: w, t: now } : null;
  });
  // 터치 화면(터치 노트북·태블릿)에서 카드를 잡으면 화면 스크롤이 끌기를 가로채지 않게 막아요
  window.addEventListener('touchstart', (e) => { const t = e.touches[0]; if (t && hit(t)) e.preventDefault(); }, { passive: false });
  window.addEventListener('touchmove', (e) => { if (drag) e.preventDefault(); }, { passive: false });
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
    // 잡고 있는 동안: 잡은 쪽이 앞으로(카메라 쪽으로) 기울어요. 놓으면 원래대로 돌아오며 흔들려요
    const tTwist = drag ? -drag.gx * 0.75 : 0;
    const tPitch = drag ? -drag.gy * 0.45 + THREE.MathUtils.clamp(V.y * 0.06, -0.25, 0.25) : 0;
    twistV += (-(twist - tTwist) * 18 - twistV * 1.6 + accX * 0.035) * dt;
    twist = THREE.MathUtils.clamp(twist + twistV * dt, -1.1, 1.1);
    pitchV += (-(pitch - tPitch) * 22 - pitchV * 2.4 - (drag ? 0 : V.y * 0.02)) * dt;
    pitch = THREE.MathUtils.clamp(pitch + pitchV * dt, -0.7, 0.7);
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
      // 처진 곡선이 고리보다 아래로 내려가면 끈이 고리 근처에서 접혀 보여요 → 고리 높이 위로 제한
      Q.y = Math.max(Q.y, Math.min(A.y, B.y) + 0.06);
      for (let k = 0; k <= SAMPLES; k++) {
        const t = k / SAMPLES, u = 1 - t;
        P.set(u * u * A.x + 2 * u * t * Q.x + t * t * B.x, u * u * A.y + 2 * u * t * Q.y + t * t * B.y, -0.01);
        Tn.set(2 * u * (Q.x - A.x) + 2 * t * (B.x - Q.x), 2 * u * (Q.y - A.y) + 2 * t * (B.y - Q.y), 0).normalize();
        const nx = -Tn.y * STRAP_W / 2, ny = Tn.x * STRAP_W / 2;
        // 맨 위 점은 화면 밖으로 길게 늘려요 (보이진 않지만 그림자가 위에서 끊기지 않게)
        // 카드를 높이 들면 끈 방향이 위를 향해서 늘린 부분이 화면 안으로 내려와요 → 항상 위쪽(바깥)으로만 늘려요
        let ex = -Tn.x, ey = -Tn.y;
        if (ey < 0.5) { ex = Math.sign(A.x - B.x || A.x || 1) * 0.5; ey = 1; const l = Math.hypot(ex, ey); ex /= l; ey /= l; }
        const sx = k === 0 ? P.x + ex * 1.2 : P.x, sy = k === 0 ? P.y + ey * 1.2 : P.y;
        strapPos.set([sx - nx, sy - ny, P.z, sx + nx, sy + ny, P.z], o);
        // 그림자 폭은 그대로 두고, 고리 쪽 끝은 그림(alphaMap)으로 흐리게 사라지게 해요
        // 그림자가 화면 위 끝에서 뚝 끊겨 보이지 않게, 맨 위 점은 화면 밖까지 길게 늘려요
        const ext = k === 0 ? 1.4 : 0;
        const px = P.x - Tn.x * ext, py = P.y - Tn.y * ext;
        shadowPos.set([px - nx * 2.4, py - ny * 2.4, P.z, px + nx * 2.4, py + ny * 2.4, P.z], o);
        o += 6;
      }
    }
    strapGeo.attributes.position.needsUpdate = true;
    shadowGeo.attributes.position.needsUpdate = true;
    strapGeo.computeVertexNormals();
    group.position.copy(J);
    group.rotation.set(pitch, twist, phi, 'ZYX');
    sheenTex.offset.set(twist * 0.5 + phi * 0.25, pitch * 0.4);
    // 많이 기울수록 광택이 또렷해져요
    sheen.material.opacity = 0.35 + Math.min(1, Math.abs(twist) * 1.6 + Math.abs(pitch) * 1.6 + Math.abs(phi) * 2) * 0.65;
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    const sub = 8;
    for (let s = 0; s < sub; s++) step(dt / sub);
    drawStrap();
    renderAll();
    if (!reduce) requestAnimationFrame(frame);
  }
  if (reduce) { J.set((anchorL.x + anchorR.x) / 2, anchorL.y - DEPTH, 0); drawStrap(); renderAll(); }
  else requestAnimationFrame(frame);
  wrap.classList.add('is-3d');
}

// ---- 비닐 광택 줄기 (밝은 띠만) ----
function drawSheen() {
  // 가장자리는 전부 검정(=투명)이라 밀려나도 끊긴 선이 안 보여요
  const S = 512, c = document.createElement('canvas'); c.width = S; c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  // 띠 하나씩 따로 그려서 위아래 끝을 흐리게 한 뒤 합쳐요
  const layer = (cx, w, a) => {
    const l = document.createElement('canvas'); l.width = S; l.height = S;
    const lg = l.getContext('2d');
    lg.translate(cx, S / 2); lg.rotate(0.5);
    const len = S * 0.8;
    const gx = lg.createLinearGradient(-w / 2, 0, w / 2, 0);
    gx.addColorStop(0, 'rgba(255,255,255,0)'); gx.addColorStop(0.5, `rgba(255,255,255,${a})`); gx.addColorStop(1, 'rgba(255,255,255,0)');
    lg.fillStyle = gx; lg.fillRect(-w / 2, -len / 2, w, len);
    lg.globalCompositeOperation = 'destination-in';
    const gy = lg.createLinearGradient(0, -len / 2, 0, len / 2);
    gy.addColorStop(0, 'rgba(0,0,0,0)'); gy.addColorStop(0.25, '#000'); gy.addColorStop(0.75, '#000'); gy.addColorStop(1, 'rgba(0,0,0,0)');
    lg.fillStyle = gy; lg.fillRect(-w / 2, -len / 2, w, len);
    g.drawImage(l, 0, 0);
  };
  layer(S * 0.42, S * 0.16, 0.85);
  layer(S * 0.62, S * 0.07, 0.7);
  return c;
}

// 그림자 (흐린 네모)
function drawShadow() {
  // ctx.filter(blur)는 사파리에서 안 먹어서 날카로운 경계가 생겨요 → shadowBlur로 흐리게 그려요
  const c = document.createElement('canvas'); c.width = 256; c.height = 360;
  const g = c.getContext('2d');
  g.shadowColor = 'rgba(0,0,0,0.26)';
  g.shadowBlur = 26;
  g.shadowOffsetX = 1000;
  g.fillStyle = '#000';
  g.fillRect(52 - 1000, 52, 152, 256);   // 사각형은 캔버스 밖에, 흐린 그림자만 안쪽에 남아요
  return c;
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
// lang: 'ko' | 'en' — 사이트 언어에 맞춰 카드 앞면 글자가 바뀌어요
function drawFront(lang = (window.SITE && window.SITE.lang) || 'ko') {
  const ko = lang === 'ko';
  const NAME = ko ? ['김지유'] : ['JIYU', 'KIM'];
  const W = 1040, H = Math.round(1040 * 1.84 / 1.3);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
  const P = 90;
  g.textBaseline = 'alphabetic';
  // 이름이 카드 폭을 꽉 채우게: 더 넓은 단어(Jiyu) 기준으로 글자 크기를 맞춰요
  g.fillStyle = '#1e1e1e';
  const fitName = (size) => { g.font = `600 ${size}px Inter, "Pretendard Variable", sans-serif`; if ('letterSpacing' in g) g.letterSpacing = `${-size * 0.04}px`; return Math.max(...NAME.map((n) => g.measureText(n).width)); };
  let fs = 230;
  fs = fs * (W - P * 2) * 0.86 / fitName(fs);
  fitName(fs);
  const top = P + fs * 0.74;
  NAME.forEach((n, k) => g.fillText(n, P - fs * 0.02, top + fs * 0.86 * k));
  if ('letterSpacing' in g) g.letterSpacing = '2px';

  const label = (t, y) => {
    g.fillStyle = '#8a8a8a';
    g.font = 'italic 400 40px "Geist Mono", ui-monospace, monospace';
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
  chip(ko ? '프로덕트 디자이너' : 'Product Designer', P, H - 370);
  label('Previously', H - 250);
  chip('VCD @ SAIC', P, H - 150);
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
  const r = Math.round(S * 0.13);   // 3D 판 모서리(SLEEVE_R)와 같게
  // 비닐 바탕
  round(g, 3, 3, W - 6, H - 6, r);
  g.fillStyle = front ? 'rgba(255,255,255,0.02)' : 'rgba(236,238,241,0.07)';  // 거의 투명한 비닐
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
