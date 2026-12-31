// Approvals section: the bill-payment conversation, animated (same motion as the old hero chat).
// Techniques borrowed (re-implemented, no libraries) from:
//  - samselikoff/2022-08-24-staggered-imessage-animation: bubbles pop from
//    their own side (scale .8 -> 1, spring, bounce ~.4) and the rest of the
//    thread glides up with a layout (FLIP) animation instead of jumping.
//  - nathantannar4/TypingIndicator: iMessage typing bubble, three dots pulsing
//    in sequence, with the two small "thought" circles at the tail.
(() => {
  const phone = document.querySelector('.pay-phone');
  if (!phone) return;
  const thread = phone.querySelector('.im-thread');
  const fieldText = phone.querySelector('.field-text');

  const input = phone.querySelector('.im-input');
  const inputVisible = () => true;

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) return;                       // keep the static conversation

  const script = [
    ['ai', 'Your electricity bill is due Monday: <b>₹2,184</b>, from your card ending 4021.'],
    ['ai', 'Reply <b>YES 7Q2</b> to pay, or <b>NO</b> to skip.'],
    ['me', 'ok'],
    ['ai', 'I won’t pay on an “ok”. To pay ₹2,184, reply <b>YES 7Q2</b>.'],
    ['me', 'YES 7Q2'],
    ['ai', 'Paid. The receipt is in your email.'],
  ];

  // Spring easing as CSS linear(), from a damped spring (bounce ≈ 0.4).
  const spring = (() => {
    const pts = [], n = 60, zeta = 0.55, w = 2 * Math.PI / 0.62, T = 1;
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * T;
      const wd = w * Math.sqrt(1 - zeta * zeta);
      const v = 1 - Math.exp(-zeta * w * t) * (Math.cos(wd * t) + (zeta * w / wd) * Math.sin(wd * t));
      pts.push(+v.toFixed(4));
    }
    pts[n] = 1;
    return `linear(${pts.join(',')})`;
  })();
  const SPRING_MS = 900;

  const wait = ms => new Promise(r => setTimeout(r, ms));
  let visible = true, run = 0;
  const gate = async id => { while (!visible) { await wait(200); } if (id !== run) throw 0; };

  // FLIP: animate existing children from where they were to where they are.
  function flip(mutate) {
    const kids = [...thread.children];
    const before = new Map(kids.map(k => [k, k.getBoundingClientRect().top]));
    mutate();
    kids.forEach((k, i) => {
      if (!k.isConnected) return;
      const dy = before.get(k) - k.getBoundingClientRect().top;
      if (!dy) return;
      k.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }],
        { duration: SPRING_MS + i * 20, easing: spring });
    });
  }

  function popIn(node, who) {
    node.animate([
      { opacity: 0, transform: `translateY(${who === 'me' ? 18 : 6}px) scale(.8)` },
      { opacity: 1, transform: 'none' },
    ], { duration: SPRING_MS, easing: spring });
    node.style.transformOrigin = who === 'me' ? '100% 100%' : '0% 100%';
  }

  function bubble(who, html) {
    const p = document.createElement('p');
    p.className = `b ${who} tail`;
    p.innerHTML = html;
    // only the last bubble in a run from the same sender keeps its tail
    const prev = [...thread.querySelectorAll('.b')].pop();
    if (prev && prev.classList.contains(who)) prev.classList.remove('tail');
    return p;
  }

  async function typeInField(text, id) {
    phone.classList.add('has-text');
    for (let i = 1; i <= text.length; i++) {
      await gate(id);
      fieldText.textContent = text.slice(0, i);
      await wait(45 + Math.random() * 55);
    }
    await wait(380);
  }

  async function play() {
    const id = ++run;
    // reset thread to just the "iMessage / Today" header
    const meta = thread.querySelector('.im-meta');
    thread.replaceChildren(meta);
    meta.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500 });
    let delivered = null;
    await wait(700);

    for (const [who, text] of script) {
      await gate(id);
      if (who === 'me') {
        if (inputVisible()) await typeInField(text.replace(/<[^>]+>/g, ''), id);
        else await wait(700);
        fieldText.textContent = '';
        phone.classList.remove('has-text');
        const b = bubble('me', text);
        flip(() => {
          if (delivered) delivered.remove();
          thread.appendChild(b);
          delivered = document.createElement('p');
          delivered.className = 'im-delivered';
          delivered.textContent = 'Delivered';
          thread.appendChild(delivered);
        });
        popIn(b, 'me');
        delivered.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 450, fill: 'backwards' });
        await wait(900);
        delivered.textContent = 'Read';
        await wait(500);
      } else {
        const dots = document.createElement('div');
        dots.className = 'im-typing';
        dots.innerHTML = '<i></i><i></i><i></i>';
        flip(() => { if (delivered) { delivered.remove(); delivered = null; } thread.appendChild(dots); });
        dots.style.transformOrigin = '0% 100%';
        dots.animate([{ opacity: 0, transform: 'scale(.5)' }, { opacity: 1, transform: 'none' }], { duration: 500, easing: spring });
        await wait(900 + Math.min(text.length * 14, 1100));
        await gate(id);
        const b = bubble('ai', text);
        flip(() => dots.replaceWith(b));
        popIn(b, 'ai');
        await wait(1100);
      }
    }
    await wait(3200);
    await gate(id);
    // fade the whole thread out, then loop
    await thread.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, fill: 'forwards' }).finished;
    thread.getAnimations().forEach(a => a.cancel());
    play().catch(() => {});
  }

  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.15 }).observe(phone);
  play().catch(() => {});
})();
