// Idle Labs: "slow is how you get across". A small turtle crosses a busy road; the faster
// the "instant" cars are, the harder they have to brake. Scroll drives the turtle.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

const MODELS = new URL("./models/", import.meta.url);

// world: x runs along the road, z runs across it. Lanes sit at these z values.
const LANES = [
  { z: -3, dir: 1 },
  { z: -1, dir: 1 },
  { z: 1, dir: -1 },
  { z: 3, dir: -1 }
];
const ROAD_HALF = 4.2;
const CROSS_HALF = 1.5; // half length of the crosswalk along the road
const STOP_X = CROSS_HALF + 0.5; // cars stop with their nose here
const START_Z = 6.6;
const END_Z = -6.6;
const TURTLE_SPEED_DESKTOP = 1.6; // world units per second: he is not hurrying
const TURTLE_SPEED_PHONE = 2.7; // phones scroll a shorter section, so he walks a little faster
const CARS_PER_LANE = 6;
const CAR_LEN = 2.5;
const TURTLE_LEN = 1.9;

const CAR_FILES = ["van", "police", "firetruck", "race", "tractor"];
const LABELS = ["Instant reply", "Hot take", "Quick guess", "Sounds right", "Answer in 0.2 s", "Skipped thinking", "Trust me", "No need to check"];

const CYCLE = 17; // seconds per self-playing loop (hero card)
const CAPTIONS = [
  [0, "A very small turtle needs to cross a very busy road."],
  [0.06, "Car one is doing 120 km/h and has an answer ready. It stops anyway."],
  [0.3, "Nobody honks at a turtle. Well, a little."],
  [0.55, "Halfway. The replies can wait."],
  [0.78, "Instant answers are piling up. The turtle is unbothered."],
  [0.985, "Made it across. Nobody was hit. Nobody was hurried."]
];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function textSprite(text, opts) {
  const o = Object.assign({ w: 320, h: 84, font: "700 34px Inter, system-ui, sans-serif", bg: "#ffffff", fg: "#19426c", border: "#59c6f2", scaleX: 2.3 }, opts || {});
  const c = document.createElement("canvas");
  c.width = o.w; c.height = o.h;
  const g = c.getContext("2d");
  const r = 18;
  g.fillStyle = o.bg; g.strokeStyle = o.border; g.lineWidth = 5;
  g.beginPath();
  g.moveTo(r + 4, 4); g.lineTo(o.w - r - 4, 4); g.quadraticCurveTo(o.w - 4, 4, o.w - 4, r + 4);
  g.lineTo(o.w - 4, o.h - r - 14); g.quadraticCurveTo(o.w - 4, o.h - 14, o.w - r - 4, o.h - 14);
  g.lineTo(o.w / 2 + 10, o.h - 14); g.lineTo(o.w / 2, o.h - 4); g.lineTo(o.w / 2 - 10, o.h - 14);
  g.lineTo(r + 4, o.h - 14); g.quadraticCurveTo(4, o.h - 14, 4, o.h - r - 14);
  g.lineTo(4, r + 4); g.quadraticCurveTo(4, 4, r + 4, 4);
  g.closePath(); g.fill(); g.stroke();
  g.fillStyle = o.fg; g.font = o.font; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(text, o.w / 2, (o.h - 14) / 2 + 2, o.w - 28);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const s = new THREE.Sprite(mat);
  s.scale.set(o.scaleX, o.scaleX * (o.h / o.w), 1);
  return s;
}

function signSprite() {
  const c = document.createElement("canvas");
  c.width = 320; c.height = 320;
  const g = c.getContext("2d");
  g.translate(160, 160); g.rotate(Math.PI / 4);
  g.fillStyle = "#ffd23f"; g.strokeStyle = "#182745"; g.lineWidth = 9;
  g.beginPath(); g.roundRect(-100, -100, 200, 200, 20); g.fill(); g.stroke();
  g.rotate(-Math.PI / 4);
  g.fillStyle = "#182745"; g.font = "800 27px Inter, system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText("TURTLE", 0, 26, 150); g.fillText("CROSSING", 0, 56, 150);
  g.fillStyle = "#267840";
  g.beginPath(); g.ellipse(0, -34, 40, 25, 0, Math.PI, 0); g.fill();
  g.beginPath(); g.arc(42, -30, 10, 0, Math.PI * 2); g.fill();
  g.fillRect(-30, -31, 11, 13); g.fillRect(12, -31, 11, 13);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  s.scale.set(2.2, 2.2, 1);
  return s;
}

function blobTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grd.addColorStop(0, "rgba(0,0,0,0.38)"); grd.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export async function init(opts) {
  const { mount, outer, caption, hud } = opts;
  const auto = !!opts.auto;
  const phone = !auto && (window.innerWidth || 1000) <= 760;
  const TURTLE_MAX_SPEED = phone ? TURTLE_SPEED_PHONE : TURTLE_SPEED_DESKTOP;
  const BLOCK_DIST = phone ? 3.9 : 3.0; // a lane is blocked when the turtle is this close to it
  const SPAWN_X = opts.slab || 12; // half length of the little diorama; cars grow in and shrink out at its ends
  const SLAB_Z = 7.4, SLAB_H = 0.9;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
  renderer.domElement.setAttribute("aria-hidden", "true");
  mount.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9d79a, 1.55));
  const sun = new THREE.DirectionalLight(0xfff3d6, 2.2);
  sun.position.set(-8, 14, 10);
  scene.add(sun);

  const world = new THREE.Group();
  scene.add(world);

  // ---- ground, road, crosswalk
  const hx = SPAWN_X, hz = SLAB_Z, rr = 1.7;
  const shape = new THREE.Shape();
  shape.moveTo(-hx + rr, -hz); shape.lineTo(hx - rr, -hz); shape.quadraticCurveTo(hx, -hz, hx, -hz + rr);
  shape.lineTo(hx, hz - rr); shape.quadraticCurveTo(hx, hz, hx - rr, hz); shape.lineTo(-hx + rr, hz);
  shape.quadraticCurveTo(-hx, hz, -hx, hz - rr); shape.lineTo(-hx, -hz + rr); shape.quadraticCurveTo(-hx, -hz, -hx + rr, -hz);
  const slabGeo = new THREE.ExtrudeGeometry(shape, { depth: SLAB_H, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 3, curveSegments: 12 });
  const slab = new THREE.Mesh(slabGeo, [new THREE.MeshLambertMaterial({ color: "#c6e8ab" }), new THREE.MeshLambertMaterial({ color: "#d9c9a3" })]);
  slab.rotation.x = -Math.PI / 2; slab.position.y = -(SLAB_H + 0.12) - 0.02;
  world.add(slab);
  const road = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, 0.1, ROAD_HALF * 2), new THREE.MeshLambertMaterial({ color: "#44505e" }));
  road.position.y = -0.03;
  world.add(road);
  const curbMat = new THREE.MeshLambertMaterial({ color: "#eef1f3" });
  [-1, 1].forEach((s) => {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, 0.14, 0.34), curbMat);
    curb.position.set(0, 0.0, s * (ROAD_HALF + 0.17));
    world.add(curb);
  });
  const paint = new THREE.MeshBasicMaterial({ color: "#f6f7f8" });
  const yellow = new THREE.MeshBasicMaterial({ color: "#ffd23f" });
  for (let x = -34; x < 34; x += 3) {
    if (Math.abs(x) < CROSS_HALF + 1.2 || Math.abs(x) > hx - 1) continue;
    [-2, 0, 2].forEach((z) => {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(1.5, z === 0 ? 0.14 : 0.1), z === 0 ? yellow : paint);
      dash.rotation.x = -Math.PI / 2; dash.position.set(x, 0.03, z);
      world.add(dash);
    });
  }
  for (let z = -ROAD_HALF + 0.35; z <= ROAD_HALF - 0.3; z += 0.62) {
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(CROSS_HALF * 2, 0.32), paint);
    bar.rotation.x = -Math.PI / 2; bar.position.set(0, 0.035, z);
    world.add(bar);
  }
  // stop lines
  [-1, 1].forEach((s) => {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 1.9), paint);
    line.rotation.x = -Math.PI / 2;
    line.position.set(s * (STOP_X + 0.15), 0.035, s > 0 ? 3 : -3);
    world.add(line);
  });

  // ---- load models
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const load = (name) => new Promise((res, rej) => loader.load(new URL(name + ".glb", MODELS).href, res, undefined, rej));
  const [turtleGltf, treeGltf, ...carGltfs] = await Promise.all([load("turtle"), load("tree"), ...CAR_FILES.map(load)]);

  // ---- trees along both edges
  const tmpBox = new THREE.Box3();
  treeGltf.scene.updateMatrixWorld(true);
  tmpBox.setFromObject(treeGltf.scene);
  const treeH = tmpBox.max.y - tmpBox.min.y || 1;
  const treeSpots = [];
  for (let x = -hx + 2.2, i = 0; x <= hx - 2; x += 3.1, i++) {
    if (Math.abs(x) < 3.2) continue;
    treeSpots.push([x + Math.sin(i * 2.3) * 0.5, (i % 2 ? 6.2 : 6.7)]);
    treeSpots.push([x + 1.2 + Math.cos(i * 1.7) * 0.5, -(i % 2 ? 6.7 : 6.2)]);
  }
  treeSpots.forEach(([x, z], i) => {
    const t = treeGltf.scene.clone(true);
    const sc = (1.7 + (i % 3) * 0.35) / treeH;
    t.scale.setScalar(sc);
    t.position.set(x, -tmpBox.min.y * sc, z);
    t.rotation.y = i * 1.3;
    world.add(t);
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: 0.9 }));
  shadow.rotation.x = -Math.PI / 2; shadow.scale.set(hx * 2 + 4, hz * 2 + 4, 1); shadow.position.y = -(SLAB_H + 0.3);
  world.add(shadow);

  // ---- car factory
  const blob = blobTexture();
  const blobGeo = new THREE.PlaneGeometry(1, 1);
  const carTemplates = carGltfs.map((g) => {
    const root = g.scene;
    root.updateMatrixWorld(true);
    const wheels = {};
    root.traverse((o) => { if (o.name && o.name.indexOf("wheel") === 0) wheels[o.name] = o; });
    const wp = (n) => { const v = new THREE.Vector3(); if (wheels[n]) wheels[n].getWorldPosition(v); return v; };
    const front = wp("wheel-front-left").add(wp("wheel-front-right")).multiplyScalar(0.5);
    const back = wp("wheel-back-left").add(wp("wheel-back-right")).multiplyScalar(0.5);
    const f = front.sub(back);
    const theta = Math.atan2(f.z, f.x);
    const holder = new THREE.Group();
    holder.add(root);
    holder.rotation.y = theta;
    holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(holder);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const k = CAR_LEN / Math.max(size.x, 0.001);
    return { holder, k, offset: new THREE.Vector3(-center.x, -box.min.y, -center.z), height: size.y * k, axisX: Math.abs(f.z) >= Math.abs(f.x), sign: Math.abs(f.z) >= Math.abs(f.x) ? Math.sign(f.z) || 1 : -(Math.sign(f.x) || 1) };
  });

  const cars = [];
  const sprites = [];
  const labelSprites = LABELS.map((t) => textSprite(t));
  LANES.forEach((lane, li) => {
    for (let n = 0; n < CARS_PER_LANE; n++) {
      const tpl = carTemplates[(li * 3 + n * 2) % carTemplates.length];
      const body = tpl.holder.clone(true);
      const wheelNodes = [];
      body.traverse((o) => { if (o.name && o.name.indexOf("wheel") === 0) wheelNodes.push(o); });
      const inner = new THREE.Group();
      body.scale.setScalar(tpl.k);
      body.position.copy(tpl.offset).multiplyScalar(tpl.k);
      inner.add(body);
      const root = new THREE.Group();
      inner.rotation.y = lane.dir > 0 ? 0 : Math.PI;
      root.add(inner);
      const sh = new THREE.Mesh(blobGeo, new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false }));
      sh.rotation.x = -Math.PI / 2; sh.scale.set(CAR_LEN * 1.2, 1.5, 1); sh.position.y = 0.04;
      root.add(sh);
      const label = labelSprites[(li * 2 + n) % labelSprites.length].clone();
      label.material = labelSprites[(li * 2 + n) % labelSprites.length].material;
      label.position.set(0, tpl.height + 0.85, 0);
      root.add(label); sprites.push([label, label.scale.clone()]);
      const honk = textSprite(["beep", "beeeep", "…", "beep beep"][(li + n) % 4], { w: 220, h: 84, font: "800 36px Inter, system-ui, sans-serif", bg: "#fff6d6", border: "#ffd23f", fg: "#182745", scaleX: 1.25 });
      honk.position.set(0, tpl.height + 1.7, 0);
      honk.visible = false;
      root.add(honk); sprites.push([honk, honk.scale.clone()]);
      root.visible = false;
      world.add(root);
      cars.push({ lane, li, root, honk, wheelNodes, tpl, active: false, x: 0, v: 0, vmax: 5.5 + Math.random() * 3.5, stopT: 0, honkT: 0, spin: 0 });
    }
  });

  const laneCars = (li) => cars.filter((c) => c.li === li && c.active);
  const frontX = (c) => c.x + c.lane.dir * CAR_LEN / 2;

  // prefill so the road is busy straight away
  LANES.forEach((lane, li) => {
    const mine = cars.filter((c) => c.li === li);
    mine.slice(0, Math.max(2, Math.floor((SPAWN_X * 2 - 6) / 6.6))).forEach((c, i) => {
      c.active = true; c.x = lane.dir * (-SPAWN_X + 4 + i * 6.6 + Math.random() * 1.2);
      c.v = c.vmax; c.root.visible = true;
    });
  });

  // ---- the turtle
  const turtle = new THREE.Group();
  const tModel = turtleGltf.scene;
  tModel.updateMatrixWorld(true);
  const tBox = new THREE.Box3().setFromObject(tModel);
  const tScale = TURTLE_LEN / (tBox.max.z - tBox.min.z);
  tModel.scale.setScalar(tScale);
  tModel.position.set(0, -tBox.min.y * tScale, -((tBox.max.z + tBox.min.z) / 2) * tScale);
  const paintMesh = (name, color) => {
    const m = tModel.getObjectByName(name);
    if (m && m.isMesh) { m.material = new THREE.MeshLambertMaterial({ color }); }
  };
  paintMesh("shell", "#3fbf6a"); paintMesh("scute", "#8be04e"); paintMesh("rim", "#2f9a58");
  paintMesh("belly", "#2f9a58"); paintMesh("head", "#a6e07a"); paintMesh("tail", "#a6e07a");
  ["front-left-leg", "front-right-leg", "back-left-leg", "back-right-leg", "jaw"].forEach((n) => paintMesh(n, "#a6e07a"));
  paintMesh("left-eye", "#182745"); paintMesh("right-eye", "#182745");
  const find = (n) => tModel.getObjectByName("pivot" + n) || tModel.getObjectByName("pivot:" + n);
  const hips = { fl: find("front-left-hip"), fr: find("front-right-hip"), bl: find("back-left-hip"), br: find("back-right-hip") };
  const neck = find("neck"), tail = find("tail-wag");
  const tInner = new THREE.Group();
  tInner.rotation.y = Math.PI; // the model faces +z; he is walking away from the camera
  tInner.add(tModel);
  turtle.add(tInner);
  const tShadow = new THREE.Mesh(blobGeo, new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false }));
  tShadow.rotation.x = -Math.PI / 2; tShadow.scale.set(1.5, 1.6, 1); tShadow.position.y = 0.045;
  turtle.add(tShadow);
  world.add(turtle);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.8, 8), new THREE.MeshLambertMaterial({ color: "#8b8d92" }));
  const signG = new THREE.Group();
  pole.position.y = 0.9; signG.add(pole);
  const sign = signSprite(); sign.position.y = 2.3; signG.add(sign);
  signG.position.set(-2.4, 0, START_Z - 1.0);
  world.add(signG);
  const signB = signG.clone(true);
  signB.position.set(2.4, 0, END_Z + 1.0);
  world.add(signB);

  // ---- camera + layout
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  let W = 1, H = 1, portrait = false;
  const resize = () => {
    W = mount.clientWidth || 1; H = mount.clientHeight || 1;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    portrait = !auto && camera.aspect < 0.9;
    world.rotation.y = portrait ? -Math.PI / 2 : 0;
    sprites.forEach(([s, b]) => s.scale.copy(b).multiplyScalar(portrait ? 1.6 : auto ? 1.5 : 1));
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const halfAcross = portrait ? SLAB_Z + 2.2 : (opts.halfAcross || SPAWN_X + 3.4);   // what must fit across the screen
    const halfDeep = portrait ? SPAWN_X + 3.6 : SLAB_Z + 1.2;       // what must fit up the screen (ground depth)
    const dW = halfAcross / (tanV * camera.aspect);
    const pad = typeof opts.padTop === "function" ? opts.padTop(portrait, W, H) : (opts.padTop || 0);
    const effH = Math.max(1, H - pad);
    const dH = ((halfDeep * 0.8 + 1.2) / tanV) * (H / effH);
    camera.userData.dist = Math.max(dW, dH);
    if (pad) camera.setViewOffset(W, H, 0, -pad / 2, W, H); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  };

  // ---- loop
  let running = false, raf = 0, last = 0, visible = true;
  let ps = 0;          // smoothed scroll progress 0..1
  let tz = START_Z;    // turtle z
  let lastCyc = 0, popT = 1;
  let walkPhase = 0, time = 0, capIdx = -1, hudT = 0, hudN = -1;
  const io = new IntersectionObserver((es) => { visible = es[0].isIntersecting; }, { rootMargin: "200px 0px" });
  io.observe(outer);
  const ro = new ResizeObserver(resize);
  ro.observe(mount);

  const scrollP = () => {
    const r = outer.getBoundingClientRect();
    const travel = Math.max(1, r.height - (window.innerHeight || H));
    return clamp(-r.top / travel, 0, 1);
  };

  const turtleBlocksLane = (lane) => Math.abs(tz - lane.z) < BLOCK_DIST;

  const stepCars = (dt) => {
    LANES.forEach((lane, li) => {
      const blocked = turtleBlocksLane(lane);
      const list = laneCars(li).sort((a, b) => (b.x - a.x) * lane.dir); // leader first
      list.forEach((c, i) => {
        let dStop = Infinity;
        if (blocked) {
          const d = (-lane.dir * STOP_X - frontX(c)) * lane.dir;
          if (d > -0.35) dStop = Math.max(0, d);
        }
        const lead = list[i - 1];
        if (lead) {
          const rear = lead.x - lane.dir * CAR_LEN / 2;
          const gap = (rear - frontX(c)) * lane.dir - 0.7;
          dStop = Math.min(dStop, Math.max(0, gap));
        }
        const vt = Math.min(c.vmax, Math.sqrt(2 * 11 * dStop));
        c.v += clamp(vt - c.v, -26 * dt, 4.5 * dt);
        if (c.v < 0.01) c.v = 0;
        c.x += lane.dir * c.v * dt;
        c.stopT = c.v < 0.2 && blocked ? c.stopT + dt : 0;
        c.honkT = Math.max(0, c.honkT - dt);
        if (c.stopT > 1.1 && c.honkT <= 0 && Math.random() < dt * 0.22) c.honkT = 1.0;
        c.honk.visible = c.honkT > 0;
        c.spin += c.v * dt / 0.35;
        c.wheelNodes.forEach((w) => { if (c.tpl.axisX) w.rotation.x = c.spin * c.tpl.sign; else w.rotation.z = c.spin * c.tpl.sign; });
        c.root.position.set(c.x, 0, lane.z);
        c.root.scale.setScalar(Math.max(0.001, clamp((SPAWN_X - Math.abs(c.x)) / 2.4, 0, 1)));
        if (Math.abs(c.x) > SPAWN_X + 2) { c.active = false; c.root.visible = false; c.honk.visible = false; }
      });
      // spawn: only when the entrance is clear (a queue backs all the way up if you stop scrolling)
      const free = cars.filter((c) => c.li === li && !c.active);
      if (free.length) {
        const entryX = -lane.dir * SPAWN_X;
        const clear = list.every((c) => Math.abs(c.x - entryX) > 7);
        if (clear && Math.random() < dt * 0.9) {
          const c = free[0];
          c.active = true; c.x = entryX; c.v = c.vmax * 0.9; c.stopT = 0; c.vmax = 5.5 + Math.random() * 3.5;
          c.root.visible = true; c.root.position.set(c.x, 0, lane.z); c.root.scale.setScalar(0.001);
        }
      }
    });
  };

  const poseTurtle = (dt, dz) => {
    const moving = Math.abs(dz) > 1e-4;
    walkPhase += Math.abs(dz) * 10;
    const s = Math.sin(walkPhase) * (moving ? 0.55 : 0);
    if (hips.fl) { hips.fl.rotation.x = s; hips.br.rotation.x = s; hips.fr.rotation.x = -s; hips.bl.rotation.x = -s; }
    const bob = moving ? Math.abs(Math.sin(walkPhase)) * 0.025 : Math.sin(time * 2) * 0.006;
    tInner.position.y = bob;
    tInner.rotation.z = moving ? Math.sin(walkPhase) * 0.045 : 0;
    // when he is stopped he looks at the queue; walking, he looks ahead
    if (neck) neck.rotation.y += ((moving ? 0 : Math.sin(time * 0.8) * 0.65) - neck.rotation.y) * Math.min(1, dt * 4);
    if (tail) tail.rotation.y = Math.sin(time * (moving ? 7 : 2)) * 0.35;
  };

  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    if (!visible) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now; time += dt;
    let target;
    if (auto) {
      const cyc = Math.floor(time / CYCLE);
      if (cyc !== lastCyc) { lastCyc = cyc; ps = 0; tz = START_Z; popT = 0; }
      const u = time % CYCLE;
      target = clamp((u - 1.5) / (CYCLE - 5), 0, 1);
    } else target = scrollP();
    popT = Math.min(1, popT + dt * 2.5);
    turtle.scale.setScalar(0.2 + 0.8 * popT);
    ps += (target - ps) * Math.min(1, dt * 5);
    const wantZ = START_Z + (END_Z - START_Z) * ps;
    const dz = clamp(wantZ - tz, -TURTLE_MAX_SPEED * dt, TURTLE_MAX_SPEED * dt);
    tz += dz;
    turtle.position.set(0, 0, tz);
    poseTurtle(dt, dz);
    stepCars(dt);
    // camera
    const d = camera.userData.dist || 22;
    const elev = THREE.MathUtils.degToRad(portrait ? 56 : 42);
    const tx = portrait ? -tz * 0.05 : 0;
    const look = new THREE.Vector3(portrait ? tx : 0, 0.4, portrait ? 0 : tz * 0.05);
    camera.position.set(look.x, look.y + Math.sin(elev) * d, look.z + Math.cos(elev) * d);
    camera.lookAt(look);
    renderer.render(scene, camera);
    // caption + counter
    const prog = clamp((START_Z - tz) / (START_Z - END_Z), 0, 1);
    let ci = 0;
    CAPTIONS.forEach((c, i) => { if (prog >= c[0]) ci = i; });
    if (ci !== capIdx) { capIdx = ci; if (caption) caption.textContent = CAPTIONS[ci][1]; }
    hudT += dt;
    if (hudT > 0.25 && hud) {
      hudT = 0;
      const n = cars.filter((c) => c.active && c.stopT > 0.3).length;
      if (n !== hudN) { hudN = n; hud.textContent = String(n); }
    }
  };

  return {
    start() {
      if (running) return;
      running = true; resize(); last = performance.now();
      raf = requestAnimationFrame(frame);
    },
    dispose() {
      running = false; cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); renderer.dispose();
      if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
    }
  };
}
