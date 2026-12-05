const views = new Map([
  ['cover', './intro/cover.html?v=entry-fast-20261206'],
  ['map', './forest-meadow/'],
  ['journey', './journey.html'],
  ['rock-closeup', './rock-art/closeup/'],
]);

const frame = document.querySelector('#site-view');
const entrance = document.querySelector('#enter-map');
const music = document.querySelector('#journey-music');
const musicToggle = document.querySelector('#music-toggle');
let manuallyPaused = false;

function playMusic() {
  music.play().catch(syncMusicButton);
}

function syncMusicButton() {
  const playing = !music.paused && !music.error;
  const label = playing ? '暂停背景音乐' : '播放背景音乐';
  musicToggle.dataset.playing = String(playing);
  musicToggle.setAttribute('aria-label', label);
  musicToggle.title = label;
}

for (const event of ['play', 'pause', 'error']) music.addEventListener(event, syncMusicButton);
musicToggle.addEventListener('click', () => {
  manuallyPaused = !music.paused;
  if (manuallyPaused) music.pause();
  else playMusic();
});
entrance.addEventListener('click', event => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (!manuallyPaused) playMusic();
});

const cover = new URL(views.get('cover'), import.meta.url);
const params = new URLSearchParams(location.search);
const view = params.get('view');
params.delete('view');
const initial = new URL(views.get(view) ?? cover, import.meta.url);
if (initial.pathname !== cover.pathname) initial.search = params;
entrance.hidden = initial.pathname !== cover.pathname;
frame.addEventListener('load', () => {
  // Browser back can return the frame to the cover without unloading the music.
  const page = frame.contentDocument;
  if (!page || page.URL === 'about:blank') return;
  entrance.hidden = new URL(page.URL).pathname !== cover.pathname;
  frame.title = page.title || '寻岩手记';
  if (entrance.hidden) frame.focus();
});
frame.src = initial;
playMusic();
