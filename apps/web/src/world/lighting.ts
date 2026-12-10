import { lerp, smoothstep, TAU, type WorldParams } from '@cmr/core';
import { Color, DirectionalLight, type FogExp2, HemisphereLight, PointLight, type Scene, Vector3 } from 'three';
import { U } from './uniforms.ts';

/**
 * Sun, moon, sky fill and a fixed pool of landmark lights. The number of lights never changes
 * (unused ones sit at zero intensity), so three.js never has to recompile shaders mid-game.
 */
export class Lighting {
  private readonly sun = new DirectionalLight(0xffe0b0, 1.6);
  private readonly moon = new DirectionalLight(0x8fa8ff, 0.35);
  private readonly hemi = new HemisphereLight(0x334466, 0x120a22, 0.6);
  /** [monolith, gate, lake] */
  readonly sites = [
    new PointLight(0xd4a84b, 0, 70, 1.6),
    new PointLight(0xaa66ff, 0, 50, 1.6),
    new PointLight(0x55aaff, 0, 80, 1.6),
  ];
  private readonly sunDir = new Vector3();
  private readonly moonDir = new Vector3();
  private readonly fog = new Color();
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
    const shadow = this.sun.shadow;
    shadow.camera.near = 1;
    shadow.camera.far = 700;
    shadow.camera.left = shadow.camera.bottom = -120;
    shadow.camera.right = shadow.camera.top = 120;
    shadow.bias = -0.0005;
    shadow.normalBias = 0.5;
    shadow.radius = 3;
    scene.add(this.sun, this.sun.target, this.moon, this.hemi, ...this.sites);
  }

  setShadows(enabled: boolean, mapSize: number): void {
    this.sun.castShadow = enabled;
    const shadow = this.sun.shadow;
    if (shadow.mapSize.x !== mapSize) {
      shadow.mapSize.set(mapSize, mapSize);
      shadow.map?.dispose();
      shadow.map = null;
    }
  }

  /** Moves the celestial bodies for the current time and derives light, fog and exposure from them. */
  update(params: WorldParams, focus: Vector3, exposure: number): number {
    const a = params.time * TAU - Math.PI / 2; // 0.25 sunrise, 0.5 noon, 0.75 sunset
    const sd = this.sunDir.set(Math.cos(a) * 0.9, Math.sin(a), Math.cos(a) * 0.35 + 0.25).normalize();
    const md = this.moonDir.copy(sd).negate();
    md.y = Math.abs(md.y) * 0.9 + 0.15;
    md.normalize();
    U.uSunDir.value.copy(sd);
    U.uMoonDir.value.copy(md);

    const day = smoothstep(-0.12, 0.22, sd.y);
    const twilight = Math.exp(-Math.abs(sd.y) * 7);
    U.uDay.value = day;

    this.sun.position.copy(sd).multiplyScalar(300);
    this.sun.position.x += focus.x;
    this.sun.position.z += focus.z;
    this.sun.target.position.set(focus.x, 0, focus.z);
    this.sun.color.setRGB(1, lerp(0.62, 0.92, day) - twilight * 0.15, lerp(0.35, 0.8, day) - twilight * 0.2);
    // Fade out below the horizon instead of toggling visibility, which would recompile every shader.
    const aboveHorizon = smoothstep(-0.15, -0.02, sd.y);
    this.sun.intensity = (lerp(0, 1.5, day) + twilight * 0.55) * aboveHorizon;
    this.sun.shadow.autoUpdate = this.sun.intensity > 0.01;
    this.moon.position.copy(md).multiplyScalar(300);
    this.moon.position.x += focus.x;
    this.moon.position.z += focus.z;
    this.moon.intensity = (1 - day) * 0.42;

    this.hemi.color.setRGB(lerp(0.16, 0.42, day), lerp(0.14, 0.48, day), lerp(0.36, 0.72, day));
    this.hemi.groundColor.setRGB(lerp(0.05, 0.16, day), lerp(0.03, 0.1, day), lerp(0.1, 0.2, day));
    this.hemi.intensity = lerp(0.5, 0.68, day) + params.aurora * (1 - day) * 0.22;

    this.fog.setRGB(lerp(0.045, 0.36, day) + twilight * 0.22, lerp(0.032, 0.34, day) + twilight * 0.1, lerp(0.1, 0.46, day));
    this.fog.multiplyScalar(0.6 + 0.4 * (1 - params.rain * 0.4));
    const sceneFog = this.scene.fog as FogExp2;
    sceneFog.color.copy(this.fog);
    sceneFog.density = params.fog * (1 - day * 0.45);
    U.uFogColor.value.copy(this.fog);
    U.uFogDensity.value = sceneFog.density;
    U.uSkyLight.value.copy(this.hemi.color);
    return exposure * lerp(1, 0.82, day);
  }
}
