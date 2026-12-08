import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Ball, Beam, Court, CrowdFlashes, Hoop, LedBanner } from './parts';
import { BALL_PANELS, makeGlowTexture } from './textures';

/**
 * Lancer franc en vue subjective. Le cercle est en (0, 3.05, 0), la ligne des lancers en z = 4.3.
 * Le tir suit une vraie parabole (g = 9,81) ; l'aide à la visée rapproche le tir du centre.
 */
export type ShotError = { x: number; z: number };
export interface ShootApi {
  shoot: (err: ShotError) => void;
}

const G = 9.81;
const R = 0.12;
const START = new THREE.Vector3(0.1, 1.5, 3.2);
const RIM = new THREE.Vector3(0, 3.05, 0);
const FLIGHT = 1.05;
const CAM = new THREE.Vector3(0, 1.75, 4.3);
const LOOK = new THREE.Vector3(0, 2.3, 0);

type Phase = 'idle' | 'flight' | 'swish' | 'miss';

/** Orientation de repos : le logo du ballon face à la caméra, à l'endroit (comme à la fin de l'intro Cinéma). */
const REST_Q = (() => {
  const { p, u, r } = BALL_PANELS[0];
  const src = new THREE.Matrix4().makeBasis(new THREE.Vector3(...r), new THREE.Vector3(...u), new THREE.Vector3(...p));
  const f = CAM.clone().sub(START).normalize();
  const up = new THREE.Vector3(0, 1, 0).addScaledVector(f, -f.y).normalize();
  const right = new THREE.Vector3().crossVectors(up, f);
  const dst = new THREE.Matrix4().makeBasis(right, up, f);
  return new THREE.Quaternion().setFromRotationMatrix(dst.multiply(src.transpose()));
})();
const SWAY = new THREE.Quaternion();
const Y_AXIS = new THREE.Vector3(0, 1, 0);

function Game({ api, onSwish, onMiss }: { api: React.MutableRefObject<ShootApi | null>; onSwish: () => void; onMiss: () => void }) {
  const ball = useRef<THREE.Mesh>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const net = useRef<THREE.Mesh | null>(null);
  const { camera } = useThree();
  const st = useRef({ phase: 'idle' as Phase, t: 0, pos: START.clone(), vel: new THREE.Vector3(), willScore: true, crossed: false, since: 0, lookAt: LOOK.clone() });
  const shadowTex = useMemo(() => makeGlowTexture('0,0,0'), []);

  useEffect(() => {
    api.current = {
      shoot: (err) => {
        const s = st.current;
        if (s.phase === 'flight' || s.phase === 'swish') return;
        const target = RIM.clone().add(new THREE.Vector3(err.x, 0.06, err.z));
        s.vel.set((target.x - START.x) / FLIGHT, (target.y - START.y + 0.5 * G * FLIGHT * FLIGHT) / FLIGHT, (target.z - START.z) / FLIGHT);
        s.pos.copy(START);
        s.willScore = Math.hypot(err.x, err.z) < 0.1;
        s.crossed = false;
        s.phase = 'flight';
        s.t = 0;
      },
    };
    camera.position.copy(CAM);
    camera.lookAt(LOOK);
  }, [api, camera]);

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 1 / 30);
    const s = st.current;
    const b = ball.current;
    if (!b) return;
    s.t += dt;
    s.since += dt;

    if (s.phase === 'idle') {
      // dans les mains : léger balancement
      s.pos.set(START.x, START.y + Math.sin(clock.elapsedTime * 2.2) * 0.025, START.z);
      SWAY.setFromAxisAngle(Y_AXIS, Math.sin(clock.elapsedTime * 0.9) * 0.22);
      b.quaternion.multiplyQuaternions(SWAY, REST_Q);
    } else {
      const prevY = s.pos.y;
      s.vel.y -= G * dt;
      s.pos.addScaledVector(s.vel, dt);
      b.rotateX(-dt * 7);
      // passage du plan du cercle en descendant
      if (s.phase === 'flight' && prevY >= RIM.y && s.pos.y < RIM.y && !s.crossed) {
        s.crossed = true;
        const off = Math.hypot(s.pos.x - RIM.x, s.pos.z - RIM.z);
        if (s.willScore && off < 0.16) {
          s.phase = 'swish';
          s.since = 0;
          s.vel.x *= 0.2;
          s.vel.z = Math.max(s.vel.z * 0.15, -0.3);
          onSwish();
        } else {
          // touche le cercle : rebond vers l'extérieur
          const dir = new THREE.Vector3(s.pos.x - RIM.x, 0, s.pos.z - RIM.z);
          if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1);
          dir.normalize();
          s.vel.set(dir.x * 1.6, 1.4, dir.z * 1.6 + 0.6);
          s.phase = 'miss';
          s.since = 0;
          onMiss();
        }
      }
      // sol
      if (s.pos.y < R) {
        s.pos.y = R;
        s.vel.y = Math.abs(s.vel.y) * 0.62;
        s.vel.x *= 0.8;
        s.vel.z *= 0.8;
      }
      if (s.phase === 'miss' && s.since > 1.4) {
        s.phase = 'idle';
      }
    }
    b.position.copy(s.pos);

    if (shadow.current) {
      const h = Math.max(0, s.pos.y - R);
      shadow.current.position.set(s.pos.x, 0.006, s.pos.z);
      const k = 0.55 + h * 0.3;
      shadow.current.scale.set(k, k, k);
      (shadow.current.material as THREE.MeshBasicMaterial).opacity = Math.max(0.05, 0.7 - h * 0.16);
    }

    // filet
    if (net.current) {
      const since = s.phase === 'swish' ? s.since : 99;
      const w = Math.sin(since * 22) * Math.exp(-since * 4.2);
      net.current.scale.set(1 - 0.12 * w, 1 + 0.35 * w, 1 - 0.12 * w);
    }

    // caméra : suit le ballon pendant le vol, avance vers le panier après le panier
    const wantLook = s.phase === 'flight' || s.phase === 'miss' ? new THREE.Vector3(s.pos.x * 0.5, Math.max(2.3, s.pos.y * 0.7 + 0.6), s.pos.z * 0.4) : LOOK;
    s.lookAt.lerp(wantLook, 1 - Math.pow(0.02, dt));
    if (s.phase === 'swish') camera.position.lerp(new THREE.Vector3(0, 2.2, 2.6), 1 - Math.pow(0.35, dt));
    camera.lookAt(s.lookAt);
  });

  const glow = useMemo(() => makeGlowTexture('255,225,180'), []);
  const lamps: [number, number, number][] = [
    [-7.5, 10.5, -5],
    [7.5, 10.5, -5],
    [0, 12.5, -9],
  ];

  return (
    <>
      <ambientLight intensity={0.16} />
      <hemisphereLight args={['#5b6b9a', '#120a06', 0.35]} />
      <Spot position={[-7.5, 10.5, -5]} target={[0, 0, 3]} intensity={180} color="#ffe2b8" />
      <Spot position={[7.5, 10.5, -5]} target={[0, 2, 1]} intensity={180} color="#ffd7a0" />
      <Spot position={[0, 9, 9]} target={[0, 1.5, 3]} intensity={60} color="#ffe9cc" angle={0.5} />
      <pointLight position={[-3, 2, 3]} color="#ee4f14" intensity={4} distance={10} />
      <pointLight position={[3, 1.5, 4]} color="#2f6bff" intensity={3} distance={10} />
      {lamps.map((p, i) => (
        <group key={i}>
          <sprite position={p} scale={[5, 5, 1]}>
            <spriteMaterial map={glow} transparent opacity={0.9} depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
          <mesh position={p}>
            <boxGeometry args={[1.6, 0.7, 0.2]} />
            <meshBasicMaterial color="#fff6e6" />
          </mesh>
          <Beam position={p} target={[p[0] * 0.2, 0, 2]} length={14} radius={3.2} opacity={0.028} />
        </group>
      ))}
      <Court />
      <Hoop netRef={net} />
      <Ball ref={ball} radius={R} />
      <mesh ref={shadow} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[0.6, 0.6]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={0.6} />
      </mesh>
      <LedBanner />
      <CrowdFlashes count={90} z={-14} />
      <fog attach="fog" args={['#05070f', 8, 34]} />
    </>
  );
}

function Spot({ position, target, intensity, color, angle = 0.55 }: { position: [number, number, number]; target: [number, number, number]; intensity: number; color: string; angle?: number }) {
  const obj = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(...target);
    return o;
  }, [target]);
  return (
    <>
      <primitive object={obj} />
      <spotLight position={position} target={obj} angle={angle} penumbra={0.7} intensity={intensity} decay={1.6} distance={30} color={color} />
    </>
  );
}

export default function ShootScene({ api, onSwish, onMiss, onReady, lowPower }: { api: React.MutableRefObject<ShootApi | null>; onSwish: () => void; onMiss: () => void; onReady?: () => void; lowPower?: boolean }) {
  return (
    <Canvas
      dpr={lowPower ? [1, 1.25] : [1, 1.75]}
      gl={{ antialias: !lowPower, powerPreference: 'high-performance', alpha: false }}
      camera={{ fov: 55, near: 0.05, far: 80, position: CAM.toArray() }}
      onCreated={({ gl, scene }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.1;
        scene.background = new THREE.Color('#05070f');
        requestAnimationFrame(() => requestAnimationFrame(() => onReady?.()));
      }}
    >
      <Game api={api} onSwish={onSwish} onMiss={onMiss} />
    </Canvas>
  );
}
