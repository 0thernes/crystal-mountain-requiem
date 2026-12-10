import { type BufferGeometry, type Material, type Object3D, type Scene, Mesh, Points, LineSegments, Sprite } from 'three';

/** Materials marked `userData.shared` are reused across world builds and must survive disposal. */
export const shared = <T extends Material>(material: T): T => {
  material.userData.shared = true;
  return material;
};

/** Removes an object from the scene and frees every geometry and non-shared material under it. */
export function disposeObject(scene: Scene, object: Object3D): void {
  scene.remove(object);
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  object.traverse((child) => {
    if (child instanceof Mesh || child instanceof Points || child instanceof LineSegments || child instanceof Sprite) {
      // Sprite geometry is a library-wide singleton.
      if (!(child instanceof Sprite)) geometries.add(child.geometry as BufferGeometry);
      const list = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of list as Material[]) if (!m.userData.shared) materials.add(m);
    }
    if ('isInstancedMesh' in child) (child as unknown as { dispose: () => void }).dispose();
  });
  for (const g of geometries) g.dispose();
  for (const m of materials) m.dispose();
}
