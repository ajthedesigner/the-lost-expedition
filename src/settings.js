import { KEYMAP } from './input.js';
const pct = v => Math.round(v * 100) + '%';
// The settings panel, and moving around every menu by gamepad and arrow keys. Values are saved with the rest (macaw2-set).
const $ = id => document.getElementById(id), DEF = { look: 1, stick: 1, invert: false, follow: 2, rumble: true, motion: true, music: 1, effects: 1, sound: true }, FOLLOW = ['Off', 'Gentle', 'Full'], SHOW = { look: v => v.toFixed(1), stick: v => v.toFixed(1), follow: v => FOLLOW[v], music: pct, effects: pct };
const ACTS = { up: 'Forward', down: 'Back', left: 'Left', right: 'Right', jump: 'Jump', slide: 'Slide', walk: 'Walk', view: 'Turn view' }, TAKEN = /^(Escape|Tab|Enter|F\d+|Meta.*|Control.*|OS.*|ContextMenu|Fn|)$/; // keys the browser or the menus need
export class Settings {
  constructor({ inp, snd, cc, load, save, calm, motion }) {
    DEF.motion = !calm; this.motion = motion;
    this.inp = inp; this.snd = snd; this.cc = cc; this.save = save; this.t = -9e9; const s = load('set', null), v = this.v = { ...DEF }; // anything missing or of the wrong kind falls back to its default
    if (s && typeof s === 'object') for (const k in DEF) if (typeof s[k] === typeof DEF[k] && (typeof DEF[k] !== 'number' || Number.isFinite(s[k]))) v[k] = s[k];
    for (const k of ['look', 'stick', 'follow', 'music', 'effects']) { const n = $('s-' + k); v[k] = Math.min(+n.max, Math.max(+n.min, k === 'follow' ? Math.round(v[k]) : v[k])); n.value = v[k]; n.addEventListener('input', () => { v[k] = +n.value; this.apply(); }); }
    for (const k of ['invert', 'rumble', 'motion', 'sound']) $('s-' + k).onclick = () => { v[k] = !v[k]; this.apply(); };
    const ks = load('keys', null), map = {}; if (ks && typeof ks === 'object') for (const a in KEYMAP) if (typeof ks[a] === 'string' && !TAKEN.test(ks[a])) map[a] = ks[a]; if (new Set(Object.values({ ...KEYMAP, ...map })).size === Object.keys(KEYMAP).length) inp.bind(map);
    for (const a in ACTS) { const n = document.createElement('button'); n.className = 'key'; n.dataset.act = a; n.innerHTML = `<span>${ACTS[a]}</span><kbd data-a="${a}"></kbd>`; n.onclick = () => this.ask(a, n); $('s-keys').append(n); } $('s-keys-reset').onclick = () => { this.stopAsk(); inp.bind({}); save('keys', null); this.label(); $('s-key-note').textContent = 'The keys are back to how they were.'; };
    addEventListener('keydown', e => this.asked && this.got(e), true); addEventListener('pointerdown', e => { if (this.asked && !e.target.closest?.('.key')) this.stopAsk(); }, true);
    for (const b of document.querySelectorAll('.set')) b.onclick = () => this.open(b); $('s-back').onclick = () => this.close(); addEventListener('pointerdown', () => document.body.classList.remove('padnav')); this.apply(false); this.names();
  }
  apply(keep = true) {
    const v = this.v; for (const k in SHOW) { const n = $('s-' + k), t = SHOW[k](v[k]); n.nextElementSibling.textContent = t; n.setAttribute('aria-valuetext', t); n.style.setProperty('--at', (v[k] - n.min) / (n.max - n.min)); } for (const k of ['invert', 'rumble', 'motion', 'sound']) $('s-' + k).setAttribute('aria-checked', v[k]);
    Object.assign(this.inp.set, v); this.cc.follow = [0, .4, 1][v.follow]; this.snd.mute(!v.sound); this.snd.levels(v.music, v.effects); this.motion(v.motion); $('mute').textContent = `Sound: ${v.sound ? 'on' : 'off'}`; if (keep) this.save('set', v);
  }
  sound() { this.v.sound = !this.v.sound; this.apply(); }
  /** On AZERTY and the like, print the letters that are really on those keys. */
  async names() { this.label(); try { const m = await navigator.keyboard?.getLayoutMap?.(); if (m) { this.inp.lay = m; this.inp.ver++; this.label(); } } catch {} }
  label() { const i = this.inp; for (const n of document.querySelectorAll('kbd[data-a]')) n.textContent = i.name(n.dataset.a); for (const n of document.querySelectorAll('kbd[data-k]')) n.textContent = i.name('', n.dataset.k); $('alt-c').hidden = !i.by.slide.includes('KeyC'); $('alt-r').hidden = i.uses('KeyR'); for (const n of document.querySelectorAll('.key')) n.setAttribute('aria-label', `${ACTS[n.dataset.act]}: ${i.name(n.dataset.act)}. Change`); }
  /** Changing a key: press the button, then the key. A key that already has a job swaps with this one, so no action is ever left without. */
  ask(a, n) { this.stopAsk(); this.asked = a; this.askN = n; n.classList.add('ask'); n.querySelector('kbd').textContent = 'Press a key'; $('s-key-note').textContent = `Press the new key for ${ACTS[a]}. Esc leaves it as it is.`; }
  stopAsk() { if (!this.asked) return; this.asked = null; this.askN.classList.remove('ask'); $('s-key-note').textContent = ''; this.label(); }
  got(e) {
    e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return; const a = this.asked, c = e.code, i = this.inp; if (c === 'Escape') return this.stopAsk(); if (TAKEN.test(c)) { $('s-key-note').textContent = 'That key is needed elsewhere. Try another.'; return; }
    const m = { ...i.map }, o = Object.keys(m).find(k => m[k] === c && k !== a), was = m[a]; m[a] = c; if (o) m[o] = was; i.bind(m); this.save('keys', m); this.stopAsk(); $('s-key-note').textContent = o ? `${ACTS[a]} is now ${i.name(a)}, and ${ACTS[o]} is ${i.name(o)}.` : `${ACTS[a]} is now ${i.name(a)}.`;
  }
  get isOpen() { return !$('settings').hidden; }
  open(from) { this.from = from; $('settings').hidden = false; $('settings').scrollTop = 0; $('s-look').focus({ preventScroll: true }); }
  close() { this.stopAsk(); $('settings').hidden = true; this.from?.focus(); }
  /** The menu in front, if any. */
  top() { return ['lost', 'settings', 'pause', 'finish'].map($).find(n => !n.hidden) || (/playing|loading|done/.test(document.body.className) ? null : $('title')); }
  /** A result screen just came up: whoever is still hammering Jump must not skip it, however long that goes on. */
  show(id) { this.t = performance.now(); const on = () => { const left = 650 - (performance.now() - this.t); if (left > 0) setTimeout(on, left); else if ($(id).offsetParent) $(id).focus(); }; on(); }
  ok() { const s = this.top(), a = document.activeElement, n = performance.now(); if (!s) return; if (n - this.t < 650) { this.t = n; return; } document.body.classList.toggle('padnav', this.inp.pad); (s.contains(a) && a !== s && a.click ? a : s.querySelector('.go')).click(); }
  back() { if (this.asked) return this.stopAsk(); if (this.isOpen) this.close(); else if (!$('pause').hidden) $('resume').click(); }
  nav(d) {
    const s = this.top(); if (!s) return; document.body.classList.add('padnav'); const a = document.activeElement, l = [...s.querySelectorAll('button,input')].filter(n => n.offsetParent); if (!s.contains(a) || a === s) return (s.querySelector('.go') || l[0]).focus();
    if (a.type === 'range' && (d === 'left' || d === 'right')) { d === 'left' ? a.stepDown() : a.stepUp(); a.dispatchEvent(new Event('input')); return; }
    const r = a.getBoundingClientRect(), ax = d === 'left' || d === 'right', sg = d === 'right' || d === 'down' ? 1 : -1, c = q => [(q.left + q.right) / 2, (q.top + q.bottom) / 2], [x, y] = c(r); let best = 1e9, to = null;
    for (const n of l) { if (n === a) continue; const [u, w] = c(n.getBoundingClientRect()), go = ((ax ? u - x : w - y)) * sg, off = Math.abs(ax ? w - y : u - x); if (go < 6 || (ax && off > 30)) continue; const k = go + off * (ax ? 1 : .3); if (k < best) { best = k; to = n; } } to?.focus();
  }
  /** Keys that belong to a menu. True means: handled, not for the game. */
  key(e) {
    if (e.code === 'Escape' && performance.now() - this.inp.lockT < 350) return true; // the same Esc that released the mouse and paused must not also resume
    const s = this.top(); if (!s) return false; const m = /^Arrow(Up|Down|Left|Right)$/.exec(e.code), on = e.target.closest?.('button,input');
    if (m && !(on?.type === 'range' && /Left|Right/.test(m[1]))) { e.preventDefault(); this.nav(m[1].toLowerCase()); return true; } if (['Enter', 'Space'].includes(e.code) && !on) { this.ok(); return true; }
    if (this.isOpen && (e.code === 'Escape' || this.inp.letter(e) === 'P')) { this.close(); return true; } return false;
  }
}
