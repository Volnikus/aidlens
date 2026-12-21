import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildSchool } from './school.js';
import { KEYS, CHAPTERS, indexAt } from './chapters.js';

const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
function makeMaterials() {
  return {
    shell: std({ roughness: 0.82 }),
    wall: std({ roughness: 0.92 }),
    ceil: std({ roughness: 0.95 }),
    floor: std({ roughness: 0.32, metalness: 0.02 }),
    paving: std({ roughness: 0.92 }),
    ground: std({ roughness: 1 }),
    wood: std({ roughness: 0.58 }),
    metal: std({ roughness: 0.32, metalness: 0.75 }),
    painted: std({ roughness: 0.45, metalness: 0.12 }),
    fabric: std({ roughness: 1 }),
    plant: std({ roughness: 0.8 }),
    glass: std({ roughness: 0.04, metalness: 0.3, transparent: true, opacity: 0.2, depthWrite: false }),
    light: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    screen: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  };
}
const NO_CAST = new Set(['glass', 'light', 'screen', 'ceil', 'ground', 'paving']);

function skyDome() {
  const g = new THREE.SphereGeometry(330, 48, 24);
  const top = new THREE.Color('#05070c'), mid = new THREE.Color('#1b2130'), low = new THREE.Color('#3b3434'), warm = new THREE.Color('#8a5a3c');
  const sun = new THREE.Vector3(34, 0, 40).normalize();
  const p = g.attributes.position, col = new Float32Array(p.count * 3), v = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const h = Math.max(v.y, 0);
    c.copy(low).lerp(mid, Math.min(h * 4, 1)).lerp(top, Math.min(Math.max(h - 0.2, 0) * 1.6, 1));
    const glow = Math.max(0, v.x * sun.x + v.z * sun.z) ** 6 * Math.max(0, 1 - h * 3.5);
    c.lerp(warm, glow * 0.9);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
}

const P = KEYS.map((k) => new THREE.Vector3(k[0], k[1], k[2]));
const T = KEYS.map((k) => new THREE.Vector3(k[3], k[4], k[5]));
const posCurve = new THREE.CatmullRomCurve3(P, false, 'centripetal');
const aimCurve = new THREE.CatmullRomCurve3(T, false, 'centripetal');
const chapterOfKey = KEYS.map((k) => CHAPTERS.findIndex((c) => c.id === k[7]));
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

export default function Scene({ tour, onFrame }) {
  const { gl, scene, camera, size } = useThree();
  const group = useRef();
  const lamps = [useRef(), useRef()];
  const school = useMemo(() => {
    const mats = makeMaterials();
    const { meshes, decals } = buildSchool();
    return { mats, meshes, decals };
  }, []);

  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.32;
    scene.fog = new THREE.Fog('#1a1f2a', 75, 250);
    const sky = skyDome();
    scene.add(sky);
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    return () => { scene.remove(sky); env.dispose(); pm.dispose(); };
  }, [gl, scene]);

  const st = useRef({ rot: -1, yaw: 0, pitch: 0, chapter: -1, fov: 0 }).current;
  const pos = useMemo(() => new THREE.Vector3(), []);
  const aim = useMemo(() => new THREE.Vector3(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), []);

  useFrame((state, dt) => {
    const s = indexAt(tour.p);
    const t = state.clock.elapsedTime;
    const u = s / (KEYS.length - 1);
    posCurve.getPoint(u, pos);
    aimCurve.getPoint(u, aim);

    // the school turns 180° during the first segment
    const rot = Math.PI * (1 - easeInOut(Math.min(s, 1)));
    if (Math.abs(rot - st.rot) > 1e-5) {
      group.current.rotation.y = rot;
      st.rot = rot;
      gl.shadowMap.needsUpdate = true;
    }

    if (!tour.still) { pos.y += Math.sin(t * 0.7) * 0.035; pos.x += Math.sin(t * 0.43) * 0.05; }
    camera.position.copy(pos);
    camera.lookAt(aim);

    // drag-to-look plus a little pointer parallax, eased
    const k = 1 - Math.exp(-dt * 5);
    st.yaw += (tour.yaw - tour.mx * 0.05 - st.yaw) * k;
    st.pitch += (tour.pitch - tour.my * 0.03 - st.pitch) * k;
    camera.quaternion.premultiply(q.setFromAxisAngle(up, st.yaw));
    camera.rotateX(st.pitch);

    const aspect = size.width / size.height;
    const fov = aspect < 0.75 ? 68 : aspect < 1.2 ? 58 : 48;
    if (fov !== st.fov) { camera.fov = fov; camera.updateProjectionMatrix(); st.fov = fov; }

    // roaming room lights follow the chapter
    const ci = chapterOfKey[Math.min(Math.round(s), KEYS.length - 1)];
    if (ci !== st.chapter) { st.chapter = ci; tour.yaw = 0; tour.pitch = 0; }
    const ch = CHAPTERS[ci];
    const kl = 1 - Math.exp(-dt * 3);
    lamps.forEach((r, i) => {
      const L = r.current;
      L.position.x += (ch.lights[i][0] - L.position.x) * kl;
      L.position.y += (ch.lights[i][1] - L.position.y) * kl;
      L.position.z += (ch.lights[i][2] - L.position.z) * kl;
      L.intensity += (ch.power - L.intensity) * kl;
    });

    onFrame(s, tour.p);
  });

  return (
    <>
      <hemisphereLight args={['#8d9cbd', '#2b241c', 0.75]} />
      <directionalLight
        position={[34, 26, 40]}
        intensity={2.8}
        color="#ffcf9e"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-44}
        shadow-camera-right={44}
        shadow-camera-top={44}
        shadow-camera-bottom={-44}
        shadow-camera-near={1}
        shadow-camera-far={140}
      />
      <group ref={group} rotation={[0, Math.PI, 0]}>
        {school.meshes.map(([key, geo]) => (
          <mesh key={key} geometry={geo} material={school.mats[key]} castShadow={!NO_CAST.has(key)} receiveShadow={key !== 'light' && key !== 'screen'} />
        ))}
        {school.decals.map((d, i) => (
          <mesh key={i} position={d.pos} rotation={d.flat ? [-Math.PI / 2, 0, 0] : [0, d.rotY, 0]} receiveShadow={!d.glow}>
            <planeGeometry args={[d.w, d.h]} />
            {d.glow
              ? <meshBasicMaterial map={d.tex} toneMapped={false} />
              : <meshStandardMaterial map={d.tex} roughness={0.7} transparent={!!d.transparent} depthWrite={!d.transparent} polygonOffset polygonOffsetFactor={-1} />}
          </mesh>
        ))}
        <pointLight ref={lamps[0]} position={[0, 7, 11]} intensity={0} distance={30} decay={2} color="#ffe2b8" />
        <pointLight ref={lamps[1]} position={[0, 3, 11]} intensity={0} distance={30} decay={2} color="#ffe9cc" />
      </group>
    </>
  );
}
