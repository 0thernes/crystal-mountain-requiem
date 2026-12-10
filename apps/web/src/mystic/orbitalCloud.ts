import { clamp, sampleOrbital, type OrbitalKind, type Random } from '@cmr/core';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Points,
  ShaderMaterial,
  Vector3,
  type PerspectiveCamera,
} from 'three';
import { shareUniforms } from '../world/uniforms.ts';

const vertexShader = /* glsl */ `
  attribute float aSeed; uniform float uTime; uniform vec3 uCenter; uniform float uScale; uniform float uSpin;
  uniform float uCollapse; uniform vec3 uMeasured; uniform float uPointScale;
  varying float vA; varying float vPh;
  void main() {
    float a = uTime*uSpin; float c = cos(a), s = sin(a);
    mat2 spin = mat2(c,-s,s,c);
    vec3 p = position * uScale; p.xz = spin * p.xz;
    p.y += sin(uTime*0.6 + aSeed*6.283) * 0.4;
    // Observation collapses the cloud onto one measured position drawn from |psi|^2.
    vec3 m = uMeasured * uScale; m.xz = spin * m.xz;
    vec3 jitter = vec3(sin(aSeed*40.0), cos(aSeed*33.0), sin(aSeed*27.0)) * 1.1;
    float k = smoothstep(0.0, 1.0, clamp(uCollapse * (1.0 + aSeed*0.4), 0.0, 1.0));
    vec3 wp = uCenter + mix(p, m + jitter, k);
    vPh = fract(aSeed + uTime*0.05);
    // Thousands of additive points land in one place, so each must fade to keep a spark, not a glare.
    vA = (0.35 + 0.65*(0.5+0.5*sin(uTime*(1.0+aSeed*2.0) + aSeed*40.0))) * mix(1.0, 0.06, k);
    vec4 mv = viewMatrix * vec4(wp, 1.0);
    gl_PointSize = (1.2 + aSeed*1.8) * (260.0 / -mv.z) * uPointScale;
    gl_Position = projectionMatrix * mv;
  }`;

const fragmentShader = /* glsl */ `
  varying float vA; varying float vPh; uniform float uDay;
  void main() {
    float d = length(gl_PointCoord - 0.5)*2.0; float a = smoothstep(1.0, 0.0, d); a = a*a;
    vec3 col = mix(vec3(0.35,0.6,1.0), vec3(0.75,0.4,1.0), smoothstep(0.3,0.7,vPh));
    col = mix(col, vec3(1.0,0.8,0.45), smoothstep(0.85,1.0,vPh));
    gl_FragColor = vec4(col, a * vA * 0.32 * (0.5 + 0.7*(1.0-uDay)));
  }`;

const GAZE_COS = Math.cos((12 * Math.PI) / 180);

/** A hydrogen orbital rendered as its probability cloud. Looking straight at it measures it. */
export class OrbitalCloud {
  readonly points: Points;
  readonly center: Vector3;
  readonly kind: OrbitalKind;
  collapse = 0;
  private readonly samples: Float32Array;
  private readonly uniforms;
  private reported = false;
  private readonly toCenter = new Vector3();

  constructor(kind: OrbitalKind, center: Vector3, scale: number, rnd: Random, count: number) {
    this.kind = kind;
    this.center = center;
    this.samples = sampleOrbital(kind, rnd, count);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(this.samples, 3));
    const seed = Float32Array.from({ length: count }, () => rnd());
    geometry.setAttribute('aSeed', new BufferAttribute(seed, 1));
    this.uniforms = {
      uCenter: { value: center.clone() },
      uScale: { value: scale },
      uSpin: { value: 0.05 + rnd() * 0.08 },
      uCollapse: { value: 0 },
      uMeasured: { value: new Vector3() },
    };
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: this.uniforms,
      vertexShader,
      fragmentShader,
    });
    shareUniforms(material);
    this.points = new Points(geometry, material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
  }

  /** Returns true the first time the cloud fully collapses under observation. */
  update(dt: number, camera: PerspectiveCamera, viewDirection: Vector3): boolean {
    this.toCenter.copy(this.center).sub(camera.position);
    const distance = this.toCenter.length();
    const looking = distance > 2 && distance < 120 && this.toCenter.divideScalar(distance).dot(viewDirection) > GAZE_COS;
    if (looking && this.collapse === 0) this.measure();
    this.collapse = clamp(this.collapse + (looking ? dt / 1.4 : -dt / 2.5), 0, 1);
    this.uniforms.uCollapse.value = this.collapse;
    if (this.collapse >= 1 && !this.reported) {
      this.reported = true;
      return true;
    }
    return false;
  }

  /** Each sample is already distributed as |psi|^2, so choosing one uniformly is a measurement. */
  private measure(): void {
    const i = Math.floor(Math.random() * (this.samples.length / 3)) * 3;
    this.uniforms.uMeasured.value.set(this.samples[i]!, this.samples[i + 1]!, this.samples[i + 2]!);
  }
}
