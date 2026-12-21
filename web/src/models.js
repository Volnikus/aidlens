// One small object per tour section, built from plain three.js shapes. Each is about 2 units tall,
// centred on the origin. Few meshes, no textures, no shadows: cheap to draw on any phone.
import * as THREE from 'three';

export const PALETTE = { white: '#f5f6ff', navy: '#0b0d1f', blue: '#3348ff', lilac: '#c7cdff', sun: '#ffc44d', coral: '#ff6b5b' };

const mat = {};
for (const [k, c] of Object.entries(PALETTE)) mat[k] = new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, metalness: 0.05 });
mat.glass = new THREE.MeshStandardMaterial({ color: '#dfe6ff', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.35, depthWrite: false });

function part(group, geo, m, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0]) {
  const mesh = new THREE.Mesh(geo, mat[m]);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  group.add(mesh);
  return mesh;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (r1, r2, h, n = 32) => new THREE.CylinderGeometry(r1, r2, h, n);

// Upload: the aid letter under the AidLens lens.
function letter() {
  const g = new THREE.Group();
  part(g, box(1.5, 2, 0.05), 'white');
  part(g, box(0.7, 0.12, 0.02), 'blue', [-0.3, 0.72, 0.04]);
  [0.4, 0.15, -0.1, -0.35, -0.6].forEach((y, i) => part(g, box(i % 2 ? 0.9 : 1.15, 0.06, 0.02), 'lilac', [i % 2 ? -0.15 : -0.03, y, 0.04]));
  const lens = new THREE.Group();
  part(lens, new THREE.TorusGeometry(0.5, 0.1, 16, 48), 'navy');
  part(lens, cyl(0.47, 0.47, 0.03), 'glass', [0, 0, 0], [Math.PI / 2, 0, 0]);
  part(lens, cyl(0.08, 0.1, 0.9, 16), 'navy', [0.62, -0.62, 0], [0, 0, Math.PI / 4]);
  lens.position.set(0.45, -0.15, 0.5);
  lens.rotation.set(0, -0.3, 0);
  g.add(lens);
  return g;
}

// Free money: a gift box, with coins beside it.
function gift() {
  const g = new THREE.Group();
  part(g, box(1.3, 1, 1.3), 'white', [0, -0.35, 0]);
  part(g, box(1.42, 0.28, 1.42), 'white', [0, 0.27, 0]);
  part(g, box(0.2, 1.32, 1.44), 'coral', [0, -0.2, 0]);
  part(g, box(1.44, 1.32, 0.2), 'coral', [0, -0.2, 0]);
  part(g, new THREE.TorusGeometry(0.22, 0.07, 12, 32), 'coral', [-0.2, 0.55, 0], [0, 0, 0.6]);
  part(g, new THREE.TorusGeometry(0.22, 0.07, 12, 32), 'coral', [0.2, 0.55, 0], [0, 0, -0.6]);
  for (let i = 0; i < 4; i++) part(g, cyl(0.32, 0.32, 0.09), 'sun', [1.2, -0.8 + i * 0.1, 0.4], [0, 0, (i % 2) * 0.04]);
  part(g, cyl(0.32, 0.32, 0.09), 'sun', [1.05, -0.2, 0.75], [1.2, 0, 0.3]);
  return g;
}

// Renewal: a flask, and an arrow that comes back round.
function flask() {
  const g = new THREE.Group();
  const shape = [[0, -1], [0.75, -1], [0.85, -0.85], [0.3, 0.3], [0.25, 0.9], [0.3, 1]].map(([x, y]) => new THREE.Vector2(x, y));
  part(g, new THREE.LatheGeometry(shape, 40), 'glass');
  part(g, new THREE.LatheGeometry([[0, -0.97], [0.72, -0.97], [0.8, -0.84], [0.56, -0.3], [0, -0.3]].map(([x, y]) => new THREE.Vector2(x, y)), 40), 'sun');
  part(g, cyl(0.29, 0.29, 0.22), 'navy', [0, 1.05, 0]);
  const ring = new THREE.Group();
  part(ring, new THREE.TorusGeometry(1.25, 0.06, 12, 64, Math.PI * 1.6), 'white');
  part(ring, new THREE.ConeGeometry(0.16, 0.36, 20), 'white', [1.25, 0, 0], [0, 0, 0]);
  ring.rotation.set(Math.PI / 2.4, 0, 0);
  g.add(ring);
  return g;
}

// Real price: a price tag on a string.
function tag() {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  s.moveTo(-0.7, -1).lineTo(0.7, -1).lineTo(0.7, 0.5).lineTo(0, 1.15).lineTo(-0.7, 0.5).closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0.62, 0.14, 0, Math.PI * 2, true);
  s.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 3 });
  geo.translate(0, 0, -0.06);
  part(g, geo, 'white');
  part(g, box(1.0, 0.14, 0.04), 'blue', [0, -0.05, 0.12]);
  part(g, box(0.7, 0.09, 0.04), 'lilac', [-0.15, -0.35, 0.12]);
  part(g, box(0.5, 0.09, 0.04), 'lilac', [-0.25, -0.6, 0.12]);
  part(g, new THREE.TorusGeometry(0.5, 0.025, 8, 48), 'navy', [0, 1.1, 0], [0, Math.PI / 2, 0]);
  return g;
}

// Four-year plan: a graduation cap.
function cap() {
  const g = new THREE.Group();
  part(g, cyl(0.62, 0.7, 0.55), 'navy', [0, -0.2, 0]);
  part(g, box(1.9, 0.08, 1.9), 'navy', [0, 0.1, 0], [0, Math.PI / 4, 0]);
  part(g, new THREE.SphereGeometry(0.08, 16, 12), 'sun', [0, 0.18, 0]);
  part(g, cyl(0.015, 0.015, 0.95, 6), 'sun', [0.6, 0.18, 0], [0, 0, Math.PI / 2]);
  part(g, cyl(0.015, 0.015, 0.6, 6), 'sun', [1.08, -0.12, 0]);
  part(g, cyl(0.06, 0.1, 0.3, 12), 'sun', [1.08, -0.5, 0]);
  return g;
}

export const MODELS = { entrance: letter, classroom: gift, science: flask, cafeteria: tag, assembly: cap };
