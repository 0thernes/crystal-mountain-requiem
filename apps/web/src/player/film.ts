import { damp, SITES } from '@cmr/core';
import { CatmullRomCurve3, Matrix4, type PerspectiveCamera, Quaternion, Vector3 } from 'three';

const DURATION = 210;

/** An unattended cinematic flight past every landmark on a closed spline. */
export class FilmDirector {
  private curve: CatmullRomCurve3 | null = null;
  private startedAt = 0;
  private readonly matrix = new Matrix4();
  private readonly rotation = new Quaternion();
  private readonly up = new Vector3(0, 1, 0);

  get active(): boolean {
    return this.curve !== null;
  }

  start(t: number, heightAt: (x: number, z: number) => number, water: number): void {
    const at = (x: number, z: number, above: number, pz = z) => new Vector3(x, Math.max(heightAt(x, z), water) + above, pz);
    const { lake: L, monolith: M, gate: G, ruins: R, grove: V } = SITES;
    this.curve = new CatmullRomCurve3(
      [
        at(L.x - 60, L.z + 80, 26),
        at(L.x - 10, L.z + 20, 5),
        at(L.x + 30, L.z - 20, 9),
        at(R.x + 30, R.z - 20, 30),
        at(V.x - 30, V.z - 10, 12),
        at(V.x + 10, V.z + 30, 18),
        at(M.x + 30, M.z + 40, 16),
        at(M.x + 34, M.z - 30, 20),
        at(M.x - 30, M.z - 10, 24),
        at(20, -20, 30),
        at(-15, 15, 22),
        at(-40, -60, 24),
        at(G.x + 22, G.z + 40, 16),
        at(G.x, G.z, 9, G.z + 12),
        at(G.x - 40, G.z + 60, 28),
        at(L.x - 70, L.z + 20, 40),
      ],
      true,
      'centripetal',
      0.5,
    );
    this.startedAt = t;
  }

  stop(): void {
    this.curve = null;
  }

  update(dt: number, t: number, camera: PerspectiveCamera): void {
    if (!this.curve) return;
    const u = ((t - this.startedAt) / DURATION) % 1;
    const p = this.curve.getPointAt(u);
    const ahead = this.curve.getPointAt((u + 0.012) % 1);
    ahead.y -= 2.5;
    camera.position.set(
      damp(camera.position.x, p.x, 0.001, dt),
      damp(camera.position.y, p.y, 0.001, dt),
      damp(camera.position.z, p.z, 0.001, dt),
    );
    this.matrix.lookAt(camera.position, ahead, this.up);
    camera.quaternion.slerp(this.rotation.setFromRotationMatrix(this.matrix), 1 - Math.pow(0.02, dt));
  }
}
