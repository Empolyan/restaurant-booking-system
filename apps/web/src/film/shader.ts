/**
 * Draws one photo alive, or the change from photo A to photo B. The photos are dark
 * pictures of lit things, so a change is a change of light: A burns down into smoke
 * and hot air, and B lights up from its brightest part.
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

uniform sampler2D photoA, photoB;
uniform sampler2D embersA, embersB;  // where a photo glows
uniform vec4 frameA, frameB;         // offset and size of the visible part
uniform vec2 focusA, focusB;         // the point the camera moves towards
uniform vec3 candleA, candleB;       // position in the photo, and whether it burns
uniform vec2 glowA, glowB;           // whether the photo has embers, and its age in seconds
uniform vec2 drift;                  // how far scrolling has moved each photo
uniform float change;                // 0 shows A, 1 shows B
uniform float aspect;
uniform float time;
uniform float since;                 // seconds since the first light
uniform vec2 breath;                 // pointer on the canvas
uniform float blowing;               // 0 to 1, how much the pointer feeds the embers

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
  for (int i = 0; i < 4; i++) {
    sum += size * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3;
    size *= 0.5;
  }
  return sum;
}

vec2 place(vec4 frame, vec2 focus, float zoom, float shift, vec2 at) {
  return frame.xy + (focus + (at - focus) * zoom + vec2(0.0, shift)) * frame.zw;
}

vec3 photograph(
  sampler2D photo, sampler2D embers, vec4 frame, vec2 focus, vec3 candle, vec2 glowing,
  float zoom, float shift, vec2 warp, vec2 at, vec2 room, float seen, float lit
) {
  // A very slow approach for as long as the photo is shown.
  zoom *= 1.0 - 0.035 * (1.0 - exp(-glowing.y * 0.09));
  vec2 uv = place(frame, focus, zoom, shift, at) + warp;

  if (glowing.x > 0.5) {
    // Hot air bends what lies close to the embers.
    float heat = textureLod(embers, uv, 4.5).r;
    vec2 bend = vec2(
      noise(vec2(room.x * 26.0, room.y * 18.0 + time * 1.3)),
      noise(vec2(room.x * 22.0 + 9.0, room.y * 20.0 + time * 1.1))
    ) - 0.5;
    uv += bend * 0.0035 * smoothstep(0.0, 0.25, heat);
  }

  vec3 light = texture(photo, uv).rgb * seen;

  if (glowing.x > 0.5) {
    // Every patch of charcoal breathes at its own pace.
    float ember = texture(embers, uv).r;
    float slow = cloud(room * 3.2 + vec2(time * 0.05, -time * 0.09));
    float quick = noise(room * 11.0 + vec2(-time * 0.35, time * 0.5));
    float glow = smoothstep(0.32, 0.66, slow) * (0.75 + 0.5 * quick);
    vec2 gap = room - vec2(breath.x * aspect, breath.y);
    glow += blowing * 1.5 * exp(-dot(gap, gap) * 14.0);
    vec3 fire = mix(vec3(0.95, 0.16, 0.03), vec3(1.0, 0.56, 0.16), clamp(glow, 0.0, 1.0));
    float halo = textureLod(embers, uv, 3.0).r * 0.5 + textureLod(embers, uv, 5.5).r * 0.9;
    light *= mix(1.0, 0.55, ember);
    light += fire * ember * (0.15 + 1.05 * glow) * lit;
    light += fire * halo * (0.1 + 0.42 * glow) * lit;
  }

  if (candle.z > 0.5) {
    // Mostly calm, now and then a draught.
    float flame = 0.62 + 0.3 * noise(vec2(time * 1.7, 3.0)) + 0.2 * noise(vec2(time * 6.0, 8.0));
    vec2 gap = (uv - candle.xy) / frame.zw * vec2(aspect, 1.0);
    float far = dot(gap, gap);
    light += vec3(1.0, 0.5, 0.17) * flame * (0.34 * exp(-far * 260.0) + 0.12 * exp(-far * 22.0)) * seen;
  }
  return light;
}

void main() {
  vec2 at = vec2(screen.x, 1.0 - screen.y);
  vec2 room = vec2(at.x * aspect, at.y);

  // At the very start the embers light up, and then their light reaches everything else.
  float lit = smoothstep(-0.2, 1.0, since);
  float seen = smoothstep(0.3, 3.4, since);
  // Strongest halfway through a change.
  float turmoil = change * (1.0 - change) * 4.0;

  vec2 rise = vec2(room.x * 1.5, room.y * 1.05 + time * 0.045);
  float curl = cloud(rise + vec2(time * 0.012, 0.0));

  vec3 light = vec3(0.0);
  if (change < 1.0) {
    vec2 warp = vec2(curl - 0.47, -0.10) * vec2(0.16, 0.5) * change * change;
    vec3 a = photograph(
      photoA, embersA, frameA, focusA, candleA, glowA,
      1.0 - 0.05 * change, drift.x, warp, at, room, seen, lit
    );
    // It burns down unevenly, and the brightest parts glow the longest.
    float bright = max(a.r, max(a.g, a.b));
    float order = 0.62 * curl + 0.38 * bright;
    float left = smoothstep(change * 1.5 - 0.42, change * 1.5 + 0.06, order + 0.06);
    vec3 ash = vec3(bright) * vec3(1.0, 0.42, 0.13);
    light += mix(ash * 0.8, a, smoothstep(0.25, 0.9, left)) * left * step(change, 0.999);
  }
  if (change > 0.0) {
    vec2 warp = vec2(curl - 0.47, 0.06) * vec2(0.14, 0.5) * (1.0 - change) * (1.0 - change);
    vec2 uvB = place(frameB, focusB, 1.0, 0.0, at);
    vec3 b = photograph(
      photoB, embersB, frameB, focusB, candleB, glowB,
      1.0 + 0.07 * (1.0 - change), drift.y, warp, at, room, seen, lit
    );
    // Its light starts where the photo is brightest and spreads from there.
    vec3 around = textureLod(photoB, uvB, 6.5).rgb;
    float near = clamp(dot(around, vec3(0.5, 0.4, 0.1)) * 3.2, 0.0, 1.0);
    float order = 0.5 * (1.0 - near) + 0.5 * (1.0 - curl);
    float come = smoothstep(order - 0.02, order + 0.42, change * 1.45 - 0.16);
    // Like a flame catching: warm and high in contrast first, then all of it.
    vec3 first = b * b * vec3(1.5, 0.95, 0.6);
    light += mix(first, b, come) * come;
  }

  float embersNow = mix(glowA.x, glowB.x, change);

  // Smoke drifts up and catches a little of the light. It thickens while photos change.
  vec2 strand = vec2(rise.x * 2.1, rise.y * 0.85) + curl * vec2(2.3, 1.1) + vec2(0.0, time * 0.05 + change * 0.7);
  float smoke = pow(1.0 - abs(2.0 * cloud(strand) - 0.94), 7.0);
  // The strands come and go, so that they never cover the whole picture.
  smoke *= smoothstep(0.36, 0.66, noise(room * 1.5 + vec2(3.0, time * 0.07)));
  float thick = mix(0.13, 0.36, embersNow) + 0.42 * turmoil;
  vec3 smokeColor = mix(vec3(0.62, 0.57, 0.52), vec3(0.74, 0.5, 0.33), turmoil * 0.7);
  light += smokeColor * smoke * smoothstep(1.05, 0.15, at.y) * thick * 0.8 * seen;

  // A few sparks near embers, and some more when photos change.
  float shower = max(embersNow, turmoil);
  if (shower > 0.01) {
    for (int i = 0; i < 16; i++) {
      float id = float(i);
      float life = 5.0 + 6.0 * hash(vec2(id, 3.1));
      float age = time / life + hash(vec2(id, 8.7));
      float turn = floor(age);
      age = fract(age);
      vec2 spark = vec2(
        hash(vec2(id, turn)) * aspect + 0.05 * sin(age * 9.0 + id * 2.0) * age + 0.04 * age,
        0.95 - age * (0.55 + 0.5 * hash(vec2(turn, id)))
      );
      float size = 0.0011 + 0.0011 * hash(vec2(id, 5.5));
      float shine = smoothstep(0.0, 0.06, age) * pow(1.0 - age, 1.6);
      float near = length(room - spark);
      light += vec3(1.0, 0.5, 0.16) * shine * lit * shower *
        (smoothstep(size * 1.6, size * 0.4, near) + 0.1 * exp(-near * 190.0));
    }
  }

  // Fine grain hides banding in the dark parts.
  light += (hash(gl_FragCoord.xy + fract(time) * 61.0) - 0.5) * 0.014;
  // Where the film meets the page, it fades into the dark.
  light *= smoothstep(0.0, 0.1, at.y) * smoothstep(1.0, 0.88, at.y);
  color = vec4(light + vec3(5.0, 4.0, 3.0) / 255.0, 1.0);
}`
