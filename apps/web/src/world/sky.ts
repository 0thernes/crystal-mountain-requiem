import {
  BackSide,
  Mesh,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import common from '../shaders/common.glsl?raw';
import sky from '../shaders/sky.glsl?raw';
import { shareUniforms } from './uniforms.ts';

/** The sky dome, plus the environment map generated from it for reflections. */
export class Sky {
  readonly dome: Mesh;
  private readonly envScene = new Scene();
  private readonly pmrem: PMREMGenerator;
  private target: WebGLRenderTarget | null = null;
  private stampTime = -9;
  private readonly scene: Scene;

  constructor(scene: Scene, renderer: WebGLRenderer) {
    this.scene = scene;
    const material = new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
      vertexShader:
        'varying vec3 vDir; void main(){ vDir = position; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; gl_Position.z = gl_Position.w * 0.99999; }',
      fragmentShader: `${common}\n${sky}\nvarying vec3 vDir; void main(){ gl_FragColor = vec4(skyColor(normalize(vDir)), 1.0); }`,
    });
    shareUniforms(material);
    this.dome = new Mesh(new SphereGeometry(1500, 48, 32), material);
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
    scene.add(this.dome);
    this.envScene.add(new Mesh(new SphereGeometry(800, 32, 16), material));
    this.pmrem = new PMREMGenerator(renderer);
  }

  /** Re-bakes the environment map when the time of day has moved noticeably. */
  refreshEnvironment(time: number, force = false): void {
    if (!force && Math.abs(time - this.stampTime) < 0.012) return;
    this.stampTime = time;
    const next = this.pmrem.fromScene(this.envScene, 0, 1, 2000);
    this.target?.dispose();
    this.target = next;
    this.scene.environment = next.texture;
  }
}
