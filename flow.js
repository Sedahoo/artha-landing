// "See every step it takes": a text request types itself, then the plan
// builds left to right — nodes appear, wires draw in, then each step lights up.
(() => {
  const svg = document.querySelector('.flow-svg');
  if (!svg) return;
  const NS = 'http://www.w3.org/2000/svg';
  const tabsEl = document.querySelector('.flow-tabs');
  const textEl = document.querySelector('.flow-text');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // One-colour icons, 24×24 strokes.
  const ICON = {
    msg: 'M4 5h16v11H9l-5 4z',
    cal: 'M4 6h16v14H4zM4 10h16M9 3v4M15 3v4',
    contact: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0',
    mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
    plane: 'M2.5 13.5 21 5l-4.5 15-4-6-6-1.5z',
    map: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14',
    car: 'M5 16h14v-4l-2-5H7l-2 5zM7 19v-3M17 19v-3M5 12h14',
    card: 'M3 6h18v12H3zM3 10h18M7 15h4',
    clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v5l3 2',
    ask: 'M4 5h16v11H9l-5 4zM12 13v.01M10 8.5a2 2 0 1 1 2 2v1',
    check: 'M4 12l5 5L20 6',
    send: 'M3 11 21 4l-7 17-3-7z',
    bed: 'M3 18V7M3 13h18v5M21 13a3 3 0 0 0-3-3h-7v3',
    history: 'M4 12a8 8 0 1 0 2.3-5.7L4 8.5M4 4v4.5h4.5M12 8v4l3 2',
    split: 'M6 4v6a4 4 0 0 0 4 4h8M14 10l4 4-4 4M6 20v-4',
  };

  // Layout: main lane y=170. Agent node is wide and has tools beneath it.
  const examples = [
    {
      tab: 'Move a dinner',
      prompt: 'Push my Saturday dinner to Sunday and let Riya know.',
      trigger: { icon: 'msg', label: 'Your text' },
      agent: { label: 'Plan the change', tools: [['cal', 'Calendar'], ['contact', 'Contacts'], ['history', 'Past chats']] },
      steps: [{ icon: 'clock', label: 'Find a time\nthat suits both' }, { icon: 'ask', label: 'Check with you\nby text' }],
      branch: [{ icon: 'send', label: 'Move it and\ntext Riya' }, { icon: 'cal', label: 'Keep Saturday' }],
    },
    {
      tab: 'Flight delayed',
      prompt: 'Keep an eye on my 7:40 flight tomorrow.',
      trigger: { icon: 'plane', label: 'Flight status\nchanges' },
      agent: { label: 'Work out the impact', tools: [['plane', 'Flight status'], ['cal', 'Calendar'], ['map', 'Traffic']] },
      steps: [{ icon: 'car', label: 'Move the cab\nto 6:15' }, { icon: 'ask', label: 'Tell you\nby text' }],
      branch: [{ icon: 'cal', label: 'Shift the 9 am\nmeeting' }, { icon: 'check', label: 'Leave the\nmeeting as is' }],
    },
    {
      tab: 'Pay a bill',
      prompt: 'Pay my electricity bill when it comes in.',
      trigger: { icon: 'mail', label: 'Bill arrives\nby email' },
      agent: { label: 'Check the bill', tools: [['mail', 'Email'], ['history', 'Past bills'], ['card', 'Saved card']] },
      steps: [{ icon: 'split', label: 'Compare with\nlast month' }, { icon: 'ask', label: 'Ask for your\nyes and code' }],
      branch: [{ icon: 'check', label: 'Pay with card\nending 4021' }, { icon: 'clock', label: 'Remind you\non Friday' }],
    },
  ];

  const Y = 170, S = 76;                       // main lane, node size
  const X = { trig: 40, agent: 230, s1: 560, s2: 760, br: 1000 };
  const AGENT_W = 210;

  const el = (tag, attrs = {}, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };
  const label = (g, text, x, y, anchor = 'middle', cls = 'flow-label') => {
    const t = el('text', { x, y, 'text-anchor': anchor, class: cls }, g);
    text.split('\n').forEach((line, i) => {
      const ts = el('tspan', { x, dy: i ? 17 : 0 }, t); ts.textContent = line;
    });
  };
  const icon = (g, name, cx, cy, size = 28) => {
    const k = size / 24;
    el('path', { d: ICON[name], transform: `translate(${cx - size / 2} ${cy - size / 2}) scale(${k})`, class: 'flow-icon' }, g);
  };
  const wire = (x1, y1, x2, y2, cls = '') => {
    const mx = (x1 + x2) / 2;
    return el('path', { d: `M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`, class: `flow-wire ${cls}` });
  };
  const ports = (g, x, y, w) => {
    el('circle', { cx: x, cy: y + S / 2, r: 4.5, class: 'flow-port' }, g);
    el('circle', { cx: x + w, cy: y + S / 2, r: 4.5, class: 'flow-port' }, g);
  };

  function build(ex) {
    svg.replaceChildren();
    const wires = el('g', {}, svg), nodes = el('g', {}, svg);
    const order = [];   // [{node, wiresIn:[]}] in reveal order
    const node = (x, y, w, round) => {
      const g = el('g', { class: 'flow-node' }, nodes);
      // the trigger is one outline: half circle on the left, rounded corners on the right
      if (round) el('path', { d: `M${x + S / 2} ${y}H${x + w - 14}a14 14 0 0 1 14 14v${S - 28}a14 14 0 0 1 -14 14H${x + S / 2}a${S / 2} ${S / 2} 0 0 1 0 ${-S}Z`, class: 'flow-box' }, g);
      else el('rect', { x, y, width: w, height: S, rx: 14, class: 'flow-box' }, g);
      ports(g, x, y, w);
      return g;
    };

    // trigger
    const t = node(X.trig, Y, S, true);
    icon(t, ex.trigger.icon, X.trig + S / 2 + 2, Y + S / 2);
    label(t, ex.trigger.label, X.trig + S / 2, Y + S + 24);
    order.push({ g: t, w: [] });

    // agent with tools
    const a = node(X.agent, Y, AGENT_W);
    a.classList.add('flow-agent');
    el('rect', { x: X.agent + 14, y: Y + 22, width: 32, height: 32, rx: 9, class: 'flow-agent-mark' }, a);
    el('image', { href: 'assets/artha-mark.svg', x: X.agent + 20, y: Y + 29, width: 20, height: 18, class: 'flow-agent-img' }, a);
    label(a, ex.agent.label, X.agent + 58, Y + S / 2 + 5, 'start', 'flow-label flow-label-in');
    const w1 = wire(X.trig + S, Y + S / 2, X.agent, Y + S / 2); wires.appendChild(w1);
    order.push({ g: a, w: [w1] });

    const toolY = Y + 190, toolGap = 150, toolX0 = X.agent + AGENT_W / 2 - toolGap;
    ex.agent.tools.forEach(([ic, name], i) => {
      const sx = X.agent + 40 + i * ((AGENT_W - 80) / 2);
      el('rect', { x: sx - 4, y: Y + S - 4, width: 8, height: 8, transform: `rotate(45 ${sx} ${Y + S})`, class: 'flow-slot' }, a);
      const cx = toolX0 + i * toolGap;
      const g = el('g', { class: 'flow-node flow-tool' }, nodes);
      el('circle', { cx, cy: toolY, r: 34, class: 'flow-box' }, g);
      icon(g, ic, cx, toolY, 26);
      label(g, name, cx, toolY + 58);
      const tw = el('path', { d: `M${sx} ${Y + S} C${sx} ${Y + S + 60} ${cx} ${toolY - 90} ${cx} ${toolY - 34}`, class: 'flow-wire flow-wire-tool' });
      wires.appendChild(tw);
      order.push({ g, w: [tw] });
    });

    // two steps on the main lane
    let prevX = X.agent + AGENT_W;
    [X.s1, X.s2].forEach((x, i) => {
      const st = ex.steps[i];
      const g = node(x, Y, S);
      icon(g, st.icon, x + S / 2, Y + S / 2);
      label(g, st.label, x + S / 2, Y + S + 24);
      const w = wire(prevX, Y + S / 2, x, Y + S / 2); wires.appendChild(w);
      order.push({ g, w: [w] });
      prevX = x + S;
    });

    // branch: yes (top) / later (bottom)
    [-1, 1].forEach((d, i) => {
      const y = Y + d * 105, b = ex.branch[i];
      const g = node(X.br, y, S);
      icon(g, b.icon, X.br + S / 2, y + S / 2);
      label(g, b.label, X.br + S / 2, y + S + 24);
      const w = wire(prevX, Y + S / 2, X.br, y + S / 2); wires.appendChild(w);
      const tag = el('text', { x: X.br - 18, y: y + S / 2 + (i ? 22 : -12), class: 'flow-tag', 'text-anchor': 'end' }, wires);
      tag.textContent = i ? 'if you say no' : 'if you say yes';
      order.push({ g, w: [w], tag });
    });

    // prepare wires for drawing
    svg.querySelectorAll('.flow-wire').forEach(p => {
      const L = p.getTotalLength();
      p.style.strokeDasharray = p.classList.contains('flow-wire-tool') ? '5 6' : `${L}`;
      p.dataset.len = L;
    });
    return order;
  }

  const wait = ms => new Promise(r => setTimeout(r, ms));
  let run = 0, current = 0, timer;

  async function play(i) {
    const id = ++run;
    current = i;
    [...tabsEl.children].forEach((b, k) => b.setAttribute('aria-selected', String(k === i)));
    const ex = examples[i];
    const order = build(ex);
    const all = () => order.forEach(o => { o.g.classList.add('on'); o.w.forEach(drawn); if (o.tag) o.tag.classList.add('on'); });

    if (reduce) { textEl.textContent = ex.prompt; all(); return; }

    order.forEach(o => o.w.forEach(p => { if (!p.classList.contains('flow-wire-tool')) p.style.strokeDashoffset = p.dataset.len; }));
    textEl.textContent = '';
    for (let k = 1; k <= ex.prompt.length; k++) {
      if (id !== run) return;
      textEl.textContent = ex.prompt.slice(0, k);
      await wait(22 + Math.random() * 28);
    }
    await wait(450);
    for (const o of order) {
      if (id !== run) return;
      o.w.forEach(drawn);
      await wait(260);
      o.g.classList.add('on');
      if (o.tag) o.tag.classList.add('on');
      await wait(120);
    }
    // execution pass: light each main step in turn
    await wait(500);
    for (const o of order) {
      if (id !== run) return;
      o.g.classList.add('lit');
      await wait(330);
      o.g.classList.remove('lit');
    }
    await wait(2600);
    if (id === run) play((i + 1) % examples.length);
  }
  function drawn(p) { p.classList.add('drawn'); if (!p.classList.contains('flow-wire-tool')) p.style.strokeDashoffset = 0; }

  examples.forEach((ex, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.role = 'tab'; b.textContent = ex.tab;
    b.addEventListener('click', () => play(i));
    tabsEl.appendChild(b);
  });

  // Start when visible, pause when off screen.
  let started = false;
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting && !started) { started = true; play(current); }
    else if (!e.isIntersecting && started) { run++; started = false; }
  }, { threshold: 0.25 }).observe(svg);
  build(examples[0]);
})();
