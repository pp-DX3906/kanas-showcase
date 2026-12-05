import { animals, remainingMarks } from './reunion-finale-paths.js';
import { playJourneyEnding } from './journey-ending.js';
import { showRockWallDialogue } from './rock-wall-dialogue.js';

const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const mix = (a, b, t) => a + (b - a) * t;
function smooth(start, end, value) {
  const t = clamp((value - start) / (end - start));
  return t * t * (3 - 2 * t);
}

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

async function loadClip(spec) {
  const image = new Image();
  image.src = spec.image;
  await image.decode();
  const atlas = makeCanvas(image.naturalWidth, image.naturalHeight);
  const ctx = atlas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const frame = ctx.getImageData(0, 0, atlas.width, atlas.height);
  const pixels = frame.data;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 1] > Math.max(pixels[i], pixels[i + 2]) + 55) pixels[i + 3] = 0;
  }
  ctx.putImageData(frame, 0, 0);
  let total = 0;
  const frameEnds = spec.durations.map(duration => total += duration);
  return { ...spec, atlas, frameEnds, total };
}

function sampleCurve(points) {
  const curve = [points[0]];
  const lengths = [0];
  for (let i = 0; i < points.length - 1; i++) {
    const p = points[Math.max(0, i - 1)], a = points[i];
    const b = points[i + 1], n = points[Math.min(points.length - 1, i + 2)];
    for (let step = 1; step <= 10; step++) {
      const t = step / 10;
      const point = a.map((value, j) => .5 * (
        2 * value + (b[j] - p[j]) * t +
        (2 * p[j] - 5 * value + 4 * b[j] - n[j]) * t ** 2 +
        (3 * value - p[j] - 3 * b[j] + n[j]) * t ** 3
      ));
      const previous = curve.at(-1);
      curve.push(point);
      lengths.push(lengths.at(-1) + Math.hypot(point[0] - previous[0], point[1] - previous[1]));
    }
  }
  return progress => {
    const distance = clamp(progress) * lengths.at(-1);
    const index = lengths.findIndex(n => n > distance);
    if (index < 0) return curve.at(-1);
    const t = (distance - lengths[index - 1]) / (lengths[index] - lengths[index - 1]);
    return curve[index - 1].map((value, axis) => mix(value, curve[index][axis], t));
  };
}

function pigmentMask(source, polygon, alphaAt, color) {
  const xs = polygon.map(point => point[0]), ys = polygon.map(point => point[1]);
  const left = Math.min(...xs), top = Math.min(...ys);
  const image = makeCanvas(Math.max(...xs) - left, Math.max(...ys) - top);
  const context = image.getContext('2d', { willReadFrequently: true });
  context.beginPath();
  polygon.forEach(([x, y], i) => {
    if (i === 0) context.moveTo(x - left, y - top);
    else context.lineTo(x - left, y - top);
  });
  context.closePath();
  context.clip();
  context.drawImage(source, -left, -top);
  const pixels = context.getImageData(0, 0, image.width, image.height);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    data[i + 3] *= alphaAt(data[i], data[i + 1], data[i + 2]);
    if (color) {
      data[i] = color[0];
      data[i + 1] = color[1];
      data[i + 2] = color[2];
    }
  }
  context.putImageData(pixels, 0, 0);
  return { image, left, top };
}

function animalPose(spec, elapsed, reduced) {
  const time = elapsed - spec.delay;
  const arrival = reduced ? time : time - spec.walkTime;
  if (time < 0) return { spec, arrival };
  if (reduced) return { spec, arrival };
  const progress = clamp(time / spec.walkTime);
  const start = spec.sample(progress);
  const before = spec.sample(progress - 0.009), after = spec.sample(progress + 0.009);
  const lift = smooth(0, 0.92, arrival);
  const position = [
    mix(start[0], spec.center[0], lift),
    mix(start[1], spec.center[1] + start[2] * 0.32, lift),
  ];
  return {
    spec, position, arrival, time,
    height: start[2] * mix(1, 0.78, lift),
    opacity: smooth(0, 0.27, time) * (1 - smooth(0.26, 1.04, arrival)),
    facingRight: after[0] > before[0],
    behind: progress >= spec.behindAt,
    shadow: (1 - lift) * smooth(0, 0.36, time),
  };
}

function drawAnimal(ctx, actor) {
  const {spec, position: [x, y], height, opacity, time, arrival, facingRight, shadow} = actor;
  const clip = spec.animation;
  const [left, top, right, bottom] = clip.bounds;
  const width = height * (right - left) / (bottom - top);
  const step = arrival < 0 ? time : spec.walkTime;
  const phase = (step % spec.stride) / spec.stride * clip.total;
  const index = clip.frameEnds.findIndex(end => end > phase);
  const column = index % clip.columns, row = Math.floor(index / clip.columns);

  ctx.save();
  ctx.globalAlpha = opacity * shadow * 0.22;
  ctx.fillStyle = '#583724';
  ctx.beginPath();
  ctx.ellipse(x + width * 0.04, y, width * 0.40, height * 0.075, -0.08, 0, 2 * Math.PI);
  ctx.fill();
  ctx.globalAlpha = opacity;
  ctx.translate(x, y);
  if (facingRight) ctx.scale(-1, 1);
  ctx.drawImage(clip.atlas,
    column * clip.frameWidth + left, row * clip.frameHeight + top, right - left, bottom - top,
    -width / 2, -height, width, height);
  ctx.restore();
}

const glowDelay = 0.48;
const glowRise = 0.53;

function drawGlow(ctx, { image, left, top }, elapsed, brightness = 1) {
  if (elapsed < 0) return;
  ctx.save();
  ctx.globalAlpha = smooth(0, glowRise, elapsed) * 0.94 * brightness;
  ctx.shadowColor = '#ffd260';
  ctx.shadowBlur = 23;
  ctx.drawImage(image, left, top);
  ctx.restore();
}

export async function prepareReunion(source, canvas, backdrop) {
  const response = await fetch('./assets/animal-walks.json');
  if (!response.ok) throw Error('动物动画未能载入');
  const clips = await response.json();
  await source.decode();
  const carvingLight = mark => pigmentMask(source, mark, (r, g, b) =>
    (1 - smooth(96, 140, r * .42 + g * .54 + b * .04)) * smooth(5, 37, r - g),
  [255, 230, 154]);
  const cast = await Promise.all(animals.map(async animal => ({
    ...animal,
    animation: await loadClip(clips[animal.clip]),
    sample: sampleCurve(animal.path),
    light: carvingLight(animal.mark),
  })));
  const wallLights = remainingMarks.map(carvingLight);
  const deer = cast.find(actor => actor.clip === 'deer');
  const fence = pigmentMask(source, [[260,645],[1677,645],[1677,856],[260,856]], (r, g, b) =>
    (1 - smooth(88, 141, g)) * (1 - smooth(157, 208, r)) * (1 - smooth(50, 97, b)));

  return (reduced) => {
    const expanded = backdrop.parentElement.classList.contains('expanded');
    canvas.width = source.naturalWidth;
    canvas.height = expanded
      ? Math.round(canvas.width * backdrop.naturalHeight / backdrop.naturalWidth)
      : source.naturalHeight;
    const top = (canvas.height - source.naturalHeight) / 2;
    const ctx = canvas.getContext('2d');
    const wallLightStart = Math.max(...cast.map(actor => actor.delay + (reduced ? 0 : actor.walkTime))) + glowDelay;
    const limit = wallLightStart + glowRise + 0.12;
    let elapsed = reduced ? -0.16 : -0.72;
    let previous;
    canvas.classList.add('ready');
    canvas.dataset.reunion = 'entering';

    function render(time, deerBrightness = 1, highlight = null) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.translate(0, top);
      const poses = cast.map(spec => animalPose(spec, time, reduced));
      const walking = poses.filter(actor => actor.opacity > 0)
        .sort((a, b) => a.position[1] - b.position[1]);
      for (const actor of walking) if (actor.behind) drawAnimal(ctx, actor);
      ctx.globalCompositeOperation = 'destination-out';
      ctx.drawImage(fence.image, fence.left, fence.top);
      ctx.globalCompositeOperation = 'source-over';
      for (const actor of walking) if (!actor.behind) drawAnimal(ctx, actor);
      for (const actor of poses) {
        const brightness = actor.spec === deer ? deerBrightness : 1;
        drawGlow(ctx, actor.spec.light, actor.arrival - glowDelay, brightness);
        if (actor.spec.clip === highlight) drawGlow(ctx, actor.spec.light, glowRise, .6);
      }
      for (const light of wallLights) drawGlow(ctx, light, time - wallLightStart);
      ctx.restore();
      return poses.some(actor => actor.arrival >= glowDelay);
    }

    function frame(now) {
      if (previous !== undefined && !document.hidden) elapsed += Math.min(0.05, (now - previous) / 1000);
      previous = now;
      if (elapsed >= limit) {
        render(limit);
        canvas.dataset.reunion = 'settled';
        showRockWallDialogue(source, cast, clip => render(limit, 1, clip), () => {
          playJourneyEnding(source, deer.center, brightness => render(limit, brightness), reduced);
        });
        return;
      }
      if (elapsed >= 0) canvas.dataset.reunion = render(elapsed) ? 'lighting' : 'walking';
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  };
}
