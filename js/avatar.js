// John's 3D avatar. The model has a skeleton but no animations, so every
// movement is made here: a pose is a set of limb directions, and each frame the
// skeleton eases toward the current pose. Character space: +x is the avatar's
// left, +y is up, +z is forward.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z).normalize();
const Y = new THREE.Vector3(0, 1, 0);

// ra/rf: right upper arm and forearm. la/lf: left. rt/lt: forearm twist.
// rh: extra right hand twist. ri/rc/lc: curl of right index, right fingers, left fingers.
const rest = {
  ra: V(-0.2, -1, 0.0), rf: V(-0.1, -1, 0.24), la: V(0.2, -1, 0.0), lf: V(0.1, -1, 0.24),
  rt: 0, rh: 0, lt: 0, ri: 0.28, rc: 0.38, lc: 0.36,
};
const poses = {
  idle: rest,
  wave: { ...rest, ra: V(-0.7, -0.62, 0.3), rf: V(-0.25, 1, 0.28), rt: 0.7, rh: 0.85, ri: 0.04, rc: 0.06 },
  point: { ...rest, ra: V(-0.2, -1, 0.1), rf: V(-0.74, 0.42, 0.52), rt: 0.35, rh: 0.3, ri: 0.02, rc: 1.25 },
  open: { ...rest, ra: V(-0.3, -1, 0.12), rf: V(-0.34, 0.1, 0.9), la: V(0.2, -1, 0.12), lf: V(0.1, 0.12, 0.95), rt: 1.15, rh: 0.5, lt: -1.15, ri: 0.16, rc: 0.24, lc: 0.24 },
};

// What the camera sees, in metres: vertical span and centre.
const shots = {
  hero: { bottom: -0.06, top: 1.98, x: 0 },
  guide: { bottom: 0.64, top: 1.98, x: -0.15 },
  badge: { bottom: 1.4, top: 1.92, x: 0 },
};

export async function createAvatar({ url, still }) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.8;
  // Lit like the page: soft light from the front, sunset from behind.
  const light = (colour, power, x, y, z) => {
    const l = new THREE.DirectionalLight(colour, power);
    l.position.set(x, y, z);
    scene.add(l);
  };
  scene.add(new THREE.HemisphereLight('#cfe9ea', '#8a5068', 1.6));
  light('#fff1df', 2.1, 1.5, 2.6, 4);
  light('#ff9a62', 6, -2.5, 2.2, -2.5);
  light('#ff6f8f', 4.5, 2.8, 1.8, -2);

  const camera = new THREE.PerspectiveCamera(20, 1, 0.1, 30);
  const gltf = await new GLTFLoader().loadAsync(url);
  const root = new THREE.Group();
  root.add(gltf.scene);
  scene.add(root);
  root.updateMatrixWorld(true);

  const bones = {};
  gltf.scene.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
    if (o.isMesh) {
      o.frustumCulled = false; // bounds are from the T-pose
      if (o.name.includes('hair')) { o.material.depthWrite = true; o.material.alphaTest = 0.25; }
    }
  });

  // Remember how every bone sits in the T-pose.
  const info = new Map();
  for (const b of Object.values(bones)) {
    const q = b.getWorldQuaternion(new THREE.Quaternion());
    const p = b.parent.getWorldQuaternion(new THREE.Quaternion());
    info.set(b, { q, p, pInv: p.clone().invert(), local: b.quaternion.clone(), pos: b.getWorldPosition(new THREE.Vector3()) });
  }
  const dirTo = (a, b) => info.get(bones[b]).pos.clone().sub(info.get(bones[a]).pos).normalize();

  const tmp = new THREE.Quaternion();
  const from = new THREE.Vector3();
  // Point `name` along `dir`; `up` is its parent's rotation away from the T-pose.
  function aim(name, restDir, dir, twist, up) {
    const b = info.get(bones[name]);
    from.copy(restDir).applyQuaternion(up);
    const delta = new THREE.Quaternion().setFromUnitVectors(from, dir).multiply(up);
    if (twist) delta.premultiply(tmp.setFromAxisAngle(dir, twist));
    bones[name].quaternion.copy(up).multiply(b.p).invert().multiply(delta).multiply(b.q);
    return delta;
  }
  // Turn a bone about a character-space axis, on top of its T-pose.
  function turn(name, axis, angle) {
    const b = info.get(bones[name]);
    bones[name].quaternion.copy(b.pInv).multiply(tmp.setFromAxisAngle(axis, angle)).multiply(b.p).multiply(b.local);
  }
  const euler = new THREE.Euler();
  function tilt(name, x, y, z) {
    const b = info.get(bones[name]);
    bones[name].quaternion.copy(b.pInv).multiply(tmp.setFromEuler(euler.set(x, y, z, 'YXZ'))).multiply(b.p).multiply(b.local);
  }

  const none = new THREE.Quaternion();
  const chain = {};
  for (const s of ['Right', 'Left']) {
    chain[s] = {
      arm: dirTo(`${s}Arm`, `${s}ForeArm`), fore: dirTo(`${s}ForeArm`, `${s}Hand`), hand: dirTo(`${s}Hand`, `${s}HandMiddle1`),
      thigh: dirTo(`${s}UpLeg`, `${s}Leg`), shin: dirTo(`${s}Leg`, `${s}Foot`), foot: dirTo(`${s}Foot`, `${s}ToeBase`),
      curl: new THREE.Vector3(0, 0, s === 'Right' ? 1 : -1),
    };
  }

  const now = Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, v.clone ? v.clone() : v]));
  const state = { pose: 'idle', until: 0, x: 0, yaw: 0, walk: 0, shot: 'hero', facing: 0 };
  const look = { x: 0, y: 0, tx: 0, ty: 0 };
  const d = new THREE.Vector3();
  const f = new THREE.Vector3();

  function arm(side, upper, fore, twist, handTwist, swing) {
    const c = chain[side];
    d.copy(upper); d.z += swing; d.normalize();
    const a = aim(`${side}Arm`, c.arm, d, 0, none);
    f.copy(fore); f.z += swing * 1.2; f.normalize();
    const b = aim(`${side}ForeArm`, c.fore, f, twist, a);
    aim(`${side}Hand`, c.hand, f, handTwist, b);
  }
  function fingers(side, index, others) {
    const axis = chain[side].curl;
    for (const n of ['Index', 'Middle', 'Ring', 'Pinky']) {
      for (let j = 1; j <= 3; j++) turn(`${side}Hand${n}${j}`, axis, n === 'Index' ? index : others);
    }
  }
  function leg(side, swing, bend) {
    const c = chain[side];
    d.set(c.thigh.x, -Math.cos(swing), Math.sin(swing)).normalize();
    const a = aim(`${side}UpLeg`, c.thigh, d, 0, none);
    f.set(c.shin.x, -Math.cos(swing - bend), Math.sin(swing - bend)).normalize();
    const b = aim(`${side}Leg`, c.shin, f, 0, a);
    d.copy(c.foot).applyAxisAngle(new THREE.Vector3(1, 0, 0), bend * 0.5).normalize();
    aim(`${side}Foot`, c.foot, d, 0, b);
  }

  function frame(t, dt) {
    if (state.until && t > state.until) { state.pose = 'idle'; state.until = 0; }
    const ease = 1 - Math.exp(-dt * 6);

    // Walking: move toward x = 0, face the way we're going, then turn to the visitor.
    const walking = Math.abs(state.x) > 0.02;
    if (walking) state.x -= Math.sign(state.x) * Math.min(Math.abs(state.x), dt * 0.95);
    state.walk += ((walking ? 1 : 0) - state.walk) * ease;
    const yaw = walking ? -Math.sign(state.x) * 1.15 : state.facing;
    state.yaw += (yaw - state.yaw) * (1 - Math.exp(-dt * 4.5));
    root.position.x = state.x;
    root.rotation.y = state.yaw;

    const target = poses[walking ? 'idle' : state.pose];
    for (const k in now) {
      if (now[k].lerp) now[k].lerp(target[k], ease).normalize();
      else now[k] += (target[k] - now[k]) * ease;
    }

    const step = t * 6.2;
    const w = state.walk;
    const swing = Math.sin(step) * 0.42 * w;
    leg('Right', swing, (0.12 + 0.75 * Math.max(0, Math.cos(step))) * w);
    leg('Left', -swing, (0.12 + 0.75 * Math.max(0, -Math.cos(step))) * w);
    root.position.y = -Math.abs(Math.sin(step)) * 0.035 * w;

    const breath = Math.sin(t * 1.5);
    const sway = Math.sin(t * 0.55);
    f.copy(now.rf);
    const waving = state.pose === 'wave' && !walking;
    const fore = f.clone();
    if (waving) fore.x += Math.sin(t * 7.5) * 0.3;
    if (state.pose === 'open' && !walking) fore.y += Math.sin(t * 2.6) * 0.09;
    fore.normalize();
    arm('Right', now.ra, fore, now.rt, now.rh, -swing * 0.7 + breath * 0.008);
    arm('Left', now.la, now.lf.clone(), now.lt, now.lt * 0.4, swing * 0.7 + breath * 0.008);
    fingers('Right', now.ri, now.rc);
    fingers('Left', now.lc * 0.8, now.lc);

    look.x += (look.tx - look.x) * ease * 0.8;
    look.y += (look.ty - look.y) * ease * 0.8;
    const lookYaw = THREE.MathUtils.clamp(look.x - state.yaw * (walking ? 0 : 1), -0.75, 0.75);
    tilt('Spine', 0.02 * w, sway * 0.02 + lookYaw * 0.06, sway * 0.012);
    tilt('Spine1', breath * 0.008, lookYaw * 0.08, 0);
    tilt('Spine2', breath * 0.012, lookYaw * 0.08, 0);
    tilt('Neck', look.y * 0.35, lookYaw * 0.3, 0);
    tilt('Head', look.y * 0.55, lookYaw * 0.48, sway * 0.02);
  }

  function resize() {
    const host = canvas.parentElement;
    if (!host) return;
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    const s = shots[state.shot];
    const mid = (s.top + s.bottom) / 2;
    const dist = (s.top - s.bottom) / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.aspect = w / h;
    camera.position.set(s.x, mid, dist);
    camera.lookAt(s.x, mid, 0);
    camera.updateProjectionMatrix();
  }

  let last = 0;
  let clock = 0;
  let raf = 0;
  const draw = () => renderer.render(scene, camera);
  function settle() { // reduced motion: jump straight to the finished pose
    state.x = 0; state.walk = 0; state.yaw = state.facing; state.until = 0;
    for (let i = 0; i < 40; i++) frame(0, 0.1);
    draw();
  }
  function loop(ms) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (ms - last) / 1000);
    if (state.shot !== 'hero' && ms - last < 30) return; // the small one needs only ~30fps
    last = ms;
    clock += dt;
    frame(clock, dt);
    draw();
  }
  const play = (on) => {
    cancelAnimationFrame(raf);
    raf = 0;
    if (!on) return;
    if (still.matches) settle();
    else { last = performance.now(); raf = requestAnimationFrame(loop); }
  };
  new ResizeObserver(() => { resize(); if (still.matches) settle(); else draw(); }).observe(canvas);
  still.addEventListener('change', () => play(true));

  return {
    canvas,
    play,
    // Move to another host element, walking in from the right.
    enter(host, shot, facing = 0) {
      host.append(canvas);
      Object.assign(state, { shot, facing, x: still.matches || shot === 'badge' ? 0 : shot === 'hero' ? 1.15 : 0.75, pose: 'idle', until: 0 });
      resize();
      play(true);
    },
    do(pose, seconds = 3.2) {
      const walkTime = Math.abs(state.x) / 0.95;
      state.pose = pose;
      state.until = clock + walkTime + seconds;
      if (still.matches && raf === 0) { settle(); }
    },
    lookAt(clientX, clientY) {
      const r = canvas.getBoundingClientRect();
      if (!r.width || still.matches) return;
      const headY = r.top + r.height * (state.shot === 'hero' ? 0.13 : state.shot === 'guide' ? 0.2 : 0.5);
      look.tx = THREE.MathUtils.clamp((clientX - (r.left + r.width / 2)) / 700, -1, 1) * 0.8;
      look.ty = THREE.MathUtils.clamp((clientY - headY) / 700, -1, 1) * 0.5;
    },
  };
}
