(() => {
  const canvas = document.querySelector('.cover-title');
  const caption = document.querySelector('.cover-name');
  const font = '850 200px Unbounded';
  const colors = getComputedStyle(canvas);
  const color = name => colors.getPropertyValue(name).trim();

  function surface(width, height) {
    const result = document.createElement('canvas');
    result.width = width;
    result.height = height;
    return result;
  }

  function setWord(ctx, word, x, y, width, height, ink) {
    ctx.save();
    ctx.font = font;
    const box = ctx.measureText(word);
    const scaleX = width / (box.actualBoundingBoxLeft + box.actualBoundingBoxRight);
    const scaleY = height / (box.actualBoundingBoxAscent + box.actualBoundingBoxDescent);
    ctx.translate(x, y);
    ctx.scale(scaleX, scaleY);
    ctx.fillStyle = ink;
    ctx.fillText(word, box.actualBoundingBoxLeft, box.actualBoundingBoxAscent);
    ctx.restore();
  }

  function printWord(word, width, height) {
    const mask = surface(width, height).getContext('2d', { willReadFrequently: true });
    const stamp = surface(width, height);
    const ctx = stamp.getContext('2d');
    const ink = color('--fold-ink');
    setWord(mask, word, 5, 6, width - 10, height - 12, ink);
    const pixels = mask.getImageData(0, 0, width, height).data;

    // Keep the letter silhouette visible even when individual glyphs are too small to resolve.
    ctx.globalAlpha = .46;
    ctx.drawImage(mask.canvas, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = ink;
    ctx.font = 'bold 15px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const alphabet = '#@M%';
    for (let y = 6; y < height; y += 11) {
      for (let x = 6; x < width; x += 9) {
        if (pixels[(y * width + x) * 4 + 3] < 145) continue;
        const tone = .5 + .5 * Math.sin(x * .021 + y * .039 + 1.7 * Math.sin(x * .009));
        ctx.fillText(alphabet[Math.min(alphabet.length - 1, Math.floor(tone * alphabet.length))], x, y);
      }
    }
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(mask.canvas, 0, 0);
    return stamp;
  }

  function drawFold(ctx, prefix) {
    const sheet = surface(766, 290);
    const paper = sheet.getContext('2d');
    paper.fillStyle = color('--fold-orange');
    paper.fillRect(0, 0, sheet.width, sheet.height);
    paper.drawImage(printWord(prefix, 714, 264), 26, 13);

    // Adjacent faces share a crease. Each strip samples the same printed sheet.
    const creases = [
      { source: 0, x: 0, top: 38, bottom: 249 },
      { source: 217, x: 138, top: 7, bottom: 220 },
      { source: 451, x: 282, top: 32, bottom: 248 },
      { source: 766, x: 447, top: 0, bottom: 222 }
    ];
    ctx.fillStyle = color('--fold-shadow');
    for (let face = 0; face < creases.length - 1; face++) {
      const start = creases[face];
      const end = creases[face + 1];
      const width = end.x - start.x;
      const sample = (end.source - start.source) / width;
      for (let offset = 0; offset < width; offset++) {
        const depth = offset / width;
        const top = start.top + (end.top - start.top) * depth;
        const bottom = start.bottom + (end.bottom - start.bottom) * depth;
        const x = start.x + offset;
        ctx.drawImage(sheet, start.source + offset * sample, 0, sample, sheet.height, x, top, 1, bottom - top);
        if (face === 1) ctx.fillRect(x, top, 1, bottom - top);
      }
    }
    return creases.at(-1).x;
  }

  const observer = new IntersectionObserver(async ([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    const faces = await document.fonts.load(font, caption.textContent);
    if (!faces.length) return;
    const ctx = canvas.getContext('2d');
    const prefix = 'ИИ';
    const seam = drawFold(ctx, prefix);
    setWord(ctx, caption.textContent.slice(prefix.length), seam + 5, 49, canvas.width - seam - 7, 173, color('--type-light'));
    canvas.hidden = false;
    caption.classList.add('visually-hidden');
  });
  observer.observe(canvas.closest('.cover'));
})();
