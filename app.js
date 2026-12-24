'use strict';
{
const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;   // 폰, 태블릿
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/* ================= 날짜 ================= */
const SPECIAL = {
  '12-24': '크리스마스이브', '12-25': '크리스마스', '12-31': '한 해의 마지막 날',
  '01-01': '새해 첫날', '02-14': '밸런타인데이', '03-14': '화이트데이', '11-11': '빼빼로데이',
};
const DAYS = '일월화수목금토';
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };

// 'YYYY-MM-DD' -> 로컬 날짜. 2월 30일처럼 없는 날짜면 null
function parseDate(s) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s);
  if (!m) return null;
  const d = new Date(+m[1], m[2] - 1, +m[3]);
  return iso(d) === s ? d : null;
}
function upcoming(md) {
  const [m, d] = md.split('-').map(Number), t = today();
  const x = new Date(t.getFullYear(), m - 1, d);
  return x < t ? new Date(t.getFullYear() + 1, m - 1, d) : x;
}
const dayName = s => SPECIAL[s.slice(5)] || `${+s.slice(5, 7)}월 ${+s.slice(8)}일`;
function timeText(t) {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  return ` ${h < 12 ? '오전' : '오후'}\u00a0${h % 12 || 12}시${m ? `\u00a0${m}분` : ''}`;
}
function whenText(v) {
  const d = parseDate(v.date);
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 (${DAYS[d.getDay()]})${timeText(v.time)}`;
}
function themeOf(date) {
  const md = date.slice(5);
  if (md === '12-24' || md === '12-25') return 'xmas';
  if (md === '02-14') return 'love';
  return ['winter', 'winter', 'love', 'love', 'love', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'][md.slice(0, 2) - 1];
}
/* 날짜 분위기별 그림 (characters 폴더의 파일 이름)
   peek: 편지 위로 얼굴 내미는 캐릭터, sign: 보내는 사람 옆, photo: 우표와 "예" 화면
   snow: 눈이 쌓이는 날짜, santa: 봉투 위와 카톡 카드에 산타 팍스 */
const LOOKS = {
  xmas:   { peek: ['pax', 'yeobu-hood'], sign: 'pax-heart', photo: 'photo-xmas', snow: true, santa: true },
  winter: { peek: ['pax', 'yeobu-hood'], sign: 'pax-heart', photo: 'photo-winter', snow: true },
  love:   { peek: ['pax-heart', 'yeobu'], sign: 'pax', photo: 'photo-love' },
  summer: { peek: ['pair-summer'], sign: 'pax-heart', photo: 'photo-summer' },
  autumn: { peek: ['pair-autumn'], sign: 'pax-heart', photo: 'photo-autumn' },
};
// 다른 겨울 날짜 신청장도 12월 24~25일에 열면 크리스마스 그림이 나온다
function lookOf(date) {
  const t = themeOf(date);
  return t === 'winter' && themeOf(iso(today())) === 'xmas' ? LOOKS.xmas : LOOKS[t];
}
const png = n => `characters/${n}.png`, jpg = n => `characters/${n}.jpg`;

/* ================= 링크 <-> 신청장 =================
   내용을 전부 # 뒤에 담는다. # 뒤는 서버로 전송되지 않는다. */
function encode(v) {
  const bytes = new TextEncoder().encode(JSON.stringify([1, v.to, v.from, v.date, v.time, v.place, v.msg]));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function decode(code) {
  try {
    const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    const a = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))));
    const s = (i, n) => String(a[i] || '').slice(0, n);
    const v = { to: s(1, 12), from: s(2, 12), date: s(3, 10), time: s(4, 5), place: s(5, 30), msg: s(6, 100) };
    if (a[0] !== 1 || !parseDate(v.date)) return null;
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v.time)) v.time = '';
    return v;
  } catch { return null; }
}

/* ================= 편지지 ================= */
function makeLetter(host) {
  host.replaceChildren($('letter-tpl').content.cloneNode(true));
  const f = {};
  host.querySelectorAll('[data-f]').forEach(e => { f[e.dataset.f] = e; });
  const placeRow = host.querySelector('[data-row=place]'), fromRow = host.querySelector('.from'), peek = host.querySelector('.peek');
  const snow = Snow.make(host.querySelector('.paper'));
  let last = null;
  function draw(v) {
    const look = lookOf(v.date);
    if (look !== last) {
      last = look;
      peek.replaceChildren(...look.peek.map(n => Object.assign(new Image(), { src: png(n), alt: '' })));
      f.sign.src = png(look.sign); f.stamp.src = jpg(look.photo);
      host.querySelector('.letter').classList.toggle('snowy', !!look.snow);
    }
    snow.set(!!look.snow, w => [[w - 36, [23, 19], -1]], true);
    f.to.textContent = v.to || '너';
    f.ask.textContent = `${dayName(v.date)}에 나랑 데이트할래?`;
    f.msg.textContent = v.msg;
    f.when.textContent = whenText(v);
    f.place.textContent = v.place; placeRow.hidden = !v.place;
    f.from.textContent = v.from; fromRow.hidden = !v.from;
  }
  return { draw, snow };
}

/* ================= 눈 / 하트 / 꽃 / 낙엽 / 색종이 ================= */
const fx = (() => {
  const c = $('fx'), g = c.getContext('2d');
  let W = 0, H = 0, kind = '', drops = [], bits = [], last = 0;
  const heart = new Path2D('M0 13C-10 5-15-.5-15-7a8 8 0 0 1 15-3.7A8 8 0 0 1 15-7c0 6.500-5 12-15 20z');
  const leaf = new Path2D('M0-15C10-8 9 7 0 13C-9 7-10-8 0-15zM-1 12h2v7h-2z');
  const LEAVES = ['#c4501f', '#d9772b', '#a83c18'];
  const COLORS = ['#ff4d6d', '#ffd34d', '#4dc9a0', '#5ab8ff', '#fff', '#ff9d4d'];

  function fill() {
    const n = Math.min(80, Math.round(W / 13));
    drops = Array.from({ length: n }, () => ({ x: rand(0, W), y: rand(0, H), r: rand(1.5, 5), v: rand(24, 62), p: rand(0, 6.28) }));
  }
  function resize() {
    const k = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    c.width = W * k; c.height = H * k; g.setTransform(k, 0, 0, k, 0, 0);
    fill(); if (calm) draw(0, 0);
  }
  function draw(dt, t) {
    g.clearRect(0, 0, W, H);
    for (const d of drops) {
      d.y += d.v * dt; const x = d.x + Math.sin(t + d.p) * 18;
      if (d.y > H + 12) { d.y = -12; d.x = rand(0, W); }
      g.fillStyle = '#fff';
      if (kind === 'love' || kind === 'autumn') {
        const fall = kind === 'autumn', k = d.r / (fall ? 5 : 7);
        g.save(); g.globalAlpha = .75; g.translate(x, d.y); g.rotate(Math.sin(t + d.p) * (fall ? 1.4 : .5));
        if (fall) g.fillStyle = LEAVES[Math.floor(d.p * 9) % 3];
        g.scale(k, k); g.fill(fall ? leaf : heart); g.restore();
      } else if (kind === 'summer') {
        const k = d.r * .8;
        g.globalAlpha = .9; g.beginPath();
        for (let i = 0; i < 5; i++) { const a = d.p + t * .3 + i * 1.2566; g.moveTo(x + Math.cos(a) * k + k * .8, d.y + Math.sin(a) * k); g.arc(x + Math.cos(a) * k, d.y + Math.sin(a) * k, k * .8, 0, 6.29); }
        g.fill(); g.fillStyle = '#ffd34d'; g.beginPath(); g.arc(x, d.y, k * .6, 0, 6.29); g.fill();
      } else { g.globalAlpha = .85; g.beginPath(); g.arc(x, d.y, d.r * .8, 0, 6.29); g.fill(); }
    }
    g.globalAlpha = 1;
    bits = bits.filter(b => b.y < H + 30);
    for (const b of bits) {
      b.vy += 620 * dt; b.vx *= 1 - 1.1 * dt; b.vy = Math.min(b.vy, 260);
      b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.w * dt;
      g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.fillStyle = b.c;
      if (b.h) { g.scale(b.s / 14, b.s / 14); g.fill(heart); }
      else { g.scale(1, Math.cos(b.a * 1.7)); g.fillRect(-b.s / 2, -b.s / 3, b.s, b.s * .66); }
      g.restore();
    }
  }
  function loop(now) {
    const dt = Math.min((now - last) / 1000, .05); last = now;
    draw(dt, now / 1000); requestAnimationFrame(loop);
  }
  function burst(x, y, n, power) {
    if (calm) return;
    for (let i = 0; i < n; i++) {
      const a = rand(-Math.PI, 0), s = rand(.3, 1) * power;
      bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, a: rand(0, 6), w: rand(-7, 7), s: rand(9, 17), h: Math.random() < .3, c: COLORS[i % COLORS.length] });
    }
  }
  addEventListener('resize', resize);
  return {
    start() { resize(); if (!calm) requestAnimationFrame(t => { last = t; loop(t); }); },
    kind(k) { kind = k; if (calm && W) draw(0, 0); },
    burst,
  };
})();

function setTheme(date) {
  const t = themeOf(date);
  document.body.dataset.theme = t; fx.kind(t);
}

/* ================= 도망가는 "아니요" =================
   버튼은 클릭도 터치도 받지 않는다 (style.css의 pointer-events: none).
   대신 화면 전체에서 마우스와 손가락 위치를 보고 피한다. */
const runaway = (() => {
  const no = $('no'), slot = $('slot'), yes = $('yes'), label = no.querySelector('b');
  const NEAR = 125;      // 마우스가 이 거리(px) 안에 들어오거나, 이 안쪽을 누르면 도망
  const CORNERED = 30;   // 이만큼 바짝 붙으면 멀리 점프
  const HOP = .12;       // 점프에 걸리는 시간(초)
  const ROAM = 150;      // 폰에서 혼자 돌아다니는 속도(px/초)
  const TAUNTS = ['어딜', '안 돼', '아깝다', '느려', '다시', '포기해'];
  const CAUGHT = '어떻게 눌렀지?';   // 손이나 마우스가 버튼에 정확히 닿았을 때 (그래도 눌리지는 않는다)
  document.fonts.load('17px Jua', CAUGHT + TAUNTS.join('')).catch(() => {});   // 말이 바뀔 때 글꼴이 섞이지 않게 미리 받는다
  let x, y, vx = 0, vy = 0, w, h, mouse = null, hop = null, goal = null, on = false, moved = false, roam = false, running = false, last = 0, dodges = 0, lastDodge = -1e9, caughtUntil = -1e9, calmTimer;

  function reset() {
    on = true; moved = roam = running = false; hop = goal = mouse = null; vx = vy = 0; dodges = 0; lastDodge = caughtUntil = -1e9;
    clearTimeout(calmTimer);
    no.style.transform = ''; no.className = 'btn'; label.textContent = '아니요'; yes.style.removeProperty('--grow'); slot.classList.remove('empty');
  }
  // 아직 도망가기 전이면 버튼은 제자리(slot)에 있다
  function locate() {
    if (moved) return;
    const s = slot.getBoundingClientRect(); x = s.left; y = s.top; w = s.width; h = s.height;
  }
  const gap = () => mouse ? Math.hypot(mouse.x - clamp(mouse.x, x, x + w), mouse.y - clamp(mouse.y, y, y + h)) : Infinity;
  // (bx, by)에 있으면 "예"와 m(px) 안쪽으로 겹치는지. 아래쪽은 다리 길이만큼 더 본다
  function onYes(bx, by, m) {
    const r = yes.getBoundingClientRect();
    return bx < r.right + m && bx + w > r.left - m && by < r.bottom + m && by + h + 16 > r.top - m;
  }

  function paint() {
    const s = slot.getBoundingClientRect();
    no.style.transform = `translate(${x - s.left}px, ${y - s.top}px) rotate(${clamp(vx / 45, -14, 14)}deg)`;
    slot.classList.toggle('empty', Math.abs(x - s.left) > w || Math.abs(y - s.top) > h * 1.6);   // 비운 자리에 팍스가 나온다
  }
  function say(text, ms) {
    label.textContent = text; no.classList.toggle('caught', text === CAUGHT);
    clearTimeout(calmTimer);
    calmTimer = setTimeout(() => { label.textContent = '아니요'; no.classList.remove('caught'); }, ms);
  }
  function dodge(caught) {
    const t = performance.now();
    if (caught) { caughtUntil = t + 2000; say(CAUGHT, 2000); }
    if (t - lastDodge < 250) return;   // 한 번 누른 것을 여러 번으로 세지 않게
    lastDodge = t;
    if (t >= caughtUntil) say(TAUNTS[dodges % TAUNTS.length], 1600);
    dodges++;
    yes.style.setProperty('--grow', 1 + Math.min(dodges, 8) * .04);
  }
  const along = (p, t) => {
    const e = 1 - (1 - t) ** 2;
    return [p.x0 + (p.x1 - p.x0) * e, Math.max(8, p.y0 + (p.y1 - p.y0) * e - Math.sin(Math.PI * t) * 40)];
  };
  // 마우스에서 멀고 "예"와 겹치지 않는 자리로 폴짝
  function leap() {
    const m = mouse || { x: x + w / 2, y: y + h / 2 };
    let best = null;
    for (let i = 0; i < 40; i++) {
      const c = { x: rand(14, innerWidth - w - 14), y: rand(14, innerHeight - h - 34) };
      if (onYes(c.x, c.y, 24)) continue;
      const d = Math.hypot(c.x + w / 2 - m.x, c.y + h / 2 - m.y);
      c.score = Math.min(d, 380) + rand(0, 90);
      if (!best || c.score > best.score) best = c;
    }
    if (!best) return;
    moved = true; vx = vy = 0; goal = null;
    hop = { x0: x, y0: y, x1: best.x, y1: best.y, t: 0 };
    // 가는 길에 "예" 위를 지나면 날아가지 않고 바로 옮긴다
    let clear = !calm;
    for (let t = .05; clear && t < 1; t += .05) clear = !onYes(...along(hop, t), 4);
    if (!clear) { hop = null; x = best.x; y = best.y; paint(); }
    if (!calm) wake();
  }
  // 폰에서 돌아다닐 다음 목적지: 편지를 너무 가리지 않게 원래 자리 근처 높이에서 고른다
  function wander(now) {
    const s = slot.getBoundingClientRect(), maxY = innerHeight - h - 34;
    let g;
    for (let i = 0; i < 12; i++) {
      g = { x: rand(14, innerWidth - w - 14), y: rand(clamp(s.top - 130, 14, maxY), clamp(s.top + 170, 14, maxY)), until: now + 2200 };
      if (!onYes(g.x, g.y, 24)) break;
    }
    return g;
  }
  function wake() {
    moved = true;
    if (running) return;
    running = true; last = performance.now(); no.classList.add('run'); requestAnimationFrame(step);
  }
  function step(now) {
    if (!running) return;
    const dt = clamp((now - last) / 1000, 0, .04); last = now;
    if (hop) {
      hop.t = Math.min(1, hop.t + dt / HOP);
      vx = (hop.x1 - hop.x0) * 1.5;
      [x, y] = along(hop, hop.t);
      if (hop.t === 1) { hop = null; vx = vy = 0; }
    } else {
      const d = gap();
      if (d < CORNERED) { dodge(); leap(); }
      else {
        const push = (dx, dy, f) => { const l = Math.hypot(dx, dy) || 1; vx += dx / l * f * dt; vy += dy / l * f * dt; };
        if (d < NEAR) push(x + w / 2 - mouse.x, y + h / 2 - mouse.y, 9500 * (1 - d / NEAR) + 1500);
        else if (roam) {
          if (!goal || now > goal.until || Math.hypot(goal.x - x, goal.y - y) < 30) goal = wander(now);
          push(goal.x - x, goal.y - y, ROAM * 6);
        }
        const drag = Math.exp(-6 * dt), x0 = x, y0 = y; vx *= drag; vy *= drag;
        x += vx * dt; y += vy * dt;
        const maxX = innerWidth - w - 10, maxY = innerHeight - h - 30;
        if (x < 10 || x > maxX) { x = clamp(x, 10, maxX); vx *= -.4; }
        if (y < 10 || y > maxY) { y = clamp(y, 10, maxY); vy *= -.4; }
        // "예"에 부딪히면 튕겨 나오고, 이미 겹쳤으면 다른 데로 비킨다
        if (onYes(x, y, 6)) {
          x = x0; y = y0; vx *= -.6; vy *= -.6; goal = null;
          if (onYes(x, y, 6)) leap();
        }
        if (!roam && !hop && Math.hypot(vx, vy) < 12 && d >= NEAR) { vx = vy = 0; running = false; no.classList.remove('run'); }
      }
    }
    paint();
    if (running) requestAnimationFrame(step);
  }
  function see(e) {
    if (!on) return;
    if (Snow.busy) { mouse = null; return; }   // 눈을 굴리는 동안은 겁먹지 않고, 도망간 횟수도 세지 않는다
    const down = e.type === 'pointerdown';
    if (e.target === yes && (down || e.pointerType !== 'mouse')) return;   // "예"를 누르는 손가락에는 겁먹지 않는다
    mouse = { x: e.clientX, y: e.clientY };
    locate();
    if (hop && !down) return;
    const d = gap();
    if (d < (down ? NEAR : CORNERED)) { dodge(down && d === 0); leap(); }   // 누르면 근처만 눌러도, 점프하는 중이어도 다시 피함
    else if (d < NEAR && !calm && !running) { dodge(); wake(); }
  }
  addEventListener('pointermove', see);
  addEventListener('pointerdown', see);
  // 터치는 손을 떼면 근처에 "마우스"가 없는 것으로 본다
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (e.pointerType !== 'mouse') mouse = null; });
  document.documentElement.addEventListener('pointerleave', () => { mouse = null; });
  // 스크롤하거나 창 크기를 바꿔도 화면 안에 머물고 "예"를 가리지 않게
  const keep = () => {
    if (!on || !moved) return;
    x = clamp(x, 10, innerWidth - w - 10); y = clamp(y, 10, innerHeight - h - 30);
    if (!hop && onYes(x, y, 6)) leap();
    paint();
  };
  addEventListener('scroll', keep, { passive: true });
  addEventListener('resize', keep);
  // 폰은 손가락이 닿기 전까지 위치를 알 수 없어서, 버튼이 보이면 미리 돌아다니게 한다
  if (touch && !calm) new IntersectionObserver(es => {
    if (on && !roam && es[es.length - 1].isIntersecting) { roam = true; locate(); wake(); }
  }, { threshold: .9 }).observe(slot);
  // 키보드 Enter로 눌러도 도망만 간다
  no.addEventListener('click', () => { if (on) { locate(); dodge(true); leap(); } });
  return { reset, stop() { on = running = roam = false; clearTimeout(calmTimer); }, get dodges() { return dodges; } };
})();

/* ================= 복사 / 공유 ================= */
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 아래 방법으로 */ }
  const t = document.createElement('textarea');
  t.value = text; t.style.cssText = 'position:fixed;opacity:0';
  document.body.append(t); t.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch { /* 실패 */ }
  t.remove(); return ok;
}

// 카카오디벨로퍼스 JavaScript 키. 등록한 도메인에서만 작동해서 공개돼도 된다
const KAKAO_KEY = '7cac4e8b7bc4e2983e49fe6b62e12f00';
const isLocal = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

// 카톡 공유창을 연다. 열 수 없는 환경이면 false
function kakao(card) {
  const K = window.Kakao;
  if (isLocal || !K) return false;
  try { if (!K.isInitialized()) K.init(KAKAO_KEY); K.Share.sendDefault(card); return true; } catch { return false; }
}
const cardLink = url => ({ mobileWebUrl: url, webUrl: url });
// 문자 앱에 내용을 채우는 주소. 아이폰만 구분 기호가 다르다
const smsUrl = text => `sms:${/iP(hone|ad|od)/.test(navigator.userAgent) ? '&' : '?'}body=${encodeURIComponent(text)}`;

/* ================= 화면 ================= */
function show(id) {
  for (const v of ['maker', 'invite', 'party', 'broken']) $(v).hidden = v !== id;
  $('fx').style.zIndex = id === 'party' ? 5 : -1;   // 축하 화면이 아니면 눈/하트가 글자를 가리지 않게 뒤로
  scrollTo(0, 0);
}

let invite = null, openTimer;
const letter = makeLetter($('letter')), ticketSnow = Snow.make($('party').querySelector('.ticket'));

function showInvite(v) {
  invite = v; clearTimeout(openTimer); runaway.stop();
  setTheme(v.date); letter.draw(v); letter.snow.reset(); ticketSnow.set(false);
  const santa = !!lookOf(v.date).santa, hi = $('open').querySelector('.hi');
  $('sealed').classList.toggle('santa', santa);
  $('open').querySelector('svg').setAttribute('viewBox', santa ? '0 -180 340 410' : '0 -120 340 350');
  for (const [k, n] of Object.entries(santa ? { href: png('pax-santa'), x: 74, y: -178, width: 178, height: 187.7 } : { href: png('pax'), x: 108, y: -84, width: 124, height: 112.5 })) hi.setAttribute(k, n);
  $('env-to').textContent = v.to || '너';
  $('sealed').classList.remove('open'); $('sealed').hidden = false; $('opened').hidden = true;
  $('replied').textContent = $('answer').value = '';
  show('invite');
}
$('open').addEventListener('click', () => {
  if ($('sealed').classList.contains('open')) return;
  $('sealed').classList.add('open');
  openTimer = setTimeout(() => {
    $('sealed').hidden = true; $('opened').hidden = false; runaway.reset(); scrollTo(0, 0);
  }, calm ? 0 : 850);
});
$('yes').addEventListener('click', () => {
  const v = invite, n = runaway.dodges, days = Math.round((parseDate(v.date) - today()) / 864e5);
  runaway.stop();
  const look = lookOf(v.date);
  $('photo').src = jpg(look.photo);
  $('dday').textContent = days > 0 ? `D-${days}` : '오늘'; $('dday').hidden = days < 0;
  $('meet').textContent = `${dayName(v.date)}에 만나`;
  $('t-when').textContent = whenText(v); $('t-place').textContent = v.place;
  $('dodged').hidden = !n; $('dodged').querySelector('span').textContent = `참고로 "아니요"는 ${n}번 도망갔어요`;
  show('party'); ticketSnow.set(!!look.snow, w => [[w > 380 ? 34 : 42, [24, 20], 1], [w - (w > 380 ? 34 : 42), [24, 20, 17.5], -1]]);
  $('party').querySelector('h1').focus({ preventScroll: true });
  const W = innerWidth, H = innerHeight;
  fx.burst(W / 2, H * .5, 110, 900);
  for (let i = 1; i <= 6; i++) setTimeout(() => { if (!$('party').hidden) fx.burst(rand(W * .1, W * .9), rand(H * .2, H * .55), 45, 620); }, i * 650);
  setTimeout(() => { $('fx').style.zIndex = -1; }, 6500);   // 색종이가 다 떨어지면 다시 글자 뒤로
});
// 카톡 글자 카드는 200자까지라 답장 칸은 80자로 제한한다 (index.html의 maxlength)
function replyText() {
  const v = invite, n = runaway.dodges, men = letter.snow.made + ticketSnow.made;
  const info = [whenText(v), v.place, n && `"아니요"는 ${n}번 도망갔어요`, men && `눈사람은 ${men}개 만들었어요`].filter(Boolean).join('\n');
  return `${$('answer').value.trim() || `좋아, ${dayName(v.date)}에 만나.`}\n\n${info}`;
}
async function copyReply() {
  $('replied').textContent = await copy(replyText()) ? '답장을 복사했어요. 채팅창에 붙여넣어 주세요.' : '복사가 안 됐어요. 직접 답장해주세요.';
}
$('reply').addEventListener('click', async () => {
  const text = replyText();
  if (kakao({ objectType: 'text', text, link: cardLink(location.href), buttonTitle: '신청장 보기' })) {
    $('replied').textContent = `카톡에서 ${invite.from || '보낸 사람'}에게 보내주세요. 창이 안 뜨면 답장 복사하기를 눌러주세요.`;
    return;
  }
  if (navigator.share && touch) {
    try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  copyReply();
});
$('reply-copy').addEventListener('click', copyReply);

/* ----- 만드는 화면 ----- */
const preview = makeLetter($('preview'));
const FIELDS = ['to', 'from', 'date', 'time', 'place', 'msg'];
const weekend = [6, 0].map(w => { const d = today(); d.setDate(d.getDate() + ((w - d.getDay() + 7) % 7 || 7)); return iso(d); });
const chip = (d, name) => `<button type="button" data-d="${d}">${name}<small>${+d.slice(5, 7)}.${+d.slice(8)} (${DAYS[parseDate(d).getDay()]})</small></button>`;
$('chips').innerHTML = [
  ...weekend.sort().filter(d => !SPECIAL[d.slice(5)]).map(d => chip(d, `${DAYS[parseDate(d).getDay()]}요일`)),
  ...Object.keys(SPECIAL).map(md => iso(upcoming(md))).sort().map(d => chip(d, dayName(d))),
].join('');
$('date').min = iso(today());
$('date').value = weekend.find(d => parseDate(d).getDay() === 6);   // 기본은 다가오는 토요일

function refresh() {
  const v = {}; for (const k of FIELDS) v[k] = $(k).value.trim();
  $('copied').textContent = '';
  if (!parseDate(v.date)) return;   // 날짜를 입력하는 중
  setTheme(v.date); preview.draw(v);
  for (const b of $('chips').children) b.setAttribute('aria-pressed', b.dataset.d === v.date);
  const url = $('link').value = $('try').href = `${location.href.split('#')[0]}#i=${encode(v)}`;
  $('sms').href = smsUrl(`${v.to || '너'}에게 편지가 왔어요. 눌러서 열어보세요.\n${url}`);
}
$('chips').addEventListener('click', e => {
  const b = e.target.closest('button'); if (b) { $('date').value = b.dataset.d; refresh(); }
});
$('form').addEventListener('input', refresh);
$('link').addEventListener('focus', () => $('link').select());
async function copyLink(why = '') {
  $('copied').textContent = why + (await copy($('link').value) ? '링크를 복사했어요. 채팅창에 붙여넣어 보내세요.' : '자동 복사가 안 됐어요. 아래 링크를 직접 복사해주세요.');
}
$('form').addEventListener('submit', e => { e.preventDefault(); refresh(); copyLink(); });
$('kakao').addEventListener('click', () => {
  if (!$('form').reportValidity()) return;
  refresh();
  const url = $('link').value, link = cardLink(url), title = `${$('to').value.trim() || '너'}에게 편지가 왔어요`, description = '봉투를 눌러 열어보세요.';
  const pic = lookOf($('date').value).santa ? 'preview-xmas' : 'preview';
  // 카카오는 카드 전체 크기를 제한하고 그림 카드에는 링크가 15번 들어간다. 링크가 484자를 넘으면 실패해서, 길면 글자 카드로 보낸다
  const sent = kakao(url.length <= 450
    ? { objectType: 'feed', content: { title, description, imageUrl: new URL(jpg(pic), location.href).href, imageWidth: 1200, imageHeight: 630, link }, buttonTitle: '편지 열기' }
    : { objectType: 'text', text: `${title}\n${description}`, link, buttonTitle: '편지 열기' });
  if (sent) $('copied').textContent = '카톡에서 보낼 사람을 골라주세요. 창이 안 뜨면 링크 복사하기를 눌러주세요.';
  else copyLink(isLocal ? '카톡 보내기는 인터넷에 올린 주소에서만 돼요. ' : '카톡을 열 수 없어요. ');
});
$('sms').hidden = !touch;   // 문자 앱이 있는 폰에서만
$('sms').addEventListener('click', e => { if (!$('form').reportValidity()) e.preventDefault(); });
$('local').hidden = !isLocal;

/* ----- 시작 ----- */
function route() {
  const m = /^#i=(.*)$/.exec(location.hash);
  if (!m) { runaway.stop(); refresh(); return show('maker'); }
  const v = decode(m[1]);
  if (v) showInvite(v); else show('broken');
}
addEventListener('hashchange', route);
fx.start();
route();
}
