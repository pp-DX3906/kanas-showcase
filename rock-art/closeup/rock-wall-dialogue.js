const introduction = [
  '终于，我们来到了这段旅程的终点——吐鲁克岩画。',
  '很久以前，生活在阿勒泰的先民用坚硬的工具敲凿、磨刻岩石，将熟悉的动物留在了岩壁上。',
  '这些看似简单的图案，记录着古人的狩猎、放牧生活，也承载着他们对自然的观察与想象。',
  '历经漫长岁月与风雨侵蚀，有些图案已经渐渐模糊，但我们依然能够辨认出许多熟悉的动物。',
  '它们就像一份留在石头上的古老生活记录，向今天的我们讲述着过去的故事。',
  '试着将鼠标移到这些发光的动物上，听听它们的故事吧！',
];

const stories = {
  lamb: {
    title: '小羊',
    text: '羊是古代游牧生活中重要的伙伴，为人们提供食物、毛皮和羊毛。岩壁上一只只小羊的身影，也让我们想起古时牧人赶着羊群穿行于山野间的日常。',
  },
  ibex: {
    title: '大角羊',
    text: '你注意到它夸张的羊角了吗？在阿勒泰的许多岩画中，古人会特意放大野羊弯曲的角，将真实的动物特征转化为富有美感的图案。',
  },
  cow: {
    title: '牛',
    text: '在阿勒泰的古老岩画中，牛既是猎人追逐的猎物，也是畜牧生活中的重要牲畜。从狩猎野牛到饲养家牛，人类与动物的关系也在漫长的岁月中逐渐改变。',
  },
  deer: {
    title: '鹿',
    text: '鹿是阿勒泰古代艺术中十分常见的形象，从岩画到草原上的鹿石，都能找到它的身影。舒展的身体与繁复的鹿角，不仅记录了古人眼中的动物，也寄托着他们对自然的想象。',
  },
  wolf: {
    title: '狼',
    text: '对古代牧人来说，狼是需要时刻警惕的山野邻居。岩画中狼与其他动物追逐的场景，记录着自然界的生存法则，也反映了古人与野生动物共处的生活。',
  },
};

function placeTarget(button, mark, source) {
  const xs = mark.map(([x]) => x);
  const ys = mark.map(([, y]) => y);
  const left = Math.min(...xs), top = Math.min(...ys);
  const width = Math.max(...xs) - left, height = Math.max(...ys) - top;
  const percent = (value, total) => `${100 * value / total}%`;
  button.style.left = percent(left, source.naturalWidth);
  button.style.top = percent(top, source.naturalHeight);
  button.style.width = percent(width, source.naturalWidth);
  button.style.height = percent(height, source.naturalHeight);
  const outline = mark.map(([x, y]) => `${percent(x - left, width)} ${percent(y - top, height)}`);
  button.style.clipPath = `polygon(${outline.join(', ')})`;
}

export function showRockWallDialogue(source, carvings, highlight, finish) {
  const panel = document.querySelector('#rock-dialogue');
  const title = document.querySelector('#rock-dialogue-title');
  const copy = document.querySelector('#rock-dialogue-copy');
  const actions = document.querySelector('#rock-dialogue-actions');
  const next = document.querySelector('#rock-dialogue-next');
  const targets = document.querySelector('#rock-targets');
  const controls = document.querySelector('#rock-explore-controls');
  const shortcuts = document.querySelector('#rock-shortcuts');
  const progress = document.querySelector('#rock-explore-progress');
  document.querySelector('#rock-dialogue-return').href = document.querySelector('#return-trail').href;

  const total = Object.keys(stories).length;
  const visited = new Set();
  let step = 0;
  let active;
  let visitTimer;
  let endingTimer;

  function end() {
    clearTimeout(visitTimer);
    document.removeEventListener('visibilitychange', scheduleEnding);
    controls.hidden = targets.hidden = panel.hidden = true;
    highlight(null);
    finish();
  }

  function scheduleEnding() {
    clearTimeout(endingTimer);
    if (visited.size === total && !document.hidden) endingTimer = setTimeout(end, 9500);
  }

  function markVisited(key) {
    if (visited.has(key)) return;
    visited.add(key);
    progress.textContent = `已查看 ${visited.size} / ${total}`;
    scheduleEnding();
  }

  function showStory(key, clip, confirmed = false) {
    clearTimeout(visitTimer);
    if (active !== key) {
      active = key;
      title.textContent = stories[key].title;
      copy.textContent = stories[key].text;
      panel.hidden = false;
      scheduleEnding();
    }
    highlight(clip);
    if (confirmed) markVisited(key);
    else visitTimer = setTimeout(() => markVisited(key), 500);
  }

  function addTarget(key, clip, mark) {
    const button = document.createElement('button');
    button.type = 'button';
    if (mark) {
      button.className = 'rock-target';
      button.setAttribute('aria-label', stories[key].title);
      button.addEventListener('pointerenter', event => {
        if (event.pointerType !== 'touch') showStory(key, clip);
      });
      button.addEventListener('pointerleave', () => clearTimeout(visitTimer));
      button.addEventListener('focus', () => showStory(key, clip));
      button.addEventListener('blur', () => clearTimeout(visitTimer));
      placeTarget(button, mark, source);
      targets.append(button);
    } else {
      button.textContent = stories[key].title;
      shortcuts.append(button);
    }
    button.addEventListener('click', () => showStory(key, clip, true));
  }

  function startExploring(event) {
    panel.hidden = actions.hidden = true;
    panel.classList.add('rock-story');
    progress.textContent = `已查看 0 / ${total}`;
    controls.hidden = targets.hidden = false;
    for (const { clip, mark } of carvings) addTarget(clip === 'adult' ? 'lamb' : clip, clip, mark);
    for (const key of Object.keys(stories)) addTarget(key, key);
    document.addEventListener('visibilitychange', scheduleEnding);
    if (event.detail === 0) {
      const firstAvailable = shortcuts.offsetWidth ? shortcuts.firstElementChild : targets.firstElementChild;
      firstAvailable.focus({ preventScroll: true });
    }
  }

  function showStep() {
    copy.textContent = introduction[step];
    next.textContent = step === introduction.length - 1 ? '开始探索' : '继续';
  }

  next.addEventListener('click', event => {
    step += 1;
    if (step < introduction.length) showStep();
    else startExploring(event);
  });

  showStep();
  panel.hidden = false;
}
