// Procedural sky: day/night gradient, sun, moon, stars, galaxy band, aurora and the decoherence storm.
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform float uDay;
uniform float uAurora;
uniform float uNebula;
uniform float uTime;
uniform float uGlitch;

vec3 skyColor(vec3 d) {
  float day = uDay;
  float hp = clamp(d.y, 0.0, 1.0);
  vec3 zenithDay = vec3(0.14, 0.26, 0.60), horizonDay = vec3(0.72, 0.62, 0.56);
  vec3 zenithNight = vec3(0.012, 0.010, 0.040), horizonNight = vec3(0.075, 0.050, 0.150);
  vec3 col = mix(mix(horizonNight, zenithNight, pow(hp, 0.55)), mix(horizonDay, zenithDay, pow(hp, 0.45)), day);
  col = mix(col, vec3(0.02, 0.012, 0.05), smoothstep(0.0, -0.2, d.y));

  float sunH = uSunDir.y;
  float sd = max(dot(d, uSunDir), 0.0);
  float twilight = exp(-abs(sunH) * 7.0);
  col += vec3(1.0, 0.82, 0.55) * pow(sd, 900.0) * 6.0 * smoothstep(-0.08, 0.02, sunH);
  col += vec3(1.0, 0.72, 0.42) * pow(sd, 48.0) * (0.35 + 0.9 * twilight) * smoothstep(-0.12, 0.05, sunH);
  col += vec3(0.95, 0.62, 0.30) * pow(sd, 6.0) * 0.22 * (0.4 + twilight);
  vec2 dh = normalize(d.xz + 1e-4), sh = normalize(uSunDir.xz + 1e-4);
  col += vec3(0.95, 0.60, 0.28) * twilight * pow(1.0 - hp, 7.0) * (0.35 + 0.65 * max(dot(dh, sh), 0.0)) * 0.9;

  float md = max(dot(d, uMoonDir), 0.0);
  col += vec3(0.80, 0.85, 1.0) * pow(md, 2200.0) * 3.0 * (1.0 - day);
  col += vec3(0.45, 0.55, 0.9) * pow(md, 30.0) * 0.18 * (1.0 - day);

  float night = 1.0 - day;
  if (night > 0.02 && d.y > -0.05) {
    vec3 sp = d * 420.0;
    vec3 cell = floor(sp);
    vec3 f = fract(sp) - 0.5;
    float r = hash1(cell);
    float bright = smoothstep(0.978, 1.0, r);
    float tw = 0.6 + 0.4 * sin(uTime * (1.5 + 3.0 * hash1(cell + 3.0)) + r * 60.0);
    float glow = smoothstep(0.42, 0.0, length(f)) * bright * tw;
    vec3 sc = mix(vec3(0.85, 0.9, 1.0), mix(vec3(1.0, 0.85, 0.6), vec3(0.75, 0.7, 1.0), hash1(cell + 7.0)), 0.5);
    col += sc * glow * 1.6 * night * smoothstep(-0.05, 0.15, d.y);
  }

  vec3 bandN = normalize(vec3(0.55, 0.35, 0.75));
  float band = 1.0 - smoothstep(0.0, 0.42, abs(dot(d, bandN)));
  float neb = fbm3(d * 3.2 + vec3(uTime * 0.004, 0.0, uTime * 0.003));
  float neb2 = fbm3(d * 7.0 + 11.0);
  vec3 nebCol = mix(vec3(0.20, 0.10, 0.45), vec3(0.10, 0.28, 0.55), neb2) + vec3(0.55, 0.42, 0.18) * smoothstep(0.62, 0.85, neb) * 0.6;
  col += nebCol * (band * 0.9 + 0.12) * smoothstep(0.35, 0.75, neb) * night * uNebula * 0.85 * smoothstep(-0.05, 0.1, d.y);

  float aur = uAurora * night * smoothstep(0.05, 0.28, d.y) * smoothstep(0.95, 0.5, d.y);
  if (aur > 0.001) {
    float ang = atan(d.z, d.x);
    float w1 = fbm2(vec2(ang * 2.2 + uTime * 0.05, d.y * 3.0 - uTime * 0.03));
    float w2 = fbm2(vec2(ang * 4.5 - uTime * 0.03, d.y * 6.0 + 4.0));
    float ribbon = smoothstep(0.30, 0.0, abs(d.y - (0.30 + 0.22 * w1 + 0.08 * sin(ang * 3.0 + uTime * 0.2))));
    float ribbon2 = smoothstep(0.22, 0.0, abs(d.y - (0.52 + 0.18 * w2)));
    float curtain = 0.55 + 0.45 * sin(ang * 26.0 + w1 * 12.0 + uTime * 0.6);
    float curtain2 = 0.55 + 0.45 * sin(ang * 41.0 - w2 * 9.0 - uTime * 0.4);
    vec3 ac = mix(vec3(0.25, 0.55, 1.0), vec3(0.70, 0.35, 1.0), w1);
    vec3 ac2 = mix(vec3(0.85, 0.65, 0.30), vec3(0.45, 0.85, 0.95), w2);
    col += ac * ribbon * curtain * aur * 0.75 + ac2 * ribbon2 * curtain2 * aur * 0.35;
  }

  if (uGlitch > 0.001) {
    vec3 q = floor(d * 28.0) / 28.0;
    float g = noise3(q * 9.0 + floor(uTime * 3.0));
    vec3 gc = vec3(hash1(q + 1.0), hash1(q + 2.0), hash1(q + 3.0));
    col = mix(col, gc * 0.45, smoothstep(0.84, 0.93, g) * uGlitch * 0.4 * smoothstep(-0.1, 0.2, d.y));
  }
  return col;
}
