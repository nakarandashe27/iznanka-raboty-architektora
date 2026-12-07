const answerList = document.querySelector('.answer-list');
const replies = [
  'Начнём с небольшой задачи и понятного результата.',
  'Посмотрим, чем можно управлять и что выбирать самому.',
  'Сравним оба способа на реальном проекте.',
  'Разберём варианты работы в привычном софте.',
  'Какую следующую задачу вы хотели бы передать ИИ?'
];
answerList.addEventListener('click', event => {
  const choice = event.target.closest('button');
  if (!choice) return;
  const choices = [...answerList.children];
  choices.forEach(button => button.setAttribute('aria-pressed', String(button === choice)));
  document.querySelector('.question-prompt').textContent = replies[choices.indexOf(choice)];
});

const demo = document.querySelector('#demo-view');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
document.querySelectorAll('.view-choices').forEach(group => {
  group.addEventListener('click', event => {
    const choice = event.target.closest('[data-panel]');
    if (!choice || choice.getAttribute('aria-pressed') === 'true') return;
    group.querySelectorAll('[data-panel]').forEach(button => {
      const selected = button === choice;
      button.setAttribute('aria-pressed', String(selected));
      document.getElementById(button.dataset.panel).hidden = !selected;
    });
    const panel = document.getElementById(choice.dataset.panel);
    if (group.closest('.site-views') && !reduceMotion.matches) {
      panel.getAnimations().forEach(animation => animation.cancel());
      panel.animate([{ opacity: .58 }, { opacity: 1 }], { duration: 190, easing: 'ease-out' });
    }
  });
});
document.querySelectorAll('.inline-demo').forEach(button => {
  button.addEventListener('click', () => {
    const section = button.closest('.slide');
    const url = section.querySelector('.text-link').href;
    const title = 'Игра «ПРО РЕСТАВРАЦИЮ»';
    const frame = document.createElement('iframe');
    frame.title = title;
    frame.src = url;
    frame.allowFullscreen = true;
    demo.querySelector('strong').textContent = title;
    demo.querySelector('a').href = url;
    demo.append(frame);
    demo.showModal();
  });
});
demo.addEventListener('close', () => demo.querySelector('iframe')?.remove());

const finePointer = matchMedia('(any-hover: hover) and (any-pointer: fine)');
document.querySelectorAll('.route-list a, .resource-cards a').forEach(card => {
  const slide = card.closest('.slide');
  let bounds;
  let targetX = 0;
  let targetY = 0;
  let x = 0;
  let y = 0;
  let frame = 0;
  let previousTime = 0;

  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    bounds = null;
    targetX = targetY = x = y = 0;
    card.classList.remove('card-tilt');
    for (const name of ['--tilt-x', '--tilt-y', '--tilt-light-x', '--tilt-light-y']) card.style.removeProperty(name);
  }

  function animate(now) {
    if (slide.hidden || slide.inert || reduceMotion.matches) return reset();
    const follow = 1 - Math.exp(-Math.max(1, now - previousTime) / 53);
    previousTime = now;
    x += (targetX - x) * follow;
    y += (targetY - y) * follow;
    card.style.setProperty('--tilt-x', `${-y * 7}deg`);
    card.style.setProperty('--tilt-y', `${x * 9}deg`);
    card.style.setProperty('--tilt-light-x', `${(x + 1) * 50}%`);
    card.style.setProperty('--tilt-light-y', `${(y + 1) * 50}%`);
    if (Math.abs(targetX - x) + Math.abs(targetY - y) > .005) frame = requestAnimationFrame(animate);
    else if (!bounds) reset();
    else frame = 0;
  }

  function resume() {
    if (frame) return;
    previousTime = performance.now();
    frame = requestAnimationFrame(animate);
  }

  card.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' || reduceMotion.matches || !finePointer.matches) return;
    if (!bounds) {
      const box = card.getBoundingClientRect();
      bounds = { x: box.left + scrollX, y: box.top + scrollY, width: box.width, height: box.height };
      card.classList.add('card-tilt');
    }
    targetX = Math.max(-1, Math.min(1, (event.pageX - bounds.x) / bounds.width * 2 - 1));
    targetY = Math.max(-1, Math.min(1, (event.pageY - bounds.y) / bounds.height * 2 - 1));
    resume();
  });

  function settle() {
    if (!bounds) return;
    bounds = null;
    targetX = targetY = 0;
    resume();
  }

  card.addEventListener('pointerleave', settle);
  card.addEventListener('pointercancel', settle);
  window.addEventListener('hashchange', reset);
  reduceMotion.addEventListener('change', reset);
});
