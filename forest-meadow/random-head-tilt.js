// Call after AnimationMixer.update(); morph correctives keep blinking attached.
export function createRandomHeadTilt(model) {
  const meshes = [];
  model.traverse(o => {
    if (o.morphTargetDictionary?.Head_tilt_left !== undefined) meshes.push(o);
  });
  if (!meshes.length) throw new Error('模型缺少松鸡歪头形变');
  let wait = 1 + Math.random() * 2, elapsed = 0, active = false;
  let left = true, amount = 0, hold = 0;
  const smooth = v => {v = Math.max(0, Math.min(1, v)); return v*v*(3-2*v);};
  return delta => {
    elapsed += Math.max(0, delta);
    if (!active && elapsed >= wait) {
      active = true; elapsed = 0; left = Math.random() < .5;
      amount = .45 + Math.random() * .55; hold = .2 + Math.random() * .55;
    }
    let value = 0;
    if (active) {
      value = amount * smooth(elapsed / .28) * (1 - smooth((elapsed - .28 - hold) / .42));
      if (elapsed >= .70 + hold) {
        active = false; elapsed = 0; wait = 1.2 + Math.random() * 3.5;
      }
    }
    for (const mesh of meshes) {
      const d = mesh.morphTargetDictionary, w = mesh.morphTargetInfluences;
      for (const side of ['left','right']) {
        const pose = 'Head_tilt_' + side;
        w[d[pose]] = (side === 'left') === left ? value : 0;
        const correction = d['Blink_with_' + pose];
        if (correction !== undefined) w[correction] = w[d[pose]] * (w[d.Blink] || 0);
      }
    }
  };
}
