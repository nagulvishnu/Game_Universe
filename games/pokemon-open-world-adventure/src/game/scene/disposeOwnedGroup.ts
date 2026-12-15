import * as THREE from 'three';
/** Only for transient scenes with exclusively owned resources (caves/reefs).
 * Deduplicate shared-in-group assets and release InstancedMesh GPU buffers too.
 * Do not use for model/chunk caches, whose immutable geometry is shared globally.
 */
export function disposeOwnedGroup(group: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>();
  group.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    if ((mesh as THREE.InstancedMesh).isInstancedMesh) (mesh as THREE.InstancedMesh).dispose();
    if (mesh.geometry) geometries.add(mesh.geometry);
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) if (material) materials.add(material);
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
}
