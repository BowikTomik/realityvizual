// RealityVizual v3 · animace, střihárna, kalkulačka a kvíz, bez knihoven
(function () {
  'use strict';

  // DOPLNIT: adresa, která přijme objednávku. Web běží na Cloudflare, kde Netlify Forms nefunguje.
  // Dokud je prázdná, kvíz objednávku připraví do e-mailu, takže se žádná neztratí.
  const ENDPOINT = '';
  const ORDER_EMAIL = 'tomas@realityvizual.cz';

  const SCENES = [
    { id: 'dum', name: 'Dům', tip: 'Začněte domem zvenku' },
    { id: 'obyvak', name: 'Obývák', tip: 'Foťte z rohu, vejde se víc' },
    { id: 'kuchyn', name: 'Kuchyň', tip: 'Rozsviťte všechna světla' },
    { id: 'loznice', name: 'Ložnice', tip: 'Telefon držte rovně, ve výšce hrudníku' },
    { id: 'terasa', name: 'Terasa', tip: 'Nakonec to, kvůli čemu se tam bude chtít bydlet' }
  ];

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const root = document.documentElement;
  const ANIM = root.classList.contains('anim');
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const part = (p, a, b) => clamp((p - a) / (b - a));
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const easeInOut = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const czk = n => Math.round(n).toLocaleString('cs-CZ').replace(/\s/g, '\u00a0') + '\u00a0Kč';
  const scene = (id, box = '0 0 480 270') => '<svg viewBox="' + box + '" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><use href="#s-' + id + '"/></svg>';
  const icon = id => '<svg aria-hidden="true"><use href="#i-' + id + '"/></svg>';

  /* ---------- Nadpisy po řádcích, věta po slovech ---------- */

  // Dělí jen na běžných mezerách, nezlomitelné mezery zůstanou pohromadě.
  function splitWords(el, wrap) {
    const words = el.textContent.trim().split(/[ \n\t]+/);
    el.textContent = '';
    words.forEach((w, i) => { if (i) el.append(' '); el.append(wrap(w)); });
  }
  const lineHeads = $$('[data-lines]');
  const statement = $('[data-words]');
  let words = [];
  if (ANIM) {
    lineHeads.forEach(h => splitWords(h, w => {
      const o = document.createElement('span'); o.className = 'ln';
      const i = document.createElement('i'); i.textContent = w; o.append(i);
      return o;
    }));
    splitWords(statement, w => { const s = document.createElement('span'); s.className = 'w'; s.textContent = w; return s; });
    words = $$('.w', statement);
  }
  function numberLines() {
    lineHeads.forEach(h => {
      let line = -1, last = null;
      $$('.ln', h).forEach(s => {
        if (last === null || Math.abs(s.offsetTop - last) > 8) { line++; last = s.offsetTop; }
        s.style.setProperty('--l', line);
      });
    });
  }
  $$('#giant .g').forEach((g, i) => g.style.setProperty('--n', i));

  const seen = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); }
  }), { rootMargin: '0px 0px -14% 0px', threshold: .12 });
  [...lineHeads, ...$$('[data-rise], #giant, .prices')].forEach(el => {
    if (el.closest('.hero')) requestAnimationFrame(() => el.classList.add('in')); else seen.observe(el);
  });

  /* ---------- Video složené z fotek ---------- */

  const SHOT = 1900, CUT = 560;
  class Film {
    constructor(el, opts = {}) {
      this.el = el; this.opts = opts; this.anims = []; this.list = []; this.state = 'idle';
      this.btn = document.createElement('button');
      this.btn.type = 'button'; this.btn.className = 'film-btn'; this.btn.hidden = true;
      this.btn.addEventListener('click', () => this.toggle());
      el.append(this.btn);
    }
    label(name, text) { this.btn.innerHTML = icon(name); this.btn.setAttribute('aria-label', text); }
    load(list) {
      this.stop();
      this.list = list;
      $$('.shot, .film-bars, .film-empty', this.el).forEach(n => n.remove());
      const bars = document.createElement('div'); bars.className = 'film-bars';
      list.forEach((s, i) => {
        const d = document.createElement('div'); d.className = 'shot'; d.style.zIndex = i + 1;
        d.innerHTML = scene(s.id) + '<b>' + s.name + '</b>';
        this.el.append(d);
        bars.append(document.createElement('i'));
      });
      this.el.append(bars);
      this.btn.hidden = !list.length;
      this.label('play', 'Přehrát video');
    }
    play() {
      if (!this.list.length) return;
      this.stop(true);
      this.state = 'playing';
      this.label('pause', 'Zastavit video');
      const shots = $$('.shot', this.el), bars = $$('.film-bars i', this.el);
      const enter = [
        [{ clipPath: 'inset(0 0 0 100%)' }, { clipPath: 'inset(0 0 0 0)' }],
        [{ transform: 'translateY(100%)' }, { transform: 'none' }],
        [{ clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(76% at 50% 50%)' }],
        [{ transform: 'translateX(-100%)' }, { transform: 'none' }]
      ];
      const add = (el, kf, o) => { const a = el.animate(kf, Object.assign({ fill: 'both' }, o)); this.anims.push(a); return a; };
      let last;
      shots.forEach((s, i) => {
        const at = i * SHOT;
        if (i) add(s, enter[(i - 1) % 4], { duration: ANIM ? CUT : 1, delay: at, easing: 'cubic-bezier(.6,0,.15,1)' });
        if (ANIM) {
          const dir = i % 2 ? -1 : 1;
          add(s.firstElementChild, [{ transform: 'scale(1.03)' }, { transform: 'scale(1.17) translate(' + dir * 2.4 + '%,' + (i % 3 - 1) * 1.6 + '%)' }], { duration: SHOT + CUT, delay: at, easing: 'linear' });
          add(s.lastElementChild, [{ transform: 'translateY(140%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 480, delay: at + (i ? 330 : 120), easing: 'cubic-bezier(.3,1.4,.5,1)' });
        }
        last = bars[i].animate([{ '--p': 0 }, { '--p': 1 }], { duration: SHOT, delay: at, fill: 'both' });
        this.anims.push(last);
        this.progress(bars[i], at);
      });
      last.finished.then(() => {
        this.state = 'ended';
        this.label('play', 'Přehrát znovu');
        if (this.opts.onEnd) this.opts.onEnd();
      }).catch(() => {});
    }
    // proměnné v CSS se samy neanimují plynule, proto je krok za krokem přepisujeme
    progress(bar, at) {
      const a = this.anims[this.anims.length - 1];
      const tick = () => {
        if (!this.anims.includes(a)) return;
        const t = clamp(((a.currentTime || 0) - at) / SHOT);
        bar.style.setProperty('--p', t);
        if (t < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
    toggle() {
      if (this.state === 'playing') { this.anims.forEach(a => a.pause()); this.state = 'paused'; this.label('play', 'Přehrát video'); }
      else if (this.state === 'paused') { this.anims.forEach(a => a.playState === 'paused' && a.play()); this.state = 'playing'; this.label('pause', 'Zastavit video'); }
      else this.play();
      if (this.opts.onUser) this.opts.onUser();
    }
    stop() {
      this.anims.forEach(a => a.cancel()); this.anims = []; this.state = 'idle';
      $$('.film-bars i', this.el).forEach(b => b.style.setProperty('--p', 0));
    }
  }

  /* ---------- Hero: pět fotek se spojí do videa ---------- */

  const reel = $('#reel'), reelBtns = $$('[data-reel]');
  const heroFilm = new Film($('#hero-film'));
  heroFilm.load(SCENES);
  let reelTimer = 0;
  function setReel(mode) {
    clearTimeout(reelTimer);
    reel.classList.toggle('is-film', mode === 'film');
    reelBtns.forEach(b => b.setAttribute('aria-pressed', b.dataset.reel === mode));
    if (mode === 'film') reelTimer = setTimeout(() => heroFilm.play(), ANIM ? 1000 : 0); else heroFilm.stop();
  }
  reelBtns.forEach(b => b.addEventListener('click', () => setReel(b.dataset.reel)));
  if (ANIM) reelTimer = setTimeout(() => setReel('film'), 2000);

  /* ---------- Focení ---------- */

  const panoBack = $('#pano-back'), panoFront = $('#pano-front'), thumbs = $('#thumbs'), tip = $('#tip'), flash = $('#flash'), shutter = $('#shutter');
  panoBack.innerHTML = panoFront.innerHTML = SCENES.map(s => scene(s.id)).join('');
  thumbs.innerHTML = SCENES.map(s => scene(s.id)).join('');
  const thumbEls = $$('svg', thumbs);
  let taken = -1;
  const hit = el => { el.classList.remove('hit'); void el.getBoundingClientRect(); el.classList.add('hit'); };
  function drawShoot(p) {
    const n = SCENES.length, seg = clamp((p - .02) / .94) * n, i = Math.min(n - 1, Math.floor(seg)), f = seg - i;
    // telefon dojede k místnosti, chvíli stojí, cvakne a jede dál
    const pos = i - 1 + easeInOut(clamp(f / .5));
    const x = M.screen[2] - (Math.max(-.9, pos) + .5) * M.sw; // střed místnosti na střed displeje
    panoBack.style.transform = 'translate3d(' + x + 'px,0,0)';
    panoFront.style.transform = 'translate3d(' + (x - M.screen[0]) + 'px,' + -M.screen[1] + 'px,0)';
    const count = p >= .96 ? n : i + (f > .62 ? 1 : 0);
    if (count === taken) return;
    if (count > taken && taken >= 0) { hit(flash); hit(shutter); }
    taken = count;
    thumbEls.forEach((t, k) => t.classList.toggle('on', k < count));
    tip.textContent = count === n ? 'Hotovo. Teď fotky pošlete nám.' : SCENES[Math.min(n - 1, count)].tip;
  }

  /* ---------- Střihárna ---------- */

  const cutView = $('#cut-view'), cutEl = $('#cut-film'), tilesBox = $('#tiles'), msg = $('#cut-msg');
  const cutFilm = new Film(cutEl, { onEnd: () => say(order.length >= 5 ? 'Takhle nějak. Jen z vašich fotek a s hudbou.' : 'Krátké a svižné. Přidáte další fotku?') });
  const pref = { format: '' };
  let order = [], format = 'wide';
  const say = t => { if (msg.textContent !== t) msg.textContent = t; };

  tilesBox.innerHTML = SCENES.map((s, i) => '<button class="tile" type="button" data-i="' + i + '" aria-pressed="false" aria-label="' + s.name + '">' + scene(s.id) + '<u aria-hidden="true"></u></button>').join('');
  const tiles = $$('.tile', tilesBox);
  function emptyFilm() {
    cutFilm.load([]);
    const d = document.createElement('div'); d.className = 'film-empty';
    d.innerHTML = icon('play') + 'Tady se přehraje vaše video';
    cutEl.append(d);
  }
  function drawTiles() {
    tiles.forEach((t, i) => {
      const at = order.indexOf(i);
      t.setAttribute('aria-pressed', at >= 0);
      $('u', t).textContent = at >= 0 ? at + 1 : '';
      t.setAttribute('aria-label', SCENES[i].name + (at >= 0 ? ', ' + (at + 1) + '. záběr' : ''));
    });
  }
  function updateCut() {
    drawTiles();
    if (!order.length) { emptyFilm(); say('Čím má prohlídka začít?'); return; }
    cutFilm.load(order.map(i => SCENES[i]));
    const first = SCENES[order[0]].id;
    if (order.length === 1) say(first === 'dum' ? 'Dům zvenku. Klasika, která funguje.' : first === 'terasa' ? 'Rovnou to nejlepší. Odvážné.' : 'Dobrý začátek. Co uvidí dál?');
    else if (order.length < 5) say('Máte ' + order.length + ' z 5. Můžete pustit, nebo přidat další.');
    else say('Střih je hotový. Pusťte si ho.');
  }
  tiles.forEach((t, i) => t.addEventListener('click', () => {
    const at = order.indexOf(i);
    if (at >= 0) order.splice(at, 1); else order.push(i);
    updateCut();
  }));
  $('#cut-play').addEventListener('click', () => {
    if (!order.length) { say('Nejdřív vyberte aspoň jednu fotku.'); return; }
    cutFilm.play();
  });
  $('#cut-auto').addEventListener('click', () => {
    const missing = [0, 1, 2, 3, 4];
    order = []; updateCut();
    const step = () => {
      order.push(missing.shift()); updateCut();
      if (missing.length) setTimeout(step, ANIM ? 170 : 0); else { say('Seřazeno jako skutečná prohlídka.'); setTimeout(() => cutFilm.play(), ANIM ? 350 : 0); }
    };
    step();
  });
  function sizeCut() {
    const w = cutView.clientWidth, h = M.vw >= 960 ? cutView.clientHeight : w * 9 / 16;
    const tall = format === 'tall';
    const H = tall ? (M.vw >= 960 ? h : Math.min(w * 1.15, 420)) : Math.min(h, w * 9 / 16);
    cutEl.style.height = H + 'px';
    cutEl.style.width = (tall ? H * 9 / 16 : H * 16 / 9) + 'px';
  }
  $$('[data-format]').forEach(b => b.addEventListener('click', () => {
    format = b.dataset.format;
    pref.format = format;
    $$('[data-format]').forEach(x => x.setAttribute('aria-pressed', x === b));
    sizeCut();
    say(format === 'tall' ? 'Na výšku. Připravené pro Instagram a TikTok.' : 'Na šířku. Připravené pro portály a web.');
  }));
  emptyFilm();

  /* ---------- Před a po ---------- */

  const cmp = $('#compare'), range = $('#cmp-range');
  range.addEventListener('input', () => cmp.style.setProperty('--x', range.value));
  if (ANIM) new IntersectionObserver((es, o) => es.forEach(e => {
    if (!e.isIntersecting) return;
    o.disconnect();
    const t0 = performance.now(); let touched = false;
    range.addEventListener('pointerdown', () => { touched = true; }, { once: true });
    (function step(now) {
      const t = clamp((now - t0) / 2200);
      if (touched) return;
      const v = 50 + Math.sin(t * Math.PI * 2) * 28 * (1 - t * .3);
      range.value = v; cmp.style.setProperty('--x', v);
      if (t < 1) requestAnimationFrame(step);
    })(t0);
  }), { threshold: .6 }).observe(cmp);

  /* ---------- Kalkulačka ---------- */

  const kCena = $('#k-cena'), kPocet = $('#k-pocet');
  const rate = n => (n >= 25 ? 1586 : n >= 10 ? 1970 : n >= 3 ? 2200 : 2470);
  let shown = 62400, sumRaf = 0;
  function calc() {
    const n = +kPocet.value, c = +kCena.value, r = rate(n), kam = c * n, rv = r * n, year = (kam - rv) * 12;
    [kCena, kPocet].forEach(i => i.style.setProperty('--f', (i.value - i.min) / (i.max - i.min) * 100 + '%'));
    $('#o-cena').textContent = czk(c); $('#o-pocet').textContent = n; $('#o-sazba').textContent = czk(r);
    $('#b-kam em').textContent = czk(kam); $('#b-rv em').textContent = czk(rv);
    $('#b-rv').style.setProperty('--w', rv / kam * 100 + '%');
    cancelAnimationFrame(sumRaf);
    const from = shown, t0 = performance.now(), out = $('#o-rok');
    if (!ANIM) { shown = year; out.textContent = czk(year); return; }
    (function step(now) {
      const t = clamp((now - t0) / 450);
      shown = lerp(from, year, easeOut(t)); out.textContent = czk(shown);
      if (t < 1) sumRaf = requestAnimationFrame(step);
    })(t0);
  }
  [kCena, kPocet].forEach(i => i.addEventListener('input', calc));
  calc();

  /* ---------- Scény řízené scrollem ---------- */

  const shootSec = $('#foceni'), cutSec = $('#strih'), formatSec = $('#formaty'), evening = $('#hotovo'), honest = $('#poctive'), finale = $('#objednavka');
  const boxBg = $('#box-bg'), devices = $('#devices'), devs = $$('.dev', devices);
  const names = $('#names-track'), strip = $('#strip-track'), phone = $('.phone-screen'), shoot = $('#shoot');
  const island = $('#island'), head = $('#head'), hours = $('#hours'), links = $$('#track a');
  strip.innerHTML = SCENES.concat(SCENES).map(s => scene(s.id)).join('');
  const M = {};
  const topOf = el => { let y = 0; while (el) { y += el.offsetTop; el = el.offsetParent; } return y; };

  function measure() {
    M.vw = root.clientWidth; M.vh = innerHeight;
    const stageEl = shootSec.firstElementChild, stage = stageEl.offsetHeight;
    if (ANIM) {
      // výška záběru = co zbyde mezi textem a přehrávačem
      const cs = getComputedStyle(stageEl), rest = $('#shoot-text').offsetHeight + $('.tray').offsetHeight + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + 2 * parseFloat(cs.rowGap);
      shoot.style.setProperty('--ph', clamp(stage - rest - 8, 130, Math.min(460, M.vw * .5)) + 'px');
    }
    M.shoot = [topOf(shootSec), shootSec.offsetHeight - stage];
    M.format = [topOf(formatSec), formatSec.offsetHeight - stage];
    M.statement = [topOf(statement), statement.offsetHeight];
    M.cut = topOf(cutSec); M.evening = topOf(evening); M.honest = topOf(honest); M.final = topOf(finale);
    M.names = [topOf(names), names.offsetHeight, Math.max(0, names.scrollWidth - M.vw)];
    M.sw = shoot.offsetHeight * 16 / 9;
    const a = phone.getBoundingClientRect(), b = shoot.getBoundingClientRect();
    M.screen = [a.left - b.left, a.top - b.top, a.left - b.left + a.width / 2];
    const bg = { w: boxBg.offsetWidth, h: boxBg.offsetHeight, x: boxBg.offsetLeft, y: boxBg.offsetTop }, pad = M.vw < 760 ? 14 : 34;
    M.inset = [devices.offsetTop - bg.y - pad, bg.x + bg.w - devices.offsetLeft - devices.offsetWidth - pad, bg.y + bg.h - devices.offsetTop - devices.offsetHeight - pad, devices.offsetLeft - bg.x - pad].map(v => Math.max(0, v));
    M.links = links.map(l => l.offsetLeft + l.offsetWidth / 2);
  }

  function drawFormat(p) {
    const t = easeInOut(part(p, .04, .5)), m = M.inset;
    boxBg.style.clipPath = 'inset(' + m.map(v => (v * t).toFixed(1) + 'px').join(' ') + ' round ' + lerp(30, M.vw < 760 ? 28 : 46, t) + 'px)';
    const a = easeOut(part(p, .22, .62)), b = easeOut(part(p, .48, .88));
    devs[0].style.transform = a >= 1 ? 'none' : 'translate(' + -M.vw * .8 * (1 - a) + 'px,' + 40 * (1 - a) + 'px) rotate(' + -12 * (1 - a) + 'deg)';
    devs[1].style.transform = 'translateY(' + M.vh * .95 * (1 - b) + 'px) rotate(' + lerp(28, 4, b) + 'deg)';
  }

  function drawIsland(y) {
    const start = M.statement[0] - M.vh * .8, a = M.shoot[0], b = M.cut - M.vh * .35, c = M.evening - M.vh * .5;
    const mode = y < start ? 'phrase' : y < c ? 'play' : 'off';
    if (island.dataset.mode !== mode) { island.dataset.mode = mode; if (mode === 'off') stopTape(); }
    if (mode !== 'play') return;
    const t1 = part(y, a, b), t2 = part(y, b, c);
    head.style.transform = 'translateX(' + (t2 > 0 ? lerp(M.links[1], M.links[2], t2) : lerp(M.links[0], M.links[1], t1)) + 'px)';
    // 48 hodin běží od chvíle, kdy jsou fotky poslané, ne od začátku focení
    hours.textContent = Math.round(t2 * 48) + '\u00a0h';
    const on = t2 >= .97 ? 2 : t2 > 0 ? 1 : 0;
    links.forEach((l, i) => l.classList.toggle('on', i === on));
  }

  const S = { shoot: -1, format: -1, names: -1, strip: -1 };
  let ticking = false;
  function frame() {
    ticking = false;
    const y = scrollY;
    root.classList.toggle('is-scrolled', y > 80);
    root.classList.toggle('is-evening', ANIM && y > M.evening - M.vh * .55 && y < M.honest - M.vh * .5);
    root.classList.toggle('is-final', y > M.final - 50);
    drawIsland(y);
    if (!ANIM) return;
    const on = part(y, M.statement[0] - M.vh * .82, M.statement[0] + M.statement[1] - M.vh * .5) * (words.length + 1);
    words.forEach((w, i) => w.classList.toggle('on', i < on));
    const goal = {
      shoot: part(y, M.shoot[0], M.shoot[0] + M.shoot[1]),
      format: part(y, M.format[0], M.format[0] + M.format[1]),
      names: part(y, M.names[0] - M.vh, M.names[0] + M.names[1]),
      strip: part(y, M.final - M.vh, M.final + finale.offsetHeight)
    };
    let more = false;
    for (const k in goal) {
      const d = goal[k] - S[k];
      if (S[k] < 0 || Math.abs(d) < .0003) { if (S[k] === goal[k]) continue; S[k] = goal[k]; }
      else { S[k] += d * .16; more = true; }
      if (k === 'shoot') drawShoot(S[k]);
      if (k === 'format') drawFormat(S[k]);
      if (k === 'names') names.style.transform = 'translate3d(' + -S[k] * M.names[2] + 'px,0,0)';
      if (k === 'strip') strip.style.transform = 'translate3d(' + -S[k] * M.vw * .55 + 'px,0,0)';
    }
    if (more) request();
  }
  function request() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
  function refresh() {
    measure(); numberLines(); sizeCut();
    for (const k in S) S[k] = -1;
    if (!ANIM) { drawShoot(.5); tip.textContent = 'Dům, obývák, kuchyň, ložnice, terasa. Pár fotek z každé místnosti.'; }
    frame();
  }
  refresh();
  addEventListener('scroll', request, { passive: true });
  addEventListener('resize', refresh);
  addEventListener('load', refresh);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refresh);

  links.forEach((l, i) => l.addEventListener('click', e => {
    e.preventDefault(); stopTape();
    scrollTo({ top: [M.shoot[0] + 2, M.cut - 10, M.evening][i], behavior: ANIM ? 'smooth' : 'auto' });
  }));

  /* ---------- Přehrát stránku jako video ---------- */

  const playBtn = $('#play');
  let tape = 0;
  function stopTape() {
    if (!tape) return;
    cancelAnimationFrame(tape); tape = 0;
    playBtn.innerHTML = icon('play'); playBtn.setAttribute('aria-label', 'Přehrát stránku');
  }
  function startTape() {
    const end = M.evening + 10, speed = (M.evening - M.shoot[0]) / 26000; // celý příběh asi za 26 vteřin
    let y = scrollY, prev = performance.now();
    playBtn.innerHTML = icon('pause'); playBtn.setAttribute('aria-label', 'Zastavit přehrávání stránky');
    tape = requestAnimationFrame(function step(now) {
      y += speed * Math.min(60, now - prev); prev = now;
      scrollTo(0, y);
      if (y >= end) stopTape(); else tape = requestAnimationFrame(step);
    });
  }
  playBtn.addEventListener('click', () => { if (tape) stopTape(); else startTape(); });
  ['wheel', 'touchstart', 'keydown'].forEach(t => addEventListener(t, e => { if (!playBtn.contains(e.target)) stopTape(); }, { passive: true }));

  /* ---------- Fráze: dvě kola a dost ---------- */

  if (ANIM) {
    const el = $('#phrase'), list = ['do 48\u00a0hodin', 'bez kameramana', 'na portál i\u00a0sítě', 'za 497\u00a0Kč'];
    let n = 0;
    const it = setInterval(() => {
      if (island.dataset.mode !== 'phrase' || document.hidden) return;
      if (++n > list.length * 2) { clearInterval(it); return; }
      el.classList.add('out');
      setTimeout(() => {
        el.textContent = list[n % list.length];
        el.classList.remove('out'); el.classList.add('pre');
        void el.offsetWidth; el.classList.remove('pre');
      }, 220);
    }, 2600);
  }

  /* ---------- Kvíz ---------- */

  const TIPS = {
    '1 až 2 měsíčně': 'Až budete chtít další: balíček 3 videí vychází na 2\u00a0200\u00a0Kč za video.',
    '3 až 5 měsíčně': 'Až budete chtít další: balíček 10 videí vychází na 1\u00a0970\u00a0Kč za video.',
    '6 až 10 měsíčně': 'Až budete chtít další: balíček 25 videí vychází na 1\u00a0586\u00a0Kč za video.',
    'Víc než 10 měsíčně': 'Až budete chtít další: u ročního předplatného platíte deset měsíců z\u00a0dvanácti.'
  };
  const dialog = $('#quiz'), form = $('#quiz-form'), steps = $$('[data-step]', form);
  const progress = $('#quiz-progress'), fill = $('#quiz-fill'), errorBox = $('#quiz-error'), quizTip = $('#quiz-tip');
  const backBtn = $('#quiz-back'), nextBtn = $('#quiz-next'), submitBtn = $('#quiz-submit');
  const doneBox = $('#quiz-done'), mailBox = $('#quiz-mail'), label = submitBtn.firstElementChild, LABEL = label.textContent;
  let current = 0;

  const setError = m => { errorBox.textContent = m; };
  function show(i) {
    current = i;
    steps.forEach((s, n) => { s.hidden = n !== i; });
    progress.textContent = 'Krok ' + (i + 1) + ' z\u00a0' + steps.length;
    fill.style.width = (i + 1) / steps.length * 100 + '%';
    backBtn.hidden = i === 0;
    nextBtn.hidden = i === steps.length - 1;
    submitBtn.hidden = i !== steps.length - 1;
    setError('');
    if (i === 1 && pref.format && !$('input:checked', steps[1])) $$('input', steps[1])[pref.format === 'tall' ? 1 : 0].checked = true;
    if (i === steps.length - 1) { const t = TIPS[new FormData(form).get('objem')]; quizTip.hidden = !t; quizTip.textContent = t || ''; }
    const f = $('input:checked', steps[i]) || $('input', steps[i]);
    if (f) f.focus({ preventScroll: true });
  }
  function validate(i) {
    if ($('input[type=radio]', steps[i])) {
      if ($('input:checked', steps[i])) return true;
      setError('Vyberte jednu možnost.'); return false;
    }
    const { jmeno, email } = form.elements;
    [jmeno, email].forEach(el => el.removeAttribute('aria-invalid'));
    const bad = (el, m) => { el.setAttribute('aria-invalid', 'true'); el.focus(); setError(m); return false; };
    if (!jmeno.value.trim()) return bad(jmeno, 'Napište prosím své jméno.');
    if (!email.value.trim()) return bad(email, 'Napište e-mail, ať máme kam poslat video.');
    if (!email.checkValidity()) return bad(email, 'E-mail nevypadá správně. Zkontrolujte ho prosím.');
    return true;
  }
  $$('[data-open-quiz]').forEach(el => el.addEventListener('click', e => {
    e.preventDefault(); stopTape();
    form.hidden = false; doneBox.hidden = mailBox.hidden = true;
    dialog.showModal(); show(0);
  }));
  dialog.addEventListener('click', e => { if (e.target === dialog || e.target.closest('[data-close-quiz]')) dialog.close(); });
  nextBtn.addEventListener('click', () => { if (validate(current)) show(current + 1); });
  backBtn.addEventListener('click', () => show(current - 1));
  // Klik myší nebo prstem rovnou posune dál. Klávesnice (detail 0) ne.
  form.addEventListener('click', e => {
    const o = e.target.closest('.option'), input = o && $('input', o);
    if (!input || e.detail === 0 || current >= steps.length - 1) return;
    const at = current;
    setTimeout(() => { if (input.checked && current === at) show(at + 1); }, 220);
  });

  function mailto(data) {
    const get = k => (data.get(k) || '').toString().trim();
    const body = ['Dobrý den,', '', 'objednávám první video za 497 Kč.', '']
      .concat([['Nemovitost', 'typ'], ['Formát', 'format'], ['Fotky', 'fotky'], ['Nemovitostí', 'objem'], ['Jméno', 'jmeno'], ['E-mail', 'email'], ['Telefon', 'telefon']].map(([l, k]) => l + ': ' + (get(k) || 'neuvedeno')))
      .join('\r\n');
    return 'mailto:' + ORDER_EMAIL + '?subject=' + encodeURIComponent('Objednávka prvního videa, ' + get('jmeno')) + '&body=' + encodeURIComponent(body);
  }
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!validate(current)) return;
    if (current < steps.length - 1) { show(current + 1); return; }
    const data = new FormData(form);
    const byMail = title => { $('#quiz-mailto').href = mailto(data); $('#quiz-mail-title').textContent = title; mailBox.hidden = false; };
    submitBtn.disabled = true; label.textContent = 'Odesílám…';
    if (!ENDPOINT) byMail('Ještě jedno kliknutí');
    else {
      try {
        const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(data).toString() });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        doneBox.hidden = false;
      } catch (err) { byMail('Odeslání se nepovedlo, zkuste e-mail'); }
    }
    form.hidden = true; progress.textContent = '';
    submitBtn.disabled = false; label.textContent = LABEL;
  });

  window.rvReady = true;
})();
