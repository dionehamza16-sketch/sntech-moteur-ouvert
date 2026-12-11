// Pièces mécaniques modélisées d'après leur anatomie réelle. Chaque appel crée ses propres matériaux.
import * as THREE from 'three';
const PI = Math.PI;

const M = (color, metalness, roughness, extra = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
export const mats = {
  alu: () => M(0xc9cdd1, 0.85, 0.38),
  casting: () => M(0x9ba2a8, 0.7, 0.55),
  iron: () => M(0x565b61, 0.75, 0.52),
  steel: () => M(0xb4bac1, 1, 0.24),
  forged: () => M(0x7c828a, 0.95, 0.42),
  chrome: () => M(0xe6e9ec, 1, 0.12),
  brass: () => M(0xc9a45a, 1, 0.3),
  copper: () => M(0xc0764a, 1, 0.3),
  ceramic: () => M(0xf3f0e8, 0, 0.25),
  rubber: () => M(0x1d1f22, 0, 0.8),
  paint: c => M(c, 0.35, 0.42),
  cut: () => M(0xb4472c, 0.1, 0.65), // face sectionnée, comme sur un moteur de démonstration
  ghost: (c = 0x9ba2a8, o = 0.28) => M(c, 0.2, 0.4, { transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide }),
};

export const mesh = (geo, mat, pos, parent) => {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.set(...pos);
  parent?.add(m);
  return m;
};
export const group = (parent, pos) => { const g = new THREE.Group(); if (pos) g.position.set(...pos); parent?.add(g); return g; };

// pièce de révolution à partir d'un profil [rayon, hauteur]
export const lathe = (profile, seg = 56) => new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)), seg);
export function extrude(shape, depth, bevel = 0.025) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: depth - 2 * bevel, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 28 });
  g.translate(0, 0, -(depth - 2 * bevel) / 2);
  return g;
}
export const polygon = pts => pts.length ? new THREE.Shape(pts.map(p => new THREE.Vector2(...p))) : new THREE.Shape();
const hole = (shape, x, y, r) => { const p = new THREE.Path(); p.absarc(x, y, r, 0, PI * 2, true); shape.holes.push(p); return shape; };
export const cylZ = (r, len, mat, pos, parent, seg = 40) => { const m = mesh(new THREE.CylinderGeometry(r, r, len, seg), mat, pos, parent); m.rotation.x = PI / 2; return m; };
export const cylX = (r, len, mat, pos, parent, seg = 40) => { const m = mesh(new THREE.CylinderGeometry(r, r, len, seg), mat, pos, parent); m.rotation.z = PI / 2; return m; };
export const tube = (pts, r, mat, parent, seg = 64) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), seg, r, 16), mat, null, parent);

// piston : tête, 3 gorges, jupe, bossages et axe creux. Origine = centre de l'axe, tête à y = +0.6
export function piston(parent) {
  const g = group(parent);
  const body = mats.alu(), R = 0.7;
  const prof = [[0, 0.6], [0.66, 0.6], [R, 0.56]];
  for (const y of [0.49, 0.37, 0.25]) prof.push([R, y + 0.035], [R - 0.06, y + 0.035], [R - 0.06, y - 0.025], [R, y - 0.025]);
  prof.push([R, -0.33], [R - 0.03, -0.36], [R - 0.11, -0.36], [R - 0.11, 0.2], [0, 0.34]);
  mesh(lathe(prof.reverse()), body, null, g);
  const rings = group(g);
  const ringMat = mats.iron();
  for (const y of [0.495, 0.375, 0.255]) {
    const t = mesh(new THREE.TorusGeometry(R - 0.012, 0.024, 8, 64, PI * 1.96), ringMat, [0, y, 0], rings);
    t.rotation.x = PI / 2;
  }
  for (const s of [-1, 1]) cylZ(0.24, 0.07, body, [0, 0, s * 0.69], g);
  const pin = polygon([]); pin.absarc(0, 0, 0.14, 0, PI * 2); hole(pin, 0, 0, 0.07);
  mesh(extrude(pin, 1.46, 0.015), mats.chrome(), null, g);
  return { g, rings };
}

// bielle à profil en I avec chapeau et boulons. Origine = maneton, pied à y = L
export function rod(L, parent) {
  const g = group(parent), body = mats.forged();
  const big = polygon([]); big.absarc(0, 0, 0.31, 0, PI * 2); hole(big, 0, 0, 0.19);
  const small = polygon([]); small.absarc(0, L, 0.22, 0, PI * 2); hole(small, 0, L, 0.15);
  mesh(extrude(big, 0.3), body, null, g);
  mesh(extrude(small, 0.28), body, null, g);
  const shank = polygon([[-0.19, 0.24], [0.19, 0.24], [0.1, L - 0.19], [-0.1, L - 0.19]]);
  mesh(extrude(shank, 0.1, 0.01), body, null, g);
  for (const s of [-1, 1]) {
    const rib = polygon([[s * 0.19, 0.24], [s * 0.13, 0.25], [s * 0.055, L - 0.18], [s * 0.1, L - 0.18]]);
    mesh(extrude(rib, 0.22, 0.012), body, null, g);
    mesh(new THREE.BoxGeometry(0.17, 0.3, 0.24), body, [s * 0.3, 0, 0], g);
    for (const y of [-0.19, 0.19]) mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.09, 6), mats.steel(), [s * 0.31, y, 0], g);
  }
  mesh(new THREE.TorusGeometry(0.18, 0.018, 8, 40), mats.brass(), [0, 0, 0.14], g);
  mesh(new THREE.TorusGeometry(0.145, 0.016, 8, 40), mats.brass(), [0, L, 0.135], g);
  return g;
}
// séparation visible du chapeau de bielle : jeu fin au milieu des bossages

// bras + contrepoids de vilebrequin (dans le plan xy, maneton à y = r)
export function web(r, depth, parent, mat = mats.forged()) {
  const s = new THREE.Shape();
  s.moveTo(-0.26, r); s.absarc(0, r, 0.26, PI, 0, true);
  s.lineTo(0.3, 0.05); s.lineTo(0.66, -0.2);
  s.absarc(0, 0, 0.7, -0.29, -PI + 0.29, true);
  s.lineTo(-0.3, 0.05); s.closePath();
  return mesh(extrude(s, depth, 0.03), mat, null, parent);
}

export function gearShape(teeth, r, depth = 0.05, bore = 0.08) {
  const s = new THREE.Shape(), n = teeth * 4;
  for (let i = 0; i <= n; i++) {
    const a = i / n * PI * 2, rr = r + (i % 4 < 2 ? depth : 0);
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr);
  }
  return hole(s, 0, 0, bore);
}
export function gear(teeth, r, thick, mat, parent, pos, depth) {
  const g = group(parent, pos);
  mesh(extrude(gearShape(teeth, r, depth), thick, 0.008), mat, null, g);
  cylZ(Math.min(r * 0.35, 0.16), thick + 0.06, mats.forged(), null, g);
  for (let i = 0; i < 4; i++) cylZ(r * 0.07, thick + 0.1, mats.steel(), [Math.cos(i * PI / 2) * r * 0.22, Math.sin(i * PI / 2) * r * 0.22, 0], g, 6);
  return g;
}
// volant moteur avec couronne de démarreur
export function flywheel(parent, pos) {
  const g = group(parent, pos);
  mesh(extrude(gearShape(64, 1.12, 0.05, 0.2), 0.12, 0.01), mats.forged(), null, g);
  const disc = polygon([]); disc.absarc(0, 0, 1.0, 0, PI * 2);
  for (let i = 0; i < 6; i++) hole(disc, Math.cos(i * PI / 3) * 0.6, Math.sin(i * PI / 3) * 0.6, 0.17);
  mesh(extrude(disc, 0.22), mats.iron(), null, g);
  cylZ(0.3, 0.3, mats.steel(), null, g);
  for (let i = 0; i < 8; i++) cylZ(0.045, 0.34, mats.chrome(), [Math.cos(i * PI / 4) * 0.2, Math.sin(i * PI / 4) * 0.2, 0], g, 6);
  return g;
}

// ressort hélicoïdal de hauteur h, origine en bas
export function spring(r, h, turns, wire, mat, parent, pos) {
  const pts = [];
  for (let i = 0; i <= turns * 18; i++) {
    const t = i / (turns * 18), a = t * turns * PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * r, t * h, Math.sin(a) * r));
  }
  return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), turns * 24, wire, 8), mat, pos, parent);
}

// soupape en tulipe : portée à 45°, queue, coupelle et clavettes. Origine = face de la tête
export function valve(parent, color) {
  const g = group(parent);
  mesh(lathe([[0, 0], [0.27, 0], [0.3, 0.025], [0.3, 0.05], [0.24, 0.1], [0.14, 0.15], [0.075, 0.24], [0.052, 0.36], [0.052, 1.0], [0.04, 1.02], [0.04, 1.06], [0.052, 1.08], [0.052, 1.12], [0, 1.12]]), mats.steel(), null, g);
  cylZ(0.27, 0.001, mats.paint(color), [0, -0.003, 0], g).rotation.x = 0;
  mesh(lathe([[0.055, 0.9], [0.17, 0.98], [0.19, 1.04], [0.09, 1.05], [0.055, 1.02]]), mats.forged(), null, g);
  return g;
}

// bougie d'allumage. Origine = électrodes, vers le haut
export function sparkPlug(parent, pos, scale = 1) {
  const g = group(parent, pos); g.scale.setScalar(scale);
  mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.12, 10), mats.copper(), [0, 0.07, 0], g);
  tube([[0.085, 0.14, 0], [0.095, 0.02, 0], [0.04, -0.015, 0], [0, -0.01, 0]], 0.018, mats.steel(), g, 20);
  const thread = [[0.045, 0.12], [0.095, 0.13]];
  for (let y = 0.15; y < 0.38; y += 0.04) thread.push([0.115, y], [0.095, y + 0.02]);
  thread.push([0.13, 0.4], [0.13, 0.43], [0.07, 0.43]);
  mesh(lathe(thread, 32), mats.steel(), null, g);
  mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.13, 6), mats.forged(), [0, 0.49, 0], g);
  const ins = [[0.1, 0.55], [0.09, 0.62]];
  for (let y = 0.62; y < 0.86; y += 0.06) ins.push([0.07, y + 0.015], [0.092, y + 0.04], [0.07, y + 0.06]);
  ins.push([0.055, 0.92], [0, 0.93]);
  mesh(lathe([[0, 0.12], [0.045, 0.12], [0.1, 0.55], ...ins], 32), mats.ceramic(), null, g);
  mesh(lathe([[0, 0.92], [0.04, 0.92], [0.04, 0.97], [0.06, 0.99], [0.045, 1.03], [0, 1.04]], 24), mats.chrome(), null, g);
  return g;
}
// injecteur diesel avec son tuyau haute pression
export function injector(parent, pos) {
  const g = group(parent, pos);
  mesh(lathe([[0, 0], [0.035, 0.01], [0.05, 0.12], [0.085, 0.14], [0.085, 0.4], [0.13, 0.42], [0.13, 0.62], [0.09, 0.66], [0.09, 0.88], [0.05, 0.9], [0, 0.9]], 32), mats.steel(), null, g);
  mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 6), mats.forged(), [0, 0.52, 0], g);
  tube([[0, 0.88, 0], [0, 1.1, 0], [0.18, 1.22, 0], [0.7, 1.2, 0.1]], 0.04, mats.chrome(), g);
  return g;
}

// courroie crantée autour de poulies [{x,y,r}] ; les crans défilent
export function belt(pulleys, z, parent) {
  const g = group(parent, [0, 0, z]);
  const pts = [];
  for (const p of pulleys) for (let i = 0; i < 48; i++) {
    const a = i / 48 * PI * 2;
    pts.push([p.x + Math.cos(a) * (p.r + 0.07), p.y + Math.sin(a) * (p.r + 0.07)]);
  }
  // enveloppe convexe (chaîne monotone)
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = list => list.reduce((h, p) => { while (h.length > 1 && cross(h.at(-2), h.at(-1), p) <= 0) h.pop(); h.push(p); return h; }, []).slice(0, -1);
  const hull = [...half(pts), ...half([...pts].reverse())];
  const path = new THREE.CurvePath();
  hull.forEach((p, i) => { const q = hull[(i + 1) % hull.length]; path.add(new THREE.LineCurve3(new THREE.Vector3(...p, 0), new THREE.Vector3(...q, 0))); });
  const len = path.getLength(), rubber = mats.rubber();
  const ring = polygon(hull);
  const n = Math.round(len / 0.11);
  const teeth = Array.from({ length: n }, () => mesh(new THREE.BoxGeometry(0.065, 0.075, 0.18), rubber, null, g));
  tube(ring.getPoints().map(p => [p.x, p.y, 0]).concat([[hull[0][0], hull[0][1], 0]]), 0.022, rubber, g, 240);
  return {
    g,
    run(dist) {
      teeth.forEach((t, i) => {
        const u = (((i / n - dist / len) % 1) + 1) % 1;
        t.position.copy(path.getPointAt(u));
        const d = path.getTangentAt(u);
        t.rotation.z = Math.atan2(d.y, d.x);
      });
    },
  };
}

// moitié de fût avec parois sectionnées, chambre d'eau ou ailettes. Faces coupées en z = 0
export function cylinderBlock(parent, { x = 0, bottom = 1.15, top = 4.05, fins = false, gaps = {} } = {}) {
  const g = group(parent, [x, 0, 0]);
  const cut = mats.cut(), body = mats.casting();
  const wall = (side, y0, y1) => {
    const s = polygon([[side * 0.72, y0], [side * 0.72, y1], [side * 0.86, y1], [side * 0.86, y0]]);
    mesh(extrude(s, 0.12, 0), [cut, body], [0, 0, -0.06], g);
  };
  for (const side of [-1, 1]) {
    const list = gaps[side] || [];
    let y = bottom;
    for (const [a, b] of list) { wall(side, y, a); y = b; }
    wall(side, y, top);
    if (fins) {
      for (let fy = bottom + 0.15; fy < top; fy += 0.19) {
        if (list.some(([a, b]) => fy > a - 0.06 && fy < b + 0.06)) continue;
        const w = 0.2 + 0.28 * (fy - bottom) / (top - bottom);
        mesh(new THREE.BoxGeometry(w, 0.055, 0.8), body, [side * (0.86 + w / 2), fy, -0.4], g);
      }
    } else {
      const outer = polygon([[side * 0.86, top - 1.9], [side * 0.86, top], [side * 1.14, top], [side * 1.14, top - 1.9]]);
      const p = new THREE.Path([[0.91, top - 1.8], [0.91, top - 0.12], [1.07, top - 0.12], [1.07, top - 1.8]].map(q => new THREE.Vector2(side * q[0], q[1])));
      outer.holes.push(p);
      mesh(extrude(outer, 0.12, 0), [cut, body], [0, 0, -0.06], g);
      mesh(new THREE.BoxGeometry(0.17, 1.66, 0.05), mats.paint(0x3d8fd0), [side * 0.99, top - 0.96, -0.1], g);
    }
  }
  // fond de l'alésage : demi-cylindre translucide, on devine la distribution derrière
  mesh(new THREE.CylinderGeometry(0.73, 0.73, top - bottom, 48, 1, true, PI / 2, PI), mats.ghost(0xc3c9ce, 0.34), [0, (top + bottom) / 2, 0], g);
  return g;
}
