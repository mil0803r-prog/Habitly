// En el celular el menú se abre sobre la pantalla; su botón se esconde al bajar y vuelve al subir
const phone = matchMedia('(max-width: 820px)');

export function setupSidebar() {
  const tab = document.createElement('button');
  tab.type = 'button';
  tab.className = 'side-tab';
  tab.setAttribute('aria-label', 'Abrir el menú');
  tab.textContent = '☰';
  const shade = document.createElement('div');
  shade.className = 'side-shade';
  document.body.append(tab, shade);

  const open = (value) => {
    document.body.classList.toggle('side-open', value);
    tab.setAttribute('aria-expanded', value);
  };
  tab.addEventListener('click', () => open(true));
  shade.addEventListener('click', () => open(false));
  addEventListener('hashchange', () => { open(false); document.body.classList.remove('side-hidden'); });
  // Tocar una sección (aunque sea la actual) también lo cierra
  addEventListener('click', (e) => { if (e.target.closest?.('.sidebar nav a, .sidebar .side-foot button')) open(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') open(false); });

  let last = scrollY;
  addEventListener('scroll', () => {
    const delta = scrollY - last;
    if (scrollY < 24) document.body.classList.remove('side-hidden');
    else if (Math.abs(delta) > 8) document.body.classList.toggle('side-hidden', delta > 0);
    else return;
    last = scrollY;
  }, { passive: true });

  // Gestos: desde el borde hacia la derecha abre; hacia la izquierda cierra
  let start = null;
  addEventListener('touchstart', (e) => { start = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }, { passive: true });
  addEventListener('touchend', (e) => {
    if (!start || !phone.matches || document.querySelector('dialog')) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) < 35 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0) open(false);
    else if (start.x < 48) open(true);
  }, { passive: true });
}
