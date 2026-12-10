// Crystal veins, ley lines, valley mist, resonance rings and decoherence sparks.
{
  float vein = fbm2(wp.xz * 0.075 + vec2(n1 * 0.6, -n1 * 0.4));
  float vl = 1.0 - smoothstep(0.0, 0.012, abs(vein - 0.5));
  float vl2 = 1.0 - smoothstep(0.0, 0.009, abs(fbm2(wp.xz * 0.21 + 9.0) - 0.52));
  float pulse = 0.55 + 0.45 * sin(uTime * 0.6 + vein * 40.0 + wp.x * 0.05);
  vec3 veinCol = mix(vec3(0.25, 0.55, 1.0), vec3(0.65, 0.35, 1.0), 0.5 + 0.5 * sin(wp.z * 0.03 + uTime * 0.2));
  totalEmissiveRadiance += (veinCol * vl * pulse * 0.7 + vec3(0.85, 0.65, 0.3) * vl2 * 0.28) * uVein * (1.0 - snowf * 0.7) * (1.0 - wet) * (0.5 + 0.5 * (1.0 - uDay));

  float ley = 0.0;
  for (int i = 0; i < 3; i++) {
    vec2 a = uLeyA[i], b = uLeyB[i];
    vec2 pa = wp.xz - a, ba = b - a;
    float t = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    float dd = length(pa - ba * t);
    ley += (1.0 - smoothstep(0.0, 1.1, dd)) * (0.55 + 0.45 * sin(t * 70.0 - uTime * 2.2));
  }
  totalEmissiveRadiance += vec3(0.95, 0.72, 0.32) * ley * uLey * 0.9;

  float mist = smoothstep(uWater + 10.0, uWater - 1.0, hgt) * (0.45 + 0.55 * fbm2(wp.xz * 0.03 + vec2(uTime * 0.02, -uTime * 0.015)));
  totalEmissiveRadiance += uFogColor * mist * uMist * 0.4 * (1.0 - uDay * 0.7);
  totalEmissiveRadiance += silverC * snowf * 0.03 * (1.0 - uDay);

  float age = uTime - uPing.w;
  float pd = distance(wp.xz, uPing.xz);
  float ring = (1.0 - smoothstep(0.0, 2.5, abs(pd - age * 16.0))) * exp(-age * 0.9) * step(0.0, age);
  totalEmissiveRadiance += vec3(0.6, 0.75, 1.0) * ring * 1.6;

  if (uGlitch > 0.001) {
    vec2 q = floor(wp.xz * 0.5) / 0.5;
    float g = noise2(q * 0.7 + floor(uTime * 4.0));
    if (g > 0.9) totalEmissiveRadiance += vec3(hash1(q + 1.0), hash1(q + 2.0), hash1(q + 3.0)) * uGlitch * 0.35;
  }
}
