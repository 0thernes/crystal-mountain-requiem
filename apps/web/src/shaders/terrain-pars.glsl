uniform float uTime;
uniform float uVein;
uniform float uLey;
uniform float uMist;
uniform float uRelief;
uniform float uSnowLine;
uniform float uWater;
uniform vec3 uTint;
uniform vec3 uFogColor;
uniform vec2 uLeyA[3];
uniform vec2 uLeyB[3];
uniform float uGlitch;
uniform float uDay;
uniform vec4 uPing;
float hdetail(vec2 p) {
  return fbm2(p * 0.55) * 0.7 + noise2(p * 3.1) * 0.22 + ridge2(p * 0.12) * 0.5;
}
