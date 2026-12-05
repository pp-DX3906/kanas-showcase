import * as THREE from './vendor/three.module.js';
import {loadWalkClip} from './animal-walk-clip.js';

function sampleTrail(trail, distance, target) {
  for (let i = trail.length - 1; i > 0; i--) {
    const before = trail[i - 1];
    if (distance >= before.distance) {
      const after = trail[i];
      const fraction = (distance - before.distance) / (after.distance - before.distance);
      return target.lerpVectors(before.position, after.position, Math.min(1, fraction));
    }
  }
  return target.copy(trail[0].position);
}

export async function addSheep(scene, route, startIndex, toWorld, clips) {
  const flock = await Promise.all([
    loadWalkClip({ ...clips.lamb, gap: 2.35, height: 1.13, topSpeed: 5.5, cyclePerMeter: 0.58 }),
    loadWalkClip({ ...clips.adult, gap: 5.10, height: 1.70, topSpeed: 4.9, cyclePerMeter: 0.50 }),
  ]);

  // Keep the latest stretch of the route the ring actually traveled, including turns.
  const trail = [{ position: toWorld(route[startIndex]), distance: 0 }];
  const seedLength = Math.max(...flock.map(sheep => sheep.gap)) + 0.25;
  for (let i = startIndex - 1; i >= 0 && trail[0].distance > -seedLength; i--) {
    const position = toWorld(route[i]);
    const next = trail[0];
    const segment = position.distanceTo(next.position);
    if (segment > 0) trail.unshift({ position, distance: next.distance - segment });
  }
  for (const sheep of flock) {
    sheep.distance = Math.max(trail[0].distance, -sheep.gap);
    scene.add(sheep.sprite);
  }

  const cameraRight = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const direction = new THREE.Vector3();
  let jump;

  function jumpToBoardwalk(placements) {
    return new Promise(resolve => {
      const actors = flock.map((sheep, index) => {
        const { takeoff, landing } = placements[index];
        const original = sheep.sprite.position.clone();
        const staged = original.distanceTo(takeoff) > 4.8;
        const runUp = staged ? takeoff.clone().add(new THREE.Vector3(-1.0, 0, 0.45)) : original;
        return {
          sheep, original, runUp, takeoff, landing, staged,
          scale: sheep.sprite.scale.clone(),
          delay: index * 0.20,
          height: index === 0 ? 1.45 : 1.75,
        };
      });
      jump = { actors, elapsed: 0, resolve, done: false };
    });
  }

  function resetJump() {
    if (!jump) return;
    for (const actor of jump.actors) {
      actor.sheep.sprite.position.copy(actor.original);
      actor.sheep.sprite.scale.copy(actor.scale);
      actor.sheep.sprite.material.opacity = 1;
    }
    jump = null;
  }

  function updateJump(dt) {
    if (jump.done) return;
    const approach = 0.38;
    const airborne = 0.54;
    const landingPause = 0.16;
    jump.elapsed += dt;
    for (const actor of jump.actors) {
      const { sheep, runUp, takeoff, landing, staged, scale, delay, height } = actor;
      const elapsed = Math.max(0, jump.elapsed - delay);
      const approachProgress = Math.min(1, elapsed / approach);
      const flightProgress = THREE.MathUtils.clamp((elapsed - approach) / airborne, 0, 1);
      const previous = ahead.copy(sheep.sprite.position);
      const p = sheep.sprite.position;
      if (elapsed < approach) p.lerpVectors(runUp, takeoff, approachProgress);
      else {
        p.lerpVectors(takeoff, landing, flightProgress);
        p.y += height * 4 * flightProgress * (1 - flightProgress);
      }
      if (staged) sheep.sprite.material.opacity = THREE.MathUtils.smoothstep(elapsed, 0, 0.23);
      const stretch = Math.sin(Math.PI * flightProgress) * 0.08;
      sheep.sprite.scale.set(scale.x * (1 - stretch / 2), scale.y * (1 + stretch), scale.z);
      direction.subVectors(landing, takeoff);
      const step = elapsed < approach ? p.distanceTo(previous) : 0;
      sheep.walk(staged && elapsed === 0 ? 0 : Math.min(step, 0.3), direction.dot(cameraRight));
    }
    if (jump.elapsed >= approach + airborne + jump.actors.at(-1).delay + landingPause) {
      jump.done = true;
      jump.resolve();
    }
  }

  function update(leaderPosition, dt, camera) {
    cameraRight.setFromMatrixColumn(camera.matrixWorld, 0);
    if (jump) {
      updateJump(dt);
      return;
    }
    let lead = trail.at(-1);
    const segment = leaderPosition.distanceTo(lead.position);
    if (segment > 0.0001) {
      lead = { position: leaderPosition.clone(), distance: lead.distance + segment };
      trail.push(lead);
    }
    for (const sheep of flock) {
      const remaining = Math.max(0, lead.distance - sheep.gap - sheep.distance);
      const advance = remaining < 0.003
        ? remaining
        : Math.min(remaining, sheep.topSpeed * dt, remaining * dt * 11);
      sheep.distance += advance;
      sampleTrail(trail, sheep.distance, sheep.sprite.position);
      sampleTrail(trail, sheep.distance + 0.25, ahead);
      direction.subVectors(ahead, sheep.sprite.position);
      sheep.walk(advance, direction.dot(cameraRight));
    }

    const rear = Math.min(...flock.map(sheep => sheep.distance));
    while (trail.length > 2 && trail[1].distance < rear - 0.25) trail.shift();
  }

  return { update, jumpToBoardwalk, resetJump };
}
