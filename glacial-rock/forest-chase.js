import * as THREE from './vendor/three.module.js';
import {cumulative, sampleRoute} from './route.js';

const ASSETS = new URL('./assets/chase/', import.meta.url);
const ROAD_ENTRY = 35;
const DEER_SPEED = 6.9;
const WOLF_SPEED = 8.8;
const CHASE_GAP = 6;
// Both animals emerge from the green pine beside the discovery button.
const APPROACH = [
  [99.2, -67.7, 21.369],
  [98.9, -68.25, 21.248],
  [97.5, -70.6, 20.695],
  [94.8, -72, 19.979],
  [91.8, -75, 19.071],
  [88.2, -78, 18.184],
  [86.7, -79.9, 17.821],
];

function createRunner(scene, texture, spec, width, speed, delay) {
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: texture,
    alphaTest: 0.16,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.center.set(0.5, 0);
  sprite.scale.set(width, width * spec.height / spec.width, 1);
  sprite.visible = false;
  scene.add(sprite);

  return {sprite, texture, spec, speed, delay, facing: -1, seen: false, exited: false, cycle: spec.frameMs.reduce((a, b) => a + b, 0)};
}

export function createForestChase({scene, camera, data, toWorld, canStart, onDiscover}) {
  const [leftTree, rightTree] = ['用户松树_041_', '用户松树_079_'].map(prefix =>
    data.objects.find(object => object.name.startsWith(prefix)).matrix.slice(12, 15));
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'forest-chase-button';
  button.textContent = '发现小鹿';
  button.hidden = true;
  const status = document.createElement('span');
  status.className = 'sr-only';
  status.id = 'forest-chase-status';
  status.setAttribute('role', 'status');
  document.body.append(button, status);

  const main = data.paths.main;
  const points = [...APPROACH, ...main.slice(ROAD_ENTRY)];
  const lengths = cumulative(points);
  const approachLength = lengths[APPROACH.length];
  const routeEnd = lengths.at(-1);
  const roadLength = routeEnd - approachLength;
  const wolfDelay = approachLength / DEER_SPEED + 0.3;
  const buttonAnchor = toWorld(leftTree).lerp(toWorld(rightTree), 0.5);
  buttonAnchor.y += 3.5;
  const projected = new THREE.Vector3();
  const nextPoint = new THREE.Vector3();
  let runners;
  let chase;

  const loader = new THREE.TextureLoader();
  fetch(new URL('sprites.json', ASSETS))
    .then(response => {
      if (!response.ok) throw new Error('Forest chase metadata is unavailable');
      return response.json();
    })
    .then(async specs => {
      const [deer, wolf] = await Promise.all(['deer', 'wolf'].map(name =>
        loader.loadAsync(new URL(name + '.png', ASSETS).href)));
      runners = [
        createRunner(scene, deer, specs.deer, 4.1, DEER_SPEED, 0),
        createRunner(scene, wolf, specs.wolf, 3.65, WOLF_SPEED, wolfDelay),
      ];
    })
    .catch(error => console.warn('Forest chase is unavailable', error));

  button.addEventListener('click', () => {
    if (!runners || chase || !canStart()) return;
    chase = {elapsed: 0, phase: 0};
    for (const runner of runners) {
      runner.facing = -1;
      runner.seen = false;
      runner.exited = false;
    }
    button.hidden = true;
    status.textContent = '小鹿从树后跑了出来';
    onDiscover();
  });

  function routeDistance(distance) {
    if (distance <= routeEnd) return distance;
    // If the camera follows to the road's end, turn back along the same road.
    const progress = (distance - approachLength) % (roadLength * 2);
    return approachLength + Math.min(progress, roadLength * 2 - progress);
  }

  function updateRunner(runner, visible, distance) {
    const runTime = chase.elapsed - runner.delay;
    if (runner.exited || runTime < 0) return;

    runner.sprite.position.copy(toWorld(sampleRoute(points, lengths, routeDistance(distance))));
    runner.sprite.position.y += 0.08;
    projected.copy(runner.sprite.position).project(camera);
    // The bottom-centered sprite faces the orthographic camera. Retire it only
    // after its entire silhouette has cleared the viewport.
    const halfWidth = runner.sprite.scale.x * camera.zoom / (camera.right - camera.left);
    const height = 2 * runner.sprite.scale.y * camera.zoom / (camera.top - camera.bottom);
    const inFrame = projected.x + halfWidth >= -1 && projected.x - halfWidth <= 1 &&
      projected.y + height >= -1 && projected.y <= 1;
    runner.seen ||= inFrame;
    runner.exited = !inFrame && distance >= approachLength && (runner.seen || distance >= routeEnd);
    runner.sprite.visible = visible && !runner.exited;
    if (!runner.sprite.visible) return;

    nextPoint.copy(toWorld(sampleRoute(points, lengths, routeDistance(distance + 0.35)))).project(camera);
    if (Math.abs(nextPoint.x - projected.x) > 0.0005) runner.facing = Math.sign(nextPoint.x - projected.x);

    const {texture, spec} = runner;
    let frame = 0;
    let time = runTime * 1000 % runner.cycle;
    while (frame < spec.frameMs.length - 1 && time >= spec.frameMs[frame]) time -= spec.frameMs[frame++];
    const flip = runner.facing > 0;
    texture.repeat.set((flip ? -1 : 1) / spec.columns, 1 / spec.rows);
    texture.offset.set((frame % spec.columns + (flip ? 1 : 0)) / spec.columns,
      (spec.rows - 1 - Math.floor(frame / spec.columns)) / spec.rows);
  }

  return {
    update(dt, visible) {
      if (chase) {
        // Keep the chase on its own clock even if the player stops on the path.
        chase.elapsed += dt;
        const [deer, wolf] = runners;
        const deerDistance = chase.elapsed * deer.speed;
        const wolfDistance = Math.min((chase.elapsed - wolf.delay) * wolf.speed, deerDistance - CHASE_GAP);
        updateRunner(deer, visible, deerDistance);
        updateRunner(wolf, visible, wolfDistance);
        if (chase.phase === 0 && chase.elapsed >= wolfDelay) {
          chase.phase = 1;
          status.textContent = '小鹿跑上了步道，蓝狼从树后追了出去';
        }
        if (chase.phase === 1 && chase.elapsed >= wolfDelay + approachLength / WOLF_SPEED) {
          chase.phase = 2;
          status.textContent = '小鹿和蓝狼沿着步道追逐';
        }
        if (deer.exited && wolf.exited) {
          chase = undefined;
          status.textContent = '小鹿和蓝狼跑远了';
        }
      }
      projected.copy(buttonAnchor).project(camera);
      button.hidden = !visible || !canStart() || !runners || !!chase || Math.abs(projected.x) > 0.9 || Math.abs(projected.y) > 0.9;
      if (!button.hidden) {
        button.style.left = (projected.x * 0.5 + 0.5) * innerWidth + 'px';
        button.style.top = (0.5 - projected.y * 0.5) * innerHeight + 'px';
      }
    },
  };
}
