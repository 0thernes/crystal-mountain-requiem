import { ACESFilmicToneMapping, FogExp2, PCFShadowMap, PerspectiveCamera, Scene, SRGBColorSpace, WebGLRenderer } from 'three';
import { PostFx } from './postfx.ts';
import { TIERS, type TierIndex } from './quality.ts';

export interface Capture {
  blob: Blob;
  width: number;
  height: number;
}

export class Engine {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(66, 1, 0.1, 2400);
  readonly post: PostFx;
  tier: TierIndex = 1;
  private scale = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.scene.fog = new FogExp2(0x0a0616, 0.0042);
    this.camera.rotation.order = 'YXZ';
    this.post = new PostFx(this.renderer, this.scene, this.camera);
    window.addEventListener('resize', () => this.resize());
  }

  get pixelRatio(): number {
    return Math.max(0.5, Math.min(window.devicePixelRatio || 1, TIERS[this.tier].pixelRatio) * this.scale);
  }

  applyQuality(tier: TierIndex, scale = 1): void {
    const tierChanged = tier !== this.tier;
    this.tier = tier;
    this.scale = scale;
    const settings = TIERS[tier];
    const shadowsChanged = this.renderer.shadowMap.enabled !== settings.shadows;
    this.renderer.shadowMap.enabled = settings.shadows;
    this.post.setAntialias(settings.smaa);
    this.resize();
    // Programs only need recompiling when the shadow setup changes.
    if (tierChanged && shadowsChanged) {
      this.scene.traverse((o) => {
        const material = (o as { material?: { needsUpdate: boolean } }).material;
        if (material) material.needsUpdate = true;
      });
    }
  }

  resize(): void {
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    const ratio = this.pixelRatio;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.post.setSize(width, height, ratio);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  render(): void {
    this.post.render();
  }

  /** Renders one supersampled frame and returns it as a PNG, then restores the live resolution. */
  async capture(): Promise<Capture> {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const live = this.pixelRatio;
    const maxSide = Math.min(4096, this.renderer.capabilities.maxTextureSize);
    const ratio = Math.max(live, Math.min(live * (this.tier <= 1 ? 3 : 2), maxSide / Math.max(width, height)));
    const grain = this.post.uniform('uGrain');
    const previousGrain = grain.value;
    let pending: Promise<Blob | null>;
    try {
      grain.value = previousGrain * 0.6;
      this.renderer.setPixelRatio(ratio);
      this.renderer.setSize(width, height, false);
      this.post.setSize(width, height, ratio);
      this.post.render();
      // toBlob snapshots the canvas now, before the next frame can overwrite it.
      pending = new Promise((resolve) => this.renderer.domElement.toBlob(resolve, 'image/png'));
    } finally {
      grain.value = previousGrain;
    }
    const captured = { width: this.renderer.domElement.width, height: this.renderer.domElement.height };
    this.resize();
    const blob = await pending;
    if (!blob) throw new Error('The browser could not encode the image.');
    return { blob, ...captured };
  }
}
