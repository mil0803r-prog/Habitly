// En el celular el menú lateral se esconde al bajar o deslizarlo, y vuelve al subir
const phone = matchMedia('(max-width: 820px)');

export function setupSidebar() {
  const tab = document.createElement('button');
  tab.type = 'button';
  tab.className = 'side-tab';
  tab.setAttribute('aria-label', 'Mostrar el menú');
  tab.textContent = '›';
  document.body.append(tab);

  let last = scrollY, travelled = 0, lockedUntil = 0, start = null;
  const set = (hidden) => {
    if (document.body.classList.contains('side-hidden') === hidden) return;
    document.body.classList.toggle('side-hidden', hidden);
    // Al cambiar el ancho la página se reacomoda: se ignora ese movimiento
    lockedUntil = performance.now() + 450;
    travelled = 0;
  };

  addEventListener('scroll', () => {
    const delta = scrollY - last;
    last = scrollY;
    if (!phone.matches || performance.now() < lockedUntil) return;
    if (scrollY < 24) return set(false);
    travelled = Math.sign(delta) === Math.sign(travelled) ? travelled + delta : delta;
    const nearEnd = scrollY + innerHeight > document.documentElement.scrollHeight - 24;
    if (travelled > 40 && !nearEnd) set(true);
    else if (travelled < -40 && !nearEnd) set(false);
  }, { passive: true });

  // Gestos: hacia la izquierda sobre el menú lo esconde; desde el borde hacia la derecha lo muestra
  addEventListener('touchstart', (e) => { start = { x: e.touches[0].clientX, y: e.touches[0].clientY, onMenu: Boolean(e.target.closest?.('.sidebar')) }; }, { passive: true });
  addEventListener('touchend', (e) => {
    if (!start || !phone.matches || document.querySelector('dialog')) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) < 35 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0 && start.onMenu) set(true);
    else if (dx > 0 && start.x < 48) set(false);
  }, { passive: true });

  tab.addEventListener('click', () => set(false));
  addEventListener('hashchange', () => set(false));
}
