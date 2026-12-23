/**
 * Brings a photograph of a charcoal grill to life. The photo stays as it is: the
 * shader makes its embers breathe, bends the air above them and adds thin smoke
 * and a few sparks. A second image marks where the embers are.
 */
export const vertexShader = `#version 300 es
in vec2 corner;
out vec2 screen;
void main() {
  screen = corner * 0.5 + 0.5;
  gl_Position = vec4(corner, 0.0, 1.0);
}`

export const fragmentShader = `#version 300 es
precision highp float;
in vec2 screen;
out vec4 color;

uniform sampler2D photo;
uniform sampler2D embers;
uniform vec2 crop;      // share of the photo that is visible
uniform vec2 offset;    // where the visible part starts
uniform float aspect;   // of the canvas
uniform vec2 focus;     // the point the camera moves towards
uniform vec2 span;      // where sparks and smoke rise, from left to right
uniform float time;     // seconds
uniform vec2 breath;    // pointer on the canvas
uniform float blowing;  // 0 to 1, how much the pointer feeds the embers

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1, 0)), f.x),
    mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x),
    f.y
  );
}

float cloud(vec2 p) {
  float sum = 0.0, size = 0.5;
  for (int i = 0; i < 5; i++) {
    sum += size * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3;
    size *= 0.5;
  }
  return sum;
}

void main() {
  vec2 at = vec2(screen.x, 1.0 - screen.y);
  vec2 room = vec2(at.x * aspect, at.y);

  // First the embers light up, then their light reaches the fish.
  float lit = smoothstep(-0.2, 1.0, time);
  float seen = smoothstep(0.3, 3.4, time);

  // A very slow approach.
  float nearer = 1.0 - 0.035 * (1.0 - exp(-time * 0.09));
  vec2 uv = offset + (focus + (at - focus) * nearer) * crop;

  // Hot air bends what lies close to the embers.
  float heat = textureLod(embers, uv, 4.5).r;
  vec2 bend = vec2(
    noise(vec2(room.x * 26.0, room.y * 18.0 + time * 1.3)),
    noise(vec2(room.x * 22.0 + 9.0, room.y * 20.0 + time * 1.1))
  ) - 0.5;
  uv += bend * 0.0035 * smoothstep(0.0, 0.25, heat);

  vec3 base = texture(photo, uv).rgb;
  float ember = texture(embers, uv).r;

  // Every patch of charcoal breathes at its own pace.
  float slow = cloud(room * 3.2 + vec2(time * 0.05, -time * 0.09));
  float quick = noise(room * 11.0 + vec2(-time * 0.35, time * 0.5));
  float glow = smoothstep(0.32, 0.66, slow) * (0.75 + 0.5 * quick);
  vec2 gap = room - vec2(breath.x * aspect, breath.y);
  glow += blowing * 1.5 * exp(-dot(gap, gap) * 14.0);

  vec3 fire = mix(vec3(0.95, 0.16, 0.03), vec3(1.0, 0.56, 0.16), clamp(glow, 0.0, 1.0));
  float halo = textureLod(embers, uv, 3.0).r * 0.5 + textureLod(embers, uv, 5.5).r * 0.9;

  vec3 light = base * mix(1.0, 0.55, ember) * seen;
  light += fire * ember * (0.15 + 1.05 * glow) * lit;
  light += fire * halo * (0.1 + 0.42 * glow) * lit;

  // Smoke drifts up and catches a little of the light below it.
  vec2 rise = vec2(room.x * 1.5, room.y * 1.05 + time * 0.045);
  float curl = cloud(rise + vec2(time * 0.012, 0.0));
  float smoke = smoothstep(0.44, 0.8, cloud(rise * 1.7 + curl * 1.9 + vec2(0.0, time * 0.05)));
  float place = smoothstep(span.x - 0.3, span.x + 0.15, at.x) * smoothstep(span.y + 0.3, span.y - 0.15, at.x) * smoothstep(1.05, 0.2, at.y);
  light += vec3(0.62, 0.57, 0.52) * smoke * place * 0.42 * seen;

  // A few sparks.
  for (int i = 0; i < 16; i++) {
    float id = float(i);
    float life = 5.0 + 6.0 * hash(vec2(id, 3.1));
    float age = time / life + hash(vec2(id, 8.7));
    float turn = floor(age);
    age = fract(age);
    float startX = mix(span.x, span.y, hash(vec2(id, turn))) * aspect;
    vec2 spark = vec2(
      startX + 0.05 * sin(age * 9.0 + id * 2.0) * age + 0.04 * age,
      0.95 - age * (0.55 + 0.5 * hash(vec2(turn, id)))
    );
    float size = 0.0011 + 0.0011 * hash(vec2(id, 5.5));
    float shine = smoothstep(0.0, 0.06, age) * pow(1.0 - age, 1.6);
    float near = length(room - spark);
    light += vec3(1.0, 0.5, 0.16) * shine * lit *
      (smoothstep(size * 1.6, size * 0.4, near) + 0.1 * exp(-near * 190.0));
  }

  // Fine grain hides banding in the dark parts.
  light += (hash(gl_FragCoord.xy + fract(time) * 61.0) - 0.5) * 0.014;
  color = vec4(light, 1.0);
}`
