import { describe, expect, it } from 'vitest';
import { create } from '@react-three/test-renderer';
import * as THREE from 'three';
import { DEFAULT_LOOK } from '../experienceData';
import { Person } from '../../scene/Models';
import { rt } from '../runtime';
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('articulated character models', () => {
  it('has a complete joint hierarchy and uses the NPC gait rather than the player gait', async () => {
    rt.walk.speed = 0; rt.walk.stride = 0;
    const renderer = await create(<Person shirt="#486d87" variant={1} pose="walk" getMotion={() => ({ speed: 2.2, stride: Math.PI / 2 })} />);
    await renderer.advanceFrames(2, 1 / 60);
    const root = renderer.scene.instance as THREE.Scene;
    for (const joint of ['head', 'torso', 'left-shoulder', 'right-shoulder', 'left-elbow', 'right-elbow', 'left-thigh', 'right-thigh', 'left-knee', 'right-knee']) expect(root.getObjectByName(joint), joint).toBeDefined();
    expect(root.getObjectByName('left-thigh')!.rotation.x).toBeGreaterThan(0.4);
    expect(root.getObjectByName('right-thigh')!.rotation.x).toBeLessThan(-0.4);
    await renderer.unmount();
  });
  it('animates helmeted rider and pillion poses with finite transforms', async () => {
    const renderer = await create(<group>
      <Person shirt="#398974" variant={12} helmet pose="sit" role="rider" getBikeVis={() => ({ speed: 18, lean: 0.2, steer: 0.1, pitch: 0.03 })} />
      <Person shirt="#c493bb" variant={4} helmet pose="sit" role="passenger" getBikeVis={() => ({ speed: 18, lean: 0.2, steer: 0.1, pitch: 0.03 })} />
    </group>);
    await renderer.advanceFrames(10, 1 / 60);
    const root = renderer.scene.instance as THREE.Scene;
    root.traverse(obj => { expect([...obj.position.toArray(), ...obj.rotation.toArray().slice(0, 3), ...obj.scale.toArray()].every(v => typeof v === 'number' && Number.isFinite(v))).toBe(true); });
    expect(root.getObjectsByProperty('name', 'articulated-citizen')).toHaveLength(2);
    await renderer.unmount();
  });
  it('applies custom skin, clothes, proportions and helmet to the 3D player', async () => {
    const look = { ...DEFAULT_LOOK, skin: '#aa7766', helmet: '#28a493', shirt: '#ac8844', height: 1.1, build: 1.15 };
    const renderer = await create(<Person shirt={look.shirt} look={look} helmet pose="sit"/>);
    const root = renderer.scene.instance as THREE.Scene;
    expect(root.getObjectByName('articulated-citizen')!.scale.toArray()).toEqual([1.15, 1.1, 1]);
    const colors = new Set<string>(); root.traverse((o) => { if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) colors.add('#' + o.material.color.getHexString()); });
    for (const color of [look.skin, look.shirt, look.helmet]) expect(colors.has(color), color).toBe(true);
    await renderer.unmount();
  });
  it('articulates eating and repair gestures without invalid transforms', async () => {
    const renderer = await create(<Person shirt="#77aabb" getGesture={() => ({ kind: 'eat', progress: 0.5 })}/>);
    await renderer.advanceFrames(2, 1 / 60);
    const root = renderer.scene.instance as THREE.Scene;
    expect(root.getObjectByName('right-elbow')!.rotation.x).toBeLessThan(-1);
    await renderer.update(<Person shirt="#77aabb" getGesture={() => ({ kind: 'repair', progress: 0.5 })}/>);
    await renderer.advanceFrames(2, 1 / 60);
    expect(root.getObjectByName('torso')!.rotation.x).toBeCloseTo(0.65);
    await renderer.unmount();
  });

});
