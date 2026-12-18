// =========================================================
// Home 히어로의 3D 프로젝트 오브젝트
//   💿 레코드판 → 공동 플레이리스트
//   🃏 단어 카드 → AI Vocabulary
//   🕐 거꾸로 도는 시계 → 360 뽀모도로
// 마우스를 올리면 이름표, 누르면 해당 프로젝트 카드로 이동해 펼침.
// WebGL을 못 쓰거나 three.js를 못 불러오면 아무것도 바꾸지 않음(기존 화면 유지).
// =========================================================
import * as THREE from 'three';

const hero = document.querySelector('.hero');
const stage = document.querySelector('.hero-stage');
const canvas = document.querySelector('.hero-canvas');
const label = document.querySelector('.hero-label');

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const isDark = () => document.documentElement.dataset.theme === 'dark';
const FONT = '"Pretendard", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';

// ---------- 렌더러 ----------
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
} catch (e) {
  console.warn('WebGL을 사용할 수 없어 3D 오브젝트를 건너뜁니다.', e);
}

if (renderer) init();

function init() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
  camera.position.set(0, 0, 8);

  // ---------- 조명 ----------
  const hemi = new THREE.HemisphereLight(0xffffff, 0xd8d4cc, 1.6);
  const key = new THREE.DirectionalLight(0xffffff, 1.8);
  key.position.set(3, 4, 5);
  const fill = new THREE.DirectionalLight(0xffffff, 0.9); // 정면 보조광 (카드가 어두워지지 않게)
  fill.position.set(-2, 0, 6);
  scene.add(hemi, key, fill);

  function applyTheme() {
    if (isDark()) {
      hemi.color.set(0xd9dcff);
      hemi.groundColor.set(0x222222);
      hemi.intensity = 1.1;
      key.intensity = 1.5;
    } else {
      hemi.color.set(0xffffff);
      hemi.groundColor.set(0xd8d4cc);
      hemi.intensity = 1.6;
      key.intensity = 1.8;
    }
    requestRender();
  }

  // ---------- 오브젝트 ----------
  const world = new THREE.Group();
  scene.add(world);

  const record = makeRecord();
  record.position.set(-1.0, 0.55, 0);
  Object.assign(record.userData, { id: 'proj-playlist', name: '공동 플레이리스트', base: record.position.clone(), phase: 0 });

  const card = makeWordCard();
  card.position.set(1.15, 0.8, -0.3);
  Object.assign(card.userData, { id: 'proj-vocab', name: 'AI Vocabulary', base: card.position.clone(), phase: 2 });

  const clock = makeClock();
  clock.position.set(0.15, -0.95, 0.2);
  Object.assign(clock.userData, { id: 'proj-pomodoro', name: '360 뽀모도로', base: clock.position.clone(), phase: 4 });

  const items = [record, card, clock];
  world.add(...items);

  // ---------- 크기 맞추기 ----------
  function resize() {
    const { width, height } = stage.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // 좁은 화면에서는 뒤로 물러나 세 개가 모두 보이게
    camera.position.z = camera.aspect < 1 ? 8 / camera.aspect * 0.8 : 8;
    camera.updateProjectionMatrix();
    requestRender();
  }

  // ---------- 마우스 / 터치 ----------
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const tilt = new THREE.Vector2();      // 목표 기울기
  let hovered = null;

  function pick(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(items, true)[0];
    if (!hit) return null;
    let obj = hit.object;
    while (obj && !obj.userData.id) obj = obj.parent;
    return obj;
  }

  canvas.addEventListener('pointermove', (e) => {
    const target = pick(e);
    tilt.set(pointer.x, pointer.y);
    if (target !== hovered) {
      hovered = target;
      canvas.style.cursor = hovered ? 'pointer' : '';
      label.textContent = hovered ? hovered.userData.name : '';
      label.classList.toggle('show', !!hovered);
    }
    requestRender();
  });

  canvas.addEventListener('pointerleave', () => {
    hovered = null;
    tilt.set(0, 0);
    label.classList.remove('show');
    canvas.style.cursor = '';
    requestRender();
  });

  canvas.addEventListener('click', (e) => {
    const target = pick(e);
    if (!target) return;
    const details = document.getElementById(target.userData.id);
    if (!details) return;
    details.open = true;
    details.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'center' });
  });

  // ---------- 애니메이션 ----------
  const clockTimer = new THREE.Clock();
  let visible = true;
  let running = false;
  let flipTarget = 0;
  let flipTimer = 0;

  function update(dt, t) {
    const still = reduceMotion.matches;

    // 전체가 마우스를 살짝 따라 기울기
    world.rotation.y += (tilt.x * 0.25 - world.rotation.y) * 0.06;
    world.rotation.x += (-tilt.y * 0.15 - world.rotation.x) * 0.06;

    for (const item of items) {
      const { base, phase } = item.userData;
      const s = item === hovered ? 1.12 : 1;
      item.scale.setScalar(item.scale.x + (s - item.scale.x) * 0.15);
      if (!still) item.position.y = base.y + Math.sin(t * 0.9 + phase) * 0.08;
    }

    if (still) return;

    // 레코드판 회전
    record.userData.disc.rotation.y += dt * 1.2;

    // 단어 카드: 3초마다 뒤집기
    flipTimer += dt;
    if (flipTimer > 3) {
      flipTimer = 0;
      flipTarget += Math.PI;
    }
    card.userData.flip.rotation.y += (flipTarget - card.userData.flip.rotation.y) * 0.08;

    // 시계: 바늘이 거꾸로(반시계 방향) 돎
    clock.userData.minute.rotation.z += dt * 0.9;
    clock.userData.hour.rotation.z += dt * 0.075;
  }

  function updateLabel() {
    if (!hovered) return;
    const p = hovered.getWorldPosition(new THREE.Vector3());
    p.y += 0.85;
    p.project(camera);
    const rect = canvas.getBoundingClientRect();
    label.style.left = `${(p.x * 0.5 + 0.5) * rect.width}px`;
    label.style.top = `${(-p.y * 0.5 + 0.5) * rect.height}px`;
  }

  function frame() {
    if (!running) return;
    const dt = Math.min(clockTimer.getDelta(), 0.05);
    update(dt, clockTimer.elapsedTime);
    updateLabel();
    renderer.render(scene, camera);

    // 동작 줄이기 설정이면 움직임이 멈출 때까지만 그림
    if (reduceMotion.matches && !needsMore()) {
      running = false;
      return;
    }
    requestAnimationFrame(frame);
  }

  function needsMore() {
    const tiltDone = Math.abs(world.rotation.y - tilt.x * 0.25) < 0.001;
    const scaleDone = items.every((i) => Math.abs(i.scale.x - (i === hovered ? 1.12 : 1)) < 0.001);
    return !(tiltDone && scaleDone);
  }

  function requestRender() {
    if (running || !visible) return;
    running = true;
    clockTimer.getDelta();
    requestAnimationFrame(frame);
  }

  // 동작 줄이기 설정이어도 첫 장면은 한 번 그림
  const start = requestRender;

  // 화면 밖이면 멈춤
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) start();
    else running = false;
  }).observe(stage);

  reduceMotion.addEventListener('change', start);

  // 다크 모드 전환 감지
  new MutationObserver(applyTheme).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });

  // 준비 완료 → 2단 레이아웃으로 전환
  hero.classList.add('has-3d');
  new ResizeObserver(resize).observe(stage);
  applyTheme();
  resize();
  start();
}

// =========================================================
// 오브젝트 만들기 (기본 도형 + 캔버스 텍스처)
// =========================================================
function canvasTexture(size, draw, height = size) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = height;
  draw(c.getContext('2d'), size, height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// 💿 레코드판
function makeRecord() {
  const top = canvasTexture(512, (ctx, s) => {
    const c = s / 2;
    ctx.fillStyle = '#161616';
    ctx.fillRect(0, 0, s, s);
    // 홈(그루브)
    for (let r = c - 6; r > s * 0.2; r -= 5) {
      ctx.strokeStyle = r % 3 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.11)';
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    // 반사광
    const shine = ctx.createLinearGradient(0, 0, s, s);
    shine.addColorStop(0.35, 'rgba(255,255,255,0)');
    shine.addColorStop(0.5, 'rgba(255,255,255,0.12)');
    shine.addColorStop(0.65, 'rgba(255,255,255,0)');
    ctx.fillStyle = shine;
    ctx.fillRect(0, 0, s, s);
    // 가운데 라벨
    ctx.fillStyle = '#e8a598';
    ctx.beginPath();
    ctx.arc(c, c, s * 0.19, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1f1f1f';
    ctx.font = `700 ${s * 0.045}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('PLAYLIST', c, c - s * 0.06);
    ctx.font = `500 ${s * 0.032}px ${FONT}`;
    ctx.fillText('♡ like · rank', c, c + s * 0.09);
    ctx.fillStyle = '#f3f2ef';
    ctx.beginPath();
    ctx.arc(c, c, s * 0.018, 0, Math.PI * 2);
    ctx.fill();
  });

  const side = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4 });
  const face = new THREE.MeshStandardMaterial({ map: top, roughness: 0.35, metalness: 0.1 });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.04, 64), [side, face, face]);
  disc.rotation.x = Math.PI / 2; // 정면을 향하게 (회전은 rotation.y 로)

  const group = new THREE.Group();
  group.add(disc);
  group.rotation.set(-0.35, 0.45, 0.1);
  group.userData.disc = disc;
  return group;
}

// 🃏 단어 카드 (앞: 영어, 뒤: 뜻)
function makeWordCard() {
  // 카드 비율(1.35 : 1)에 맞춘 512 x 380 텍스처
  const drawFace = (word, sub, accent) => canvasTexture(512, (ctx, w, h) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, w, h * 0.1);
    ctx.fillStyle = '#1f1f1f';
    ctx.textAlign = 'center';
    ctx.font = `700 ${w * 0.13}px ${FONT}`;
    ctx.fillText(word, w / 2, h * 0.58);
    ctx.fillStyle = '#8a8a8a';
    ctx.font = `500 ${w * 0.06}px ${FONT}`;
    ctx.fillText(sub, w / 2, h * 0.78);
  }, 380);

  const front = new THREE.MeshStandardMaterial({ map: drawFace('curious', 'adj. 궁금한', '#9cc5a1'), roughness: 0.6 });
  const back = new THREE.MeshStandardMaterial({ map: drawFace('궁금한', 'curious', '#9cc5a1'), roughness: 0.6 });
  const edge = new THREE.MeshStandardMaterial({ color: 0xe9e6df, roughness: 0.7 });

  const flip = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.0, 0.03), [edge, edge, edge, edge, front, back]);

  const group = new THREE.Group();
  group.add(flip);
  group.rotation.set(0.15, -0.35, -0.12);
  group.userData.flip = flip;
  return group;
}

// 🕐 시계 (바늘이 거꾸로 돎)
function makeClock() {
  const faceTex = canvasTexture(512, (ctx, s) => {
    const c = s / 2;
    ctx.fillStyle = '#fbfaf7';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = '#1f1f1f';
    ctx.lineCap = 'round';
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      const big = i % 5 === 0;
      const r1 = c * 0.86;
      const r2 = big ? c * 0.72 : c * 0.8;
      ctx.lineWidth = big ? 10 : 4;
      ctx.beginPath();
      ctx.moveTo(c + Math.sin(a) * r1, c - Math.cos(a) * r1);
      ctx.lineTo(c + Math.sin(a) * r2, c - Math.cos(a) * r2);
      ctx.stroke();
    }
    ctx.fillStyle = '#e07a5f';
    ctx.textAlign = 'center';
    ctx.font = `700 ${s * 0.07}px ${FONT}`;
    ctx.fillText('360°', c, c + s * 0.2);
  });

  const group = new THREE.Group();

  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.7, 0.7, 0.16, 64),
    new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.45, metalness: 0.2 })
  );
  rim.rotation.x = Math.PI / 2;

  const face = new THREE.Mesh(
    new THREE.CircleGeometry(0.62, 64),
    new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.8 })
  );
  face.position.z = 0.081;

  const handMat = new THREE.MeshStandardMaterial({ color: 0x1f1f1f, roughness: 0.5 });
  const makeHand = (length, width, z) => {
    const pivot = new THREE.Group();
    const hand = new THREE.Mesh(new THREE.BoxGeometry(width, length, 0.02), handMat);
    hand.position.y = length / 2 - 0.05;
    pivot.add(hand);
    pivot.position.z = z;
    return pivot;
  };
  const hour = makeHand(0.32, 0.05, 0.1);
  const minute = makeHand(0.5, 0.035, 0.12);
  hour.rotation.z = -1.2;

  const pin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 0.04, 24),
    new THREE.MeshStandardMaterial({ color: 0xe07a5f })
  );
  pin.rotation.x = Math.PI / 2;
  pin.position.z = 0.14;

  group.add(rim, face, hour, minute, pin);
  group.rotation.set(0.2, 0.35, 0);
  group.userData.hour = hour;
  group.userData.minute = minute;
  return group;
}
