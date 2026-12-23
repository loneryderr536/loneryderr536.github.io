// Sky progress, the companion's visibility, and which prop it holds.
(() => {
  const root = document.documentElement;
  const companion = document.querySelector('.companion');
  const roomy = matchMedia('(min-width: 1400px)');
  let dismissed = false;
  let queued = false;

  const paintSky = () => {
    queued = false;
    const range = root.scrollHeight - innerHeight;
    root.style.setProperty('--p', range > 0 ? Math.min(1, scrollY / range).toFixed(4) : 0);
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(paintSky); } };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  paintSky();

  // The small Kutty takes over once the big one has scrolled away.
  new IntersectionObserver(([e]) => { companion.hidden = dismissed || e.isIntersecting; })
    .observe(document.querySelector('.hero-kutty'));
  document.querySelector('.companion-close').addEventListener('click', () => {
    dismissed = true;
    companion.hidden = true;
  });

  const inView = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    Kutty.setProp(e.target.dataset.prop);
    if (roomy.matches) Kutty.say(e.target.dataset.say); // narrower, the bubble would cover text
  }), { rootMargin: '-50% 0px -50% 0px' });
  document.querySelectorAll('[data-prop]').forEach((el) => inView.observe(el));

  // If a screenshot can't load, show the project as text only.
  document.querySelectorAll('.shot img').forEach((img) => {
    const drop = () => img.closest('.feature').classList.add('no-shot');
    if (img.complete && img.currentSrc && !img.naturalWidth) drop();
    img.addEventListener('error', drop);
  });
})();
