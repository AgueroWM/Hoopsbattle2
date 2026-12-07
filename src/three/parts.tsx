import { forwardRef, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeElements } from '@react-three/fiber';
import { makeBallTextures, makeCourtTexture, makeGlowTexture } from './textures';
import logoUrl from './logo-ball.png';
import bannerUrl from './banner.webp';

function useImageTexture(url: string) {
  return useMemo(() => {
    const t = new THREE.TextureLoader().load(url);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [url]);
}

/** Panneau LED HOOPS BATTLE derrière le panier (le même que dans l'intro Cinéma). */
export function LedBanner({ z = -5.8 }: { z?: number }) {
  const tex = useImageTexture(bannerUrl);
  return (
    <group position={[0, 1.25, z]}>
      <mesh>
        <planeGeometry args={[23, 1.1]} />
        <meshBasicMaterial map={tex} toneMapped={false} color="#8f8f8f" />
      </mesh>
      <mesh position={[0, 0, -0.06]}>
        <boxGeometry args={[24, 2.6, 0.05]} />
        <meshStandardMaterial color="#0b0c0e" roughness={0.6} />
      </mesh>
    </group>
  );
}

let ballTexCache: ReturnType<typeof makeBallTextures> | null = null;
export function useBallTextures() {
  return useMemo(() => (ballTexCache ??= makeBallTextures(1024)), []);
}

export const Ball = forwardRef<THREE.Mesh, { radius?: number } & ThreeElements['mesh']>(function Ball({ radius = 0.12, ...props }, ref) {
  const { map, bumpMap } = useBallTextures();
  return (
    <mesh ref={ref} castShadow {...props}>
      <sphereGeometry args={[radius, 64, 48]} />
      <meshStandardMaterial map={map} bumpMap={bumpMap} bumpScale={1.2} roughness={0.72} metalness={0.02} />
    </mesh>
  );
});

export function Court() {
  const tex = useMemo(() => {
    const t = makeCourtTexture();
    t.center.set(0.5, 0.5);
    t.rotation = Math.PI / 2;
    return t;
  }, []);
  // le panier (z = 0) est à 1,6 m de la ligne de fond ; le terrain s'étend vers la caméra
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0, 12.4]} receiveShadow>
      <planeGeometry args={[15, 28]} />
      <meshStandardMaterial map={tex} roughness={0.55} metalness={0.05} />
    </mesh>
  );
}

/** Panier : planche, cercle, filet. Le cercle est en (0, 3.05, 0). */
export const Hoop = forwardRef<THREE.Group, { netRef?: React.RefObject<THREE.Mesh | null> }>(function Hoop({ netRef }, ref) {
  const netGeo = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.23, 0.14, 0.42, 14, 5, true);
    // décale un anneau sur deux pour dessiner des losanges
    const pos = g.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const ring = Math.round(((v.y + 0.21) / 0.42) * 5);
      if (ring % 2 === 1) {
        const a = Math.atan2(v.z, v.x) + Math.PI / 14;
        const r = Math.hypot(v.x, v.z);
        pos.setXYZ(i, Math.cos(a) * r, v.y, Math.sin(a) * r);
      }
    }
    g.translate(0, -0.21, 0);
    return g;
  }, []);
  const boardEdges = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(1.8, 1.05, 0.03)), []);
  const logoTex = useImageTexture(logoUrl);
  const innerEdges = useMemo(() => new THREE.EdgesGeometry(new THREE.PlaneGeometry(0.59, 0.45)), []);
  return (
    <group ref={ref}>
      {/* planche */}
      <group position={[0, 3.35, -0.38]}>
        <mesh>
          <boxGeometry args={[1.8, 1.05, 0.03]} />
          <meshStandardMaterial color="#bdbdba" roughness={0.4} />
        </mesh>
        <lineSegments geometry={boardEdges}>
          <lineBasicMaterial color="#9a1418" />
        </lineSegments>
        <lineSegments geometry={innerEdges} position={[0, -0.12, 0.02]}>
          <lineBasicMaterial color="#9a1418" />
        </lineSegments>
        <mesh position={[0, 0.32, 0.017]}>
          <planeGeometry args={[0.46, 0.35]} />
          <meshStandardMaterial map={logoTex} transparent roughness={0.45} />
        </mesh>
      </group>
      {/* support */}
      <mesh position={[0, 3.05, -0.3]}>
        <boxGeometry args={[0.08, 0.05, 0.16]} />
        <meshStandardMaterial color="#e0185a" metalness={0.6} roughness={0.3} />
      </mesh>
      <mesh position={[0, 2.2, -1.2]}>
        <boxGeometry args={[0.18, 4.4, 0.18]} />
        <meshStandardMaterial color="#0f1730" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[0, 3.6, -0.8]} rotation-x={0.6}>
        <boxGeometry args={[0.12, 0.12, 1]} />
        <meshStandardMaterial color="#0f1730" metalness={0.5} roughness={0.4} />
      </mesh>
      {/* cercle */}
      <mesh position={[0, 3.05, 0]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.23, 0.012, 12, 48]} />
        <meshStandardMaterial color="#ff5a1f" emissive="#ff3d00" emissiveIntensity={0.35} metalness={0.7} roughness={0.25} />
      </mesh>
      {/* filet */}
      <mesh ref={netRef} geometry={netGeo} position={[0, 3.05, 0]}>
        <meshBasicMaterial color="#f4f1ea" wireframe transparent opacity={0.85} />
      </mesh>
    </group>
  );
});

/** Faisceau de projecteur factice (cône additif) — bien plus léger qu'une vraie lumière volumétrique. */
export function Beam({ position, target = [0, 0, 0], color = '#ffd7a0', opacity = 0.09, length = 9, radius = 1.6, intensityRef }: { position: [number, number, number]; target?: [number, number, number]; color?: string; opacity?: number; length?: number; radius?: number; intensityRef?: React.RefObject<number> }) {
  const ref = useRef<THREE.Mesh>(null);
  const mat = useRef<THREE.MeshBasicMaterial>(null);
  const quat = useMemo(() => {
    const dir = new THREE.Vector3(...target).sub(new THREE.Vector3(...position)).normalize();
    return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
  }, [position, target]);
  const geo = useMemo(() => {
    const g = new THREE.ConeGeometry(radius, length, 32, 1, true);
    g.translate(0, -length / 2, 0);
    return g;
  }, [length, radius]);
  useFrame(() => {
    if (mat.current && intensityRef) mat.current.opacity = opacity * (intensityRef.current ?? 1);
  });
  return (
    <mesh ref={ref} geometry={geo} position={position} quaternion={quat}>
      <meshBasicMaterial ref={mat} color={color} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

/** Flashs d'appareils photo dans les tribunes. */
export function CrowdFlashes({ count = 160, spread = 22, z = -18, y = [1.5, 8] as [number, number] }) {
  const ref = useRef<THREE.Points>(null);
  const { positions, phases } = useMemo(() => {
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const side = Math.random();
      if (side < 0.6) {
        positions[i * 3] = (Math.random() - 0.5) * spread;
        positions[i * 3 + 2] = z - Math.random() * 6;
      } else {
        positions[i * 3] = (Math.random() < 0.5 ? -1 : 1) * (8 + Math.random() * 6);
        positions[i * 3 + 2] = -Math.random() * 24 + 2;
      }
      positions[i * 3 + 1] = y[0] + Math.random() * (y[1] - y[0]);
      phases[i] = Math.random() * 100;
    }
    return { positions, phases };
  }, [count, spread, z, y]);
  const sprite = useMemo(() => makeGlowTexture('255,255,255'), []);
  const colors = useMemo(() => new Float32Array(count * 3), [count]);
  useFrame(({ clock }) => {
    const pts = ref.current;
    if (!pts) return;
    const col = pts.geometry.attributes.color as THREE.BufferAttribute;
    const tt = clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      const p = (tt * 0.9 + phases[i]) % 7;
      const v = p < 0.08 ? 1 : p < 0.25 ? 1 - (p - 0.08) / 0.17 : 0.06;
      col.setXYZ(i, v, v * 0.95, v * 0.85);
    }
    col.needsUpdate = true;
  });
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <pointsMaterial map={sprite} size={0.35} vertexColors transparent depthWrite={false} blending={THREE.AdditiveBlending} sizeAttenuation />
    </points>
  );
}
