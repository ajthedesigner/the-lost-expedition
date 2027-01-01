// Keyboard, mouse, gamepad and touch, folded into one small state.
import { clamp } from './collide.js';
/** What each action is on the keyboard, and the spare keys that also work as long as nobody gave them another job. */
export const KEYMAP = { up: 'KeyW', left: 'KeyA', down: 'KeyS', right: 'KeyD', jump: 'Space', slide: 'ShiftLeft', walk: 'KeyQ', view: 'KeyF' }, SPARE = { up: ['ArrowUp'], left: ['ArrowLeft'], down: ['ArrowDown'], right: ['ArrowRight'], slide: ['ShiftRight', 'KeyC'] };
const WALK = .4, STICK = 52; // STICK: thumb travel in px for full speed
/** Round dead zone with a soft start: a resting or worn stick does nothing, the first half is for walking, the rim is always full speed. */
export const shape = (x, y, dead = .14, pow = 1.35) => { const l = Math.hypot(x, y), k = clamp((l - dead) / (.93 - dead), 0, 1) ** pow; return l > dead ? [x / l * k, y / l * k] : [0, 0]; };
export class Input {
  constructor(el) {
    this.el = el; this.k = new Set(); this.jump = this.slide = false; this.jp = this.sp = false; this.lx = this.ly = 0; this.mx = this.my = 0; this.pad = false; this.touch = false; this.on = {}; this.locked = false; this.gb = {}; this.tj = this.ts = false; this.stick = null; this.drag = null; this.sx = this.sy = 0;
    this.bind(KEYMAP); this.set = { look: 1, stick: 1, invert: false, rumble: true }; this.want = false; this.triedT = -9e9; this.lockT = 0; this.nav = 0; this.tapT = 0; this.held = { tj: new Set(), ts: new Set() };
    if (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) this.fingers(true); this.base = document.querySelector('#stick'); this.knob = document.querySelector('#stick i');
    // --- keyboard. Keys are places on the board (code), so WASD stays in the same spot on every layout; single letters like M go by what is printed on them
    addEventListener('keydown', e => {
      if (e.key === 'Meta' || e.key === 'Control') this.k.clear(); // macOS never sends the key-up of anything let go while Cmd is down: she would run on by herself
      if (e.metaKey || e.ctrlKey) return; if (!e.shiftKey) this.k.delete('ShiftLeft'), this.k.delete('ShiftRight');
      const ui = e.target.closest?.('button,input,select,summary'); if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', ...Object.values(this.map)].includes(e.code) && !ui && (e.code !== 'Tab' || this.want)) e.preventDefault(); if (e.repeat) return;
      this.pad = false; this.k.add(e.code); if (this.by.jump.includes(e.code)) this.jp = true; if (this.by.slide.includes(e.code)) this.sp = true; if (this.want && !this.locked) this.lock(); this.fire('key', e); if (this.by.view.includes(e.code)) this.fire('centre');
    });
    addEventListener('keyup', e => { this.k.delete(e.code); if (e.key === 'Meta') this.k.clear(); if (e.key === 'Shift' && !e.shiftKey) this.k.delete('ShiftLeft'), this.k.delete('ShiftRight'); });
    addEventListener('blur', () => this.clear()); document.addEventListener('visibilitychange', () => document.hidden && this.clear());
    // --- mouse. Without pointer lock (refused, or an embedded page) dragging still looks around
    addEventListener('mousemove', e => { if (!(this.locked ? performance.now() - this.lockT > 60 : this.want && e.buttons & 1)) return; this.pad = false; const k = this.set.look; this.lx += clamp(e.movementX, -160, 160) * .0023 * k; this.ly += clamp(e.movementY, -160, 160) * .0019 * k; });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === el; this.lockT = performance.now(); if (was && !this.locked) { this.k.delete('M0'); this.k.delete('M2'); if (this.left) this.left = false; else if (this.want) { this.want = false; this.fire('unlock'); } } });
    addEventListener('mousedown', e => { if (!this.locked) return; this.pad = false; if (e.button === 0) { this.jp = true; this.k.add('M0'); } if (e.button === 2) { this.sp = true; this.k.add('M2'); } if (e.button === 1) { this.fire('centre'); e.preventDefault(); } });
    addEventListener('mouseup', e => this.k.delete('M' + e.button)); addEventListener('contextmenu', e => e.preventDefault());
    // finger or mouse: the layout follows whichever was used last. Decided on the click, not on the press: a press that moves the page makes its own click miss the button
    let by = ''; addEventListener('pointerdown', e => by = e.pointerType, true); addEventListener('click', e => { if (e.isTrusted && e.detail && by && (by === 'touch') !== this.touch) this.fingers(by === 'touch'); }, true);
    // --- touch. The stick appears under the thumb and is towed along when the thumb goes past its rim; the rest of the screen looks around
    el.addEventListener('touchstart', e => {
      this.fingers(true); this.pad = false; for (const t of e.changedTouches) { const q = { id: t.identifier, x: t.clientX, y: t.clientY }; if (t.clientX < innerWidth * .45 && !this.stick) { this.stick = q; this.place(q); } else if (!this.drag) { this.drag = q; const n = performance.now(); if (n - this.tapT < 300) this.fire('centre'); this.tapT = n; } } e.preventDefault();
    }, { passive: false });
    addEventListener('touchmove', e => { for (const t of e.changedTouches) {
      if (this.stick?.id === t.identifier) { const s = this.stick; let dx = t.clientX - s.x, dy = t.clientY - s.y; const l = Math.hypot(dx, dy) || 1, over = l - STICK * 1.15; if (over > 0) { s.x += dx / l * over; s.y += dy / l * over; this.place(s); } const m = Math.min(1, l / STICK); dx *= m / l; dy *= m / l; this.sx = dx; this.sy = -dy; }
      else if (this.drag?.id === t.identifier) { const k = 5.2 / clamp(Math.max(innerWidth, innerHeight), 640, 1100) * this.set.look; this.lx += clamp(t.clientX - this.drag.x, -90, 90) * k; this.ly += clamp(t.clientY - this.drag.y, -90, 90) * k * .66; this.drag.x = t.clientX; this.drag.y = t.clientY; this.tapT = 0; } } }, { passive: true });
    const end = e => { for (const t of e.changedTouches) { if (this.stick?.id === t.identifier) this.home(); if (this.drag?.id === t.identifier) this.drag = null; } }; addEventListener('touchend', end); addEventListener('touchcancel', end);
    for (const [id, a, b] of [['t-jump', 'tj', 'jp'], ['t-slide', 'ts', 'sp']]) { const n = document.getElementById(id), H = this.held[a]; n?.addEventListener('pointerdown', e => { H.add(e.pointerId); this[a] = this[b] = true; this.pad = false; n.classList.add('on'); e.preventDefault(); }); for (const v of ['pointerup', 'pointercancel']) addEventListener(v, e => { if (H.delete(e.pointerId) && !H.size) { this[a] = false; n?.classList.remove('on'); } }); }
  }
  /** Give actions their keys. A spare key that was given away stops being a spare. */
  bind(map) { this.map = { ...KEYMAP, ...map }; const used = Object.values(this.map); this.by = {}; for (const a in KEYMAP) this.by[a] = [this.map[a], ...(SPARE[a] || []).filter(c => !used.includes(c))]; this.ver = (this.ver || 0) + 1; this.k?.clear(); }
  uses(code) { return Object.values(this.map).includes(code); }
  /** What is printed on the key of an action, on this keyboard. */
  name(a, code = this.map[a]) { const l = this.lay?.get(code); return l && /^\S$/.test(l) ? l.toUpperCase() : { Space: 'Space', ArrowUp: '\u2191', ArrowDown: '\u2193', ArrowLeft: '\u2190', ArrowRight: '\u2192', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`', CapsLock: 'Caps', Backspace: 'Delete' }[code] || code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ').replace(/^(Shift|Alt)(Left|Right)$/, '$1'); }
  fire(n, e) { this.on[n]?.(e); }
  /** The letter on the key that was pressed, on any layout. */
  letter(e) { return /^[a-z]$/i.test(e.key) ? e.key.toUpperCase() : e.code.replace(/^Key/, ''); }
  fingers(v) { this.touch = v; document.body.classList.toggle('touch', v); if (!v) this.home(); }
  place(s) { const b = this.base; if (!b) return; const r = b.offsetWidth / 2; b.style.left = s.x - r + 'px'; b.style.top = s.y - r + 'px'; b.style.bottom = 'auto'; b.classList.add('on'); }
  home() { this.stick = null; this.sx = this.sy = 0; const b = this.base; if (b) { b.style.left = b.style.top = b.style.bottom = ''; b.classList.remove('on'); } }
  /** Forget everything that is held: the window went away, and key-ups with it. */
  clear() { this.k.clear(); this.jp = this.sp = this.tj = this.ts = false; this.lx = this.ly = 0; this.drag = null; this.held.tj.clear(); this.held.ts.clear(); this.home(); for (const n of document.querySelectorAll('#touch .on')) n.classList.remove('on'); }
  /** Browsers refuse a lock for about a second after Esc, so a refused one is asked for again on the next key or click. */
  lock() { if (this.touch || !this.el.requestPointerLock) return; this.want = true; const n = performance.now(); if (n - this.triedT < 700) return; this.triedT = n; this.el.requestPointerLock()?.catch?.(() => {}); }
  unlock() { this.want = false; if (document.pointerLockElement) { this.left = true; document.exitPointerLock(); } } // left: we let go ourselves. The news comes late, maybe after a quick resume, and must not pause again
  /** Small knocks in the hands: strong and weak motor 0..1, milliseconds. */
  rumble(a, b, ms) { if (!this.set.rumble) return; if (this.pad) this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: a, weakMagnitude: b })?.catch?.(() => {}); else if (this.touch && a > .3) navigator.vibrate?.(Math.min(24, ms * .16)); }
  /** Of several pads, the one last touched. Unmapped ones still give stick, two buttons and start. */
  pick() { const l = [...(navigator.getGamepads?.() || [])].filter(g => g && g.connected !== false), busy = g => g.buttons.some(b => b.pressed) || Math.hypot(g.axes[0] || 0, g.axes[1] || 0) > .3, live = l.filter(busy); if (live.length) this.gi = (live.find(g => g.index === this.gi) || live.find(g => g.mapping === 'standard') || live[0]).index; return l.find(g => g.index === this.gi) || l.find(g => g.mapping === 'standard'); }
  poll(dt) {
    if (this.touch && this.knob) this.knob.style.transform = `translate(${this.sx * 40}px,${-this.sy * 40}px)`;
    const B = this.by, h = (...a) => a.some(c => this.k.has(c)); let x = (h(...B.right) ? 1 : 0) - (h(...B.left) ? 1 : 0), y = (h(...B.up) ? 1 : 0) - (h(...B.down) ? 1 : 0); if (h(...B.walk)) { const l = Math.hypot(x, y) || 1; x *= WALK / l; y *= WALK / l; } if (this.sx || this.sy) [x, y] = shape(this.sx, this.sy, .1, 1.2);
    let j = h(...B.jump, 'M0') || this.tj, s = h(...B.slide, 'M2') || this.ts; const p = this.gp = this.pick();
    if (p) {
      const std = p.mapping === 'standard', b = i => !!p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > .35), edge = (i, f) => { const v = b(i); if (v && !this.gb[i]) { this.pad = true; f(); } this.gb[i] = v; };
      let [gx, gy] = shape(p.axes[0] || 0, p.axes[1] || 0); if (std) { const u = b(15) - b(14), v = b(13) - b(12); if (u || v) { const l = Math.hypot(u, v); gx = u / l; gy = v / l; } } if (gx || gy) { x = gx; y = -gy; this.pad = true; }
      if (std) { const [rx, ry] = shape(p.axes[2] || 0, p.axes[3] || 0, .12, 1.7), k = this.set.stick; if (rx || ry) this.pad = true; this.lx += rx * dt * 3.6 * k; this.ly += ry * dt * 2.3 * k; } // slow near the middle for aiming, quick at the rim
      edge(0, () => { this.jp = true; this.fire('any'); }); edge(1, () => { this.sp = true; this.fire('back'); }); if (std) { edge(2, () => this.sp = true); edge(7, () => this.sp = true); edge(3, () => this.fire('restart')); edge(11, () => this.fire('centre')); edge(4, () => this.fire('centre')); } edge(9, () => this.fire('start'));
      j = j || b(0); s = s || b(1) || (std && (b(2) || b(7)));
      // menus: one step per push, then repeats while held
      const d = Math.abs(gy) > .5 ? (gy > 0 ? 'down' : 'up') : Math.abs(gx) > .5 ? (gx > 0 ? 'right' : 'left') : ''; if (d !== this.nd) { this.nd = d; this.nav = .38; if (d) this.fire('nav', d); } else if (d && (this.nav -= dt) < 0) { this.nav = .11; this.fire('nav', d); }
    } else this.gb = {};
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.mx = x; this.my = y; this.jump = j; this.slide = s;
  }
  take() { const o = { lx: this.lx, ly: this.ly * (this.set.invert ? -1 : 1), jp: this.jp, sp: this.sp }; this.lx = this.ly = 0; this.jp = this.sp = false; return o; }
}
