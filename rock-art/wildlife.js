import * as THREE from './vendor/three.module.js';
import {loadWalkClip} from './animal-walk-clip.js';
import {cumulative,sampleRoute} from './route.js';

const triggerRadius = 2.6;

export async function addWildlife(scene, encounters, clips, toWorld) {
  const events = await Promise.all(encounters.map(async encounter => {
    const trail = cumulative(encounter.path);
    const animals = await Promise.all(encounter.animals.map(async spec => {
      const actor = await loadWalkClip({ ...clips[spec.clip], ...spec });
      actor.sprite.visible = false;
      scene.add(actor.sprite);
      return { ...actor, distance: 0 };
    }));
    return { ...encounter, trigger: toWorld(encounter.trigger), trail, animals, elapsed: null };
  }));

  const cameraRight = new THREE.Vector3();
  const direction = new THREE.Vector3();
  return (leaderPosition, dt, camera) => {
    cameraRight.setFromMatrixColumn(camera.matrixWorld, 0);
    for (const event of events) {
      if (event.elapsed === null) {
        if (leaderPosition.distanceToSquared(event.trigger) > triggerRadius ** 2) continue;
        event.elapsed = 0;
      }
      event.elapsed += dt;
      const length = event.trail.at(-1);
      for (const [index, animal] of event.animals.entries()) {
        const walkTime = event.elapsed - animal.delay;
        if (walkTime < 0) continue;

        const limit = animal.minimumGap
          ? event.animals[index - 1].distance - animal.minimumGap
          : length;
        const distance = Math.max(0, Math.min(walkTime * animal.speed, limit));
        const advance = distance - animal.distance;
        if (advance <= 0) continue;

        const position = toWorld(sampleRoute(event.path, event.trail, distance));
        const ahead = toWorld(sampleRoute(event.path, event.trail, distance + 0.3));
        direction.subVectors(ahead, position);
        animal.sprite.position.copy(position);
        animal.sprite.material.opacity = THREE.MathUtils.smoothstep(distance, 0.05, 1.25);
        animal.sprite.visible = true;
        animal.walk(advance, direction.dot(cameraRight));
        animal.distance = distance;
      }
    }
  };
}
