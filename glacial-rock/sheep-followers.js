import {Vector3} from './vendor/three.module.js';
import {cumulative, sampleRoute} from './route.js';

const ASSET_DIR = new URL('./assets/sheep/', import.meta.url);
const LAMB_LAG = 2.7;
const EWE_LAG = 7.4;
const FOLLOW_SPEED = 4.8;

function loadImage(src) {
  const image = new Image();
  image.src = src;
  return image.decode().then(() => image);
}

function makeWalker(spec, image) {
  return {
    ...spec,
    image,
    height: spec.width * spec.frameHeight / spec.frameWidth,
    cycle: spec.frameMs.reduce((total, ms) => total + ms, 0),
    distance: undefined,
    x: 0,
    y: 0,
    clock: 0,
    facing: -1,
  };
}

function drawWalker(ctx, walker, zoom) {
  const {x, y, width, height, frameWidth, frameHeight, columns, image, facing} = walker;
  let frame = 0;
  let time = walker.clock;
  while (frame < walker.frameMs.length - 1 && time >= walker.frameMs[frame]) {
    time -= walker.frameMs[frame++];
  }

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(zoom, zoom);
  ctx.beginPath();
  ctx.ellipse(0, 0, width * 0.38, 3, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(70, 47, 53, .16)';
  ctx.fill();
  // Both source GIFs face left.
  ctx.scale(-facing, 1);
  ctx.drawImage(image, frame % columns * frameWidth, Math.floor(frame / columns) * frameHeight,
    frameWidth, frameHeight, -width / 2, -height, width, height);
  ctx.restore();
}

export function createSheepFollowers(sceneCanvas) {
  const layer = document.createElement('canvas');
  layer.id = 'sheep-followers';
  layer.setAttribute('aria-hidden', 'true');
  layer.hidden = true;
  sceneCanvas.after(layer);
  const ctx = layer.getContext('2d');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let walkers;
  let trail = [];
  let lengths = [];
  const projected = new Vector3();
  const previous = new Vector3();
  let viewportWidth = 0;
  let viewportHeight = 0;
  let pixelRatio = 0;

  // Load independently of the scene so slow or missing sprites cannot stop the walk.
  fetch(new URL('sprites.json', ASSET_DIR))
    .then(response => {
      if (!response.ok) throw new Error('Sheep animation metadata is unavailable');
      return response.json();
    })
    .then(specs => Promise.all(specs.map(async spec => {
      const image = await loadImage(new URL(spec.id + '.png', ASSET_DIR));
      return makeWalker(spec, image);
    })))
    .then(loaded => { walkers = loaded; })
    .catch(error => console.warn('Sheep followers are unavailable', error));

  function updateWalker(walker, target, dt, camera) {
    if (walker.distance === undefined) walker.distance = target;
    const speed = FOLLOW_SPEED * walker.pace;
    const step = Math.min(speed * dt, Math.max(0, target - walker.distance));
    walker.distance += step;

    projected.fromArray(sampleRoute(trail, lengths, walker.distance)).project(camera);
    walker.x = (projected.x * 0.5 + 0.5) * viewportWidth;
    walker.y = (0.5 - projected.y * 0.5) * viewportHeight;

    // Infer facing from the path tangent so panning the camera cannot turn the sheep.
    const before = Math.max(lengths[0], walker.distance - 0.18);
    const after = Math.min(lengths.at(-1), walker.distance + 0.18);
    previous.fromArray(sampleRoute(trail, lengths, before)).project(camera);
    projected.fromArray(sampleRoute(trail, lengths, after)).project(camera);
    if (Math.abs(projected.x - previous.x) > 0.00035) {
      walker.facing = Math.sign(projected.x - previous.x);
    }

    if (motion.matches) walker.clock = 0;
    else if (step > 0.0005) {
      walker.clock = (walker.clock + dt * 1000 * walker.pace) % walker.cycle;
    }
  }

  return {
    seed(points) {
      trail = points;
      lengths = Array.from(cumulative(points));
    },
    update(marker, camera, dt, visible, atExit=false) {
      if (!trail.length) return;
      const lastPoint = previous.fromArray(trail.at(-1));
      const travel = marker.distanceTo(lastPoint);
      if (travel > 0.0001) {
        trail.push(marker.toArray());
        lengths.push(lengths.at(-1) + travel);
      }
      layer.hidden = !visible || !walkers || !ctx;
      if (layer.hidden) return atExit;

      const width = innerWidth;
      const height = innerHeight;
      const ratio = Math.min(devicePixelRatio || 1, 2);
      if (width !== viewportWidth || height !== viewportHeight || ratio !== pixelRatio) {
        viewportWidth = width;
        viewportHeight = height;
        pixelRatio = ratio;
        layer.width = Math.round(width * ratio);
        layer.height = Math.round(height * ratio);
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      }

      const [lamb, ewe] = walkers;
      const front = lengths.at(-1);
      updateWalker(lamb, Math.max(lengths[0], front - (atExit ? 0 : LAMB_LAG)), dt, camera);
      updateWalker(ewe, Math.max(lengths[0], lamb.distance - (EWE_LAG - LAMB_LAG)), dt, camera);

      // Keep the corner behind the rear sheep for its projected facing.
      if (lengths.length > 256) {
        const oldest = lengths.findIndex(distance => distance >= ewe.distance - 1);
        if (oldest > 1) {
          trail.splice(0, oldest - 1);
          lengths.splice(0, oldest - 1);
        }
      }

      ctx.clearRect(0, 0, width, height);
      if (ewe.y <= lamb.y) {
        drawWalker(ctx, ewe, camera.zoom);
        drawWalker(ctx, lamb, camera.zoom);
      } else {
        drawWalker(ctx, lamb, camera.zoom);
        drawWalker(ctx, ewe, camera.zoom);
      }
      return atExit && front-lamb.distance<.08;
    },
  };
}
