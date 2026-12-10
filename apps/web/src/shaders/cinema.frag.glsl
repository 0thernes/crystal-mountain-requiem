// Final lens pass: glitch, chromatic aberration, light shafts, grade, vignette, grain, letterbox.
uniform sampler2D tDiffuse;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uSunScreen;
uniform float uSunVis;
uniform float uRays;
uniform float uCA;
uniform float uVignette;
uniform float uGrain;
uniform float uLetterbox;
uniform float uGlitch;
uniform vec3 uShadowTint;
uniform vec3 uHighTint;
uniform float uSat;
uniform float uContrast;
varying vec2 vUv;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 uv = vUv;
  if (uGlitch > 0.001) {
    float bs = mix(80.0, 14.0, uGlitch);
    vec2 cell = floor(uv * uRes / bs);
    float gr = hash(cell + floor(uTime * 8.0));
    if (gr > 1.0 - 0.14 * uGlitch) uv.x += (hash(cell * 1.3 + 7.0) - 0.5) * 0.09 * uGlitch;
  }
  vec2 c = uv - 0.5;
  vec2 off = c * dot(c, c) * uCA * 0.02;
  vec3 col = vec3(texture2D(tDiffuse, uv + off).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - off).b);
  if (uRays > 0.001 && uSunVis > 0.001) {
    vec2 d = (uSunScreen - uv) / 26.0;
    vec2 p = uv;
    float w = 1.0;
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 26; i++) {
      p += d;
      vec3 s = texture2D(tDiffuse, clamp(p, 0.0, 1.0)).rgb;
      float l = max(dot(s, vec3(0.3, 0.59, 0.11)) - 0.5, 0.0);
      acc += s * l * w;
      w *= 0.935;
    }
    float fall = 1.0 - smoothstep(0.0, 1.4, length(uSunScreen - uv));
    col += acc * 0.045 * uRays * uSunVis * fall;
  }
  col = (col - 0.5) * uContrast + 0.5;
  float lum = dot(col, vec3(0.3, 0.59, 0.11));
  col = mix(vec3(lum), col, uSat);
  col += uShadowTint * (1.0 - smoothstep(0.0, 0.42, lum)) * 0.12;
  col += uHighTint * smoothstep(0.6, 1.0, lum) * 0.09;
  col *= 1.0 - uVignette * smoothstep(0.35, 1.3, length(c) * 1.7) * 0.85;
  float g = hash(uv * uRes + vec2(fract(uTime * 13.0) * 100.0, fract(uTime * 7.0) * 50.0)) - 0.5;
  col += g * uGrain * (1.2 - lum);
  if (uGlitch > 0.001) {
    vec2 cell = floor(uv * uRes / 14.0);
    float gr = hash(cell * 0.7 + floor(uTime * 5.0));
    if (gr > 1.0 - 0.035 * uGlitch) col = mix(col, vec3(hash(cell + 1.0), hash(cell + 2.0), hash(cell + 3.0)), 0.7);
    vec2 cell2 = floor(uv * uRes / 5.0);
    if (hash(cell2 + floor(uTime * 20.0)) > 1.0 - 0.012 * uGlitch) col += 0.25;
  }
  col *= step(uLetterbox, uv.y) * step(uv.y, 1.0 - uLetterbox);
  gl_FragColor = vec4(col, 1.0);
}
