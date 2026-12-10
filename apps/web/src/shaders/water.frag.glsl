// Concatenated after common.glsl and sky.glsl.
uniform sampler2D uHeightMap;
uniform float uWorldSize;
uniform float uHMin;
uniform float uHMax;
uniform float uWater;
uniform float uWind;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uRain;
uniform vec3 uSkyLight;
varying vec3 vWPos;
varying vec3 vView;

float terrainH(vec2 xz) {
  vec2 uv = xz / uWorldSize + 0.5;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return uHMin;
  vec4 t = texture2D(uHeightMap, uv);
  return uHMin + (t.r + t.g / 255.0) * (uHMax - uHMin);
}

vec3 waveN(vec2 p, float t) {
  float w = 0.5 + uWind * 0.8;
  float d1 = 0.35 * cos(p.x * 0.35 + t * 1.1) * w * 0.35, d2 = 0.28 * cos(p.y * 0.28 - t * 0.9) * w * 0.3;
  float d3 = 0.12 * cos((p.x + p.y) * 0.12 + t * 0.6) * w * 0.5;
  vec2 rip = vec2(fbm2(p * 0.9 + vec2(t * 0.25, -t * 0.2)), fbm2(p * 0.9 + vec2(-t * 0.22, t * 0.27) + 5.0)) - 0.5;
  vec2 grad = vec2(d1 + d3, d2 + d3) + rip * 0.55 * w;
  return normalize(vec3(-grad.x, 1.0, -grad.y));
}

void main() {
  vec3 V = normalize(vView);
  float dist = length(vView);
  vec2 p = vWPos.xz;
  vec3 n = waveN(p, uTime);
  n = normalize(mix(n, vec3(0.0, 1.0, 0.0), smoothstep(40.0, 260.0, dist)));
  float depth = uWater - terrainH(p);
  float fres = pow(1.0 - max(dot(n, V), 0.0), 4.0) * 0.86 + 0.06;
  vec3 R = reflect(-V, n);
  R.y = abs(R.y);
  vec3 refl = skyColor(R);
  vec3 deepC = vec3(0.02, 0.05, 0.14), shallowC = vec3(0.08, 0.24, 0.34);
  vec3 body = mix(shallowC, deepC, 1.0 - exp(-max(depth, 0.0) * 0.28)) * (0.35 + 0.65 * uDay) + uSkyLight * 0.15;
  float caus = pow(fbm2(p * 0.8 + vec2(uTime * 0.35, uTime * 0.3)), 3.0) * 2.5 * smoothstep(6.0, 0.5, depth) * (0.3 + 0.7 * uDay);
  body += vec3(0.35, 0.6, 0.8) * caus * 0.35;
  float glow = smoothstep(0.55, 0.75, fbm2(p * 0.06 + uTime * 0.01)) * smoothstep(0.0, 4.0, depth);
  body += mix(vec3(0.15, 0.35, 0.9), vec3(0.5, 0.25, 0.9), fbm2(p * 0.2)) * glow * 0.35 * (1.0 - uDay * 0.6);
  vec3 col = mix(body, refl, fres);
  vec3 H = normalize(V + uSunDir);
  float spec = pow(max(dot(n, H), 0.0), 380.0) * 3.0 * smoothstep(-0.05, 0.1, uSunDir.y);
  vec3 Hm = normalize(V + uMoonDir);
  float specm = pow(max(dot(n, Hm), 0.0), 500.0) * 1.2 * (1.0 - uDay);
  col += vec3(1.0, 0.85, 0.6) * spec + vec3(0.7, 0.8, 1.0) * specm;
  float foam = smoothstep(0.9, 0.0, depth) * smoothstep(0.45, 0.75, fbm2(p * 1.6 + vec2(0.0, uTime * 0.4)));
  col = mix(col, vec3(0.75, 0.8, 0.9), foam * 0.55);
  if (uRain > 0.001) {
    vec2 cell = floor(p * 0.7);
    vec2 f = fract(p * 0.7) - 0.5;
    float ph = fract(uTime * 0.7 + hash1(cell));
    float ring = smoothstep(0.03, 0.0, abs(length(f) - ph * 0.5)) * (1.0 - ph);
    col += vec3(0.5, 0.6, 0.8) * ring * uRain * 0.6;
  }
  float alpha = clamp(0.55 + depth * 0.35, 0.55, 0.96);
  float fogF = 1.0 - exp(-dist * dist * uFogDensity * uFogDensity);
  col = mix(col, uFogColor, fogF);
  gl_FragColor = vec4(col, alpha);
}
