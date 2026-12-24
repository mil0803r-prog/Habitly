// Efectos: aparición al desplazarse, onda en botones, contadores y barra de avance
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let observer;

export function reveal(root) {
  observer?.disconnect();
  if (calm.matches || !('IntersectionObserver' in window)) return;
  observer = new IntersectionObserver((entries) => {
    let n = 0;
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.style.setProperty('--delay', `${Math.min(n++, 6) * 0.06}s`);
      e.target.classList.add('in');
      observer.unobserve(e.target);
    }
  }, { rootMargin: '0px 0px -30px' });
  for (const el of root.querySelectorAll('.card, .stat, .note, .column')) {
    el.classList.add('reveal');
    observer.observe(el);
  }
}

export function countUp(root) {
  if (calm.matches) return;
  for (const el of root.querySelectorAll('[data-count]')) {
    const end = Number(el.dataset.count);
    const suffix = el.dataset.suffix || '';
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / 800);
      el.textContent = `${Math.round(end * (1 - (1 - t) ** 3))}${suffix}`;
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}

export function setupEffects() {
  const bar = document.createElement('div');
  bar.className = 'scroll-bar';
  document.body.append(bar);
  const progress = () => {
    document.body.classList.toggle('scrolled', scrollY > 8);
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 40 ? scrollY / max : 0})`;
  };
  addEventListener('scroll', progress, { passive: true });
  addEventListener('pointerdown', (e) => {
    const button = e.target.closest?.('.btn');
    if (!button || calm.matches) return;
    const box = button.getBoundingClientRect();
    const size = Math.max(box.width, box.height);
    const wave = document.createElement('span');
    wave.className = 'ripple';
    Object.assign(wave.style, { width: `${size}px`, height: `${size}px`, left: `${e.clientX - box.left - size / 2}px`, top: `${e.clientY - box.top - size / 2}px` });
    button.append(wave);
    setTimeout(() => wave.remove(), 600);
  });
}
