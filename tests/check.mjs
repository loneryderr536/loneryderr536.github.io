// Run: node tests/check.mjs          (instant)
//      node tests/check.mjs --links  (also checks external URLs, in parallel)
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => (existsSync(join(root, f)) ? readFileSync(join(root, f), 'utf8') : '');
const html = read('index.html');
const css = read('css/styles.css');
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + detail}`);
};

check('page and stylesheet exist', html && css);

// Contrast: every text colour against every colour the sky can be behind it.
const token = (n) => css.match(new RegExp(`--${n}:\\s*(#[0-9a-f]{6})`, 'i'))?.[1];
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const skies = ['sunset-top', 'sunset-mid', 'sunset-low', 'dusk-top', 'dusk-low', 'night-top', 'night-low', 'panel'];
for (const t of ['text', 'text-soft', 'marigold', 'coral', 'hibiscus']) {
  const worst = skies.map((s) => [s, token(t) && token(s) ? ratio(token(t), token(s)) : 0]).sort((a, b) => a[1] - b[1])[0];
  check(`contrast ${t} (lowest ${worst[1].toFixed(2)} on ${worst[0]})`, worst[1] >= 4.5);
}
for (const t of ['marigold', 'coral', 'hibiscus']) {
  const r = token(t) && token('ink') ? ratio(token(t), token('ink')) : 0;
  check(`contrast button ink on ${t} (${r.toFixed(2)})`, r >= 4.5);
}

for (const p of ['TenderSathi', 'Trippy', 'Supplychainer', 'Savr', 'Chit Settlement Agent', 'Forge-ops',
  'Acoustic Kitty', 'AgentBuddy', 'Rekindle', 'Second Brain', 'Smart Grid', 'Smart Water Irrigator']) {
  check(`project listed: ${p}`, html.includes(p));
}

const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
const refs = [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
const badAnchors = refs.filter((r) => r.startsWith('#') && !ids.has(r.slice(1)));
check('in-page links resolve', html && !badAnchors.length, badAnchors.join());
const missing = refs.filter((r) => !/^(#|https?:|mailto:)/.test(r) && !existsSync(join(root, r)));
check('local files exist', html && !missing.length, missing.join());
check('no phone number', !/\+91|\d{10}/.test(html));
check('only the right GitHub account', refs.filter((r) => r.includes('github.com/')).every((r) => r.includes('github.com/loneryderr536')));
check('images have alt and size', [...html.matchAll(/<img[^>]*>/g)].every(([t]) => /alt="/.test(t) && /width="/.test(t) && /height="/.test(t)));
check('avatar model present', existsSync(join(root, 'assets/john.glb')));
check('no old mascot left', !/kutty|elephant|pawoo/i.test(html + css + read('js/main.js') + read('README.md')));
check('every tour stop is complete', [...html.matchAll(/<[^>]*data-say[^>]*>/g)].length === 8 && [...html.matchAll(/<[^>]*data-say[^>]*>/g)].every(([t]) => /data-name/.test(t) && /data-pose="(point|open|wave)"/.test(t)));
check('reduced motion handled', css.includes('prefers-reduced-motion'));

if (process.argv.includes('--links')) {
  const urls = [...new Set(refs.filter((r) => r.startsWith('https://') && !/linkedin|fonts\.(googleapis|gstatic)\.com\/?$/.test(r)))];
  await Promise.all(urls.map(async (u) => {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(15000) });
      check(`link ${u}`, r.ok, String(r.status));
    } catch (e) { check(`link ${u}`, false, e.message); }
  }));
}
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
