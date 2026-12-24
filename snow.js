'use strict';
/* 편지 위에 쌓인 눈
   끌면 눈덩이가 되어 커지고, 쌓으면 팍스를 닮은 눈사람이 된다. 네 개째에는 무너진다. 눈사람을 톡 누르면 표정이 바뀐다.
   Snow.make(요소)를 부르면 그 요소의 윗변에 눈이 쌓인다. 좌표는 요소의 왼쪽 위가 (0, 0)이고 위쪽이 음수다. */
window.Snow = (() => {
const BIG = 31;        // 눈덩이가 커지는 한계(반지름 px). 캐릭터 얼굴을 너무 가리지 않게
const GROW = 1.2;      // 눈을 쓸어 담을 때 눈덩이가 커지는 정도
const REFILL = 1.1;    // 걷힌 자리에 눈이 다시 쌓이는 속도(px/초)
const TALL = 3;        // 이보다 높이 쌓으면 무너진다
const MOST = 6;        // 한 곳에 둘 수 있는 눈덩이와 눈사람 수
const MOOD = 2000;     // 바뀐 표정이 남아 있는 시간(ms)
const DIZZY = 8;       // 이만큼 연달아 누르면 어질어질해진다

const LIFT = 34;       // 이만큼(px) 위로 끌어야 눈덩이가 들린다. 엄지로 굴리면 손이 조금씩 오르내린다

const TAP = 8;         // 누른 채 이만큼(px) 움직이기 전까지는 끄는 것이 아니라 톡 누른 것으로 본다

const UP = 250, SIDE = 16, DOWN = 14;   // 요소 바깥으로 그리는 여백
const GROUND = -2, THIN = 2.2, LINE = 2, INK = '#1d1a1a';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smooth = k => k * k * (3 - 2 * k);
const pop = k => k >= 1 ? 1 : 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
const ratio = () => Math.min(devicePixelRatio || 1, 2);

/* ================= 그림 ================= */
// 팍스 머리: characters/pax.png의 윤곽을 따라 그렸다. 반지름이 1이고 왼쪽을 본다
const HEAD = new Path2D('M-.82-.74C-.7-1.02-.55-1.28-.43-1.42Q-.29-1.58-.18-1.4Q-.1-1.24-.07-.95Q.2-.99 .44-.88C.56-1.06 .7-1.24 .84-1.36Q.99-1.46 1.04-1.28Q1.11-.98 1.1-.66C1.24-.36 1.27-.02 1.17 .3C1.06 .68 .66 .95 .1 .96C-.42 .97-.72 .84-.88 .64C-1.04 .46-1.2 .22-1.24 .02C-1.27-.16-1.06-.48-.82-.74Z');
const BROWS = new Path2D('M-.56-.62L-.24-.33M.54-.56L.17-.29');
const CHEEKS = new Path2D('M-.94 .02L-1.01 .16M-.81 .06L-.88 .2M.74 .2L.68 .36M.89 .17L.83 .33');
const MOUTH = new Path2D('M-.42 .62Q-.05 .67 .3 .64');

function shade(g, x, y, r) {
  const f = g.createRadialGradient(x - r * .3, y - r * .4, r * .2, x, y, r * 1.3);
  f.addColorStop(0, '#fff'); f.addColorStop(.62, '#f9fbfd'); f.addColorStop(1, '#cfdee9');
  return f;
}
function dot(g, x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill(); }

// 살짝 찌그러진 눈덩이. 굴리면 rot에 따라 돌아간다
function drawBall(g, x, y, b) {
  const n = 9, p = [];
  for (let i = 0; i < n; i++) {
    const s = Math.sin((b.seed + i) * 127.1) * 43758.5, a = b.rot + i / n * 6.2832, k = b.r * 1.05 * (.965 + .07 * (s - Math.floor(s)));
    p.push([x + Math.cos(a) * k, y + Math.sin(a) * k]);
  }
  g.beginPath(); g.moveTo((p[n - 1][0] + p[0][0]) / 2, (p[n - 1][1] + p[0][1]) / 2);
  p.forEach((q, i) => { const o = p[(i + 1) % n]; g.quadraticCurveTo(q[0], q[1], (q[0] + o[0]) / 2, (q[1] + o[1]) / 2); });
  g.closePath(); g.fillStyle = shade(g, x, y, b.r); g.fill();
  g.strokeStyle = INK; g.lineWidth = LINE; g.lineJoin = 'round'; g.stroke();
}
// 표정. brows 눈썹, eyes 눈을 대신하는 선(one이면 오른쪽 눈만), each 눈마다 그리는 그림, big 눈 크기, mouth 입, open 벌린 입 색, blush 볼, extra 덧그림
const P = d => new Path2D(d);
const EYES = [[-.38, 0], [.28, .02]];
const HEART = P('M0 .24C-.34 .02-.28-.24-.11-.23Q-.02-.22 0-.1Q.02-.22 .11-.23C.28-.24 .34 .02 0 .24Z');
const STAR = P('M0-.29L.08-.11L.28-.09L.12 .04L.17 .23L0 .13L-.17 .23L-.12 .04L-.28-.09L-.08-.11Z');
const SWIRL = (() => { const p = new Path2D(); for (let t = 0; t <= 1; t += .025) p.lineTo(Math.cos(t * 13) * t * .24, Math.sin(t * 13) * t * .24); return p; })();
const RAISED = P('M-.6-.46Q-.42-.6-.24-.5M.14-.48Q.34-.58 .52-.42'), GRIN = P('M-.4 .56Q-.08 .86 .28 .56');
function shape(g, p, fill, width, c = INK) { if (fill) { g.fillStyle = fill; g.fill(p); } g.lineWidth = width; g.strokeStyle = c; g.stroke(p); }
function sticker(g, x, y, k, ...how) { g.save(); g.translate(x, y); g.scale(k, k); shape(g, ...how); g.restore(); }
const FACES = {
  wow: { brows: P('M-.6-.5Q-.42-.68-.24-.56M.14-.54Q.34-.66 .54-.48'), big: 1.2, mouth: P('M.04 .7A.14 .17 0 1 1-.24 .7A.14 .17 0 1 1 .04 .7Z'), open: '#b8434a' },
  squeeze: { brows: P('M-.6-.44L-.3-.38M.5-.4L.2-.36'), eyes: P('M-.54-.16L-.24 .02L-.54 .18M.46-.14L.14 .04L.46 .2'), mouth: P('M-.34 .6Q-.22 .76-.1 .62Q.02 .76 .16 .6'), blush: 1 },
  love: { brows: RAISED, each: (g, x, y) => sticker(g, x, y, 1.12, HEART, '#e0394d', .045), mouth: GRIN, blush: 1 },
  smile: { brows: RAISED, eyes: P('M-.56 .08Q-.38-.24-.2 .08M.1 .1Q.28-.22 .46 .1'), mouth: GRIN, blush: 1 },
  tongue: { brows: P('M-.58-.5Q-.42-.62-.24-.52M.16-.36L.5-.42'), eyes: P('M.46-.14L.14 .04L.46 .2'), one: true, mouth: P('M-.42 .56Q-.06 .72 .3 .54'),
    extra(g) { shape(g, P('M-.16 .64L-.14 .82Q-.04 .96 .08 .82L.1 .63Z'), '#ee7f8d', .06); shape(g, P('M-.03 .68L-.03 .8'), null, .035); } },
  wink: { brows: RAISED, eyes: P('M.08 .06Q.28 .22 .48 .06'), one: true, mouth: GRIN, blush: 1, extra: g => sticker(g, 1.02, -.6, .85, HEART, '#e0394d', .05) },
  star: { brows: RAISED, each: (g, x, y) => sticker(g, x, y, 1, STAR, '#ffc93c', .05), mouth: P('M-.38 .54Q-.08 .6 .26 .54Q.16 .86-.06 .86Q-.3 .84-.38 .54Z'), open: '#b8434a', blush: 1 },
  cry: { brows: P('M-.6-.34L-.28-.5M.52-.32L.18-.48'), big: 1.12, mouth: P('M-.38 .68Q-.28 .54-.17 .66T.04 .66T.24 .66'),
    extra(g) { shape(g, P('M-.5 .2q.13 .2 0 .3q-.13-.1 0-.3ZM.46 .22q.13 .2 0 .3q-.13-.1 0-.3Z'), '#7cc4ee', .045, '#3c86b4'); } },
  mad: { brows: P('M-.6-.5L-.2-.2M.54-.48L.12-.18'), mouth: P('M-.4 .74Q-.06 .5 .28 .72'), blush: 2,
    extra(g) { shape(g, P('M.5-.8Q.62-.78 .62-.92M.74-.92Q.74-.78 .88-.8M.88-.66Q.74-.66 .76-.54M.62-.54Q.62-.66 .5-.66'), null, .08, '#d3283c'); } },
  shy: { brows: P('M-.58-.4Q-.42-.5-.26-.46M.16-.46Q.34-.48 .5-.36'), eyes: P('M-.54-.02Q-.38 .12-.2 .02M.1 .04Q.28 .14 .46 .02'), mouth: P('M-.2 .64Q-.1 .56 0 .64'), blush: 3 },
  dizzy: { brows: P('M-.58-.38L-.24-.5M.5-.34L.16-.48'), each: (g, x, y) => sticker(g, x, y, 1, SWIRL, null, .06), mouth: P('M-.42 .66Q-.32 .54-.22 .66T-.02 .66T.18 .66T.34 .64') },
};
const USUAL = { brows: BROWS, mouth: MOUTH };   // 평소에는 째려본다
const MOODS = Object.keys(FACES).filter(n => n !== 'dizzy');
let deck = [];
// 섞어 놓은 표정을 한 장씩 꺼낸다. 다 나올 때까지 겹치지 않고, 다시 섞을 때도 방금 나온 것은 바로 나오지 않는다
function nextMood(now) {
  if (!deck.length) {
    for (const m of MOODS) deck.splice(Math.floor(Math.random() * (deck.length + 1)), 0, m);
    if (deck[deck.length - 1] === now) deck.unshift(deck.pop());
  }
  return deck.pop();
}
// look: -1이면 왼쪽, 1이면 오른쪽을 본다
function drawHead(g, x, y, r, look, mood) {
  const f = FACES[mood] || USUAL, k = f.big || 1;
  g.save(); g.translate(x, y); g.scale(-r * (Math.abs(look) < .15 ? .15 : look), r); g.lineCap = g.lineJoin = 'round';
  shape(g, HEAD, shade(g, 0, 0, 1.1), LINE / r);
  if (f.blush) {
    const b = f.blush === 3 ? 1.35 : 1; g.fillStyle = f.blush === 3 ? '#ef6f6ccc' : '#f4938a99';
    for (const [cx, cy] of [[-.92, .1], [.82, .3]]) { g.beginPath(); g.ellipse(cx, cy, .2 * b, .13 * b, 0, 0, 6.3); g.fill(); }
  }
  if (f.blush !== 1) shape(g, CHEEKS, null, .055, f.blush ? '#b8434a' : '#d07a66');
  shape(g, f.brows, null, .085); shape(g, f.mouth, f.open, .075);
  EYES.forEach(([ex, ey], i) => {
    if (f.each) f.each(g, ex, ey);
    else if (!f.eyes || f.one && !i) { dot(g, ex, ey, .2 * k, INK); dot(g, ex + .035, ey - .065, .085 * k, '#fff'); dot(g, ex - .06, ey + .09, .035 * k, '#fff'); }
  });
  if (f.eyes) shape(g, f.eyes, null, .1);
  if (f.extra) f.extra(g);
  dot(g, -.7, .47, .21, INK); dot(g, -.76, .4, .05, '#fff8');
  g.restore();
}
function drawArms(g, x, y, r) {
  g.strokeStyle = INK; g.lineCap = 'round'; g.lineWidth = Math.max(1.3, r * .1); g.beginPath();
  for (const s of [-1, 1]) {
    const hx = x + s * r * 1.34, hy = y - r * .5;
    g.moveTo(x + s * r * .86, y - r * .22); g.lineTo(hx, hy);
    for (const a of [-1, -.25, .5]) { g.moveTo(hx, hy); g.lineTo(hx + s * Math.cos(a) * r * .22, hy + Math.sin(a) * r * .22); }
  }
  g.stroke();
}
function drawScarf(g, x, y, r, [front, back]) {
  const band = (x0, y0, x1, y1, width, c) => { g.strokeStyle = c; g.lineWidth = width; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  g.save(); g.translate(x, y); g.rotate(.04); g.scale(r, r);
  g.lineCap = 'butt'; band(.41, .05, .41, .91, .34, back); band(.24, .68, .58, .68, .07, '#fffd');
  g.lineCap = 'round'; band(-.66, 0, .66, 0, .36, front);
  g.restore();
}
// 바닥이 y일 때 눈덩이마다 중심 높이. next는 그 위에 하나 더 얹을 때의 바닥
function heights(balls, y) {
  const at = balls.map((b, i) => { const c = y - b.r * (i ? .74 : .92); y = c - b.r * .84; return c; });
  return { at, next: r => y + r * .18 };
}
const isMan = balls => balls.length > 1;
function drawStack(g, s, y, now, colors) {
  const { balls, x } = s, { at } = heights(balls, y), top = Math.min(balls.length, TALL) - 1;
  const put = i => drawBall(g, x + balls[i].ox, at[i] + balls[i].oy, balls[i]);
  if (!isMan(balls)) return put(0);
  for (let i = 0; i < top; i++) put(i);
  drawArms(g, x, at[top - 1], balls[top - 1].r);
  if (top > 1) drawScarf(g, x, at[top - 1] - balls[top - 1].r * .62, balls[top - 1].r, colors);
  const k = calm ? 1 : pop(clamp((now - s.hit) / 320, .3, 1));
  drawHead(g, x + balls[top].ox, at[top] + balls[top].oy, balls[top].r * k, s.look, s.mood);
  if (balls.length > TALL) put(TALL);
}

/* ================= 들고 있거나 떨어지는 눈 =================
   요소 밖으로도 나갈 수 있어서 화면 전체 크기의 캔버스 하나를 같이 쓴다. */
const air = (() => {
  let c, g;
  return {
    clear() {
      if (!c) {
        c = document.createElement('canvas'); c.id = 'air'; c.setAttribute('aria-hidden', 'true'); document.body.append(c); g = c.getContext('2d');
      }
      const k = ratio(), w = Math.round(innerWidth * k), h = Math.round(innerHeight * k);
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      c.hidden = false; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
      return g;
    },
    hide() { if (c) c.hidden = true; },
  };
})();

/* ================= 눈밭 하나 ================= */
let holder = null;   // 지금 눈을 끌고 있는 눈밭
let seeds = 1;
// ox, oy: 놓은 자리에서 제자리로 미끄러져 들어가는 동안의 어긋남
const ball = r => ({ r, rot: Math.random() * 6, seed: seeds++, ox: 0, oy: 0 });

function make(host) {
  const box = document.createElement('div'), canvas = document.createElement('canvas'), g = canvas.getContext('2d');
  box.className = 'snow'; box.hidden = true; box.setAttribute('aria-hidden', 'true'); box.append(canvas); host.append(box);
  let on = false, shown = false, start = () => [], hint = false, w = 0, size = 1, base = [], snow = [], step = 6;
  let stacks = [], press = null, held = null, loose = [], bits = [], peeks = [], demo = null, colors = ['#cc2234', '#981525'];
  let made = 0, running = false, last = 0, slow = 0, hintTimer = 0, flying = false;

  const alive = () => on && shown;
  const stack = (x, balls, look = -1) => ({ x, balls, look, want: look, hit: -1e9, fall: 0, gone: 0, mood: '', until: 0, taps: 0, poked: 0 });
  const topY = s => heights(s.balls, GROUND).next(0);

  const ground = () => { if (flying) { flying = false; air.hide(); } };   // 공중에 아무것도 없으면 캔버스를 숨긴다

  /* ----- 크기와 처음 모습 ----- */
  function fit() {
    const wide = host.offsetWidth, first = !w, old = w;
    shown = wide > 0;   // 요소가 숨겨져 있으면 0
    if (!shown) { drop(); loose = []; ground(); return; }   // 화면이 넘어가면 들고 있거나 떨어지던 눈도 치운다
    if (wide === w) return wake();
    w = wide;
    // 폰이 좁거나 편지 위 공간이 낮으면 눈사람도 조금 작게. 3개를 쌓아도 화면 위로 잘리지 않게
    let room = 0; for (let e = host; e; e = e.offsetParent) room += e.offsetTop;
    size = clamp(Math.min(w / 340, room / 155), .8, 1);
    const n = Math.round(w / 6); step = w / n;
    base = Array.from({ length: n + 1 }, (_, i) => 11 + 2.2 * Math.sin(i / n * 17) + 1.5 * Math.sin(i / n * 41 + 1));
    snow = base.slice();
    const k = ratio(), W = w + SIDE * 2, H = UP + DOWN;
    box.style.cssText = `left:${-host.clientLeft - SIDE}px;top:${-host.clientTop - UP}px;width:${W}px;height:${H}px`;
    canvas.width = Math.round(W * k); canvas.height = Math.round(H * k); g.setTransform(k, 0, 0, k, SIDE * k, UP * k);
    if (first) fill();
    else for (const s of stacks) s.x = clamp(s.x > old / 2 ? w - (old - s.x) : s.x, 8, w - 8);   // 가까운 쪽 끝에서 떨어진 거리를 지킨다
    grips(); wake();
  }
  function fill() {
    stacks = start(w).map(([x, rs, look]) => { const s = stack(x, rs.map(r => ball(r * size)), look); s.balls[0].counted = true; return s; });   // 처음부터 있던 것은 만든 수에 넣지 않는다
    clearTimeout(hintTimer);
    // 굴릴 수 있다는 것을 알리려고 작은 눈덩이가 혼자 조금 굴러간다
    if (hint) {
      const b = ball(8), s = stack(w * .08, [b]); stacks.push(s);
      if (!calm) hintTimer = setTimeout(() => { if (alive() && !held && stacks.includes(s)) { stacks.splice(stacks.indexOf(s), 1); demo = { ...s, y: GROUND, to: w * .19 }; grips(); wake(); } }, 1500);
    }
  }
  function reset() {
    drop(); clearTimeout(hintTimer); clearTimeout(slow); w = made = 0; stacks = []; loose = []; bits = []; peeks = []; demo = null;
    ground();
    if (on) fit();
  }

  /* ----- 잡는 자리 -----
     캔버스는 터치를 받지 않는다. 눈과 눈사람 위에만 손잡이를 놓아서 다른 곳은 평소처럼 스크롤된다. */
  function grips() {
    if (held || press) return;   // 누르고 있거나 끄는 중에 손잡이를 없애면 아이폰에서 터치가 끊긴다. 놓을 때 다시 부른다
    const spot = (x, y, gw, gh) => { const i = document.createElement('i'); i.style.cssText = `left:${x + SIDE}px;top:${y + UP}px;width:${gw}px;height:${gh}px`; return i; };
    box.querySelectorAll('i').forEach(i => i.remove());
    if (!alive()) return;
    box.append(spot(0, -24, w, 34));
    for (const s of stacks) if (!s.fall) { const r = Math.max(...s.balls.map(b => b.r)) + 5, h = -topY(s) + (isMan(s.balls) ? 14 : 5); box.append(spot(s.x - r, -h, r * 2, h)); }
  }

  /* ----- 끌기 ----- */
  const place = e => { const r = host.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  function grab(e) {
    if (!alive() || e.button) return;
    const p = place(e), reach = e.pointerType === 'mouse' ? 5 : 12;
    if (press) { const f = find(p, reach); if (f && isMan(f.s.balls)) poke(f.s); return; }   // 두 손가락으로 번갈아 눌러도 센다
    if (held || holder) return;
    if (demo) { stacks.push(stack(demo.x, demo.balls)); demo = null; }
    const from = find(p, reach);
    if (from && isMan(from.s.balls)) { press = { id: e.pointerId, from, p, mouse: e.pointerType === 'mouse' }; poke(from.s); }
    else if (!pick(from, p, e)) return;
    holder = api; box.classList.add('hold');
    try { box.setPointerCapture(e.pointerId); } catch { /* 이미 뗀 손가락 */ }
    wake();
  }
  // 누른 자리에 있는 눈덩이. 눈사람 머리는 귀까지 친다
  function find(p, reach) {
    let from = null;
    for (const s of stacks) {
      if (s.fall) continue;
      const { at } = heights(s.balls, GROUND);
      s.balls.forEach((b, i) => { const y = p.y - at[i], ear = i && i === s.balls.length - 1 && y < 0 ? .7 : 1, d = Math.hypot(p.x - s.x, y * ear) - b.r; if (d < reach && (!from || d < from.d)) from = { s, i, d }; });
    }
    return from;
  }
  // 눈사람이나 눈덩이를 들거나, 아무것도 없는 눈에서는 새로 뭉치기 시작한다
  function pick(from, p, e) {
    let lift = 0;
    if (from) {
      const { s, i } = from, top = s.balls.length - 1;
      if (top && i === top) {   // 맨 위를 잡으면 그것만, 아래를 잡으면 통째로 든다
        const y = heights(s.balls, GROUND).at[top] + s.balls[top].r * .92;
        held = { ...stack(s.x, [s.balls.pop()]), y }; s.hit = performance.now();
      } else { stacks.splice(stacks.indexOf(s), 1); held = { ...s, y: GROUND }; }
      lift = held.y - p.y;
    } else if (p.x > -4 && p.x < w + 4) {
      held = { ...stack(clamp(p.x, 2, w - 2), [ball(4)]), y: GROUND }; lift = GROUND - p.y;
    } else return false;
    held.id = e.pointerId; held.lift = lift; held.tx = p.x; held.ty = held.y; held.dx = held.x - p.x; held.vx = held.vy = 0; held.at = e.timeStamp; held.px = p.x; held.py = p.y;
    held.down = held.y === GROUND; held.high = e.pointerType === 'mouse' ? LIFT * .6 : LIFT;
    return true;
  }
  function poke(s) {
    const now = performance.now(); s.hit = now;
    if (s.mood === 'dizzy' && now < s.until) return;   // 어지러운 동안에는 흔들리기만 한다
    s.taps = now - s.poked < 450 ? s.taps + 1 : 1; s.poked = now; s.until = now + MOOD;
    if (s.taps < DIZZY) s.mood = nextMood(s.mood); else { s.mood = 'dizzy'; s.taps = 0; }
    wake();
  }
  function move(e) {
    if (press && e.pointerId === press.id) {
      const p = place(e), { from, p: p0, mouse } = press; if (Math.hypot(p.x - p0.x, p.y - p0.y) < (mouse ? TAP / 2 : TAP)) return;
      press = null;
      if (stacks.includes(from.s) && !from.s.fall && from.i < from.s.balls.length) pick(from, p0, e); else return release();
    }
    if (!held || e.pointerId !== held.id) return;
    const p = place(e), dt = Math.max(e.timeStamp - held.at, 1) / 1000, k = Math.min(1, dt * 20);
    held.vx += ((p.x - held.px) / dt - held.vx) * k; held.vy += ((p.y - held.py) / dt - held.vy) * k;
    held.at = e.timeStamp; held.px = p.x; held.py = p.y;
    held.tx = p.x; held.ty = p.y + held.lift;
    wake();
  }
  // 끄는 눈덩이가 x에 있을 때 눈 위를 구르는 중인지. 아니면 들려 있거나 편지 옆으로 나간 것
  const rolling = (h, x) => { const r = h.balls[0].r * .4; return h.ty > GROUND - (h.down ? h.high : 14) && x > -r && x < w + r; };
  function release(e) {
    if (press && (!e || e.pointerId === press.id) || !e && holder === api && !held) { press = null; holder = null; box.classList.remove('hold'); grips(); return; }
    if (!held || e && e.pointerId !== held.id) return;
    const h = held, still = !e || e.timeStamp - h.at > 90; held = null; holder = null; box.classList.remove('hold');
    // 느린 폰에서는 눈덩이가 손가락보다 늦게 따라온다. 놓는 순간에는 손가락 자리에 맞춘다
    const x = h.tx + h.dx; h.down = rolling(h, x);
    if (!h.down) h.y = h.ty; else if (h.balls.length === 1) sweep(h.balls[0], h.x, x);
    h.x = x;
    if (h.balls.length === 1 && h.balls[0].r < 9 && h.down) { puff(h.x, GROUND - 4, 5, 14); }   // 톡 건드리기만 한 눈은 도로 부서진다
    else if (h.down) land(h);
    else {
      const gentle = still || Math.hypot(h.vx, h.vy) < 260;   // 살짝 놓으면 그대로 떨어지고, 휙 놓으면 날아간다
      loose.push({ ...h, vx: gentle ? 0 : clamp(h.vx, -900, 900), vy: gentle ? 0 : clamp(h.vy, -900, 900) });
    }
    grips(); wake();
  }
  const drop = () => { if (held || press) release(); };

  /* ----- 눈덩이가 놓인 다음 ----- */
  function land(o) {
    // 다른 눈사람과 겹치면 옆으로 비킨다
    const r = o.balls[0].r; let x = clamp(o.x, r * .5, w - r * .5);
    for (const s of stacks) {
      const need = (r + s.balls[0].r) * .92, d = x - s.x;
      if (Math.abs(d) < need) { const side = d < 0 ? -1 : 1, a = s.x + side * need, b = s.x - side * need; x = a > r * .5 && a < w - r * .5 ? a : clamp(b, r * .5, w - r * .5); }
    }
    for (const b of o.balls) b.ox += o.x - x;
    const s = { ...o, x, y: 0, hit: performance.now() };
    if (o.vy) puff(x, GROUND - 3, 6, 20);
    stacks.push(s);
    if (stacks.length > MOST) { const i = stacks.findIndex(q => !isMan(q.balls)), gone = stacks.splice(Math.max(i, 0), 1)[0]; puff(gone.x, GROUND - 8, 8, 22); }
  }
  function join(s, o) {
    const now = performance.now(), was = isMan(s.balls);
    const dy = o.y - heights(s.balls, GROUND).next(o.balls[0].r), old = o.balls.some(b => b.counted);
    for (const b of o.balls) { b.ox += o.x - s.x; b.oy += dy; s.balls.push(b); }
    s.hit = now; puff(s.x, topY(s) + 14, 8, 24);
    if (!was && !old && !s.balls[0].counted) { s.balls[0].counted = true; made++; }
    if (s.balls.length > TALL) { s.balls.length = TALL + 1; s.fall = now + 260; }
  }
  function puff(x, y, n, far) {
    if (calm) return;
    for (let i = 0; i < n; i++) { const a = -Math.PI * (i + Math.random()) / n, v = far * (3 + Math.random() * 3); bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .9, r: 1.6 + Math.random() * 2, t: 0 }); }
  }
  // 굴러간 자리의 눈을 걷어서 눈덩이를 키운다
  function sweep(b, a, z) {
    const lo = clamp(Math.floor(Math.min(a, z) / step), 0, snow.length - 1), hi = clamp(Math.ceil(Math.max(a, z) / step), 0, snow.length - 1); let got = 0;
    for (let i = lo; i <= hi; i++) if (snow[i] > THIN) { got += (snow[i] - THIN) * step; snow[i] = THIN; }
    b.r = Math.min(Math.max(b.r, BIG * size), Math.sqrt(b.r * b.r + got * GROW / Math.PI)); b.rot += (z - a) / b.r;
  }

  /* ----- 움직임 ----- */
  function tick(now, dt) {
    if (held) {
      const h = held, b = h.balls[0], one = h.balls.length === 1, x0 = h.x, k = 1 - Math.exp(-22 * dt);
      h.x += (h.tx + h.dx - h.x) * k; h.dx *= Math.exp(-5 * dt);
      h.down = rolling(h, h.x);
      if (h.down) { h.y += (GROUND - h.y) * (1 - Math.exp(-30 * dt)); if (one) sweep(b, x0, h.x); }
      else h.y += (h.ty - h.y) * k;
    }
    if (demo) {
      const x0 = demo.x; demo.x = Math.min(demo.to, demo.x + 46 * dt); sweep(demo.balls[0], x0, demo.x);
      if (demo.x >= demo.to) { const d = demo; demo = null; land(d); grips(); }
    }
    const deep = loose.length && innerHeight - host.getBoundingClientRect().top + 80;   // 화면 아래로 사라지는 높이
    loose = loose.filter(o => {
      const y0 = o.y; o.vy += 1700 * dt; o.x += o.vx * dt; o.y += o.vy * dt; if (o.balls.length === 1) o.balls[0].rot += o.vx * dt / o.balls[0].r;
      if (o.vy > 0) {
        const s = stacks.find(q => !q.fall && y0 <= GROUND && Math.abs(o.x - q.x) < q.balls[q.balls.length - 1].r + 8 && o.y >= heights(q.balls, GROUND).next(o.balls[0].r));
        if (s) { join(s, o); grips(); return false; }
        if (y0 <= GROUND + 1 && o.y >= GROUND && o.x > 0 && o.x < w) { land(o); grips(); return false; }
      }
      return o.y < deep;
    });
    for (const s of stacks) {
      for (const b of s.balls) for (const n of ['ox', 'oy']) b[n] = Math.abs(b[n]) < .3 ? 0 : b[n] * Math.exp(-14 * dt);
      s.look = Math.abs(s.want - s.look) < .05 ? s.want : s.look + (s.want - s.look) * (1 - Math.exp(-16 * dt));
      if (s.fall && now > s.fall) {   // 무너져서 눈더미가 된다
        const was = s.gone; s.gone = Math.min(1, (now - s.fall) / 520);
        const add = 62 * size * (smooth(s.gone) - smooth(was));
        for (let i = 0; i < snow.length; i++) { const m = (i * step - s.x) / (58 * size); snow[i] += add * Math.exp(-m * m * m * m); }
        if (!was) { puff(s.x, -24, 14, 46); puff(s.x, -10, 10, 60); }
        if (s.gone === 1) peeks.push({ x: s.x, r: s.balls[TALL - 1].r, look: s.look, from: now + 420, to: now + 5200 });
      }
    }
    if (stacks.some(s => s.gone === 1)) { stacks = stacks.filter(s => s.gone < 1); grips(); }
    peeks = peeks.filter(p => now < p.to && depth(p.x) > 24);
    bits = bits.filter(b => { b.t += dt; b.vy += 420 * dt; b.x += b.vx * dt; b.y += b.vy * dt; return b.t < .8; });
  }
  const depth = x => snow[clamp(Math.round(x / step), 0, snow.length - 1)];
  // 눈이 천천히 다시 쌓이고, 눈더미는 천천히 낮아진다. 더 바뀔 것이 없으면 false
  function settle(dt) {
    let busy = false;
    for (let i = 0; i < snow.length; i++) {
      const d = base[i] - snow[i]; if (!d) continue;
      busy = true; snow[i] = d > 0 ? Math.min(base[i], snow[i] + REFILL * dt) : Math.max(base[i], snow[i] - (1.5 - d * .08) * dt);
    }
    return busy;
  }

  /* ----- 그리기 ----- */
  function drift() {
    const n = snow.length - 1, h = i => -snow[i];
    g.beginPath(); g.moveTo(-3, 7); g.quadraticCurveTo(-5, h(0) * .5, 4, h(0));
    for (let i = 1; i < n; i++) g.quadraticCurveTo(i * step, h(i), (i + .5) * step, (h(i) + h(i + 1)) / 2);
    g.quadraticCurveTo(w + 5, h(n) * .5, w + 3, 7);
    for (let i = n; i >= 0; i--) g.lineTo(i * step, 4 + Math.sin(i * .55) * 1.5);
    g.closePath();
    const f = g.createLinearGradient(0, -16, 0, 6); f.addColorStop(0, '#fff'); f.addColorStop(.6, '#f7fafc'); f.addColorStop(1, '#d3e1eb');
    g.fillStyle = f; g.fill();
  }
  function draw(now) {
    g.clearRect(-SIDE, -UP, w + SIDE * 2, UP + DOWN);
    for (const s of stacks) if (s.mood && now >= s.until) s.mood = '';
    for (const p of peeks) {   // 눈더미에서 빼꼼
      const k = calm ? 1 : pop(clamp((now - p.from) / 380, 0, 1)) * clamp((p.to - now) / 260, 0, 1);
      if (now > p.from) drawHead(g, p.x, -depth(p.x) - 8 + (1 - k) * 44, p.r, p.look);
    }
    const falling = s => {
      const k = smooth(s.gone), shake = calm ? 0 : Math.sin(now / 14) * 1.8;
      g.save(); g.beginPath(); g.rect(-SIDE, -UP, w + SIDE * 2, UP + 4); g.clip(); g.translate(shake, k * 95 * size);
      drawStack(g, s, GROUND, now, colors); g.restore();
    };
    for (const s of stacks) if (s.gone) falling(s);
    drift();
    for (const s of stacks) {
      if (s.gone) continue;
      if (s.fall) { falling(s); continue; }
      const k = calm ? 0 : Math.sin(clamp((now - s.hit) / 280, 0, 1) * Math.PI) * .07;   // 얹으면 살짝 눌린다
      g.save(); g.translate(s.x, GROUND); g.scale(1 + k, 1 - k); g.translate(-s.x, -GROUND); drawStack(g, s, GROUND, now, colors); g.restore();
    }
    if (demo) drawStack(g, demo, demo.y, now, colors);
    for (const b of bits) dot(g, b.x, b.y, b.r * (1 - b.t / .8 * .7), '#fff');
    if (held || loose.length) {
      const a = air.clear(), k = ratio(), r = host.getBoundingClientRect(); a.setTransform(k, 0, 0, k, r.left * k, r.top * k);
      for (const o of loose) drawStack(a, o, o.y, now, colors);
      if (held) drawStack(a, held, held.y, now, colors);
      flying = true;
    } else ground();
  }

  /* ----- 돌리기 -----
     움직이는 동안만 매 프레임 그리고, 눈이 다시 쌓이는 동안은 1초에 10번, 그다음에는 멈춘다. */
  const lively = now => held || demo || loose.length || bits.length || stacks.some(s => s.fall || now - s.hit < 340 || s.look !== s.want || s.balls.some(b => b.ox || b.oy)) || peeks.some(p => now < p.from + 400 || now > p.to - 300);
  function wake() {
    if (running || !alive()) return;
    clearTimeout(slow); running = true; last = performance.now(); requestAnimationFrame(frame);
  }
  function frame() {
    running = false;
    if (!alive()) return;
    const now = performance.now(), dt = clamp((now - last) / 1000, 0, .3); last = now;
    for (let left = dt; left > 0 && alive(); left -= .03) tick(now, Math.min(left, .03));   // 느린 폰에서 화면이 띄엄띄엄 그려져도 제 속도로 떨어지게 잘게 나눠 계산한다
    const busy = settle(dt); draw(now);
    if (lively(now)) { running = true; requestAnimationFrame(frame); }
    else if (busy || waiting()) slow = setTimeout(idle, 100);
  }
  const waiting = () => peeks.length || stacks.some(s => s.mood);   // 곧 바뀔 모습이 남아 있으면 계속 살핀다
  function idle() {
    if (running || !alive()) return;
    if (document.hidden) { slow = setTimeout(idle, 1000); return; }
    const now = performance.now(); peeks = peeks.filter(p => now < p.to && depth(p.x) > 24);
    const busy = settle(.1); draw(now);
    if (lively(now)) wake(); else if (busy || waiting()) slow = setTimeout(idle, 100);
  }

  // 눈사람은 마우스나 손가락 쪽을 쳐다본다
  function watch(e) {
    if (!alive() || !stacks.length) return;
    const x = place(e).x; let turned = false;
    for (const s of stacks) if (isMan(s.balls)) { const want = x > s.x + 12 ? 1 : x < s.x - 12 ? -1 : s.want; if (want !== s.want) { s.want = want; turned = true; } }
    if (turned) wake();
  }

  box.addEventListener('pointerdown', grab);
  box.addEventListener('mousedown', e => e.preventDefault());   // 끄는 동안 글자나 그림이 선택되지 않게
  box.addEventListener('pointermove', move);
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) box.addEventListener(n, release);
  addEventListener('pointermove', watch); addEventListener('pointerdown', watch);
  new ResizeObserver(() => { if (on) fit(); }).observe(host);

  const api = {
    // 눈을 켜고 끈다. men(w)는 처음에 서 있을 눈사람 [위치, 아래부터 반지름들, 보는 쪽]의 목록
    set(want, men, withHint) {
      if (men) { start = men; hint = !!withHint; }
      const css = getComputedStyle(document.body), c = n => css.getPropertyValue(n).trim(); colors = [c('--main') || colors[0], c('--main2') || colors[1]];
      if (want === on) return wake();
      on = want; box.hidden = !want; reset();
    },
    reset,
    get made() { return made; },
  };
  return api;
}
return { make, get busy() { return !!holder; } };
})();
