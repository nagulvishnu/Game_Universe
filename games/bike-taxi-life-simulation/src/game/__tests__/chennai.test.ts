import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CHENNAI_LANDMARKS, TEMPLE_BLOCKS } from '../world/chennai';
import { collideLots, computeRoute, lots, P, poiById, RIDE_POIS, RW, snapToRoad } from '../world/city';
import { buildChennaiLandmarks, disposeChennaiLandmarks } from '../../scene/chennaiGeometry';
import { characterSeed, characterStyle } from '../../scene/characterStyle';

describe('Chennai world integration', () => {
  it('exposes ten named destinations, including two temples, three parks and transport hubs', () => {
    expect(CHENNAI_LANDMARKS).toHaveLength(10);
    expect(new Set(CHENNAI_LANDMARKS.map(l => l.id)).size).toBe(10);
    for (const landmark of CHENNAI_LANDMARKS) {
      const poi = poiById.get(landmark.id)!;
      expect(poi, landmark.id).toBeDefined();
      expect(poi.kind).toBe(landmark.kind);
      expect(RIDE_POIS).toContain(poi);
      expect(collideLots(poi.x, poi.z, 0.5), landmark.id).toBeNull();
      expect(snapToRoad(poi.x, poi.z).off).toBeLessThan(RW);
      const route = computeRoute(P, P * 5, poi.x, poi.z);
      expect(route.meters).toBeGreaterThan(0);
    }
  });
  it('keeps temple entrances open but enforces collision against enclosure walls', () => {
    for (const block of TEMPLE_BLOCKS) {
      const [i, j] = block.split(',').map(Number), x = i * P + P / 2, z = j * P + P / 2;
      for (let dz = -40; dz < 8; dz += 3) expect(collideLots(x, z + dz, 0.4)).toBeNull();
      expect(collideLots(x - 34, z, 0.5)).not.toBeNull();
      expect(collideLots(x - 8, z - 29, 0.5)).not.toBeNull();
      expect(lots.filter(l => l.i === i && l.j === j).every(l => l.special === 'chennai-custom')).toBe(true);
    }
  });
  it('builds finite, merged geometry for every landmark without browser-only APIs', () => {
    const scene = buildChennaiLandmarks();
    let meshes = 0, vertices = 0;
    for (const l of CHENNAI_LANDMARKS) expect(scene.getObjectByName(`landmark:${l.id}`)).toBeDefined();
    scene.traverse(obj => {
      if (!(obj instanceof THREE.Mesh)) return;
      meshes++;
      const positions = obj.geometry.getAttribute('position'); vertices += positions.count;
      for (let i = 0; i < positions.array.length; i++) expect(Number.isFinite(positions.array[i])).toBe(true);
      expect(obj.geometry.getAttribute('color').count).toBe(positions.count);
      obj.geometry.computeBoundingBox(); expect(obj.geometry.boundingBox!.isEmpty()).toBe(false);
    });
    expect(meshes).toBeLessThan(45); expect(vertices).toBeGreaterThan(10000);
    const harbor = new THREE.Box3().setFromObject(scene.getObjectByName('landmark:harbor')!);
    expect(harbor.max.x).toBeGreaterThan(1030);
    disposeChennaiLandmarks(scene);
  });
});

describe('deterministic citizen identities', () => {
  it('covers all six clothing styles, varied faces and hair without random flicker', () => {
    const styles = Array.from({ length: 30 }, (_, i) => characterStyle(i));
    expect(new Set(styles.map(s => s.clothing)).size).toBe(6);
    expect(new Set(styles.map(s => s.skin)).size).toBe(6);
    expect(new Set(styles.map(s => s.hairstyle)).size).toBe(4);
    expect(styles.some(s => s.glasses)).toBe(true); expect(styles.some(s => s.moustache)).toBe(true);
    expect(characterStyle(characterSeed('Kavya Raman'))).toEqual(characterStyle(characterSeed('Kavya Raman')));
    for (const seed of [NaN, Infinity, -2, 1e9]) expect(Number.isFinite(characterStyle(seed).height)).toBe(true);
  });
});
