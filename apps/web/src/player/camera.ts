import { damp } from '@cmr/core';
import { type PerspectiveCamera, Vector3 } from 'three';
import type { Player } from './Player.ts';

export type ViewMode = 'first' | 'third';

const desired = new Vector3();
const target = new Vector3();

export function updateCamera(
  camera: PerspectiveCamera,
  player: Player,
  view: ViewMode,
  dt: number,
  heightAt: (x: number, z: number) => number,
  water: number,
): void {
  if (view === 'first') {
    camera.position.copy(player.position);
    camera.rotation.set(player.pitch, player.yaw, 0);
    return;
  }
  const sin = Math.sin(player.yaw),
    cos = Math.cos(player.yaw);
  const p = player.position;
  desired.set(p.x + sin * 9, p.y + 3.4 - player.pitch * 3, p.z + cos * 9);
  desired.y = Math.max(desired.y, heightAt(desired.x, desired.z) + 1.2, water + 0.5);
  camera.position.set(
    damp(camera.position.x, desired.x, 0.0005, dt),
    damp(camera.position.y, desired.y, 0.0005, dt),
    damp(camera.position.z, desired.z, 0.0005, dt),
  );
  const reach = 6 * Math.cos(player.pitch);
  target.set(p.x - sin * reach, p.y + 0.8 + Math.sin(player.pitch) * 6, p.z - cos * reach);
  camera.lookAt(target);
}
