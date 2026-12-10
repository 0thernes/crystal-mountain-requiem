import { type PerspectiveCamera, type Scene, Vector2, Vector3, type WebGLRenderer } from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import cinemaFragment from '../shaders/cinema.frag.glsl?raw';
import { U } from '../world/uniforms.ts';

const cinemaShader = {
  name: 'CinemaShader',
  uniforms: {
    tDiffuse: { value: null },
    uRes: { value: new Vector2(1, 1) },
    uTime: { value: 0 },
    uSunScreen: { value: new Vector2(0.5, 0.5) },
    uSunVis: { value: 0 },
    uRays: { value: 0.7 },
    uCA: { value: 0.6 },
    uVignette: { value: 0.8 },
    uGrain: { value: 0.035 },
    uLetterbox: { value: 0 },
    uGlitch: { value: 0 },
    uShadowTint: { value: new Vector3(0.1, 0.06, 0.28) },
    uHighTint: { value: new Vector3(0.28, 0.2, 0.06) },
    uSat: { value: 1.06 },
    uContrast: { value: 1.08 },
  },
  vertexShader:
    'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: cinemaFragment,
};

export class PostFx {
  private readonly composer: EffectComposer;
  readonly bloom: UnrealBloomPass;
  readonly cinema: ShaderPass;
  private readonly smaa = new SMAAPass();
  private readonly fxaa = new FXAAPass();

  constructor(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
    this.composer = new EffectComposer(renderer);
    this.bloom = new UnrealBloomPass(new Vector2(1, 1), 0.38, 0.45, 0.88);
    this.cinema = new ShaderPass(cinemaShader);
    for (const pass of [new RenderPass(scene, camera), this.bloom, new OutputPass(), this.smaa, this.fxaa, this.cinema]) {
      this.composer.addPass(pass);
    }
  }

  uniform<T = number>(name: keyof typeof cinemaShader.uniforms): { value: T } {
    return this.cinema.uniforms[name] as { value: T };
  }

  setAntialias(smaa: boolean): void {
    this.smaa.enabled = smaa;
    this.fxaa.enabled = !smaa;
  }

  setSize(width: number, height: number, pixelRatio: number): void {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
    this.uniform<Vector2>('uRes').value.set(width * pixelRatio, height * pixelRatio);
    U.uPointScale.value = (height * pixelRatio) / 900;
  }

  render(): void {
    this.composer.render();
  }
}
