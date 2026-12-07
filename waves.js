// A fingertip applies pressure to a patch of the surface. Neighbouring
// patches share the displacement; damping lets the wake settle after release.
function createWaterSurface() {
  const cell = 25;
  const cols = 65, rows = 37;
  const height = new Float32Array(cols * rows);
  const velocity = new Float32Array(height.length);
  const step = 1 / 120;
  const spread = (215 / cell) ** 2;
  const radius = 245;
  let active = false, remainder = 0, pressure = 0, timeLeft = 0;
  let x = 0, y = 0, targetX = 0, targetY = 0;

  function touch(px, py) {
    if (!active || (timeLeft <= 0 && pressure < .015)) {
      x = px;
      y = py;
    }
    active = true;
    targetX = px;
    targetY = py;
    timeLeft = .28;
  }

  function release() {
    // Keep very short taps perceptible even between two paint frames.
    timeLeft = Math.min(timeLeft, .075);
  }

  function advance(dt) {
    if (!active) return;
    remainder += dt;
    while (remainder >= step) {
      remainder -= step;
      const follow = 1 - Math.exp(-step / .085);
      x += (targetX - x) * follow;
      y += (targetY - y) * follow;
      const touching = timeLeft > 0;
      timeLeft -= step;
      pressure += ((touching ? 1 : 0) - pressure) *
        (1 - Math.exp(-step / (touching ? .12 : .32)));

      for (let j = 0; j < rows; j++) {
        const dy = (j * cell - y) / radius;
        for (let i = 0; i < cols; i++) {
          const k = j * cols + i;
          const h = height[k];
          const curvature = (i ? height[k - 1] - h : 0)
            + (i + 1 < cols ? height[k + 1] - h : 0)
            + (j ? height[k - cols] - h : 0)
            + (j + 1 < rows ? height[k + cols] - h : 0);
          const dx = (i * cell - x) / radius;
          const weight = Math.max(0, 1 - dx * dx - dy * dy);
          const force = 700 * pressure * weight * weight;
          velocity[k] += step * (spread * curvature - 7 * h - 3.7 * velocity[k] + force);
        }
      }
      for (let k = 0; k < height.length; k++) height[k] += velocity[k] * step;
      if (timeLeft < -6) { reset(); break; }
    }
  }

  function heightAt(px, py) {
    if (!active) return 0;
    const gx = Math.max(0, Math.min(cols - 1, px / cell));
    const gy = Math.max(0, Math.min(rows - 1, py / cell));
    const i = Math.min(cols - 2, Math.floor(gx)), j = Math.min(rows - 2, Math.floor(gy));
    const k = j * cols + i;
    const u = gx - i, v = gy - j;
    // A shallow contact depression follows the fingertip while the grid
    // carries the slower wake. Both use the same eased pressure and position.
    const contact = Math.max(0, 1 - ((px - x) ** 2 + (py - y) ** 2) / radius ** 2);
    return 16 * pressure * contact * contact
      + (height[k] * (1 - u) + height[k + 1] * u) * (1 - v)
      + (height[k + cols] * (1 - u) + height[k + cols + 1] * u) * v;
  }

  function reset() {
    active = false;
    pressure = timeLeft = remainder = 0;
    height.fill(0);
    velocity.fill(0);
  }

  return { touch, release, advance, heightAt, reset };
}

// Draw the ASCII field in the same coordinates as the water model.
function createWave(canvas) {
  const slide = canvas.closest('.slide');
  const task = slide.classList.contains('task-slide');
  const rows = task ? 24 : 31;
  const columns = task ? 75 : 112;
  const glyphSize = task ? 36 : 22;
  const ctx = canvas.getContext('2d');
  const water = createWaterSurface();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const atlas = document.createElement('canvas');
  const glyphs = ['/', '\\', '=', '+'];
  const toneCount = 8;
  const tile = 32;
  atlas.width = glyphs.length * tile;
  atlas.height = toneCount * tile;
  const ink = atlas.getContext('2d');
  ink.fillStyle = getComputedStyle(slide).getPropertyValue(task ? '--accent-orange' : '--wave-blue');
  ink.font = '650 24px Consolas, monospace';
  ink.textAlign = 'center';
  ink.textBaseline = 'middle';
  for (let tone = 0; tone < toneCount; tone++) {
    ink.globalAlpha = .14 + tone * (task ? .09 : .052);
    glyphs.forEach((glyph, i) => ink.fillText(glyph, (i + .5) * tile, (tone + .5) * tile));
  }

  let frame = 0;
  let lastFrame = 0;
  let time = 0;

  function paint() {
    ctx.clearRect(0, 0, 1600, 900);
    for (let row = 0; row < rows; row++) {
      const depth = row / (rows - 1);
      for (let column = 0; column < columns; column++) {
        const progress = column / (columns - 6);
        const phase = progress * 5.4 + depth * 4.65 + time * .24;
        const slope = Math.cos(phase);
        const x = progress * 1690 - 57 + 51 * Math.sin(phase);
        const y = task
          ? 735 - 100 * Math.cos((progress - .5) * 7) + Math.sin(phase) * 59 + depth * 176
          : 665 + Math.sin(phase) * (105 + 32 * Math.sin(progress * 3.8)) + depth * 166 - 183 * progress;
        const bend = water.heightAt(x, y);
        const glyph = task && (column + row * 3) % 11 === 0 ? 3 : Math.abs(slope) < .20 ? 2 : slope > 0 ? 1 : 0;
        const tone = Math.round((.5 + .5 * Math.cos(phase + .7)) * (toneCount - 1));
        ctx.drawImage(atlas, glyph * tile, tone * tile, tile, tile,
          x - glyphSize / 2 - bend * .32, y - glyphSize / 2 + bend, glyphSize, glyphSize);
      }
    }
  }

  function resize() {
    if (slide.hidden || slide.inert || document.hidden) return;
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const scale = Math.min(devicePixelRatio, 1.5);
    canvas.width = Math.max(1, Math.round(bounds.width * scale));
    canvas.height = Math.max(1, Math.round(bounds.height * scale));
    ctx.setTransform(canvas.width / 1600, 0, 0, canvas.height / 900, 0, 0);
    paint();
  }

  function loop(now) {
    const elapsed = Math.min(.05, (now - lastFrame) / 1000);
    lastFrame = now;
    time += elapsed;
    water.advance(elapsed);
    paint();
    frame = requestAnimationFrame(loop);
  }

  function sync() {
    cancelAnimationFrame(frame);
    water.reset();
    if (slide.hidden || slide.inert || document.hidden) return;
    if (reduced.matches) time = 0;
    resize();
    lastFrame = performance.now();
    if (!reduced.matches) frame = requestAnimationFrame(loop);
  }

  function disturb(event) {
    if (reduced.matches) return;
    const bounds = canvas.getBoundingClientRect();
    const x = (event.clientX - bounds.left) * 1600 / bounds.width;
    const y = (event.clientY - bounds.top) * 900 / bounds.height;
    water.touch(x, y);
  }

  slide.addEventListener('pointermove', disturb);
  slide.addEventListener('pointerdown', disturb);
  for (const event of ['pointerleave', 'pointerup', 'pointercancel']) {
    slide.addEventListener(event, water.release);
  }
  new ResizeObserver(resize).observe(canvas);
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);
  return { sync };
}

function createSlideTransition(stage) {
  const canvas = document.createElement('canvas');
  canvas.className = 'slide-wave';
  canvas.hidden = true;
  canvas.setAttribute('aria-hidden', 'true');
  stage.append(canvas);
  const ctx = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const width = 1440;
  const height = 810;
  const duration = 720;
  const tile = 30;
  const symbols = ['/', '\\', '=', '+'];
  const glyphs = document.createElement('canvas');
  glyphs.width = symbols.length * tile;
  glyphs.height = 2 * tile;
  const ink = glyphs.getContext('2d');
  if (ink) {
    ink.font = '650 22px Consolas, monospace';
    ink.textAlign = 'center';
    ink.textBaseline = 'middle';
    ['#6ea9ef', '#ffdead'].forEach((color, band) => {
      ink.fillStyle = color;
      symbols.forEach((symbol, i) => ink.fillText(symbol, (i + .5) * tile, (band + .5) * tile));
    });
  }
  let clear = null;
  let frame = 0;
  let deadline = 0;

  function finish() {
    if (!clear) return;
    cancelAnimationFrame(frame);
    clearTimeout(deadline);
    canvas.hidden = true;
    clear();
    clear = null;
  }

  function play(outgoing, incoming, backwards, onFinish) {
    outgoing.classList.add('is-outgoing');
    outgoing.inert = true;
    incoming.classList.add('is-incoming');
    canvas.hidden = false;
    const bounds = canvas.getBoundingClientRect();
    const scale = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.max(1, Math.round(bounds.width * scale));
    canvas.height = Math.max(1, Math.round(bounds.height * scale));
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);

    clear = () => {
      outgoing.hidden = true;
      outgoing.inert = false;
      outgoing.classList.remove('is-outgoing');
      incoming.classList.remove('is-incoming');
      incoming.style.removeProperty('clip-path');
      onFinish();
    };

    const start = performance.now();
    const direction = backwards ? -1 : 1;

    function render(now) {
      const progress = Math.max(0, (now - start) / duration);
      if (progress >= 1) return finish();
      const sweep = 1 - (1 - progress) ** 1.45;
      const strength = Math.sin(Math.PI * progress) ** .68;
      const head = -100 + (width + 200) * sweep;
      const spread = 112 + 80 * strength;
      const edge = y => head + strength * (89 * Math.sin(y / 148 + progress * 3.2) + 32 * Math.sin(y / 66 - progress * 4));
      const screenX = x => backwards ? width - x : x;
      const anchor = backwards ? 100 : 0;
      const points = [`${anchor}% 0%`];
      for (let row = 0; row <= 36; row++) {
        const x = screenX(edge(height * row / 36));
        points.push(`${Math.max(0, Math.min(100, x / width * 100))}% ${row / 36 * 100}%`);
      }
      points.push(`${anchor}% 100%`);
      incoming.style.clipPath = `polygon(${points.join(', ')})`;

      ctx.clearRect(0, 0, width, height);
      // The leading edge carries a bright crest while the ASCII field trails behind it.
      for (let y = -8; y <= height + 12; y += 12) {
        const x = screenX(edge(y));
        const wash = ctx.createLinearGradient(x - direction * spread, y, x + direction * spread * .42, y);
        wash.addColorStop(0, 'transparent');
        wash.addColorStop(.59, `rgb(24 20 31 / ${.66 * strength})`);
        wash.addColorStop(.73, `rgb(255 148 49 / ${.8 * strength})`);
        wash.addColorStop(.88, `rgb(255 215 160 / ${.26 * strength})`);
        wash.addColorStop(1, 'transparent');
        ctx.fillStyle = wash;
        ctx.fillRect(x - (backwards ? spread * .42 : spread), y, spread * 1.42, 13);
      }

      for (let row = 0; row < 53; row++) {
        const y = row * 16 - 12;
        const slope = edge(y + 1) - edge(y - 1);
        for (let strand = 0; strand < 17; strand++) {
          const across = (strand - 11.5) / 11.5;
          const ripple = Math.sin(row * .31 + strand * .8 - progress * 11);
          const x = screenX(edge(y) + across * spread + across * 13 * ripple);
          const alpha = strength * (1 - Math.abs(across) * .78) * (.49 + .45 * (ripple + 1) / 2);
          const symbol = (row + strand * 2) % 12 === 0 ? 3 : Math.abs(slope) < .35 ? 2 : slope * direction > 0 ? 1 : 0;
          ctx.globalAlpha = alpha;
          ctx.drawImage(glyphs, symbol * tile, across < -.25 ? 0 : tile, tile, tile,
            x - tile / 2, y + across * 7 * ripple - tile / 2, tile, tile);
        }
      }
      ctx.globalAlpha = 1;
      frame = requestAnimationFrame(render);
    }

    deadline = setTimeout(finish, duration + 120);
    render(start);
  }

  reduced.addEventListener('change', finish);
  document.addEventListener('visibilitychange', () => { if (document.hidden) finish(); });
  return { enabled: () => !!ctx && !!ink && !reduced.matches && !document.hidden, play, finish };
}
