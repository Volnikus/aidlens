import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Collects boxes, cylinders and spheres with a colour each, then merges them into one mesh per
// layer+material. The whole school is static, so a few large meshes draw far faster than thousands.
const tmp = new THREE.Object3D();

export function createBuilder() {
  const bins = new Map();

  const put = (key, geo, color, pos, rot = []) => {
    tmp.position.set(pos[0], pos[1], pos[2]);
    tmp.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
    tmp.updateMatrix();
    let g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(tmp.matrix);
    const c = new THREE.Color(color);
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    if (!bins.has(key)) bins.set(key, []);
    bins.get(key).push(g);
  };

  return {
    add: put,
    // centred box
    box(key, color, size, pos, rot) { put(key, new THREE.BoxGeometry(size[0], size[1], size[2]), color, pos, rot); },
    // box from two corners: [x0,y0,z0] to [x1,y1,z1]
    span(key, color, a, b, rot) {
      const s = [Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2])];
      put(key, new THREE.BoxGeometry(s[0], s[1], s[2]), color, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], rot);
    },
    cyl(key, color, rTop, rBottom, h, pos, seg = 14, rot) { put(key, new THREE.CylinderGeometry(rTop, rBottom, h, seg), color, pos, rot); },
    ball(key, color, r, pos, detail = 1, scale) {
      const g = new THREE.IcosahedronGeometry(r, detail);
      if (scale) g.scale(scale[0], scale[1], scale[2]);
      put(key, g, color, pos);
    },
    build() {
      const out = [];
      for (const [key, geos] of bins) {
        const merged = mergeGeometries(geos);
        merged.computeBoundingSphere();
        out.push([key, merged]);
        for (const g of geos) g.dispose();
      }
      return out;
    },
  };
}

// An axis-aligned wall from (x1,z1) to (x2,z2) between heights y0 and y1, with rectangular
// openings given in absolute coordinates along the wall's axis: { a, b, y0, y1 }.
export function wall(B, key, color, x1, z1, x2, z2, y0, y1, t, openings = []) {
  const alongX = z1 === z2;
  const start = alongX ? Math.min(x1, x2) : Math.min(z1, z2);
  const len = alongX ? Math.abs(x2 - x1) : Math.abs(z2 - z1);
  const fixed = alongX ? z1 : x1;
  const piece = (s, e, ya, yb) => {
    if (e - s < 0.001 || yb - ya < 0.001) return;
    const mid = start + (s + e) / 2;
    const size = alongX ? [e - s, yb - ya, t] : [t, yb - ya, e - s];
    const pos = alongX ? [mid, (ya + yb) / 2, fixed] : [fixed, (ya + yb) / 2, mid];
    B.box(key, color, size, pos);
  };
  let cur = 0;
  for (const o of [...openings].sort((p, q) => p.a - q.a)) {
    const a = Math.max(0, o.a - start), b = Math.min(len, o.b - start);
    if (b <= a) continue; // opening belongs to another segment
    piece(cur, a, y0, y1);
    piece(a, b, y0, o.y0);
    piece(a, b, o.y1, y1);
    cur = b;
  }
  piece(cur, len, y0, y1);
}

// A canvas drawn once and used as a texture (signs, boards, the court markings).
export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
