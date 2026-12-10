import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PointLight,
  Points,
  type Scene,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  type Vector3,
} from 'three';
import { glowTexture } from '../engine/textures.ts';
import { U } from '../world/uniforms.ts';

const TRAIL = 90;

/** The wanderer you see in third person: a small star with a trail. Persists across builds. */
export class Wisp {
  private readonly group = new Group();
  private readonly trail: Points;
  private readonly light = new PointLight(0x8fb4ff, 0, 26, 1.7);
  private readonly halo: Sprite;
  private readonly core: Sprite;
  private head = 0;
  private emit = 0;
  private visible = false;

  constructor(scene: Scene) {
    const sphere = new Mesh(
      new SphereGeometry(0.32, 24, 16),
      new MeshStandardMaterial({ color: 0xffffff, emissive: 0x9fc4ff, emissiveIntensity: 3, roughness: 0.2 }),
    );
    const sprite = (color: number, opacity: number, size: number) => {
      const s = new Sprite(
        new SpriteMaterial({
          map: glowTexture(),
          color,
          transparent: true,
          opacity,
          blending: AdditiveBlending,
          depthWrite: false,
        }),
      );
      s.scale.setScalar(size);
      return s;
    };
    this.halo = sprite(0x7fb0ff, 0.85, 4.5);
    this.core = sprite(0xd4a84b, 0.35, 2.2);
    this.group.add(sphere, this.halo, this.core);

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(TRAIL * 3), 3));
    geometry.setAttribute('aAge', new BufferAttribute(new Float32Array(TRAIL).fill(1), 1));
    this.trail = new Points(
      geometry,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uPointScale: U.uPointScale },
        vertexShader:
          'attribute float aAge; varying float vAge; uniform float uPointScale; void main(){ vAge = aAge; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = (1.0-aAge)*(2.5 + 20.0/max(-mv.z,1.0)) * 6.0 * uPointScale; gl_Position = projectionMatrix*mv; }',
        fragmentShader:
          'varying float vAge; void main(){ float d = length(gl_PointCoord-0.5)*2.0; vec3 col = mix(vec3(0.55,0.75,1.0), vec3(0.9,0.6,1.0), vAge); gl_FragColor = vec4(col, smoothstep(1.0,0.0,d)*(1.0-vAge)*0.7); }',
      }),
    );
    this.trail.frustumCulled = false;
    // The light stays in the scene and dims instead, so the light count never changes.
    scene.add(this.group, this.trail, this.light);
    this.setVisible(false);
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.group.visible = this.trail.visible = visible;
    if (!visible) this.light.intensity = 0;
  }

  update(dt: number, t: number, p: Vector3): void {
    this.group.position.copy(p);
    this.light.position.copy(p);
    if (!this.visible) return;
    this.light.intensity = 5 + Math.sin(t * 3) * 1.5;
    this.halo.scale.setScalar(4.2 + Math.sin(t * 2.2) * 0.5);
    this.core.material.rotation += dt * 0.5;
    const position = this.trail.geometry.attributes.position as BufferAttribute;
    const age = this.trail.geometry.attributes.aAge as BufferAttribute;
    this.emit += dt;
    if (this.emit >= 1 / 30) {
      this.emit = 0;
      this.head = (this.head + 1) % TRAIL;
      position.setXYZ(
        this.head,
        p.x + (Math.random() - 0.5) * 0.3,
        p.y + (Math.random() - 0.5) * 0.3,
        p.z + (Math.random() - 0.5) * 0.3,
      );
    }
    for (let i = 0; i < TRAIL; i++) age.setX(i, ((this.head - i + TRAIL) % TRAIL) / TRAIL);
    position.needsUpdate = age.needsUpdate = true;
  }
}
