// Fine wavy rings, like the engraving on a banknote. Lines swell slowly on their own and answer
// the mouse. All distances are in CSS pixels, so they look the same on every display.
const shader = `#version 300 es
precision highp float;
uniform vec2 size, center, mouse, fade;
uniform vec4 band;
uniform vec3 color;
uniform float density, stretch, time, near, reach, ink;
out vec4 result;

float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(
    mix(hash(i), hash(i + vec2(1, 0)), f.x),
    mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x),
    f.y
  );
}

// One line per whole step of the phase. Lines too fine for the display fade out.
float line(float phase, float width) {
  float pixel = max(fwidth(phase), .0001);
  float away = abs(fract(phase) - .5);
  return (1. - smoothstep(width - pixel * .6, width + pixel * .9, away)) * smoothstep(1.2, .35, pixel);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / density;
  vec2 q = p - center;
  q.x /= stretch;

  vec2 toMouse = p - mouse;
  float push = near * exp(-dot(toMouse, toMouse) / (2. * reach * reach))
    * smoothstep(band.x - 55., band.x + 115., length(q));
  q -= toMouse * push * .3;

  float r = length(q), a = atan(q.y, q.x);
  float phase = (r + 7. * sin(a * 9. + time * .09) + 4. * sin(a * 4. - time * .06)) / 9.2;
  float area = smoothstep(band.x, band.y, r) * (1. - smoothstep(band.z, band.w, r));
  float drift = noise(q * .0036 + vec2(time * .045, -time * .03));
  float swell = area * smoothstep(.28, .86, drift + .16 * sin(r * .011 - time * .5)) * ink;

  float alpha = line(phase, min(.055 + .235 * swell + push * .09, .31));
  alpha *= area * .13 * ink + swell * .56 + push * (.26 + .4 * area);
  alpha = min(alpha * smoothstep(fade.x, fade.y, p.y), .8);
  result = vec4(color * alpha, alpha);
}`

type Point = [number, number]
export type Engraving = {
  // The drawn area in device pixels, from the bottom left of the canvas.
  size?: Point
  center: Point
  // The rings fade in between the first two radii and out between the last two.
  band?: [number, number, number, number]
  color?: [number, number, number]
  // The lines appear from the top between these two heights.
  fade?: Point
  density: number
  stretch?: number
  time: number
  mouse: Point
  near: number
  reach?: number
  ink: number
}

/** Prepare a canvas to draw on. Without WebGL the page simply has no engraving. */
export function engrave(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", { antialias: false })
  const program = gl?.createProgram()
  if (!gl || !program) return
  for (const [type, source] of [
    [gl.VERTEX_SHADER, "#version 300 es\nin vec2 p;\nvoid main() { gl_Position = vec4(p, 0, 1); }"],
    [gl.FRAGMENT_SHADER, shader],
  ] as const) {
    const part = gl.createShader(type)
    if (!part) return
    gl.shaderSource(part, source)
    gl.compileShader(part)
    gl.attachShader(program, part)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return
  // biome-ignore lint/correctness/useHookAtTopLevel: This is WebGL, not a React hook.
  gl.useProgram(program)

  // One triangle that covers the whole canvas.
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const corner = gl.getAttribLocation(program, "p")
  gl.enableVertexAttribArray(corner)
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)

  const at = (name: string) => gl.getUniformLocation(program, name)
  const places = {
    size: at("size"),
    center: at("center"),
    mouse: at("mouse"),
    fade: at("fade"),
    band: at("band"),
    color: at("color"),
    density: at("density"),
    stretch: at("stretch"),
    time: at("time"),
    near: at("near"),
    reach: at("reach"),
    ink: at("ink"),
  }
  return (view: Engraving) => {
    const size = view.size ?? [canvas.width, canvas.height]
    gl.viewport(0, 0, ...size)
    gl.uniform2fv(places.size, size)
    gl.uniform2fv(places.center, view.center)
    gl.uniform2fv(places.mouse, view.mouse)
    gl.uniform2fv(places.fade, view.fade ?? [-2, -1])
    gl.uniform4fv(places.band, view.band ?? [285, 470, 600, 980])
    gl.uniform3fv(places.color, view.color ?? [1, 1, 1])
    gl.uniform1f(places.density, view.density)
    gl.uniform1f(places.stretch, view.stretch ?? 1)
    gl.uniform1f(places.time, view.time)
    gl.uniform1f(places.near, view.near)
    gl.uniform1f(places.reach, view.reach ?? 130)
    gl.uniform1f(places.ink, view.ink)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}

export const pixels = (most: number) => Math.min(devicePixelRatio || 1, most)
