// The loading screen. A plain script, so it is on screen before the game's modules arrive.
// Her frames (assets/loading.webp) come from the game itself: see tools/loader.html, which also holds the track's measurements.
(() => {
  const el = document.getElementById('load'), LAP = 35.3, LOG = [6.4, .46], GATE = [16, 1.12], GAP = [25.4, 28.3], $ = s => el.querySelector(s);
  let seed = 7; const rnd = (a = 0, b = 1) => a + (b - a) * ((seed = seed * 16807 % 2147483647) / 2147483647), f = v => v.toFixed(2);
  const poly = p => p.map(q => q.map(f).join()).join(' '), blob = (d, c) => `<path d="${d}" fill="${c}"/>`;
  // one lap of scenery in metres, y down from the floor line; drawn often enough to fill the screen on both sides of her
  const layer = (sel, svg) => {
    const n = 4, id = 'lay-' + sel.slice(1); $(sel).innerHTML = `<svg style="width:calc(${LAP * n}*var(--m));height:100vh;left:calc(${-LAP}*var(--m))"><defs><g id="${id}">${svg}</g></defs><g style="transform:translateY(calc(100vh - var(--floor)))">${[...Array(n)].map((_, i) => `<g style="transform:translateX(calc(${LAP * i}*var(--m)))"><use href="#${id}" style="transform:scale(calc(var(--k)))"/></g>`).join('')}</g></svg>`;
  };
  const leaf = (x, y, a, l, w) => { const c = Math.cos(a), s = Math.sin(a), at = (u, v) => `${f(x + c * u - s * v)} ${f(y + s * u + c * v)}`; return `M${at(0, 0)}Q${at(l * .4, -w)} ${at(l, l * .16)}Q${at(l * .4, w * .35)} ${at(0, 0)}`; };
  const fern = (x, y, s) => { let d = ''; const n = 7; for (let i = 0; i < n; i++) d += leaf(x, y, -2.75 + i / (n - 1) * 2.36 + rnd(-.1, .1), s * rnd(.75, 1.1), s * .15); return d; };
  const tuft = (x, y, s) => { let d = ''; for (let i = 0; i < 5; i++) { const o = (i - 2) * .035 * s, t = (i - 2) * .11 * s + rnd(-.04, .04); d += `M${f(x + o - .018)} ${f(y)}L${f(x + o + t)} ${f(y - s * rnd(.16, .34))}L${f(x + o + .022)} ${f(y)}`; } return d; };
  const trunk = (x, w, h) => `M${f(x - w * 1.9)} .1Q${f(x - w * .6)} -.5 ${f(x - w / 2)} -1.7L${f(x - w * .42)} ${-h}H${f(x + w * .42)}L${f(x + w / 2)} -1.7Q${f(x + w * .6)} -.5 ${f(x + w * 1.9)} .1Z`;
  const palm = (x, h) => { const t = x + rnd(-.5, .5); let d = `M${f(x - .13)} .1Q${f(x + .1)} ${f(-h * .5)} ${f(t - .07)} ${-h}H${f(t + .07)}Q${f(x + .32)} ${f(-h * .5)} ${f(x + .16)} .1Z`; for (let i = 0; i < 9; i++) d += leaf(t, -h, -3.5 + i * .47, rnd(1.2, 1.7), .3); return d; };
  const vine = (x, l) => { let d = `M${f(x)} -7L${f(x + .03)} ${f(-7 + l)}h.03L${f(x + .06)} -7Z`; for (let y = .2; y < l; y += .24) d += leaf(x + .03, -7 + y, rnd(.2, 1) + (rnd() < .5 ? 0 : 1.5), .22, .09); return d; };

  { let d = ''; for (let x = .8; x < LAP - 1; x += rnd(1.4, 3.4)) d += trunk(x, rnd(.22, .62), 9); layer('.far', blob(d + `M-.1 9V-.25Q${LAP / 4} -.6 ${LAP / 2} -.3T${LAP + .1} -.25V9Z`, '#33705f')); }
  { let d = ''; for (let x = 2; x < LAP - 2; x += rnd(4.6, 7.4)) d += rnd() < .5 ? palm(x, rnd(2.6, 3.9)) : trunk(x, rnd(.3, .5), 9) + vine(x + rnd(1, 1.8), rnd(1.6, 3.4)); for (let x = .8; x < LAP - .6; x += rnd(.9, 1.7)) d += fern(x, .05, rnd(.5, .95)); layer('.mid', blob(d + `M-.1 9V-.06H${LAP + .1}V9Z`, '#1a5650')); }
  { const ink = '#062b2c', edge = '#0f4a45', gold = '#c98a35'; let d = `M-.02 9V0H${GAP[0]}l.1 .9 -.14 1 .1 7.100ZM${GAP[1]} 9l-.08-7 .13-1.100L${GAP[1]} 0H${LAP + .02}V9Z`, g = '';
    for (let x = .3; x < LAP; x += rnd(.35, 1.1)) if (x < GAP[0] - .3 || x > GAP[1] + .3) g += tuft(x, .02, rnd(.6, 1.2)); for (const x of [3.2, 9.6, 12.4, 20.3, 22.6, 30.6, 33.4]) g += fern(x, .05, rnd(.34, .5));
    // the gate she slides under: a post behind, a carved lintel across it
    const [gx, gh] = GATE; let gate = `<path d="M${gx - .34} .05V${-gh}H${gx + .34}V.05Z" fill="${edge}"/><path d="M${gx - 1} ${-gh}V${f(-gh - .62)}H${gx + 1}V${-gh}ZM${gx - .8} ${f(-gh - .65)}V${f(-gh - .95)}H${gx + .8}V${f(-gh - .65)}ZM${gx - .46} ${f(-gh - .98)}V${f(-gh - 1.22)}H${gx + .46}V${f(-gh - .98)}Z" fill="${ink}"/><path d="M${gx - .4} ${f(-gh - .2)}v-.24h.24v.12h-.12v.12zM${gx + .4} ${f(-gh - .2)}v-.24h-.24v.12h.12v.12zM${gx - .07} ${f(-gh - .2)}h.14v-.24h-.14z" fill="${gold}"/>`; gate += blob(tuft(gx - .7, -gh - .94, .7) + tuft(gx + .62, -gh - .94, .8) + fern(gx + .1, -gh - 1.2, .4) + leaf(gx + .98, -gh - .55, 1.2, .6, .14) + leaf(gx + .9, -gh - .5, 1.9, .45, .12), ink);
    const [lx, lr] = LOG, log = `<circle cx="${lx}" cy="${-lr + .04}" r="${lr}" fill="${ink}"/><g fill="none" stroke="${gold}" stroke-width=".025"><circle cx="${lx}" cy="${-lr + .04}" r="${lr * .74}"/><circle cx="${lx - .02}" cy="${-lr + .05}" r="${lr * .5}"/><circle cx="${lx - .03}" cy="${-lr + .05}" r="${lr * .25}"/></g>` + blob(tuft(lx + .1, -lr * 2 + .06, .5) + fern(lx - .4, .03, .32), ink);
    layer('.track', blob(d + g, ink) + gate + log); }
  { let d = ''; for (const x of [5, 15.5, 27]) d += fern(x, 2.0, rnd(1.5, 2.0)); layer('.near', blob(d, '#04201f')); }
  $('.rays').innerHTML = [...Array(16)].map((_, i) => `<path transform="rotate(${i * 22.5})" d="${i % 2 ? 'M-4 -42L0 -50L4 -42Z' : 'M-6 -42L0 -58L6 -42Z'}"/>`).join('');
  const size = () => el.style.setProperty('--k', Math.min(innerHeight * .19, innerWidth * .33)); size(); addEventListener('resize', size);

  const img = $('.her img'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, wait = ms => new Promise(r => setTimeout(r, ms)); let shown = 0;
  const ready = Promise.race([img.decode().catch(() => {}), wait(2500)]).then(() => { if (!calm) el.classList.add('run'); });
  window.loading = {
    ready,
    /** Report progress, 0 to 1, and give the screen a moment to show it. */
    async to(p) { if (p < shown) return; shown = p; const n = Math.round(p * 100); $('.meter').setAttribute('aria-valuenow', n); $('.meter b').textContent = n + '%'; $('.meter em').style.transform = `scaleX(${p})`; await Promise.race([new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))), wait(80)]); },
    fail(t) { el.classList.add('failed'); $('.fail').textContent = t; },
    done() { document.body.classList.remove('loading'); setTimeout(() => el.remove(), 900); },
  };
  // the audit tool asks for these before the game has loaded, so they wait for it (main.js, ?test only)
  if (new URLSearchParams(location.search).has('test')) { const game = new Promise(r => window.auditReady = r); window.__THREE_GAME_TEST_HOOKS__ = Object.fromEntries(['seed', 'setState', 'setPausedForScreenshot'].map(k => [k, async v => (await game)[k](v)])); }
})();
