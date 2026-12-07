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
    if (slide.hidden || document.hidden) return;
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
    if (slide.hidden || document.hidden) return;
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
