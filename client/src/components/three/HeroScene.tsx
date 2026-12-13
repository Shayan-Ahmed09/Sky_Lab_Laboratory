import { Suspense, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, MeshDistortMaterial, Sparkles } from '@react-three/drei';
import type { Group } from 'three';

function OrbitRing({ radius, tilt, speed, color }: { radius: number; tilt: [number, number, number]; speed: number; color: string }) {
  const ref = useRef<Group>(null);
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.z += delta * speed;
  });
  return (
    <group rotation={tilt}>
      <group ref={ref}>
        <mesh>
          <torusGeometry args={[radius, 0.012, 16, 140]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.45} metalness={0.4} roughness={0.3} />
        </mesh>
        <mesh position={[radius, 0, 0]}>
          <sphereGeometry args={[0.055, 24, 24]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.9} />
        </mesh>
      </group>
    </group>
  );
}

function Core() {
  const ref = useRef<Group>(null);
  useFrame((state) => {
    if (!ref.current) return;
    ref.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.28) * 0.4;
    ref.current.rotation.x = Math.cos(state.clock.elapsedTime * 0.22) * 0.14;
  });

  return (
    <Float speed={1.3} rotationIntensity={0.35} floatIntensity={1.1}>
      <group ref={ref} scale={1.02}>
        <mesh>
          <icosahedronGeometry args={[0.62, 12]} />
          <MeshDistortMaterial
            color="#20b1ad"
            distort={0.32}
            speed={1.5}
            roughness={0.12}
            metalness={0.35}
            emissive="#0f766e"
            emissiveIntensity={0.18}
          />
        </mesh>
        <mesh scale={1.42}>
          <icosahedronGeometry args={[0.62, 2]} />
          <meshBasicMaterial color="#5eead4" wireframe transparent opacity={0.16} />
        </mesh>
        <OrbitRing radius={1.28} tilt={[1.25, 0.15, 0.35]} speed={0.18} color="#818cf8" />
        <OrbitRing radius={1.58} tilt={[0.5, 1.1, -0.3]} speed={-0.13} color="#38bdf8" />
        <OrbitRing radius={1.86} tilt={[-0.35, 0.55, 0.9]} speed={0.09} color="#34d399" />
      </group>
    </Float>
  );
}

export function HeroScene() {
  return (
    <div className="absolute inset-0" aria-hidden>
      <Canvas
        dpr={[1, 1.75]}
        camera={{ position: [0, 0.2, 5.4], fov: 42 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      >
        <Suspense fallback={null}>
          <ambientLight intensity={0.75} />
          <directionalLight position={[4, 6, 5]} intensity={2.1} color="#ffffff" />
          <pointLight position={[-4, -2, 3]} intensity={22} distance={12} color="#20b1ad" />
          <pointLight position={[4, 2, -3]} intensity={16} distance={12} color="#818cf8" />
          <Core />
          <Sparkles count={46} scale={[9, 7, 5]} size={2.1} speed={0.35} opacity={0.5} color="#7dd3fc" />
        </Suspense>
      </Canvas>
    </div>
  );
}
