// Tabs on the card (visual only: switch the selected tab).
document.querySelectorAll('.tabs [role="tab"]').forEach((tab, _, all) => {
  tab.addEventListener('click', () => all.forEach(t => t.setAttribute('aria-selected', String(t === tab))));
});

// iMessage typing dots, then type the reply, when the card scrolls into view.
const typed = document.querySelector('.typed');
const dots = document.querySelector('.typing');
if (typed) {
  const text = typed.dataset.text;
  const show = () => { if (dots) dots.classList.add('done'); };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    show(); typed.textContent = text;
  } else {
    new IntersectionObserver(([entry], obs) => {
      if (!entry.isIntersecting) return;
      obs.disconnect();
      setTimeout(() => {
        show();
        let i = 0;
        const step = () => {
          typed.textContent = text.slice(0, ++i);
          if (i < text.length) setTimeout(step, 18 + Math.random() * 30);
        };
        step();
      }, 1600);
    }, { threshold: 0.5 }).observe(typed.parentElement);
  }
}
