// Hero phone: a different classic phone on every visit, with a live LCD on its screen.
import { LCD } from './phones/engine/lcd.js';
import { Flow, loadFonts } from './phones/engine/flow.js';

const fig = document.querySelector('.hero-device');
const stage = document.querySelector('.hero .stage');

// Screen masks are grayscale (white = glass); CSS masks clip by alpha, so convert.
function alphaMask(url) {
  return new Promise(res => {
    const im = new Image();
    im.onload = () => {
      const c = Object.assign(document.createElement('canvas'), { width: im.naturalWidth, height: im.naturalHeight });
      const x = c.getContext('2d'); x.drawImage(im, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height);
      for (let i = 0; i < d.data.length; i += 4) { d.data[i + 3] = d.data[i]; d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; }
      x.putImageData(d, 0, 0); res(c.toDataURL());
    };
    im.src = url;
  });
}

function pick(list) {
  const KEY = 'artha-last-phone';
  let last = null;
  try { last = localStorage.getItem(KEY); } catch {}
  const pool = list.length > 1 ? list.filter(p => p.id !== last) : list;
  const p = pool[Math.floor(Math.random() * pool.length)];
  try { localStorage.setItem(KEY, p.id); } catch {}
  return p;
}

const [phones, fonts] = await Promise.all([fetch('phones/phones.json').then(r => r.json()), loadFonts('phones/fonts')]);
const want = new URLSearchParams(location.search).get('phone');
const p = phones.find(x => x.id === want) || pick(phones);
const [pw, ph] = p.size;

const el = document.createElement('div');
el.className = 'retro-phone';
el.style.aspectRatio = `${pw} / ${ph}`;
const img = new Image();
img.src = p.photo; img.alt = ''; img.decoding = 'async';
el.appendChild(img);
const c = document.createElement('canvas');
Object.assign(c.style, { left: p.screen.x / pw * 100 + '%', top: p.screen.y / ph * 100 + '%', width: p.screen.w / pw * 100 + '%', height: p.screen.h / ph * 100 + '%' });
el.appendChild(c);
fig.replaceChildren(el);
fig.setAttribute('aria-label', `A ${p.name} phone showing a text conversation with Artha`);
if (p.mask) { c.style.visibility = 'hidden'; alphaMask(p.mask).then(u => Object.assign(c.style, { maskImage: `url(${u})`, webkitMaskImage: `url(${u})`, maskSize: '100% 100%', webkitMaskSize: '100% 100%', maskRepeat: 'no-repeat', webkitMaskRepeat: 'no-repeat', visibility: 'visible' })); }

// size: the phone's cut line lands at the bottom of the stage
function fit() {
  const room = stage.getBoundingClientRect().bottom - fig.getBoundingClientRect().top;
  const w = Math.min(520, innerWidth * .82, room / (p.cut / pw));
  el.style.width = Math.max(180, w) + 'px';
}
fit();
new ResizeObserver(fit).observe(stage);

const lcd = new LCD(c, { ...p.lcd, mask: p.mask || null });
const flow = new Flow(lcd, fonts, p.flow || {});
if (matchMedia('(prefers-reduced-motion: reduce)').matches) flow.idle();
else flow.loop();
img.addEventListener('load', () => el.classList.add('ready'), { once: true });
if (img.complete) el.classList.add('ready');
