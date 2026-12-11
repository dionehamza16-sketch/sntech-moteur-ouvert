import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import * as P from './parts.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import T from '../replica/design/tokens.json';

const C = T.scene;
const D = Math.PI / 180;
const R = 0.8, L = 2.4, HEAD = 4.05;
const mod = (a, m) => ((a % m) + m) % m;
const pinY = a => R * Math.cos(a * D) + Math.sqrt(L * L - (R * Math.sin(a * D)) ** 2);
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, metalness: 0.35, roughness: 0.5, ...o });
const glass = (c, op = 0.45) => mat(c, { transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, metalness: 0 });

function kit() {
  const group = new THREE.Group();
  const parts = {};
  // rattache tous les maillages d'un objet à une pièce nommée
  const part = (key, obj) => { obj.traverse(o => o.isMesh && (parts[key] ||= []).push(o)); return obj; };
  const add = (geo, color, key, pos, parent = group, m) => {
    const mesh = new THREE.Mesh(geo, m || mat(color));
    if (pos) mesh.position.set(...pos);
    parent.add(mesh);
    if (key) (parts[key] ||= []).push(mesh);
    return mesh;
  };
  const box = (w, h, d, color, key, pos, parent, m) => add(new THREE.BoxGeometry(w, h, d), color, key, pos, parent, m);
  const cyl = (r, h, color, key, pos, parent, m) => add(new THREE.CylinderGeometry(r, r, h, 40), color, key, pos, parent, m);
  const sphere = (r, color, key, pos, parent, m) => add(new THREE.SphereGeometry(r, 20, 14), color, key, pos, parent, m);
  const sub = pos => { const g = new THREE.Group(); if (pos) g.position.set(...pos); group.add(g); return g; };
  return { group, parts, part, add, box, cyl, sphere, sub };
}

// bielle : pied vers b, tête sur a ; turn = bielle vue de côté (4 cylindres)
const UP = new THREE.Vector3(0, 1, 0), TURN = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI / 2);
function aim(obj, a, b, turn) {
  obj.position.copy(a);
  obj.quaternion.setFromUnitVectors(UP, new THREE.Vector3().subVectors(b, a).normalize());
  if (turn) obj.quaternion.multiply(TURN);
}
// éclair de combustion : cœur et halo
function flame(k, pos) {
  const g = k.sub(pos);
  [[0.1, 0xffffff, 1], [0.22, 0xffc933, 0.75], [0.42, 0xff7a1a, 0.3]].forEach(([r, c, o]) =>
    k.add(new THREE.SphereGeometry(r, 20, 14), c, null, null, g, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending })));
  return g;
}

// profil de came : cercle de base et bosse, pointe vers le bas à rotation nulle
function camGeo() {
  const s = new THREE.Shape();
  for (let i = 0; i <= 72; i++) {
    const a = i / 72 * Math.PI * 2;
    const d = Math.atan2(Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2));
    const r = 0.22 + (Math.abs(d) < 1.2 ? 0.2 * Math.cos(d / 1.2 * Math.PI / 2) ** 2 : 0);
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.02 });
  g.translate(0, 0, -0.12);
  return g;
}
export function lift(a, open, close) {
  const w = close - open, x = mod(a - open, 720);
  return x < w ? Math.sin(Math.PI * x / w) : 0;
}
export const STROKES = ['Admission', 'Compression', 'Combustion – détente', 'Échappement'];
const strokeOf = a => Math.floor(mod(a, 720) / 180);

// ---------- moteur à un cylindre (4 temps, diesel, distribution variable) ----------
function single({ diesel = false, vvt = false } = {}) {
  const k = kit(), g = k.group;
  const CAM = HEAD + 1.42;
  k.part('cylindre', P.cylinderBlock(g));
  const gas = k.box(1.4, 1, 0.7, C.intake, null, [0, 0, -0.35], g, glass(C.intake));
  const pis = P.piston(g); k.part('piston', pis.g); k.part('segments', pis.rings);
  const bielle = k.part('bielle', P.rod(L, g));

  // vilebrequin : bras à contrepoids, maneton, tourillons, volant
  const crank = k.sub();
  k.part('vilebrequin', P.web(R, 0.16, P.group(crank, [0, 0, -0.27])).parent);
  k.part('vilebrequin', P.web(R, 0.16, P.group(crank, [0, 0, 0.27])).parent);
  k.part('vilebrequin', P.cylZ(0.18, 0.66, P.mats.chrome(), [0, R, 0], crank));
  k.part('vilebrequin', P.cylZ(0.24, 1.5, P.mats.steel(), [0, 0, -0.75], crank));
  k.part('vilebrequin', P.cylZ(0.24, 0.35, P.mats.steel(), [0, 0, 0.5], crank));
  k.part('volant', P.flywheel(crank, [0, 0, -1.55]));

  // culasse sectionnée avec conduits
  const head = k.sub(), cut = P.mats.cut(), body = P.mats.casting();
  const slab = pts => P.mesh(P.extrude(P.polygon(pts), 0.14, 0), [cut, body], [0, 0, -0.07], head);
  slab([[-1.14, HEAD], [-0.68, HEAD], [-0.68, HEAD + 0.1], [-1.14, HEAD + 0.1]]);
  slab([[1.14, HEAD], [0.68, HEAD], [0.68, HEAD + 0.1], [1.14, HEAD + 0.1]]);
  slab([[-1.14, HEAD + 0.55], [-0.5, HEAD + 0.55], [-0.45, HEAD + 0.68], [-1.14, HEAD + 0.68]]);
  slab([[1.14, HEAD + 0.55], [0.5, HEAD + 0.55], [0.45, HEAD + 0.68], [1.14, HEAD + 0.68]]);
  slab([[-0.04, HEAD], [0.04, HEAD], [0.04, HEAD + 0.68], [-0.04, HEAD + 0.68]]);
  k.part('culasse', head);
  const ports = [-1, 1].map(side => {
    const pts = [[side * 1.7, HEAD + 0.42, -0.08], [side * 1.05, HEAD + 0.36, -0.08], [side * 0.55, HEAD + 0.24, -0.08], [side * 0.35, HEAD, -0.08]];
    const color = side < 0 ? C.intake : C.exhaust;
    k.part(side < 0 ? 'admission' : 'echappement', P.tube(pts, 0.2, P.mats.ghost(color, 0.3), g));
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
    const dots = Array.from({ length: 14 }, () => k.sphere(0.055, color, null, null, g, mat(color, { emissive: color, emissiveIntensity: 0.4 })));
    return (u, on) => dots.forEach((d, i) => {
      d.visible = on > 0.02;
      const t = mod(i / dots.length + u, 1);
      d.position.copy(curve.getPointAt(side < 0 ? t : 1 - t));
      d.position.z += (i % 3 - 1) * 0.07; d.scale.setScalar(0.4 + on * 0.8);
    });
  });

  // soupapes, guides et ressorts
  const valves = [[-0.35, 'admission', C.intake], [0.35, 'echappement', C.exhaust]].map(([x, key, color]) => {
    const v = P.valve(g, color); v.position.set(x, HEAD, 0); k.part(key, v);
    k.part('culasse', P.mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.3, 20, 1, true), P.mats.brass(), [x, HEAD + 0.52, 0], g));
    const sp = P.spring(0.15, 1, 5, 0.025, P.mats.chrome(), g, [x, HEAD + 0.66, 0]); k.part('ressorts', sp);
    return { v, sp };
  });

  // arbres à cames et distribution par courroie
  const cams = [[-0.35, vvt ? 120 : 90], [0.35, vvt ? 615 : 630]].map(([x, peak]) => {
    const c = k.sub([x, CAM, 0]);
    k.part('cames', P.mesh(camGeo(), P.mats.steel(), null, c));
    const shaft = k.sub([x, CAM, 0]);
    k.part('cames', P.cylZ(0.1, 1.5, P.mats.forged(), [0, 0, -0.5], shaft));
    const pulley = P.gear(28, 0.3, 0.2, P.mats.alu(), shaft, [0, 0, -1.15], 0.035); k.part('courroie', pulley);
    return { c, shaft, pulley, peak };
  });
  const crankGear = P.gear(14, 0.15, 0.2, P.mats.alu(), crank, [0, 0, -1.15], 0.035); k.part('courroie', crankGear);
  const drive = P.belt([{ x: 0, y: 0, r: 0.15 }, { x: -0.35, y: CAM, r: 0.3 }, { x: 0.35, y: CAM, r: 0.3 }], -1.15, g);
  k.part('courroie', drive.g);

  let wheel;
  if (vvt) {
    wheel = k.sub([-0.35, CAM, 0.24]);
    k.add(new THREE.TorusGeometry(0.31, 0.05, 12, 40), C.accent, 'dephaseur', null, wheel);
    for (let i = 0; i < 4; i++) k.box(0.09, 0.28, 0.1, C.accent, 'dephaseur', [Math.sin(i * Math.PI / 2) * 0.17, Math.cos(i * Math.PI / 2) * 0.17, 0], wheel).rotation.z = -i * Math.PI / 2;
    k.sphere(0.07, C.spark, 'dephaseur', [0, 0.31, 0.05], wheel);
  }
  if (diesel) k.part('injecteur', P.injector(g, [0, HEAD - 0.08, 0.04]));
  else {
    k.part('bougie', P.sparkPlug(g, [0, HEAD - 0.06, 0.04]));
    k.part('bougie', P.tube([[0, HEAD + 0.98, 0.04], [0.1, HEAD + 1.15, 0.25], [0.8, HEAD + 0.95, 0.55], [1.5, HEAD + 0.3, 0.5]], 0.055, P.mats.rubber(), g));
  }
  const flash = flame(k, [0, HEAD - 0.16, 0.06]);
  const spray = [];
  if (diesel) for (let i = 0; i < 90; i++) spray.push(k.sphere(0.028, C.spark, null, null, g, mat(C.fuel, { emissive: C.fuel, emissiveIntensity: 0.7 })));

  const colors = [C.intake, C.compress, C.power, C.exhaust];
  return {
    ...k, cycle: 720, view: [3.2, 3.8, 10, 0, 2.4, 0],
    phase: a => STROKES[strokeOf(a)],
    update(a, s) {
      const y = pinY(a), top = y + 0.6;
      pis.g.position.y = y;
      crank.rotation.z = -a * D;
      aim(bielle, new THREE.Vector3(R * Math.sin(a * D), R * Math.cos(a * D), 0), new THREE.Vector3(0, y, 0));
      const adv = vvt ? s.advance : 0;
      const lifts = [vvt ? lift(a, 10 - adv, 230 - adv) : lift(a, 0, 180), vvt ? lift(a, 500, 730) : lift(a, 540, 720)];
      valves.forEach(({ v, sp }, i) => {
        v.position.y = HEAD - 0.26 * lifts[i];
        sp.scale.y = 0.36 - 0.26 * lifts[i]; // le ressort se comprime sous la coupelle
      });
      cams.forEach((c, i) => {
        const peak = c.peak - (vvt && i === 0 ? adv : 0);
        c.c.rotation.z = -(a - peak) / 2 * D; // bosse vers le bas à pleine levée
        c.shaft.rotation.z = -a / 2 * D;
      });
      if (wheel) wheel.rotation.z = cams[0].c.rotation.z;
      drive.run(a * D * 0.19);
      ports[0](a / 180, lifts[0]); ports[1](a / 180, lifts[1]);
      gas.scale.y = Math.max(HEAD - top, 0.02); gas.position.y = top + gas.scale.y / 2;
      gas.material.color.set(colors[strokeOf(a)]);
      gas.material.opacity = strokeOf(a) === 1 ? 0.3 + 0.4 * mod(a, 180) / 180 : strokeOf(a) === 2 ? 0.8 - 0.4 * mod(a, 180) / 180 : 0.35;
      const c = mod(a, 720), start = diesel ? 360 : 350;
      flash.visible = c > start && c < 430;
      flash.scale.setScalar((diesel ? 1.5 : 1) * (0.5 + Math.sin(Math.PI * Math.min(1, (c - start) / 80)) * 1.2));
      if (diesel) {
        const on = c > 345 && c < 385;
        spray.forEach((m, i) => {
          m.visible = on;
          const t = mod(i / 90 + c / 14, 1), ang = (i % 9 - 4) * 0.19;
          m.position.set(Math.sin(ang) * t * 0.68, HEAD - 0.1 - Math.cos(ang) * t * (HEAD - top - 0.05), 0.05 + ((i % 5) - 2) * 0.08 * t);
        });
      }
    },
  };
}

// ---------- 2 temps ----------
function twoStroke() {
  const k = kit(), g = k.group;
  k.part('cylindre', P.cylinderBlock(g, { fins: true, gaps: { '1': [[1.45, 1.85], [2.2, 2.75]], '-1': [[2.2, 2.55]] } }));
  const headCut = P.mats.cut(), headBody = P.mats.casting();
  const cap = P.mesh(P.extrude(P.polygon([[-0.86, HEAD], [-0.6, HEAD], [-0.4, HEAD + 0.12], [0.4, HEAD + 0.12], [0.6, HEAD], [0.86, HEAD], [0.86, HEAD + 0.3], [-0.86, HEAD + 0.3]]), 0.14, 0), [headCut, headBody], [0, 0, -0.07], g);
  k.part('culasse', cap);
  for (let i = 0; i < 4; i++) k.part('culasse', P.mesh(new THREE.BoxGeometry(1.5 - i * 0.14, 0.055, 0.8), headBody, [0, HEAD + 0.38 + i * 0.14, -0.4], g));
  k.part('bougie', P.sparkPlug(g, [0, HEAD + 0.03, 0.02], 0.85));
  const flash = flame(k, [0, HEAD - 0.1, 0.05]);
  k.part('lumiereEch', P.tube([[0.8, 2.47, -0.2], [1.4, 2.45, -0.2], [2.0, 2.0, -0.2], [2.2, 0.9, -0.2]], 0.26, P.mats.ghost(C.exhaust, 0.35), g));
  k.part('lumiereAdm', P.tube([[1.9, 1.65, -0.2], [0.8, 1.65, -0.2]], 0.2, P.mats.ghost(C.intake, 0.35), g));
  k.part('transfert', P.tube([[-0.95, 1.0, -0.2], [-1.2, 1.7, -0.2], [-0.82, 2.38, -0.2]], 0.17, P.mats.ghost(C.compress, 0.4), g));
  const caseShape = new THREE.Shape(); caseShape.absarc(0, 0, 1.38, 0, Math.PI * 2);
  const inner = new THREE.Path(); inner.absarc(0, 0, 1.18, 0, Math.PI * 2, true); caseShape.holes.push(inner);
  k.part('carter', P.mesh(P.extrude(caseShape, 0.5, 0.03), [P.mats.cut(), P.mats.casting()], [0, 0, -0.55], g)).userData.anchor = new THREE.Vector3(-0.9, -0.9, 0.25);
  for (let i = 0; i < 8; i++) k.part('carter', P.cylZ(0.07, 0.55, P.mats.chrome(), [Math.cos(i * Math.PI / 4 + 0.4) * 1.45, Math.sin(i * Math.PI / 4 + 0.4) * 1.45, -0.55], g, 6));
  const top = k.box(1.4, 1, 0.7, C.intake, null, [0, 0, -0.35], g, glass(C.compress));
  const low = k.add(new THREE.CircleGeometry(1.18, 48), C.intake, null, [0, 0, -0.76], g, glass(C.intake, 0.25));
  const pis = P.piston(g); k.part('piston', pis.g);
  const bielle = k.part('bielle', P.rod(L, g));
  const crank = k.sub();
  k.part('vilebrequin', P.web(R, 0.16, P.group(crank, [0, 0, -0.27])).parent);
  k.part('vilebrequin', P.cylZ(0.18, 0.5, P.mats.chrome(), [0, R, -0.05], crank));
  k.part('vilebrequin', P.cylZ(0.22, 0.9, P.mats.steel(), [0, 0, -0.7], crank));
  const puff = Array.from({ length: 30 }, () => k.sphere(0.055, C.intake, null, null, g, mat(C.intake, { emissive: C.intake, emissiveIntensity: 0.4 })));
  const path = (pts) => new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
  const routes = [path([[1.9, 1.65, -0.2], [0.7, 1.65, -0.2], [0, 0.4, -0.3]]), path([[-0.6, 0.4, -0.3], [-1.2, 1.7, -0.2], [-0.8, 2.38, -0.2], [-0.2, 2.9, -0.25]]), path([[0.2, 2.8, -0.25], [1.4, 2.45, -0.2], [2.2, 0.9, -0.2]])];
  return {
    ...k, cycle: 360, view: [2.5, 3, 10, 0, 1.8, 0],
    phase: a => { const c = mod(a, 360); return c < 100 ? 'Détente : le gaz pousse' : c < 260 ? 'Échappement et transfert' : 'Compression et admission dans le carter'; },
    update(a) {
      const y = pinY(a), t = y + 0.6, c = mod(a, 360);
      pis.g.position.y = y; crank.rotation.z = -a * D;
      aim(bielle, new THREE.Vector3(R * Math.sin(a * D), R * Math.cos(a * D), -0.02), new THREE.Vector3(0, y, -0.02));
      top.scale.y = Math.max(HEAD - t, 0.02); top.position.y = t + top.scale.y / 2;
      top.material.color.set(c < 100 ? C.power : c < 260 ? (c < 160 ? C.exhaust : C.intake) : C.compress);
      low.material.opacity = 0.12 + 0.3 * (c > 180 ? (c - 180) / 180 : 1 - c / 180);
      const open = [y - 0.3 > 1.7, t < 2.55, t < 2.75];
      puff.forEach((m, i) => {
        const r = i % 3;
        m.visible = open[r]; m.position.copy(routes[r].getPointAt(mod(i / 30 * 3 + a / 120, 1)));
        m.material.color.set([C.intake, C.compress, C.exhaust][r]); m.material.emissive.set([C.intake, C.compress, C.exhaust][r]);
      });
      flash.visible = c > 350 || c < 50;
      flash.scale.setScalar(0.5 + Math.sin(Math.PI * mod(c - 350, 360) / 60) * 1.1);
    },
  };
}

// ---------- 4 cylindres ----------
function inline4() {
  const k = kit(), g = k.group;
  const xs = [-2.85, -0.95, 0.95, 2.85], off = [0, 540, 180, 360], phaseDeg = [0, 180, 180, 0];
  const colors = [C.intake, C.compress, C.power, C.exhaust];
  const crank = k.sub();
  const cyls = xs.map((x, i) => {
    k.part('cylindre', P.cylinderBlock(g, { x, fins: false })).scale.x = 0.82;
    const gas = k.box(1.18, 1, 0.7, C.intake, null, [x, 0, -0.35], g, glass(C.intake));
    const pis = P.piston(g); pis.g.position.x = x; pis.g.rotation.y = Math.PI / 2; k.part('piston', pis.g);
    const bielle = k.part('bielle', P.rod(L, g));
    const throwG = P.group(crank, [x, 0, 0]); throwG.rotation.x = phaseDeg[i] * D;
    for (const dx of [-0.3, 0.3]) { const w = P.group(throwG, [dx, 0, 0]); w.rotation.y = Math.PI / 2; P.web(R, 0.16, w); k.part('vilebrequin', w); }
    k.part('vilebrequin', P.cylX(0.18, 0.46, P.mats.chrome(), [0, R, 0], throwG));
    k.part('culasse', P.mesh(new THREE.BoxGeometry(1.86, 0.2, 0.5), [P.mats.casting(), P.mats.casting(), P.mats.casting(), P.mats.casting(), P.mats.cut(), P.mats.casting()], [x, HEAD + 0.1, -0.26], g));
    k.part('bougie', P.sparkPlug(g, [x, HEAD - 0.06, 0.05], 0.8));
    return { x, gas, pis, bielle, flash: flame(k, [x, HEAD - 0.12, 0.1]), i };
  });
  for (const x of [-3.62, -1.9, 0, 1.9, 3.62]) k.part('vilebrequin', P.cylX(0.24, x ? (Math.abs(x) > 3 ? 0.9 : 1.3) : 1.3, P.mats.steel(), [x, 0, 0], crank));
  const fw = P.group(crank, [4.25, 0, 0]); fw.rotation.y = Math.PI / 2; k.part('volant', P.flywheel(fw));
  const pulley = P.group(crank, [-4.15, 0, 0]); pulley.rotation.y = Math.PI / 2; k.part('vilebrequin', P.gear(24, 0.46, 0.26, P.mats.alu(), pulley));
  return {
    ...k, cycle: 720, view: [4, 5, 15, 0, 2, 0],
    labels: xs.map((x, i) => ({ text: String(i + 1), pos: [x, HEAD + 1.3, 0] })),
    phase: a => 'Cylindre ' + [4, 2, 1, 3][strokeOf(a)] + ' en détente',
    update(a) {
      crank.rotation.x = a * D;
      for (const c of cyls) {
        const own = mod(a - off[c.i], 720), ang = a - phaseDeg[c.i], y = pinY(ang), t = y + 0.6;
        c.pis.g.position.y = y;
        // la rotation autour de x est (a) ; les manetons 2 et 3 sont à 180°
        const th = (a + phaseDeg[c.i]) * D;
        aim(c.bielle, new THREE.Vector3(c.x, R * Math.cos(th), R * Math.sin(th)), new THREE.Vector3(c.x, y, 0), true);
        c.gas.scale.y = Math.max(HEAD - t, 0.02); c.gas.position.y = t + c.gas.scale.y / 2;
        c.gas.material.color.set(colors[strokeOf(own)]);
        c.flash.visible = own > 352 && own < 420;
        c.flash.scale.setScalar(0.5 + Math.sin(Math.PI * Math.max(0, own - 352) / 68));
      }
    },
  };
}

// ---------- rotatif (Wankel) ----------
function rotary() {
  const k = kit();
  const A = 2.4, E = 0.34;
  const trochoid = (t, s = 1) => new THREE.Vector2(s * (A * Math.cos(t) + E * Math.cos(3 * t)), s * (A * Math.sin(t) + E * Math.sin(3 * t)));
  const curve = s => Array.from({ length: 121 }, (_, i) => trochoid(i / 120 * Math.PI * 2, s));
  const housing = new THREE.Shape(curve(1.17));
  housing.holes.push(new THREE.Path(curve(1)));
  const stator = k.add(new THREE.ExtrudeGeometry(housing, { depth: 0.7, bevelEnabled: false }), C.block, 'stator', [0, 0, -0.35], k.group, [P.mats.cut(), P.mats.casting()]);
  stator.userData.anchor = new THREE.Vector3(-2.9, 0, 0.72);
  for (let i = 0; i < 28; i++) { const t = i / 28 * Math.PI * 2, q = trochoid(t, 1.085); k.add(new THREE.CircleGeometry(0.075, 20), 0x3d8fd0, 'stator', [q.x, q.y, 0.356]); }
  for (let i = 0; i < 10; i++) { const q = trochoid(i / 10 * Math.PI * 2 + 0.3, 1.2); k.part('stator', P.cylZ(0.09, 0.8, P.mats.chrome(), [q.x, q.y, 0], k.group, 6)); }
  k.add(new THREE.ShapeGeometry(new THREE.Shape(curve(1.17))), C.blockDark, 'stator', [0, 0, -0.4]);
  const side = (a0, a1, n = 16) => { // côté bombé du rotor, d'un sommet au suivant
    const p0 = trochoid(a0), p1 = trochoid(a1), m = (a0 + a1) / 2;
    const ctl = new THREE.Vector2(Math.cos(m), Math.sin(m)).multiplyScalar(A * 0.78);
    return (cx, cy) => {
      const o = new THREE.Vector2(cx, cy);
      const q0 = new THREE.Vector2(Math.cos(a0), Math.sin(a0)).multiplyScalar(A).add(o);
      const q1 = new THREE.Vector2(Math.cos(a1), Math.sin(a1)).multiplyScalar(A).add(o);
      return new THREE.QuadraticBezierCurve(q0, ctl.clone().add(o), q1).getPoints(n);
    };
  };
  const rs = new THREE.Shape([0, 1, 2].flatMap(i => side(i * 2 * Math.PI / 3, (i + 1) * 2 * Math.PI / 3)(0, 0).slice(0, -1)));
  const hole = new THREE.Path(); hole.absarc(0, 0, 0.8, 0, Math.PI * 2, true); rs.holes.push(hole);
  const rotor = k.sub();
  k.add(new THREE.ExtrudeGeometry(rs, { depth: 0.52, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02 }), C.piston, 'rotor', [0, 0, -0.25], rotor, P.mats.alu());
  // couronne à denture intérieure du rotor
  const ring = P.gearShape(1, 1, 0, 0); ring.curves = []; ring.holes = []; ring.absarc(0, 0, 0.82, 0, Math.PI * 2);
  const teeth = new THREE.Path(); for (let i = 0; i <= 144; i++) { const t = i / 144 * Math.PI * 2, rr = i % 4 < 2 ? 0.66 : 0.71; teeth[i ? 'lineTo' : 'moveTo'](Math.cos(t) * rr, Math.sin(t) * rr); }
  ring.holes.push(teeth);
  k.part('rotor', P.mesh(P.extrude(ring, 0.14, 0.008), P.mats.forged(), [0, 0, 0.34], rotor));
  [0, 1, 2].forEach(i => { const t = i * 2 * Math.PI / 3 + Math.PI / 3; k.part('rotor', P.cylZ(0.07, 0.62, P.mats.forged(), [Math.cos(t) * 1.12, Math.sin(t) * 1.12, 0.02], rotor, 6)); });
  const pinion = P.gear(24, 0.43, 0.14, P.mats.steel(), k.group, [0, 0, -0.5], 0.04); k.part('arbre', pinion);
  [0, 1, 2].forEach(i => k.sphere(0.12, C.accent, 'segments', [A * Math.cos(i * 2 * Math.PI / 3), A * Math.sin(i * 2 * Math.PI / 3), 0.3], rotor));
  k.cyl(0.26, 1.1, C.dark, 'arbre', [0, 0, 0]).rotation.x = Math.PI / 2;
  const ecc = k.sub();
  const lobe = k.cyl(0.55, 0.3, C.crank, 'arbre', [E, 0, 0.25], ecc); lobe.rotation.x = Math.PI / 2;
  for (const x of [-0.3, 0.3]) { const p = P.sparkPlug(k.group, [x, -(A - E) - 0.02, 0.45], 0.8); p.rotation.z = Math.PI + x * 0.35; k.part('bougie', p); }
  k.part('lumiereAdm', P.tube([[-2.1, 3.3, 0], [-1.35, 2.85, 0.15], [-1.05, 2.15, 0.3]], 0.27, P.mats.ghost(C.intake, 0.6), k.group));
  k.part('lumiereEch', P.tube([[1.05, 2.15, 0.3], [1.35, 2.85, 0.15], [2.1, 3.3, 0]], 0.27, P.mats.ghost(C.exhaust, 0.6), k.group));
  const chambers = [0, 1, 2].map(() => k.add(new THREE.BufferGeometry(), C.intake, null, [0, 0, 0.05], k.group, glass(C.intake, 0.65)));
  const colors = [C.intake, C.compress, C.power, C.exhaust];
  const quarter = m => Math.floor(mod(m - Math.PI / 2, 2 * Math.PI) / (Math.PI / 2));
  return {
    ...k, cycle: 1080, view: [0.5, -0.5, 10.5, 0, 0, 0],
    phase: a => 'Face repérée : ' + STROKES[quarter(a / 3 * D + Math.PI / 3)],
    update(a) {
      const al = a / 3 * D, cx = E * Math.cos(3 * al), cy = E * Math.sin(3 * al);
      rotor.position.set(cx, cy, 0); rotor.rotation.z = al; ecc.rotation.z = 3 * al;
      chambers.forEach((ch, i) => {
        const t0 = al + i * 2 * Math.PI / 3, t1 = t0 + 2 * Math.PI / 3;
        const outer = Array.from({ length: 25 }, (_, j) => trochoid(t0 + (t1 - t0) * j / 24));
        const c = new THREE.Vector2(cx, cy);
        const m = (t0 + t1) / 2, q = (t) => new THREE.Vector2(Math.cos(t), Math.sin(t)).multiplyScalar(A).add(c);
        const inner = new THREE.QuadraticBezierCurve(q(t1), new THREE.Vector2(Math.cos(m), Math.sin(m)).multiplyScalar(A * 0.78).add(c), q(t0)).getPoints(16);
        ch.geometry.dispose();
        ch.geometry = new THREE.ShapeGeometry(new THREE.Shape([...outer, ...inner.slice(1, -1)]));
        ch.material.color.set(colors[quarter(m)]);
      });
    },
  };
}

// ---------- circuits (refroidissement, graissage) ----------
function flow(k, key, pts, n, color, radius = 0.09) {
  const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'catmullrom', 0.05);
  k.add(new THREE.TubeGeometry(curve, 100, radius * 1.7, 10), color, key, null, k.group, glass(color, 0.22));
  const dots = Array.from({ length: n }, () => k.sphere(radius, color, null, null, k.group, mat(color)));
  return (t, col, on = true) => {
    const tt = Number.isFinite(t) ? t : 0;
    dots.forEach((d, i) => {
      d.visible = on;
      d.position.copy(curve.getPointAt(mod(i / n + tt, 1)));
      if (col) d.material.color.set(col(d.position));
    });
  };
}

function cooling() {
  const k = kit();
  k.box(3.6, 2.4, 0.5, C.blockDark, 'bloc', [-0.9, 0, -0.5]);
  for (let i = 0; i < 4; i++) k.cyl(0.32, 1.9, C.power, 'bloc', [-2.25 + i * 0.9, -0.1, -0.15]);
  for (let i = 0; i < 46; i++) k.part('radiateur', P.mesh(new THREE.BoxGeometry(0.72, 0.016, 0.42), P.mats.alu(), [3.2, -1.45 + i * 0.066, 0], k.group));
  for (let i = 0; i < 5; i++) k.part('radiateur', P.mesh(new THREE.CylinderGeometry(0.035, 0.035, 3.2, 10), P.mats.brass(), [2.95 + i * 0.125, 0.04, 0.2], k.group));
  for (const y of [1.76, -1.68]) k.part('radiateur', P.mesh(P.extrude(P.polygon([[-0.48, -0.14], [0.48, -0.14], [0.42, 0.16], [-0.42, 0.16]]), 0.56, 0.05), P.mats.rubber(), [3.2, y, 0], k.group));
  k.part('radiateur', P.mesh(P.lathe([[0, 0], [0.13, 0], [0.13, 0.12], [0.2, 0.13], [0.2, 0.22], [0, 0.24]]), P.mats.brass(), [3.45, 1.9, 0], k.group));
  const fan = k.sub([4.1, 0, 0]);
  const blade = new THREE.Shape(); blade.moveTo(0.06, 0.12); blade.bezierCurveTo(0.42, 0.3, 0.46, 0.82, 0.18, 1.0); blade.bezierCurveTo(-0.16, 1.05, -0.22, 0.55, -0.06, 0.12);
  for (let i = 0; i < 7; i++) { const h = P.group(fan); h.rotation.x = i * Math.PI * 2 / 7; const b = P.mesh(P.extrude(blade, 0.045, 0.012), P.mats.paint(0x22262a), null, h); b.rotation.y = Math.PI / 2 - 0.5; k.part('ventilateur', h); }
  k.part('ventilateur', P.cylX(0.22, 0.3, P.mats.forged(), null, fan));
  k.part('ventilateur', P.mesh(new THREE.TorusGeometry(1.1, 0.045, 10, 60), P.mats.rubber(), null, fan)).rotation.y = Math.PI / 2;
  const pump = k.sub([-3.2, -1.2, 0.2]);
  k.add(new THREE.TorusGeometry(0.42, 0.1, 10, 32), C.crank, 'pompe', null, pump);
  const vane = P.polygon([[0.1, -0.04], [0.24, -0.02], [0.37, 0.09], [0.36, 0.14], [0.22, 0.05], [0.09, 0.04]]);
  for (let i = 0; i < 7; i++) k.part('pompe', P.mesh(P.extrude(vane, 0.22, 0.008), P.mats.brass(), null, pump)).rotation.z = i * Math.PI * 2 / 7;
  k.part('pompe', P.cylZ(0.13, 0.34, P.mats.steel(), null, pump));
  const flange = k.part('thermostat', P.mesh(new THREE.TorusGeometry(0.27, 0.045, 10, 36), P.mats.brass(), [1.4, 1.5, 0.2], k.group)); flange.rotation.y = Math.PI / 2;
  k.part('thermostat', P.cylX(0.09, 0.28, P.mats.copper(), [1.24, 1.5, 0.2], k.group));
  const coil = P.spring(0.15, 0.34, 4, 0.022, P.mats.steel(), k.group, [1.07, 1.5, 0.2]); coil.rotation.z = -Math.PI / 2; k.part('thermostat', coil);
  const stat = P.cylX(0.23, 0.06, P.mats.brass(), [1.4, 1.5, 0.2], k.group); k.part('thermostat', stat);
  const engine = flow(k, 'bloc', [[-3.2, -1.2, 0.2], [-2.4, -0.9, 0.2], [0.6, -0.9, 0.2], [0.6, 0.9, 0.2], [-2.4, 0.9, 0.2], [-2.4, 1.5, 0.2], [1.2, 1.5, 0.2]], 26, C.intake);
  const rad = flow(k, 'durites', [[1.4, 1.5, 0.2], [2.4, 1.9, 0.1], [3.2, 1.75, 0], [3.2, -1.65, 0], [1.5, -1.9, 0], [-2.4, -1.9, 0.1], [-3.2, -1.2, 0.2]], 34, C.intake);
  const bypass = flow(k, 'derivation', [[1.2, 1.5, 0.2], [1.2, -1.5, 0.45], [-2.6, -1.5, 0.45], [-3.2, -1.2, 0.2]], 18, C.power, 0.07);
  return {
    ...k, cycle: 3600, view: [0.5, 1, 12.5, 0.4, 0, 0],
    phase: (a, s) => s.temp < 87 ? 'Moteur froid : thermostat fermé' : 'Moteur chaud : le liquide passe au radiateur',
    update(a, s) {
      const hot = s.temp >= 87, t = a / 900;
      const heat = p => p.x > 3 && p.y < 0 ? C.intake : s.temp < 60 ? C.intake : C.power;
      engine(t, p => s.temp < 60 ? C.intake : p.y > 0 ? C.power : C.compress);
      rad(t, heat, hot);
      bypass(t, null, !hot);
      stat.position.x += ((hot ? 1.62 : 1.4) - stat.position.x) * 0.12; // le clapet s'écarte de son siège
      pump.rotation.z = -a * D;
      if (s.temp >= 98) fan.rotation.x = a * D * 3;
    },
  };
}

function lubrication() {
  const k = kit();
  k.box(6, 0.7, 1.2, C.fuel, 'carterHuile', [0, -2.25, 0], k.group, glass(C.fuel, 0.7));
  k.box(6.2, 0.12, 1.3, C.dark, 'carterHuile', [0, -2.66, 0]);
  const shaft = k.sub();
  k.part('vilebrequin', P.cylX(0.22, 5.6, P.mats.steel(), null, shaft));
  [-0.8, 0.8].forEach((x, i) => {
    const t = P.group(shaft, [x, 0, 0]); t.rotation.x = i * Math.PI;
    for (const dx of [-0.24, 0.24]) { const w = P.group(t, [dx, 0, 0]); w.rotation.y = Math.PI / 2; P.web(0.55, 0.13, w); k.part('vilebrequin', w); }
    k.part('vilebrequin', P.cylX(0.15, 0.36, P.mats.chrome(), [0, 0.55, 0], t));
  });
  [-1.6, 0, 1.6].forEach(x => {
    const b = P.group(k.group, [x, 0, 0]); b.rotation.y = Math.PI / 2;
    k.part('paliers', P.mesh(new THREE.TorusGeometry(0.3, 0.085, 12, 40), P.mats.casting(), null, b));
    k.part('paliers', P.mesh(new THREE.TorusGeometry(0.235, 0.022, 10, 40), P.mats.brass(), [0, 0, 0.08], b));
  });
  const camS = k.sub([0, 2.4, 0]);
  k.cyl(0.12, 5.2, C.steel, 'cames', [0, 0, 0], camS).rotation.z = Math.PI / 2;
  [-2, -1, 0, 1, 2].forEach((x, i) => { const c = k.add(camGeo(), C.crank, 'cames', [x, 0, 0], camS); c.rotation.y = Math.PI / 2; c.rotation.z = i * 1.3; });
  const pump = k.sub([-3.3, -1.3, 0]);
  const gearA = P.gear(12, 0.2, 0.22, P.mats.steel(), pump, [-0.22, 0, 0.1], 0.07), gearB = P.gear(12, 0.2, 0.22, P.mats.steel(), pump, [0.22, 0, 0.1], 0.07);
  k.part('pompeHuile', gearA); k.part('pompeHuile', gearB);
  k.part('pompeHuile', P.mesh(P.extrude(P.polygon([[-0.55, -0.36], [0.55, -0.36], [0.55, 0.36], [-0.55, 0.36]]), 0.12), P.mats.casting(), [0, 0, -0.09], pump));
  const star = P.polygon(Array.from({ length: 64 }, (_, i) => { const t = i / 64 * Math.PI * 2, r = i % 2 ? 0.2 : 0.33; return [Math.cos(t) * r, Math.sin(t) * r]; }));
  const media = P.mesh(P.extrude(star, 0.7, 0.005), P.mats.paint(0xd9a441), [-3.3, 0.1, 0], k.group); media.rotation.x = Math.PI / 2; k.part('filtre', media);
  k.part('filtre', P.mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.9, 40, 1, true), P.mats.ghost(0x3d6fb0, 0.35), [-3.3, 0.1, 0], k.group));
  for (const y of [-0.38, 0.58]) k.part('filtre', P.mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.08, 40), P.mats.forged(), [-3.3, y, 0], k.group));
  k.box(0.7, 0.12, 0.8, C.dark, 'crepine', [-2.4, -2.35, 0]);
  const feed = flow(k, 'pompeHuile', [[-2.4, -2.35, 0], [-3.3, -2.0, 0], [-3.3, -1.3, 0], [-3.3, 0.1, 0], [-3.3, 0.8, 0]], 18, C.fuel);
  const gallery = flow(k, 'galerie', [[-3.3, 0.8, -0.4], [2.6, 0.8, -0.4]], 24, C.fuel);
  const risers = [-1.6, 0, 1.6].map(x => flow(k, 'galerie', [[x, 0.8, -0.4], [x, 0.4, -0.2], [x, 0, 0]], 3, C.fuel, 0.07));
  const up = flow(k, 'galerie', [[2.6, 0.8, -0.4], [2.6, 2.4, -0.2], [-2.2, 2.4, 0]], 28, C.fuel);
  const drips = [-1.6, 0, 1.6, -2.5, 2.2].map((x, i) => flow(k, 'retour', [[x, i < 3 ? -0.35 : 2.2, 0.15], [x, -2, 0.15]], i < 3 ? 4 : 7, C.fuel, 0.06));
  return {
    ...k, cycle: 3600, view: [1, 0.8, 12, -0.2, 0, 0],
    phase: () => 'Carter → pompe → filtre → pièces → carter',
    update(a) {
      const t = a / 720;
      feed(t); gallery(t); up(t * 0.8); risers.forEach(f => f(t * 3)); drips.forEach(f => f(t * 2));
      shaft.rotation.x = a * D; camS.rotation.x = a * D / 2; gearA.rotation.z = a * D * 2; gearB.rotation.z = -a * D * 2 + 0.26;
    },
  };
}


// ---------- chapitre 2 : air et carburant ----------
function airPath() {
  const k = kit();
  k.box(0.55, 1.2, 1.05, 0x2b333a, 'prise', [-4.55, 0.9, 0.1], k.group, P.mats.paint(0x2b333a));
  k.box(0.42, 0.95, 0.8, C.dark, 'prise', [-4.85, 0.9, 0.1], k.group, P.mats.ghost(C.dark, 0.55));
  k.box(2.1, 1.8, 1.95, 0x2b333a, 'boite', [-3.2, 0.45, 0.1], k.group, P.mats.ghost(0x2b333a, 0.5));
  for (const y of [1.35, -0.45]) k.box(2.14, 0.08, 1.99, C.dark, 'boite', [-3.2, y, 0.1]);
  for (let i = 0; i < 14; i++) {
    const p = k.box(0.05, 1.32, 1.6, 0xf3f0e8, 'filtre', [-3.98 + i * 0.13, 0.45, 0.1], k.group, P.mats.ceramic());
    p.rotation.y = 0.55;
  }
  k.part('conduit', P.tube([[-2.15, 0.8, 0.35], [-1.5, 1.0, 0.4], [-0.8, 1.0, 0.35], [-0.1, 0.9, 0.2]], 0.25, P.mats.rubber(), k.group));
  k.part('papillon', P.cylX(0.45, 0.6, P.mats.alu(), [0.45, 0.88, 0.15], k.group));
  const disc = P.mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.04, 40), P.mats.steel(), [0.45, 0.88, 0.15], k.group);
  disc.rotation.z = Math.PI / 2; k.part('papillon', disc);
  k.box(2.1, 0.7, 0.95, 0x9ba2a8, 'collecteur', [2.2, 0.9, 0.15], k.group, P.mats.casting());
  for (let i = 0; i < 4; i++) k.part('conduits', P.tube([[1.45 + i * 0.5, 0.62, 0.15], [1.45 + i * 0.5, 0.1, 0.15], [1.45 + i * 0.5, -0.5, 0.15]], 0.15, P.mats.casting(), k.group));
  k.box(2.8, 1.0, 1.25, C.blockDark, 'conduits', [2.5, -1.0, 0.15], k.group, P.mats.ghost(C.blockDark, 0.3));
  const feed = flow(k, 'flux', [[-4.6, 0.9, 0.1], [-3.9, 0.85, 0.1], [-2.9, 0.85, 0.2], [-1.5, 1.0, 0.4], [-0.4, 0.95, 0.2], [0.45, 0.88, 0.15], [1.4, 0.9, 0.15], [2.2, 0.9, 0.15], [2.4, 0.2, 0.15], [2.4, -0.8, 0.15]], 34, C.intake);
  return {
    ...k, cycle: 720, view: [0.4, 0.9, 11.5, 0, 0.1, 0],
    phase: (a, s) => 'Régime ' + (Number.isFinite(+s.regime) ? +s.regime : 900) + ' tr/min · papillon ' + (s.regime < 1400 ? 'presque fermé' : 'ouvert'),
    update(a, s) {
      const reg = Number.isFinite(+s.regime) ? +s.regime : 900;
      feed(a / 720 * (0.5 + reg / 4000), null, true);
      disc.rotation.z = Math.PI / 2 + 0.12 + 0.55 * reg / 6000;
    },
  };
}

function throttleBody() {
  const k = kit();
  k.part('corps', P.cylX(0.85, 1.5, P.mats.alu(), [0, 0, 0], k.group));
  k.part('corps', P.cylX(0.72, 1.54, P.mats.ghost(0x1d1f22, 0.45), [0, 0, 0], k.group));
  for (const x of [-0.78, 0.78]) k.part('corps', P.cylX(0.98, 0.1, P.mats.casting(), [x, 0, 0], k.group));
  k.part('axe', P.cylX(0.07, 2.1, P.mats.steel(), [0, 0, 0], k.group));
  const disc = P.mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.04, 48), P.mats.steel(), [0, 0, 0], k.group);
  disc.rotation.z = Math.PI / 2; k.part('papillon', disc);
  k.box(0.6, 0.55, 0.55, 0x2b333a, 'moteur', [1.2, 0, 0], k.group, P.mats.paint(0x2b333a));
  k.part('moteur', P.cylX(0.17, 0.22, P.mats.brass(), [0.9, 0, 0], k.group));
  const sp = P.spring(0.2, 0.6, 6, 0.022, P.mats.steel(), k.group, [-1.05, 0, 0]); sp.rotation.z = Math.PI / 2; k.part('ressort', sp);
  k.box(0.34, 0.3, 0.36, 0x1d1f22, 'capteur', [1.2, 0.5, 0], k.group, P.mats.paint(0x1d1f22));
  k.part('bypass', P.tube([[0.15, 0.9, 0.55], [0.75, 1.05, 0.55], [0.75, 0.0, 0.62], [0.15, -0.75, 0.55]], 0.075, P.mats.alu(), k.group));
  const air = flow(k, 'flux', [[-2.3, 0.05, 0], [-1.1, 0.02, 0], [0, 0, 0], [1.1, 0, 0], [2.3, 0.02, 0]], 24, C.intake);
  const idle = flow(k, 'flux', [[-1.6, 0.85, 0.55], [0.15, 0.9, 0.55], [0.75, 0.4, 0.6], [0.15, -0.7, 0.55], [1.6, -0.8, 0.3]], 12, C.fuel, 0.06);
  return {
    ...k, cycle: 720, view: [0.3, 0.6, 7.4, 0, 0, 0],
    phase: (a, s) => (+s.pedale || 0) < 4 ? 'Papillon fermé : le moteur respire par le by-pass' : 'Papillon ouvert à ' + Math.round((+s.pedale || 0) * 0.8) + '°',
    update(a, s) {
      const open = (Number.isFinite(+s.pedale) ? +s.pedale : 0) / 100;
      disc.rotation.z = Math.PI / 2 + 0.06 + open * 1.35;
      air(a / 720 * (0.4 + open * 3), null, open > 0.04);
      idle(a / 720 * 0.8, null, open < 0.5);
    },
  };
}

function injection() {
  const k = kit();
  k.box(2.9, 2.2, 1.5, C.blockDark, 'chambre', [0.4, 0.5, 0], k.group, P.mats.ghost(C.blockDark, 0.2));
  const bore = P.mesh(new THREE.CylinderGeometry(0.66, 0.66, 1.7, 44, 1, true), P.mats.ghost(0xdfe6ea, 0.28), [0.9, 0.35, 0], k.group);
  k.part('chambre', bore);
  const pist = P.group(k.group, [0.9, -0.2, 0]);
  k.part('piston', P.mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.7, 44), P.mats.alu(), null, pist));
  k.part('piston', P.mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.12, 44), P.mats.forged(), [0, 0.38, 0], pist));
  k.part('soupape', P.tube([[-2.6, 1.25, 0], [-1.4, 1.2, 0], [-0.2, 1.0, 0], [0.55, 0.85, 0]], 0.3, P.mats.alu(), k.group));
  const v = P.valve(k.group, 0x2f80d0); v.position.set(0.62, 0.35, 0); k.part('soupape', v);
  k.part('rampe', P.cylX(0.13, 1.9, P.mats.brass(), [-0.5, 2.1, 0], k.group));
  const inj = P.injector(k.group, [-0.35, 1.05, 0]);
  inj.rotation.z = -0.55; k.part('injecteur', inj);
  const drops = [];
  for (let i = 0; i < 26; i++) drops.push(k.sphere(0.032 + (i % 3) * 0.008, C.fuel, 'jet', [0, 0, 0], k.group, P.mats.paint(C.fuel)));
  const mix = P.mesh(new THREE.SphereGeometry(0.72, 24, 16), P.mats.ghost(0xd79b22, 0.14), [0.8, 0.6, 0], k.group);
  k.part('chambre', mix);
  return {
    ...k, cycle: 720, view: [0.2, 0.7, 9.6, 0.2, 0.3, 0],
    phase: (a, s) => {
      const t = mod(a, 720);
      return t < 70 ? 'Injection : aiguille levée ' + (Number.isFinite(+s.pulse) ? +s.pulse : 4) + ' ms' : t < 180 ? 'Admission : air et brouillard entrent' : t < 360 ? 'Compression : le mélange est comprimé' : 'Détente puis échappement';
    },
    update(a, s) {
      const t = mod(a, 720), open = t < 70;
      drops.forEach((d, i) => {
        d.visible = open;
        const p = i / drops.length, spread = 0.18 * p;
        d.position.set(-0.15 + p * 0.62, 0.95 - p * 0.6, (i % 2 ? 1 : -1) * spread * (0.6 + 0.4 * Math.sin(i)));
      });
      mix.material.opacity = open ? 0.06 : 0.15;
      const stroke = Math.floor(t / 180);
      pist.position.y = stroke === 0 ? 0.1 - 0.5 * (t % 180) / 180 : stroke === 1 ? -0.4 + 0.5 * ((t - 180) % 180) / 180 : 0.1;
    },
  };
}

function exhaustLine() {
  const k = kit();
  k.box(2.9, 1.2, 1.3, C.blockDark, 'collecteur', [-0.6, 1.0, 0], k.group, P.mats.ghost(C.blockDark, 0.22));
  [-2.0, -1.2, -0.4, 0.4].forEach(x => {
    k.part('collecteur', P.tube([[x, 0.6, 0], [x, 0.05, 0.1], [x * 0.45, -0.45, 0.35], [0.15, -0.6, 0.45]], 0.14, P.mats.iron(), k.group));
  });
  k.part('collecteur', P.cylX(0.4, 1.0, P.mats.iron(), [0.85, -0.6, 0.45], k.group));
  k.part('collecteur', P.cylX(0.2, 0.8, P.mats.iron(), [1.75, -0.6, 0.45], k.group));
  k.part('sonde', P.cylX(0.08, 0.3, P.mats.brass(), [1.35, -0.25, 0.45], k.group)).rotation.z = Math.PI / 2;
  k.part('sonde', P.mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.26, 20), P.mats.steel(), [1.35, -0.25, 0.62], k.group)).rotation.x = 0;
  k.part('catalyseur', P.cylX(0.58, 1.4, P.mats.alu(), [2.7, -0.6, 0.45], k.group));
  for (let i = 0; i < 9; i++) {
    const gx = -0.28 + (i % 3) * 0.28, gy = -0.28 + Math.floor(i / 3) * 0.28;
    k.part('catalyseur', P.cylX(0.09, 1.36, P.mats.ceramic(), [2.7, -0.6 + gy, 0.45 + gx], k.group, 12));
  }
  k.box(1.9, 1.05, 1.05, 0xb9bec3, 'silencieux', [4.4, -0.6, 0.45], k.group, P.mats.alu());
  for (let i = 0; i < 3; i++) k.box(0.05, 0.9, 0.9, 0x8b9299, 'silencieux', [4.0 + i * 0.4, -0.6, 0.45], k.group, P.mats.casting());
  k.part('sortie', P.cylX(0.16, 0.9, P.mats.chrome(), [5.75, -0.6, 0.45], k.group));
  const gas = flow(k, 'gaz', [[-2.0, 0.6, 0], [-1.2, 0.2, 0.2], [-0.2, -0.4, 0.4], [0.9, -0.6, 0.45], [1.8, -0.6, 0.45], [2.7, -0.6, 0.45], [3.6, -0.6, 0.45], [4.4, -0.6, 0.45], [5.4, -0.6, 0.45], [6.1, -0.6, 0.45]], 42, C.power, 0.1);
  return {
    ...k, cycle: 720, view: [1.2, 0.7, 11, 1.4, -0.3, 0],
    phase: (a, s) => (+s.gazTemp || 0) < 300 ? 'Catalyseur froid : il ne traite pas encore les gaz' : 'Catalyseur chaud : azote, vapeur d’eau et gaz carbonique',
    update(a, s) {
      const t = Number.isFinite(+s.gazTemp) ? +s.gazTemp : 600;
      const hot = t > 600 ? C.power : t > 350 ? C.fuel : C.exhaust;
      gas(a / 720, () => hot, true);
    },
  };
}

const BUILD = {
  quatre: () => single(), deux: twoStroke, cylindres: inline4, vvt: () => single({ vvt: true }),
  diesel: () => single({ diesel: true }), rotatif: rotary, froid: cooling, huile: lubrication,
  air: airPath, papillon: throttleBody, injection, echappement: exhaustLine,
};

export function createStage(host, onPick) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  host.prepend(renderer.domElement);
  renderer.domElement.setAttribute('aria-label', 'Modèle 3D animé. Glisser pour tourner.');
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.8;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const sun = new THREE.DirectionalLight(0xfff2de, 1.4); sun.position.set(4, 8, 7); scene.add(sun);
  const rim = new THREE.DirectionalLight(0xdde8ff, 0.8); rim.position.set(-6, 3, -4); scene.add(rim);
  // ombre de contact
  const cv = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), cx = cv.getContext('2d');
  const grad = cx.createRadialGradient(64, 64, 4, 64, 64, 64); grad.addColorStop(0, 'rgba(30,25,15,.36)'); grad.addColorStop(1, 'rgba(30,25,15,0)');
  cx.fillStyle = grad; cx.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; scene.add(shadow);
  // traits de repère des étiquettes
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'); svg.classList.add('leaders'); svg.setAttribute('aria-hidden', 'true'); host.append(svg);
  let tags = [], tagged = host.clientWidth > 600, intro = 1;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  let model, selected = null, labels = [];
  // cadrage automatique : la direction vient de model.view, la distance de l'encombrement du modèle
  const home = () => {
    const [x, y, z, tx, ty, tz] = model.view;
    const box = new THREE.Box3().setFromObject(model.group);
    const c = box.getCenter(new THREE.Vector3());
    const dir = new THREE.Vector3(x - tx, y - ty, z - tz).normalize();
    const right = new THREE.Vector3().crossVectors(UP, dir).normalize();
    const up = new THREE.Vector3().crossVectors(dir, right);
    const tan = Math.tan(camera.fov * D / 2);
    let dist = 0;
    for (let i = 0; i < 8; i++) {
      const v = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(c);
      dist = Math.max(dist, v.dot(dir) + Math.max(Math.abs(v.dot(right)) / (tan * camera.aspect), Math.abs(v.dot(up)) / tan));
    }
    camera.position.copy(c).addScaledVector(dir, dist * 1.12);
    controls.target.copy(c); controls.update();
    shadow.position.set(c.x, box.min.y - 0.05, c.z);
    shadow.scale.set((box.max.x - box.min.x) * 1.6, Math.max(3, (box.max.z - box.min.z) * 2), 1);
  };
  new ResizeObserver(() => {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    if (model) home();
  }).observe(host);
  let down;
  renderer.domElement.addEventListener('pointerdown', e => down = [e.clientX, e.clientY]);
  renderer.domElement.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const r = renderer.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera({ x: (e.clientX - r.left) / r.width * 2 - 1, y: -(e.clientY - r.top) / r.height * 2 + 1 }, camera);
    const all = Object.entries(model.parts).flatMap(([key, ms]) => ms.map(m => (m.userData.key = key, m)));
    const hit = ray.intersectObjects(all)[0];
    onPick(hit ? hit.object.userData.key : null);
  });
  const project = v => {
    const p = v.clone().project(camera);
    return [(p.x + 1) / 2 * host.clientWidth, (1 - p.y) / 2 * host.clientHeight];
  };
  // étiquettes en deux colonnes, sans chevauchement
  function layoutTags() {
    const W = host.clientWidth, H = host.clientHeight;
    const items = tags.map(t => {
      const m = model.parts[t.key][0];
      if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
      const [x, y] = project(m.localToWorld((m.userData.anchor || m.geometry.boundingSphere.center).clone()));
      return { ...t, x, y };
    }).sort((a, b) => a.x - b.x);
    const half = Math.ceil(items.length / 2);
    [items.slice(0, half), items.slice(half)].forEach((col, side) => {
      let next = 60;
      col.sort((a, b) => a.y - b.y).forEach((t, i) => {
        const on = tagged && (!selected || selected === t.key);
        t.el.hidden = !tagged; t.line.style.display = t.dot.style.display = tagged ? '' : 'none';
        t.el.style.opacity = t.line.style.opacity = t.dot.style.opacity = on ? 1 : 0.25;
        const y = Math.min(Math.max(t.y, next), H - 24 - (col.length - 1 - i) * 36); next = y + 36;
        const w = t.el.offsetWidth, x = side ? W - w - 14 : 14, edge = side ? x : x + w;
        t.el.style.transform = `translate(${x}px,${y - 15}px)`;
        t.line.setAttribute('points', `${edge},${y} ${edge + (side ? -16 : 16)},${y} ${t.x},${t.y}`);
        t.dot.setAttribute('cx', t.x); t.dot.setAttribute('cy', t.y);
      });
    });
  }
  return {
    load(id) {
      if (model) {
        scene.remove(model.group);
        model.group.traverse(o => { o.geometry?.dispose(); [o.material].flat().forEach(m => m?.dispose()); });
      }
      labels.forEach(l => l.el.remove());
      model = BUILD[id](); scene.add(model.group); selected = null;
      model.update(0, { advance: 0, temp: 40 });
      labels = (model.labels || []).map(l => {
        const el = document.createElement('span'); el.className = 'tag3d'; el.textContent = l.text; host.append(el);
        return { el, pos: new THREE.Vector3(...l.pos) };
      });
      home(); intro = reduce ? 1 : 0;
      model.base = camera.position.clone().sub(controls.target);
    },
    setTags(list) {
      tags.forEach(t => { t.el.remove(); t.line.remove(); t.dot.remove(); });
      tags = list.filter(([key]) => model.parts[key]).map(([key, name]) => {
        const el = document.createElement('button'); el.type = 'button'; el.className = 'label'; el.textContent = name; el.onclick = () => onPick(key); host.append(el);
        const line = document.createElementNS(NS, 'polyline'), dot = document.createElementNS(NS, 'circle'); dot.setAttribute('r', 3.5); svg.append(line, dot);
        return { key, el, line, dot };
      });
    },
    showTags(v) { tagged = v; return tagged; },
    get tagged() { return tagged; },
    select(key) {
      selected = key;
      for (const [k, ms] of Object.entries(model.parts))
        for (const m of ms) { for (const x of [m.material].flat()) { x.emissive?.set(k === key ? C.highlight : 0x000000); x.emissiveIntensity = k === key ? 0.9 : 1; } }
    },
    has: key => !!model.parts[key],
    home,
    frame(angle, state) {
      model.update(angle, state);
      if (intro < 1) { // la caméra arrive en tournant
        intro = Math.min(1, intro + 0.016);
        const e = 1 - (1 - intro) ** 3;
        camera.position.copy(model.base).applyAxisAngle(UP, (1 - e) * 0.9).multiplyScalar(1.5 - 0.5 * e).add(controls.target);
      }
      controls.update();
      renderer.render(scene, camera);
      layoutTags();
      for (const l of labels) { const [x, y] = project(l.pos); l.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`; }
      return model.phase(angle, state);
    },
    get cycle() { return model.cycle; },
  };
}
