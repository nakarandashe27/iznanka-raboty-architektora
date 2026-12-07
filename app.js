const preview = document.querySelector('.preview');
const stage = document.querySelector('.stage');
const slides = [...stage.querySelectorAll('.slide')];
const jump = document.querySelector('#jump');
const prev = document.querySelector('#prev');
const next = document.querySelector('#next');
const fullscreenButton = document.querySelector('#fullscreen');
const slideStatus = document.querySelector('#slide-status');
const headings = slides.map(slide => slide.querySelector('h1,h2'));
const waveContainers = '.speaker-profile, .interlude, #questions, #replay';
const headerTemplate = document.querySelector('#slide-header');
for (const slide of slides.slice(1)) {
  const header = headerTemplate.content.firstElementChild.cloneNode(true);
  const sectionName = slide.querySelector(':scope > .slide-section-name');
  if (sectionName) header.prepend(sectionName);
  slide.prepend(header);
}
const slideWave = createSlideTransition(stage);

stage.querySelectorAll(waveContainers).forEach(slide => {
  const canvas = document.createElement('canvas');
  canvas.className = 'sea';
  canvas.dataset.wave = '';
  canvas.setAttribute('aria-hidden', 'true');
  slide.prepend(canvas);
});
const waves = [...stage.querySelectorAll('[data-wave]')].map(createWave);

headings.forEach((heading, index) => {
  heading.tabIndex = -1;
  const copy = heading.cloneNode(true);
  copy.querySelectorAll('br').forEach(lineBreak => lineBreak.replaceWith(' '));
  const title = heading.getAttribute('aria-label') || copy.textContent.replace(/\s+/g, ' ').trim();
  jump.add(new Option(`${index + 1} / ${slides.length} · ${title}`, slides[index].id));
});

let current = -1;
function showSlide(index) {
  if (index === current) return;
  slideWave.finish();
  const previous = slides[current];
  const incoming = slides[index];
  const fromRight = index > current;
  const animate = previous && slideWave.enabled();
  const restoreFocus = previous?.contains(document.activeElement);
  const releasePrevious = () => stopPlayback.get(previous)?.forEach(stop => stop());
  document.querySelector('#demo-view[open]')?.close();
  if (animate) previous.querySelectorAll('video').forEach(video => video.pause());
  else releasePrevious();
  slides.forEach(slide => { slide.hidden = slide !== incoming && !(animate && slide === previous); });
  current = index;
  jump.selectedIndex = index;
  prev.disabled = index === 0;
  next.disabled = index === slides.length - 1;
  slideStatus.textContent = `Слайд ${jump.options[index].text}`;
  if (restoreFocus) headings[index].focus({ preventScroll: true });
  if (matchMedia('(max-width: 650px) and (orientation: portrait)').matches) window.scrollTo(0, 0);
  if (animate) slideWave.play(previous, incoming, fromRight, releasePrevious);
  waves.forEach(wave => wave.sync());
}

function readHash() {
  const index = slides.findIndex(slide => `#${slide.id}` === location.hash);
  showSlide(Math.max(0, index));
}

function selectSlide(index) {
  const target = Math.max(0, Math.min(slides.length - 1, index));
  if (target !== current) location.hash = slides[target].id;
}

async function fullscreen() {
  if (!document.fullscreenEnabled) return;
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await preview.requestFullscreen();
    // Let keyboard presentation shortcuts work after entering via the toolbar.
    headings[current].focus({ preventScroll: true });
  } catch {
    slideStatus.textContent = 'Не удалось переключить полноэкранный режим.';
  }
}

window.addEventListener('hashchange', readHash);
jump.addEventListener('change', () => selectSlide(jump.selectedIndex));
prev.addEventListener('click', () => selectSlide(current - 1));
next.addEventListener('click', () => selectSlide(current + 1));
fullscreenButton.addEventListener('click', fullscreen);
fullscreenButton.disabled = !document.fullscreenEnabled;
document.addEventListener('fullscreenchange', () => {
  fullscreenButton.textContent = document.fullscreenElement ? 'Выйти из полного экрана' : 'Полный экран';
});
document.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest?.('input, textarea, [contenteditable], dialog')) return;
  const key = event.key.toLowerCase();
  if (key === 'f' || key === 'а') {
    event.preventDefault();
    if (!event.repeat) fullscreen();
  }
  if (event.target.closest?.('video, select')) return;
  if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
    event.preventDefault();
    selectSlide(current + (event.key === 'ArrowRight' ? 1 : -1));
  }
});

function connectMovie(movie) {
  const video = movie.querySelector('video');
  const play = movie.querySelector('.play');
  const strip = movie.closest('.reel-strip');
  const source = video.getAttribute('src');
  const message = document.createElement('p');
  message.className = 'media-status';
  message.setAttribute('role', 'status');
  message.hidden = true;
  movie.after(message);
  let resumeAt = 0;
  let attempt = 0;

  if (strip) video.addEventListener('play', () => {
    strip.querySelectorAll('video').forEach(other => {
      if (other !== video && !other.paused) other.pause();
    });
  });

  video.addEventListener('click', () => {
    if (!play.hidden) play.click();
  });

  play.addEventListener('click', async () => {
    const request = ++attempt;
    message.hidden = true;
    if (!video.hasAttribute('src')) {
      video.src = source;
      if (resumeAt) video.currentTime = resumeAt;
    }
    video.controls = true;
    play.hidden = true;
    try {
      await video.play();
      if (request === attempt) video.focus();
    } catch (error) {
      if (request !== attempt) return;
      video.controls = false;
      play.hidden = false;
      if (error.name === 'AbortError') return;
      message.textContent = 'Не удалось воспроизвести видео. Нажмите кнопку, чтобы повторить.';
      message.hidden = false;
      video.load();
      play.focus();
    }
  });

  return () => {
    if (!video.controls) return;
    attempt++;
    if (video.readyState) resumeAt = video.currentTime;
    video.pause();
    // Close the inactive video's connection and release its decoder.
    video.removeAttribute('src');
    video.load();
    video.controls = false;
    play.hidden = false;
  };
}

const stopPlayback = new Map(slides.map(slide => [slide, [...slide.querySelectorAll('.movie')].map(connectMovie)]));

readHash();
