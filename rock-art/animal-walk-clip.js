import * as THREE from './vendor/three.module.js';

const walkingArtScale = 1.12;

export async function loadWalkClip(spec) {
  const image = await new THREE.ImageLoader().loadAsync(spec.image);
  const atlas = document.createElement('canvas');
  atlas.width = image.width;
  atlas.height = image.height;
  const context = atlas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  const frameData = context.getImageData(0, 0, atlas.width, atlas.height);
  const pixels = frameData.data;
  for (let i = 0; i < pixels.length; i += 4) {
    const green = pixels[i + 1];
    if (green > Math.max(pixels[i], pixels[i + 2]) + 55) pixels[i + 3] = 0;
  }
  context.putImageData(frameData, 0, 0);

  const texture = new THREE.CanvasTexture(atlas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture, transparent: true, alphaTest: 0.2, depthWrite: false, toneMapped: false,
  }));
  const [left, top, right, bottom] = spec.bounds;
  const artWidth = right - left;
  const artHeight = bottom - top;
  const height = spec.height * walkingArtScale;
  sprite.center.set(0.5, 0);
  sprite.scale.set(height * artWidth / artHeight, height, 1);

  let total = 0;
  const frameEnds = spec.durations.map(duration => total += duration);
  let lastFrame = -1;
  let lastFacingRight;
  let phase = 0;
  let facingRight = false;
  function showFrame(phase, facingRight) {
    const frame = frameEnds.findIndex(end => end > phase * total);
    if (frame === lastFrame && facingRight === lastFacingRight) return;
    lastFrame = frame;
    lastFacingRight = facingRight;
    const column = frame % spec.columns;
    const row = Math.floor(frame / spec.columns);
    const edge = facingRight ? right : left;
    texture.repeat.set((facingRight ? -artWidth : artWidth) / atlas.width, artHeight / atlas.height);
    texture.offset.set(
      (column * spec.frameWidth + edge) / atlas.width,
      1 - (row * spec.frameHeight + bottom) / atlas.height,
    );
  }
  showFrame(0, false);
  function walk(advance, sideways) {
    if (Math.abs(sideways) > 0.035) facingRight = sideways > 0;
    phase = (phase + advance * spec.cyclePerMeter) % 1;
    showFrame(phase, facingRight);
  }
  return { ...spec, sprite, walk };
}
