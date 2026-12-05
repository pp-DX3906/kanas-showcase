const clamp = value => Math.min(Math.max(value, 0), 1);

function ease(value) {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
}

export function playJourneyEnding(source, deerCenter, setDeerGlow, reducedMotion) {
  const iris = document.querySelector('#journey-iris');
  const credits = document.querySelector('#journey-credits');
  const page = document.documentElement;
  const hold = 3;
  const closing = reducedMotion ? 0.24 : 2.25;
  const circleHold = reducedMotion ? 0.35 : 0.85;
  const extinguish = reducedMotion ? 0.20 : 0.62;
  const shut = reducedMotion ? 0.20 : 0.52;
  const blackPause = 0.40;
  const darkenAt = closing + circleHold;
  const shutAt = darkenAt + extinguish;
  const blackAt = shutAt + shut;
  let openRadius, deerRadius;
  let lastFrame, elapsed = 0;
  let deerGlow = 1;

  function measureIris() {
    const frame = source.getBoundingClientRect();
    const scale = frame.width / source.naturalWidth;
    const x = frame.left + deerCenter[0] * scale;
    const y = frame.top + deerCenter[1] * scale;
    openRadius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 10;
    deerRadius = Math.min(107 * scale, Math.min(innerWidth, innerHeight) * 0.38);
    iris.style.setProperty('--iris-x', `${x}px`);
    iris.style.setProperty('--iris-y', `${y}px`);
  }

  function frame(now) {
    if (lastFrame !== undefined && !document.hidden) elapsed += Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    if (elapsed < hold) {
      requestAnimationFrame(frame);
      return;
    }
    if (iris.hidden) {
      measureIris();
      addEventListener('resize', measureIris);
      iris.hidden = false;
      page.classList.add('journey-closing');
    }

    const time = elapsed - hold;
    const phase = time < closing ? 'closing'
      : time < darkenAt ? 'deer'
      : time < shutAt ? 'extinguishing'
      : time < blackAt ? 'shutting'
      : 'black';
    if (iris.dataset.phase !== phase) iris.dataset.phase = phase;
    if (time < blackAt) {
      const radius = time < closing
        ? openRadius + (deerRadius - openRadius) * ease(time / closing)
        : deerRadius * (1 - ease((time - shutAt) / shut));
      iris.style.setProperty('--iris-radius', `${radius}px`);
      const glow = 1 - ease((time - darkenAt) / extinguish);
      if (glow !== deerGlow) {
        deerGlow = glow;
        setDeerGlow(glow);
      }
    }

    if (time < blackAt + blackPause) {
      requestAnimationFrame(frame);
    } else {
      removeEventListener('resize', measureIris);
      credits.hidden = false;
      page.classList.add('journey-credits-open');
    }
  }
  requestAnimationFrame(frame);
}
