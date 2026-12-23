// Kutty the elephant: builds each copy, follows the cursor, holds props, reacts to clicks.
const Kutty = (() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const template = document.getElementById('kutty-template');
  const hosts = [...document.querySelectorAll('[data-kutty]')];
  const companion = document.querySelector('.companion');
  const bubble = document.querySelector('.bubble');
  const status = document.querySelector('[role="status"]');
  const lines = [
    'Pawoo!',
    'I remember you. Obviously.',
    'John taught me to cite my sources.',
    'Ears up. Tests green.',
    'That tickles.',
  ];
  let next = 0;
  let bubbleTimer;

  const hold = (host, prop) => host.querySelectorAll('[data-p]')
    .forEach((g) => g.classList.toggle('on', g.dataset.p === prop));

  function say(text) {
    bubble.textContent = text;
    bubble.classList.add('on');
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => bubble.classList.remove('on'), 4000);
  }

  hosts.forEach((host) => {
    host.append(template.content.cloneNode(true));
    hold(host, host.dataset.kutty);
    host.addEventListener('click', () => {
      const line = lines[next++ % lines.length];
      if (companion.contains(host)) say(line);
      else document.querySelector('.hero-note').textContent = line;
      status.textContent = `Kutty says: ${line}`;
      host.classList.remove('happy');
      void host.offsetWidth; // restart the animation on repeat clicks
      host.classList.add('happy');
      setTimeout(() => host.classList.remove('happy'), 850);
    });
  });

  let pending = false;
  addEventListener('pointermove', (e) => {
    if (pending || still.matches) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      hosts.forEach((host) => {
        const r = host.getBoundingClientRect();
        if (!r.width) return;
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height * 0.44);
        const reach = Math.min(1, Math.hypot(dx, dy) / 200) * 5;
        const angle = Math.atan2(dy, dx);
        host.style.setProperty('--ex', `${Math.cos(angle) * reach}px`);
        host.style.setProperty('--ey', `${Math.sin(angle) * reach}px`);
      });
    });
  }, { passive: true });

  return { setProp: (prop) => hold(companion, prop), say };
})();
