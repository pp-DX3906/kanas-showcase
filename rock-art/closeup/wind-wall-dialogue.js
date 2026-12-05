import { prepareReunion } from './reunion-wall-dialogue.js';

const source = document.querySelector("#source");
const canvas = document.querySelector("#wind");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

const vertexSource = `
  attribute vec2 position;
  varying vec2 uv;
  void main() {
    uv = vec2(position.x * .5 + .5, .5 - position.y * .5);
    gl_Position = vec4(position, 0., 1.);
  }
`;

const fragmentSource = `
  precision highp float;
  varying vec2 uv;
  uniform sampler2D original;
  uniform sampler2D mattes;
  uniform sampler2D cloudShape;
  uniform vec2 size;
  uniform float time;
  uniform float wind;

  float cloudOpacity(vec2 pixel, vec2 center, vec2 dimensions) {
    return texture2D(cloudShape, (pixel - center) / dimensions + .5).r;
  }

  void main() {
    vec2 pixel = uv * size;
    float x = pixel.x;
    float y = pixel.y;
    vec3 base = texture2D(original, uv).rgb;
    vec3 masks = texture2D(mattes, uv).rgb;
    vec3 color = base;

    if (x > 1260. && y < 240.) {
      // The original blue pixels provide the rock silhouettes as an occlusion matte.
      float sky = smoothstep(.18, .48, base.b - base.r)
                * smoothstep(.08, .22, base.b - base.g);
      if (sky > 0.) {
        float farX = 1772. - mod(124. + time * 16., 588.);
        float nearX = 1812. - mod(277. + time * 24., 682.);
        float distant = cloudOpacity(pixel, vec2(farX, 146. + 3. * sin(time * .26)), vec2(-136., 34.));
        float nearby = cloudOpacity(pixel, vec2(nearX, 71. + 4. * sin(time * .30)), vec2(284., 69.));
        float opacity = 1. - (1. - .80 * distant) * (1. - .95 * nearby);
        color = mix(color, vec3(.992, .980, .951), sky * opacity);
      }
    }

    if (y > 764. && masks.b < .64) {
      float crest = mix(786., 821., smoothstep(250., 1180., x));
      float lift = 1. - smoothstep(crest + 13., crest + 112., y);
      float wave = sin(1.46 * time - x * .013) + .43 * sin(2.47 * time - x * .026);
      vec2 offset = vec2(3.7, -.8) * wave * wind * lift / size;
      float moved = texture2D(mattes, uv - offset).g;
      float cover = min(masks.g, moved);
      color += cover * (texture2D(original, uv - offset).rgb - base) * .91;
      // Isolated blade tips cross the grass line without shifting the rails.
      vec3 straw = vec3(1., .744, .319);
      color += (moved - masks.g) * (straw - base) * (.32 * (1. - masks.r));
    }

    if (y > 505.) {
      float root = 950.;
      float stem = 101.;
      if (x < 220.) {
        root = 813.;
        stem = 166.;
      } else if (x > 585. && x < 699.) {
        root = 904.;
        stem = 69.;
      } else if (x > 967. && x < 1122.) {
        root = 846.;
        stem = 68.;
      }
      float tip = pow(clamp((root - y) / stem, 0., 1.), 1.18);
      float briskTime = time * 1.32;
      float lean = sin(briskTime * 1.24 - x * .0036) + .34 * sin(briskTime * 2.26 - x * .009);
      vec2 offset = vec2(19.0 * lean, -1.4 * lean * lean) * tip * wind / size;
      float moved = texture2D(mattes, uv - offset).r;
      float cover = min(masks.r, moved);
      color += cover * (texture2D(original, uv - offset).rgb - base);

      // A soft color veil moves over the stationary fence in the near field.
      if (x > 1180.) {
        float gust = sin(briskTime * 1.06 - x * .0043) + .38 * sin(briskTime * 1.82 + y * .012);
        float taper = .30 + .70 * clamp((970. - y) / 385., 0., 1.);
        vec2 reach = vec2(43. * gust, 7. * sin(briskTime * 1.10 - x * .005)) * taper * wind / size;
        float shifted = texture2D(mattes, uv - reach).b;
        vec3 yellow = vec3(1., .805, .012);
        color += (shifted - masks.b) * (yellow - base) * 1.28 / max(.43, 1. - masks.b);
      }
    }
    gl_FragColor = vec4(clamp(color, 0., 1.), 1.);
  }
`;

function makeShader(gl, type, code) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, code);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader));
  }
  return shader;
}

function loadTexture(gl, image, unit) {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
}

async function start() {
  const matteImage = new Image();
  matteImage.src = "assets/wind-mattes.png";
  const cloudImage = new Image();
  cloudImage.src = "assets/cloud-shape.png";
  await Promise.all([source.decode(), matteImage.decode(), cloudImage.decode()]);

  const gl = canvas.getContext("webgl", { alpha: false, antialias: false });
  if (!gl) throw new Error("WebGL unavailable");
  const program = gl.createProgram();
  gl.attachShader(program, makeShader(gl, gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, makeShader(gl, gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program));
  }
  gl.useProgram(program);
  gl.viewport(0, 0, canvas.width, canvas.height);

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  loadTexture(gl, source, 0);
  loadTexture(gl, matteImage, 1);
  loadTexture(gl, cloudImage, 2);

  const uniform = name => gl.getUniformLocation(program, name);
  gl.uniform1i(uniform("original"), 0);
  gl.uniform1i(uniform("mattes"), 1);
  gl.uniform1i(uniform("cloudShape"), 2);
  gl.uniform2f(uniform("size"), canvas.width, canvas.height);
  const timeUniform = uniform("time");
  const windUniform = uniform("wind");

  let time = 0;
  let previous = null;
  let pendingFrame = null;

  function render() {
    gl.uniform1f(timeUniform, time);
    gl.uniform1f(windUniform, reducedMotion.matches ? 0 : 1.6);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function tick(now) {
    pendingFrame = null;
    if (previous !== null) time += Math.min((now - previous) / 1000, .05);
    previous = now;
    render();
    schedule();
  }

  function schedule() {
    if (!reducedMotion.matches && !document.hidden && pendingFrame === null && !gl.isContextLost()) {
      pendingFrame = requestAnimationFrame(tick);
    }
  }

  function stop() {
    previous = null;
    if (pendingFrame !== null) cancelAnimationFrame(pendingFrame);
    pendingFrame = null;
  }

  document.addEventListener("visibilitychange", () => {
    stop();
    schedule();
  });
  reducedMotion.addEventListener("change", () => {
    stop();
    if (!gl.isContextLost()) render();
    schedule();
  });
  canvas.addEventListener("webglcontextlost", () => {
    stop();
    canvas.classList.remove("ready");
  });

  render();
  canvas.classList.add("ready");
  schedule();
}

const page = document.documentElement;
const fromTrail = page.classList.contains("from-trail");
const outpaint = document.querySelector("#outpaint");
const backdropReady = outpaint.decode().then(() => {
  outpaint.parentElement.classList.add("expanded");
}, () => {});
const reunion = fromTrail
  ? prepareReunion(source, document.querySelector("#reunion"), outpaint).catch(error => {
      console.error(error);
    })
  : null;

async function revealCloseup() {
  if (!fromTrail) return;
  await backdropReady;
  page.classList.add("reveal-closeup");
  const url = new URL(window.location.href);
  url.searchParams.delete("from");
  history.replaceState(history.state, "", url);
  const playReunion = await reunion;
  playReunion?.(reducedMotion.matches);
}

start().then(revealCloseup, async error => {
  console.error(error);
  await source.decode().catch(() => {});
  revealCloseup();
});
