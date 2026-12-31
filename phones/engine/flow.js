// The Artha conversation, played on a monochrome LCD in the style of a
// classic Series 20/30 messaging app. Every letter is typed on screen.
import { ICONS, bars } from './lcd.js';

const KEYS = ['.,?!1', 'abc2', 'def3', 'ghi4', 'jkl5', 'mno6', 'pqrs7', 'tuv8', 'wxyz9', ' 0'];
const keyFor = ch => KEYS.find(k => k.includes(ch.toLowerCase()));
const wait = ms => new Promise(r => setTimeout(r, ms));

export const SCRIPT = {
  incoming1: 'Your flight is on time, 7:40pm, gate 32. Leave by 4:45. Book a cab? Reply YES',
  reply: 'YES',
  incoming2: 'Booked. Cab at 4:45pm, about Rs 640. Driver details 15 min before pickup.',
};

export class Flow {
  constructor(lcd, fonts, { operator = 'ARTHA', clock = '16:02' } = {}) {
    Object.assign(this, { lcd, f: fonts, operator, clock });
    this.running = false;
  }
  get W() { return this.lcd.cols; }
  get H() { return this.lcd.rows; }

  softkey(label) { this.lcd.text(label, this.W / 2, this.H - 1, this.f.bold, 'center'); }

  idle() {
    const L = this.lcd, { W, H } = this;
    L.clear();
    bars(L, 0, 2, 4); L.bmp(ICONS.antenna, 0, 19);
    bars(L, W - 4, 2, 4, true); L.bmp(ICONS.batteryIcon, W - 5, 19);
    L.text(this.clock, W - 7, 10, this.f.big, 'right');
    L.text(this.operator, W / 2, Math.round(H * .58), this.f.bold, 'center');
    this.softkey('Menu'); L.render();
  }

  async notify() {
    const L = this.lcd, { W, H } = this;
    for (let k = 0; k < 6; k++) {
      L.clear();
      if (k % 2 === 0) L.bmp(ICONS.envelope, Math.round(W / 2 - 7), 3);
      L.text('1 message', W / 2, Math.round(H * .52) + 2, this.f.small, 'center');
      L.text('received', W / 2, Math.round(H * .52) + 11, this.f.small, 'center');
      this.softkey('Read'); L.render(); await wait(420);
    }
  }

  // Read screen: header + body revealed one letter at a time, scrolling as it fills.
  async read(text, soft = 'Reply') {
    const L = this.lcd, { W, H } = this, lh = 9;
    const lines = L.wrap(text, this.f.small, W - 3);
    const visible = Math.max(2, Math.floor((H - 22) / lh));
    let typed = 0;
    const total = lines.reduce((n, l) => n + l.length, 0);
    const draw = () => {
      L.clear();
      L.text('Artha', 1, 8, this.f.bold); L.text(this.clock, W - 1, 8, this.f.small, 'right');
      L.hline(0, 10, W, true);
      let left = typed, out = [];
      for (const ln of lines) { if (left <= 0) break; out.push(ln.slice(0, left)); left -= ln.length; }
      const start = Math.max(0, out.length - visible);
      out.slice(start).forEach((ln, i) => L.text(ln, 1, 19 + i * lh, this.f.small));
      if (typed >= total) this.softkey(soft);
      L.render();
    };
    for (typed = 1; typed <= total; typed++) { draw(); await wait(38 + Math.random() * 40); }
    draw(); await wait(1700);
  }

  // Write screen with multi-tap: each key press cycles letters before settling.
  async write(text) {
    const L = this.lcd, { W } = this;
    let done = '';
    const draw = (pending, cursorOn = true) => {
      L.clear();
      L.bmp(ICONS.pen, 1, 1); L.text('abc', 9, 7, this.f.small);
      L.text(String(160 - done.length - (pending ? 1 : 0)), W - 1, 7, this.f.small, 'right');
      const shown = done + (pending || '');
      const w = L.text(shown, 1, 19, this.f.small);
      if (pending) L.invert(1 + w - L.width(pending, this.f.small) - 1, 11, L.width(pending, this.f.small) + 1, 10);
      else if (cursorOn) L.rect(1 + w + 1, 11, 1, 9);
      this.softkey(done.length ? 'Send' : 'Options'); L.render();
    };
    draw(null); await wait(700);
    for (const ch of text) {
      const key = keyFor(ch) || ch;
      const upTo = key.indexOf(ch.toLowerCase());
      for (let i = 0; i <= upTo; i++) {
        const c = ch === ch.toUpperCase() ? key[i].toUpperCase() : key[i];
        draw(c); await wait(170);
      }
      await wait(260);
      done += ch; draw(null);
      await wait(180);
    }
    for (let k = 0; k < 4; k++) { draw(null, k % 2 === 0); await wait(330); }
  }

  async send() {
    const L = this.lcd, { W, H } = this;
    for (let k = 0; k < 5; k++) {
      L.clear();
      L.bmp(ICONS.envelope, Math.round(W / 2 - 7) + k * 5, 4 - Math.min(k, 3));
      L.text('Sending', W / 2, Math.round(H * .62), this.f.small, 'center');
      L.text('message', W / 2, Math.round(H * .62) + 9, this.f.small, 'center');
      L.render(); await wait(360);
    }
    L.clear(); L.bmp(ICONS.check, Math.round(W / 2 - 4), 6);
    L.text('Message', W / 2, Math.round(H * .62), this.f.small, 'center');
    L.text('sent', W / 2, Math.round(H * .62) + 9, this.f.small, 'center');
    L.render(); await wait(1500);
  }

  async loop() {
    this.running = true;
    while (this.running) {
      this.idle(); await wait(1600);
      await this.notify();
      await this.read(SCRIPT.incoming1, 'Reply');
      await this.write(SCRIPT.reply);
      await this.send();
      await this.notify();
      await this.read(SCRIPT.incoming2, 'Ok');
      await wait(1800);
    }
  }
}

export async function loadFonts(base) {
  const { loadBDF } = await import('./lcd.js');
  const [small, bold, big] = await Promise.all(['nokia-small', 'nokia-small-bold', 'nokia-big'].map(n => loadBDF(`${base}/${n}.bdf`)));
  return { small, bold, big };
}
