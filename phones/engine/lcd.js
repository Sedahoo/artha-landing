// Monochrome LCD engine for the retro-phone mockups.
// A one-bit framebuffer (e.g. 84×48) drawn as visible square dots over a
// backlight gradient, sized to sit exactly on top of a phone photo's screen.
// Text comes from BDF bitmap fonts, drawn pixel for pixel (no smoothing).

export async function loadBDF(url) {
  const src = await (await fetch(url)).text();
  const font = { glyphs: new Map(), ascent: 8, descent: 2 };
  let g = null, inBitmap = false;
  for (const line of src.split('\n')) {
    const [k, ...v] = line.trim().split(/\s+/);
    if (k === 'FONT_ASCENT') font.ascent = +v[0];
    else if (k === 'FONT_DESCENT') font.descent = +v[0];
    else if (k === 'STARTCHAR') g = { rows: [] };
    else if (k === 'ENCODING' && g) g.code = +v[0];
    else if (k === 'DWIDTH' && g) g.dw = +v[0];
    else if (k === 'BBX' && g) [g.w, g.h, g.xo, g.yo] = v.map(Number);
    else if (k === 'BITMAP') inBitmap = true;
    else if (k === 'ENDCHAR') { inBitmap = false; font.glyphs.set(g.code, g); g = null; }
    else if (inBitmap && g && k) g.rows.push(parseInt(k, 16) * 1 >>> 0 | 0, k.length);
  }
  // rows were pushed as [value, hexLen] pairs; normalise to bit arrays
  for (const gl of font.glyphs.values()) {
    const bits = [];
    for (let i = 0; i < gl.rows.length; i += 2) {
      const val = gl.rows[i], hexLen = gl.rows[i + 1], total = hexLen * 4;
      bits.push([...Array(gl.w)].map((_, x) => (val >> (total - 1 - x)) & 1));
    }
    gl.bits = bits;
  }
  return font;
}

export class LCD {
  /**
   * canvas: element to draw into (CSS size = the phone's screen area)
   * cols/rows: framebuffer resolution
   * grid: {x, y, w, h} fraction of the canvas occupied by the pixel grid
   * colors: {bgCenter, bgEdge, ink}
   */
  constructor(canvas, { cols = 84, rows = 48, grid = { x: 0.01, y: 0.09, w: 0.98, h: 0.82 },
    colors = { bgCenter: '#a9c472', bgEdge: '#7f9c55', ink: '#1f2417' } } = {}) {
    Object.assign(this, { canvas, cols, rows, grid, colors, edge: arguments[1]?.edge, lens: !!arguments[1]?.lens });
    const mask = arguments[1]?.mask;
    if (mask) { const im = new Image(); im.onload = () => { this.maskImg = im; this._frame = null; this.render(); }; im.src = mask; }
    this.buf = new Uint8Array(cols * rows);
    this.ctx = canvas.getContext('2d');
    this.resize();
    new ResizeObserver(() => { this.resize(); this.render(); }).observe(canvas);
  }
  resize() {
    const r = this.canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    this.cw = Math.max(1, Math.round(r.width * dpr)); this.ch = Math.max(1, Math.round(r.height * dpr));
    this.canvas.width = this.cw; this.canvas.height = this.ch;
  }
  clear() { this.buf.fill(0); }
  px(x, y, v = 1) { if (x >= 0 && y >= 0 && x < this.cols && y < this.rows) this.buf[y * this.cols + x] = v; }
  rect(x, y, w, h, v = 1) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, v); }
  hline(x, y, w, dashed = false) { for (let i = 0; i < w; i++) if (!dashed || i % 2 === 0) this.px(x + i, y); }
  invert(x, y, w, h) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = (y + j) * this.cols + x + i; if (k >= 0 && k < this.buf.length) this.buf[k] ^= 1; } }
  bmp(rows, x, y) { rows.forEach((r, j) => [...r].forEach((c, i) => c === '#' && this.px(x + i, y + j))); }

  width(str, font) { let w = 0; for (const ch of str) w += (font.glyphs.get(ch.codePointAt(0)) || font.glyphs.get(63) || { dw: 4 }).dw; return w; }
  // baseline y; align: left|center|right
  text(str, x, y, font, align = 'left') {
    const w = this.width(str, font);
    let cx = align === 'center' ? Math.round(x - w / 2) : align === 'right' ? x - w : x;
    for (const ch of str) {
      const g = font.glyphs.get(ch.codePointAt(0)) || font.glyphs.get(63);
      if (!g) { cx += 4; continue; }
      const top = y - g.yo - g.h;
      g.bits.forEach((row, j) => row.forEach((b, i) => b && this.px(cx + g.xo + i, top + j + 1)));
      cx += g.dw;
    }
    return w;
  }
  // greedy word wrap to a pixel width
  wrap(str, font, maxW) {
    const out = []; let line = '';
    for (const word of str.split(' ')) {
      const test = line ? line + ' ' + word : word;
      if (this.width(test, font) <= maxW) line = test;
      else { if (line) out.push(line); line = word; }
    }
    if (line) out.push(line);
    return out;
  }

  render() {
    const { ctx, cw, ch, cols, rows, grid, colors } = this;
    // backlight: brighter in the middle, like an LED-lit LCD
    const g = ctx.createRadialGradient(cw * .5, ch * .45, 0, cw * .5, ch * .5, Math.max(cw, ch) * .72);
    g.addColorStop(0, colors.bgCenter); g.addColorStop(1, colors.bgEdge);
    ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);
    const gx = grid.x * cw, gy = grid.y * ch, dx = grid.w * cw / cols, dy = grid.h * ch / rows;
    const sw = dx * 0.86, sh = dy * 0.86, off = Math.max(1, dx * 0.16);
    // faint "off" pixels: the grid you can just make out on a real LCD
    ctx.fillStyle = 'rgba(20,30,10,.045)';
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (!this.buf[y * cols + x]) ctx.fillRect(gx + x * dx, gy + y * dy, sw, sh);
    // shadow cast by each lit pixel onto the backlight layer
    ctx.fillStyle = 'rgba(10,20,0,.16)';
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (this.buf[y * cols + x]) ctx.fillRect(gx + x * dx + off, gy + y * dy + off, sw, sh);
    ctx.fillStyle = colors.ink;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (this.buf[y * cols + x]) ctx.fillRect(gx + x * dx, gy + y * dy, sw, sh);
    // glass sheen
    const s = ctx.createLinearGradient(0, 0, cw, ch);
    s.addColorStop(0, 'rgba(255,255,255,.08)'); s.addColorStop(.45, 'rgba(255,255,255,0)');
    ctx.fillStyle = s; ctx.fillRect(0, 0, cw, ch);
    // curved lens (only for phones whose cover really is convex: lcd.lens = true):
    // a soft arc of reflected light across the upper part and a gentle falloff at the sides
    if (this.lens) {
    ctx.save();
    ctx.translate(cw * .5, -ch * .55); ctx.scale(1, ch / cw * 1.15);
    const r = cw * .95;
    const arc = ctx.createRadialGradient(0, 0, r * .86, 0, 0, r * 1.02);
    arc.addColorStop(0, 'rgba(255,255,255,0)'); arc.addColorStop(.55, 'rgba(255,255,255,.075)'); arc.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = arc; ctx.fillRect(-cw, 0, cw * 2, r * 1.2);
    ctx.restore();
    const side = ctx.createLinearGradient(0, 0, cw, 0);
    side.addColorStop(0, 'rgba(0,0,0,.07)'); side.addColorStop(.18, 'rgba(0,0,0,0)'); side.addColorStop(.82, 'rgba(0,0,0,0)'); side.addColorStop(1, 'rgba(0,0,0,.07)');
    ctx.fillStyle = side; ctx.fillRect(0, 0, cw, ch);
    }
    // recess: the glass sits below the bezel, so its edges fall into shadow.
    // The shadow is cast by the real window outline (mask) when there is one,
    // offset downward a little, as if lit from above.
    const e = this.edge ?? 1;
    if (e > 0) {
      const t = Math.min(cw, ch) * .07;
      if (!this._frame || this._frame.width !== cw || this._frame.height !== ch || this._frameMask !== !!this.maskImg) {
        const f = this._frame = Object.assign(document.createElement('canvas'), { width: cw, height: ch });
        const fx = f.getContext('2d');
        const pad = t * 4;
        fx.fillStyle = '#000'; fx.fillRect(0, 0, cw, ch);
        fx.globalCompositeOperation = 'destination-out';
        if (this.maskImg) {
          // mask: white = glass. Turn it into alpha and punch it out of the black frame.
          const m = Object.assign(document.createElement('canvas'), { width: cw, height: ch }), mx = m.getContext('2d');
          mx.drawImage(this.maskImg, 0, 0, cw, ch);
          const id = mx.getImageData(0, 0, cw, ch), d = id.data;
          for (let i = 0; i < d.length; i += 4) { d[i + 3] = d[i]; }
          mx.putImageData(id, 0, 0);
          fx.drawImage(m, 0, 0);
        } else fx.fillRect(0, 0, cw, ch);
        this._frameMask = !!this.maskImg;
        // the frame extends beyond the canvas on every side
        const big = Object.assign(document.createElement('canvas'), { width: cw + pad * 2, height: ch + pad * 2 }), bx = big.getContext('2d');
        bx.fillStyle = '#000'; bx.fillRect(0, 0, big.width, big.height);
        bx.clearRect(pad, pad, cw, ch); bx.drawImage(f, pad, pad);
        this._frame = f; this._frameBig = big; this._pad = pad;
      }
      ctx.save();
      ctx.filter = `blur(${t * .55}px)`;
      ctx.globalAlpha = Math.min(1, .55 * e);
      ctx.drawImage(this._frameBig, -this._pad, -this._pad + t * .35);
      ctx.restore();
    }
  }
}

// Status icons, drawn by hand in the style of the period (not copied from firmware).
export const ICONS = {
  antenna: ['#.#.#', '.###.', '..#..', '..#..', '..#..'],
  batteryIcon: ['.###.', '#...#', '#...#', '#...#', '#####'],
  envelope: [
    '###############',
    '##...........##',
    '#.#.........#.#',
    '#..#.......#..#',
    '#...#.....#...#',
    '#....#...#....#',
    '#.....#.#.....#',
    '#......#......#',
    '#.............#',
    '###############',
  ],
  pen: ['....##', '...#.#', '..#.#.', '.#.#..', '###...', '##....'],
  check: ['.......#', '......##', '#....##.', '##..##..', '.####...', '..##....'],
};
// signal / battery: a column of bars, longest at the top
export function bars(lcd, x, y, n = 4, right = false) {
  for (let i = 0; i < n; i++) {
    const len = 2 + i;                       // bars grow toward the top
    const by = y + (n - 1 - i) * 4;
    lcd.rect(right ? x + 3 - (len - 2) : x, by, 2, 3);
  }
}
