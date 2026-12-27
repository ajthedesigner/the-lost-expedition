// The settings panel, and moving around every menu by gamepad and arrow keys. Values are saved with the rest (macaw2-set).
const $ = id => document.getElementById(id), DEF = { look: 1, stick: 1, invert: false, follow: 2, rumble: true, sound: true }, FOLLOW = ['Off', 'Gentle', 'Full'], SHOW = { look: v => v.toFixed(1), stick: v => v.toFixed(1), follow: v => FOLLOW[v] };
export class Settings {
  constructor({ inp, snd, cc, load, save }) {
    this.inp = inp; this.snd = snd; this.cc = cc; this.save = save; this.t = -9e9; const s = load('set', null), v = this.v = { ...DEF }; // anything missing or of the wrong kind falls back to its default
    if (s && typeof s === 'object') for (const k in DEF) if (typeof s[k] === typeof DEF[k] && (typeof DEF[k] !== 'number' || Number.isFinite(s[k]))) v[k] = s[k];
    for (const k of ['look', 'stick', 'follow']) { const n = $('s-' + k); v[k] = Math.min(+n.max, Math.max(+n.min, k === 'follow' ? Math.round(v[k]) : v[k])); n.value = v[k]; n.addEventListener('input', () => { v[k] = +n.value; this.apply(); }); }
    for (const k of ['invert', 'rumble', 'sound']) $('s-' + k).onclick = () => { v[k] = !v[k]; this.apply(); };
    for (const b of document.querySelectorAll('.set')) b.onclick = () => this.open(b); $('s-back').onclick = () => this.close(); addEventListener('pointerdown', () => document.body.classList.remove('padnav')); this.apply(false); this.names();
  }
  apply(keep = true) {
    const v = this.v; for (const k in SHOW) { const n = $('s-' + k), t = SHOW[k](v[k]); n.nextElementSibling.textContent = t; n.setAttribute('aria-valuetext', t); n.style.setProperty('--at', (v[k] - n.min) / (n.max - n.min)); } for (const k of ['invert', 'rumble', 'sound']) $('s-' + k).setAttribute('aria-checked', v[k]);
    Object.assign(this.inp.set, v); this.cc.follow = [0, .4, 1][v.follow]; this.snd.mute(!v.sound); $('mute').textContent = `Sound: ${v.sound ? 'on' : 'off'}`; if (keep) this.save('set', v);
  }
  sound() { this.v.sound = !this.v.sound; this.apply(); }
  /** On AZERTY and the like, print the letters that are really on those keys. */
  async names() { try { const m = await navigator.keyboard?.getLayoutMap?.(); if (m) for (const n of document.querySelectorAll('kbd[data-k]')) { const c = m.get(n.dataset.k); if (c && /^\S$/.test(c)) n.textContent = c.toUpperCase(); } } catch {} }
  get isOpen() { return !$('settings').hidden; }
  open(from) { this.from = from; $('settings').hidden = false; $('settings').scrollTop = 0; $('s-look').focus({ preventScroll: true }); }
  close() { $('settings').hidden = true; this.from?.focus(); }
  /** The menu in front, if any. */
  top() { return ['settings', 'pause', 'finish'].map($).find(n => !n.hidden) || (/playing|loading|done/.test(document.body.className) ? null : $('title')); }
  /** A result screen just came up: whoever is still hammering Jump must not skip it, however long that goes on. */
  show(id) { this.t = performance.now(); const on = () => { const left = 650 - (performance.now() - this.t); if (left > 0) setTimeout(on, left); else if ($(id).offsetParent) $(id).focus(); }; on(); }
  ok() { const s = this.top(), a = document.activeElement, n = performance.now(); if (!s) return; if (n - this.t < 650) { this.t = n; return; } document.body.classList.toggle('padnav', this.inp.pad); (s.contains(a) && a !== s && a.click ? a : s.querySelector('.go')).click(); }
  back() { if (this.isOpen) this.close(); else if (!$('pause').hidden) $('resume').click(); }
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
