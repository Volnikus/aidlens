import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CHAPTERS, STEPS, stepAt } from './chapters.js';
import { MODELS } from './models.js';

const N = CHAPTERS.length;
const clamp01 = (x) => Math.min(Math.max(x, 0), 1);
const smooth = (x) => x * x * (3 - 2 * x);

// One object per section. Scrolling carries the current one up and out while the next rises in;
// at the intro and the end all of them float in a ring.
export default function Scene({ tour, onFrame }) {
  const { gl, scene, size } = useThree();
  const items = useMemo(() => CHAPTERS.map((c) => {
    const o = new THREE.Group();
    o.add(MODELS[c.id]());
    return o;
  }), []);

  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.7;
    return () => { scene.environment = null; env.dispose(); pm.dispose(); };
  }, [gl, scene]);

  const look = useMemo(() => ({ yaw: 0, pitch: 0 }), []);

  useFrame((state, dt) => {
    const s = stepAt(tour.p);
    const t = tour.still ? 0 : state.clock.elapsedTime;
    const narrow = size.width / size.height < 0.8;
    const ring = Math.max(smooth(clamp01((0.6 - s) / 0.45)), smooth(clamp01((s - (STEPS - 0.6)) / 0.45)));

    // drag spins the object, the mouse tilts it a little
    const k = 1 - Math.exp(-dt * 5);
    look.yaw += (tour.yaw + tour.mx * 0.5 - look.yaw) * k;
    look.pitch += (tour.pitch + tour.my * 0.3 - look.pitch) * k;

    items.forEach((o, i) => {
      const d = s - (i + 1);
      const vis = smooth(clamp01(1 - (Math.abs(d) - 0.22) / 0.4));
      const side = narrow ? 0 : CHAPTERS[i].side === 'left' ? 1.7 : -1.7;
      // section pose: beside its text card, travelling up with the scroll
      const px = side, py = (narrow ? 1.2 : 0.15) - d * 2.4, pz = 0;
      // ring pose
      const a = (i / N) * Math.PI * 2 + t * 0.12;
      const rx = Math.cos(a) * (narrow ? 1.6 : 3.4), ry = Math.sin(a) * (narrow ? 1.3 : 1.7) + (narrow ? 1.6 : 0.4), rz = -1.5;
      o.position.set(px + (rx - px) * ring, py + (ry - py) * ring + Math.sin(t * 0.9 + i) * 0.08, pz + (rz - pz) * ring);
      const sc = (narrow ? 0.7 : 1) * Math.max(vis, ring * 0.55);
      o.scale.setScalar(Math.max(sc, 1e-4));
      o.visible = sc > 0.01;
      // a sway, not a full spin: the flat letter and tag should keep facing us
      o.rotation.set(0.2 + look.pitch - d * 0.4, -0.35 + look.yaw + d * 1.6 + Math.sin(t * 0.5 + i) * 0.35, Math.sin(t * 0.6 + i) * 0.06);
    });

    onFrame(s);
  });

  return (
    <>
      <hemisphereLight args={['#ffffff', '#1a2380', 1.1]} />
      <directionalLight position={[4, 6, 5]} intensity={2.2} />
      <directionalLight position={[-5, -2, 3]} intensity={0.6} color="#9fb0ff" />
      {items.map((o, i) => <primitive key={CHAPTERS[i].id} object={o} />)}
    </>
  );
}
