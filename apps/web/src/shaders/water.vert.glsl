uniform float uTime;
uniform float uWind;
varying vec3 vWPos;
varying vec3 vView;

void main() {
  vec3 p = position;
  float w = 0.12 + uWind * 0.14;
  p.y += sin(p.x * 0.35 + uTime * 1.1) * w * 0.35 + sin(p.z * 0.28 - uTime * 0.9) * w * 0.3 + sin((p.x + p.z) * 0.12 + uTime * 0.6) * w * 0.5;
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vWPos = wp.xyz;
  vView = cameraPosition - wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
