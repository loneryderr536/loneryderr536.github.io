// Sky progress, the guided tour, and John's avatar.
const root = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const wide = matchMedia('(min-width: 1180px)');

// Sky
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

// Guide: says a line at each stop and offers the next one. Works without the 3D model.
const heroStage = document.querySelector('.hero-avatar');
const guide = document.querySelector('.guide');
const figure = document.querySelector('.guide-figure');
const line = document.querySelector('.guide-line');
const next = document.querySelector('.guide-next');
const stops = [...document.querySelectorAll('[data-say]')];
let at = 0;
let dismissed = false;
let avatar = null;
let where = 'hero';

const toggleBubble = (open) => {
  guide.classList.toggle('open', open);
  figure.setAttribute('aria-expanded', String(open));
};
function visit(i) {
  at = i;
  const stop = stops[i];
  line.textContent = stop.dataset.say;
  next.textContent = stops[i + 1] ? `Next: ${stops[i + 1].dataset.name}` : 'Back to the start';
  if (where === 'guide') avatar?.do(stop.dataset.pose);
}
next.addEventListener('click', () => {
  if (!wide.matches) toggleBubble(false);
  const to = stops[at + 1];
  if (!to) { document.querySelector('#top').scrollIntoView(); return; }
  visit(at + 1);
  to.scrollIntoView({ block: to.offsetHeight < innerHeight * 0.8 ? 'center' : 'start' });
});
document.querySelector('.guide-close').addEventListener('click', () => {
  dismissed = true;
  place();
});
figure.addEventListener('click', () => {
  toggleBubble(!guide.classList.contains('open'));
  avatar?.do('wave', 2);
});
heroStage.addEventListener('click', () => avatar?.do('wave', 2.4));

function place() {
  guide.hidden = dismissed || where === 'hero';
  document.body.classList.toggle('guided', !dismissed);
  if (!avatar) return;
  if (where === 'hero') {
    avatar.enter(heroStage, 'hero');
    avatar.do('wave', 3);
  } else if (dismissed) {
    avatar.play(false);
  } else {
    avatar.enter(figure, wide.matches ? 'guide' : 'badge', wide.matches ? -0.32 : 0);
    avatar.do(stops[at].dataset.pose);
  }
}
new IntersectionObserver(([e]) => {
  const to = e.intersectionRatio > 0.35 ? 'hero' : 'guide';
  if (to === where) return;
  where = to;
  place();
}, { threshold: 0.35 }).observe(heroStage);
wide.addEventListener('change', () => { toggleBubble(wide.matches); if (where === 'guide') place(); });
toggleBubble(wide.matches);
visit(0);
place();

const inView = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (e.isIntersecting) visit(stops.indexOf(e.target));
}), { rootMargin: '-50% 0px -50% 0px' });
stops.forEach((el) => inView.observe(el));

// If a screenshot can't load, show the project as text only.
document.querySelectorAll('.shot img').forEach((img) => {
  const drop = () => img.closest('.feature').classList.add('no-shot');
  if (img.complete && img.currentSrc && !img.naturalWidth) drop();
  img.addEventListener('error', drop);
});

// The 3D avatar loads last, so it never holds up the page. Until then, and if
// WebGL is missing, the still picture stays.
try {
  const { createAvatar } = await import('./avatar.js');
  avatar = await createAvatar({ url: 'assets/john.glb', still });
  document.body.classList.add('avatar-ready');
  addEventListener('pointermove', (e) => avatar.lookAt(e.clientX, e.clientY), { passive: true });
  place();
} catch (err) {
  console.warn('3D avatar unavailable, using the picture instead.', err);
}
