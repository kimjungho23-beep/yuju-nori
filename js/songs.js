// 유주놀이터 v103 · 노래마다 펼쳐지는 무대 장면
// - 친구 악단(classic.html)이 MuAct로만 이 파일을 불러요. 이 파일이 없거나 오류가 나도 연주는 그대로 돼요.
// - 유주가 한 음을 칠 때마다 장면이 한 칸씩 채워지고(kid), 공연에서는 친구들 가락에 맞춰 움직여요(show).
//   작은 별: 별자리 · 나비야: 꽃밭 · 비행기: 구름 길 · 런던 다리: 무지개 다리 · 노 젓기: 뱃놀이 · 퐁당퐁당: 연못 · 동물 농장: 울타리 · 징글벨: 종과 썰매
// - 움직이는 것은 자리·크기·투명도만 바꿔요(태블릿이 가볍게 그리도록). '움직임 줄이기'면 자리만 바뀌어요.
(() => {
  'use strict';
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const NS = 'http://www.w3.org/2000/svg';
  let A = null;   // 지금 장면 {id, el, W, H, z, n, done, sh, ...}
  const css = document.createElement('style');
  css.textContent = `
.muact{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.muact>*,.muact .ab,.muact .ac>*{position:absolute;left:0;top:0}
.muact img{display:block;width:100%;height:100%;object-fit:contain}
.muact .night{inset:0;width:100%;height:78%;background:linear-gradient(#0f1450,#2b2f86 55%,#2b2f8600);opacity:0;transition:opacity .8s}
.muact .land{width:100%;height:100%}
.muact.new .land{animation:actRise .7s cubic-bezier(.3,1.25,.5,1) backwards}
@keyframes actRise{from{transform:translateY(38%)}}
.muact .wv{width:200%;height:100%;animation:actWave 5s linear infinite}
.muact .wv.b{animation-duration:8s;animation-direction:reverse}
@keyframes actWave{to{transform:translateX(-12.5%)}}
.muact .mv{transition:transform .5s cubic-bezier(.35,.1,.3,1)}
.muact .mv.jump{transition:none}
.muact .bob{width:100%;height:100%;animation:actBob 1.8s ease-in-out infinite alternate}
@keyframes actBob{from{transform:translateY(-3%) rotate(-3deg)}to{transform:translateY(3%) rotate(3deg)}}
.muact .hole{border-radius:50%;background:radial-gradient(closest-side,#fff9 0 30%,#fff5 62%,#fff0)}
.muact .rider{transition:none}
.muact .flap{animation:actFlap .34s ease-in-out infinite alternate}
@keyframes actFlap{to{transform:scaleX(.62)}}
.muact .prop{transform-origin:50% 50%;animation:actProp .16s linear infinite alternate}
@keyframes actProp{to{transform:scaleY(.15)}}
.muact .ring{border:.5vmin solid #fff;border-radius:50%;opacity:0}
@media (prefers-reduced-motion:reduce){.muact *{animation:none!important;transition:none!important}}`;
  document.head.append(css);

  const el = (cls, html = '', to = A.el) => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; to.append(e); return e; };
  const put = (e, x, y, w, h = w) => { e.style.cssText += `;width:${w}px;height:${h}px;transform:translate(${x - w / 2}px,${y - h / 2}px)`; return e; };   // 가운데 자리로 놓기
  const pic = (src, x, y, w, to) => put(el('', `<div class="ab" style="width:100%;height:100%"><img src="${src}" alt=""></div>`, to), x, y, w);
  const inn = e => e.firstElementChild;   // 자리는 바깥, 움직임은 안쪽
  const go = (e, k, ms, o = {}) => { if (calm.matches || !e) return null; return e.animate(k, { duration: ms, easing: 'ease-out', ...o }); };
  const pop = (e, d = 0) => go(inn(e), [{ transform: 'scale(0) rotate(-60deg)' }, { transform: 'scale(1.35) rotate(10deg)', offset: .55 }, { transform: 'scale(.92)', offset: .78 }, { transform: 'none' }], 460, { delay: d, fill: 'backwards' });
  const hop = (e, h = 32, d = 0) => go(inn(e), [{ transform: 'none' }, { transform: 'scale(1.1,.88)', offset: .16 }, { transform: `translateY(-${h}%) scale(.96,1.06)`, offset: .5 }, { transform: 'scale(1.08,.92)', offset: .84 }, { transform: 'none' }], 420, { delay: d });
  const ring = (x, y, w, h = w * .34) => { if (calm.matches) return; const r = el('ring'); put(r, x, y, w, h); const p = r.style.transform; r.animate([{ transform: p + ' scale(.3)', opacity: .95 }, { transform: p + ' scale(1.7)', opacity: 0 }], { duration: 900, easing: 'ease-out' }).finished.catch(() => {}).then(() => r.remove()); };
  // 친구 머리에서 장면 자리로 휙 던지기
  const toss = (html, w, i, x, y, then) => {
    if (calm.matches) { then(); return; }
    const f = head(i), e = el('', html), m = A; put(e, 0, 0, w); const t = (a, b, s, r) => `translate(${a - w / 2}px,${b - w / 2}px) scale(${s}) rotate(${r}deg)`;
    e.animate([{ transform: t(f.x, f.y, .5, 0), easing: 'ease-out' }, { transform: t((f.x + x) / 2, Math.min(f.y, y) - A.H * .07, 1.15, 160), offset: .5, easing: 'ease-in' }, { transform: t(x, y, .9, 330) }], { duration: 330 }).finished.catch(() => {}).then(() => { e.remove(); if (A === m) then(); });
  };
  const head = i => { const G = MU.geo; return { x: G.x0 + (i + .5) * G.cw, y: G.top[i] + G.cw * .3 }; };
  // 가락 모양 그대로 높낮이가 있는 길 (친구들 머리 위 빈자리를 따라 오른쪽이 조금 낮아요)
  const X = u => A.W * (.075 + .765 * u), Y = (u, i) => A.H * (.29 + .1 * u - (i - 3.5) / 3.5 * .045);
  const XV = u => A.W * (.115 + .695 * u);   // 탈것이 다니는 길 (막과 반짝이 공에 안 걸리게)
  const spot = j => { const u = A.n > 1 ? j / (A.n - 1) : .5; return { u, x: X(u), y: Y(u, A.seq[j]) }; };
  // 공연에서는 왔다 갔다: 0→1 오른쪽 끝에서 왼쪽으로 갔다가 다시 오른쪽으로
  const sway = (j, n) => { const p = (j + 1) / n; return p < .5 ? { u: 1 - p * 2, d: -1 } : { u: (p - .5) * 2, d: 1 }; };
  const move = (o, x, y, d, q) => { o.classList.toggle('jump', !!q); o.style.transform = `translate(${x - o._w / 2}px,${y - o._h / 2}px)`; if (d && o._f) o._f.style.transform = `scaleX(${d})`; o._x = x; o._y = y; };
  const mover = (html, w, h) => { const o = el('mv', `<div class="bob"><div class="ab" style="width:100%;height:100%">${html}</div></div>`); o.style.width = w + 'px'; o.style.height = h + 'px'; o._w = w; o._h = h; o._f = o.firstElementChild.firstElementChild; return o; };
  const face = i => { const ch = muBand()[i]; return ch ? charSrc(ch) : ''; };
  const water = (y, a = '#4fc0ee', b = '#2f93d6') => {   // 종이로 오린 듯한 물결 두 겹
    const H = A.H, W = A.W, wave = (cls, yy, c, c2) => { const L = W / 4; let d = `M0 ${yy}`; for (let k = 0; k < 8; k++) d += `q${L / 4} ${-H * .018} ${L / 2} 0t${L / 2} 0`; return `<svg class="ab wv ${cls}" viewBox="0 0 ${W * 2} ${H}" preserveAspectRatio="none"><path d="${d}V${H * .76}H0Z" fill="${c}"/><path d="${d}" fill="none" stroke="${c2}" stroke-width="${H * .007}"/></svg>`; };
    return [() => el('land', wave('b', y, b, '#8fdcff')), () => el('land', wave('', y + H * .035, a, '#d5f4ff'))]; };
  const hill = (y0, y1, c = '#7fd069', c2 = '#5cb651') => { const { W, H } = A; return `<svg class="ab" style="width:100%;height:100%" viewBox="0 0 ${W} ${H}"><path d="M0 ${y0 * H}Q${W * .25} ${(y0 - .04) * H} ${W * .5} ${(y0 + y1) / 2 * H}T${W} ${y1 * H}V${H * .76}H0Z" fill="${c}"/><path d="M0 ${y0 * H}Q${W * .25} ${(y0 - .04) * H} ${W * .5} ${(y0 + y1) / 2 * H}T${W} ${y1 * H}" fill="none" stroke="${c2}" stroke-width="${H * .012}"/></svg>`; };
  const star = 'chars/ic_star.webp';
  const PLANE = `<svg viewBox="0 0 160 100" style="width:100%;height:100%;overflow:visible"><path d="M8 26q-6-20 8-20q12 0 24 26z" fill="#ff8a3d" stroke="#d9641f" stroke-width="3"/><path d="M12 48Q14 28 44 28H112Q146 30 146 52Q146 78 104 80H58Q18 76 12 48Z" fill="#ff6b6b" stroke="#d94a4a" stroke-width="3"/><path d="M16 56Q40 66 145 58Q140 78 104 80H58Q24 76 16 56Z" fill="#fff" opacity=".85"/><path d="M56 60H102L82 92Q76 98 66 94Z" fill="#ffd65a" stroke="#e0a92a" stroke-width="3" stroke-linejoin="round"/><circle cx="148" cy="53" r="6" fill="#ffd65a" stroke="#e0a92a" stroke-width="3"/><ellipse class="prop" style="transform-box:fill-box" cx="153" cy="53" rx="4" ry="27" fill="#8a6bd8" opacity=".85"/><circle cx="124" cy="46" r="4.5" fill="#4a2f2f"/><path d="M118 58q7 6 13 0" fill="none" stroke="#4a2f2f" stroke-width="3" stroke-linecap="round"/></svg>`;
  // 태운 친구: i번 친구가 올라타요
  const seat = i => { const r = A.rider, s = face(i); if (!r || !s) return; A.seat = i; const m = r.firstElementChild || r.appendChild(new Image()); m.alt = ''; m.src = s; go(r, [{ translate: '0 -60%', scale: .6 }, { translate: '0 6%', scale: '1.1 .9', offset: .7 }, { translate: '0 0', scale: 1 }], 420); };

  /* 노래마다: init 장면 차리기 · hit(j,i,q) 유주가 친 j번째 음(q면 소리 없이 채우기만) · show(j,i,n) 공연의 j번째 음 · main 톡 하면 대답하는 것 */
  const string = (src, holes) => ({   // 친 음마다 제자리에 하나씩 걸리는 장면
    init() { A.it = []; A.night = el('night'); if (holes) { A.ln = document.createElementNS(NS, 'svg'); A.ln.setAttribute('style', 'width:100%;height:100%'); A.el.append(A.ln); }
      for (let j = 0; j < A.n; j++) { const s = spot(j); put(el('hole'), s.x, s.y, A.z * .5); } },
    hit(j, i, q) { const s = spot(j), land = () => { const e = A.it[j] = pic(src, s.x, s.y, A.z); if (!q) { pop(e); ring(s.x, s.y, A.z, A.z); }
        if (A.ln && j) { const p = spot(j - 1), l = document.createElementNS(NS, 'line'); Object.entries({ x1: p.x, y1: p.y, x2: s.x, y2: s.y, stroke: '#fff3b0', 'stroke-width': A.z * .06, 'stroke-linecap': 'round', opacity: .8 }).forEach(a => l.setAttribute(...a)); A.ln.append(l); if (!q) go(l, [{ opacity: 0 }, { opacity: .8 }], 300); } };
      A.night.style.opacity = holes ? .25 + .65 * (j + 1) / A.n : 0; q ? land() : toss(`<img src="${src}" alt="">`, A.z, i, s.x, s.y, land); },
    show(j) { const e = A.it[j % A.n]; if (e) { hop(e, 40); const s = spot(j % A.n); ring(s.x, s.y, A.z * .9, A.z * .9); } },
    fin() { A.it.forEach((e, k) => e && hop(e, 55, k * 45)); } });
  const S = {
    star: { ...string(star, true), show(j) { string(star).show(j); if (j % 5 === 2 && !calm.matches) {   // 별똥별
        const x = A.W * (.15 + Math.random() * .4), y = A.H * .2, w = A.W * .3, e = el('', '<i class="ab" style="width:100%;height:100%;border-radius:9px;background:linear-gradient(90deg,#fff0,#fff)"></i>'); put(e, x, y, w, A.H * .008); const t = e.style.transform;
        e.animate([{ transform: `${t} rotate(16deg) translateX(0) scaleX(.2)`, opacity: 0 }, { opacity: 1, offset: .3 }, { transform: `${t} rotate(16deg) translateX(${A.W * .35}px)`, opacity: 0 }], { duration: 800, easing: 'ease-in' }).finished.catch(() => {}).then(() => e.remove()); } } },
    bfly: {
      init() { A.it = []; const s = [...Array(A.n).keys()].map(spot), d = s.map((p, j) => (j ? 'L' : 'M') + p.x + ' ' + (p.y + A.z * .34)).join('');
        el('land', `<svg class="ab" style="width:100%;height:100%"><path d="${d}" fill="none" stroke="#54b04a" stroke-width="${A.z * .1}" stroke-linecap="round" stroke-linejoin="round"/></svg>`);
        s.forEach(p => put(el('hole', '<svg viewBox="0 0 20 20" width="100%" height="100%"><path d="M10 2q7 6 5 12q-5 5-10 0q-2-6 5-12z" fill="#7ed069"/><path d="M10 2q3 4 2 8h-4q-1-4 2-8z" fill="#ff9cc2"/></svg>'), p.x, p.y + A.z * .16, A.z * .46));
        A.top = el('ac'); A.top.style.cssText = 'width:100%;height:100%'; const w = A.z * 1.15; A.main = mover(`<div class="flap ab" style="width:100%;height:100%"><img src="chars/st_butterfly.webp" alt=""></div>`, w, w); const h = head(A.seq[0]); move(A.main, h.x + A.z, h.y - A.z * 1.7, 0, 1); },
      hit(j, i, q) { const s = spot(j); move(A.main, s.x, s.y - A.z * .5, 0, q); const e = A.it[j] = pic('chars/st_flower.webp', s.x, s.y, A.z, A.top); if (!q) pop(e, 170); },
      show(j) { const k = (j * 5 + 3) % A.n, s = spot(k), m = j % 3; if (m && !A['b' + m]) { const w = A.z * .9; const b = A['b' + m] = mover(`<div class="flap ab" style="width:100%;height:100%"><img src="chars/st_butterfly.webp" alt="" style="filter:hue-rotate(${m * 100}deg)"></div>`, w, w); move(b, m > 1 ? A.W : 0, A.H * .2, 0, 1); void b.offsetWidth; }
        move(m ? A['b' + m] : A.main, s.x, s.y - A.z * .55); hop(A.it[k], 14); },
      fin() { A.it.forEach((e, k) => e && hop(e, 40, k * 45)); } },
    plane: {
      init() { A.it = []; const w = Math.min(A.W * .15, A.H * .24); const o = A.main = mover(`<div class="ab rider" style="left:34%;top:-34%;width:44%;height:70%"></div><div class="ab" style="width:100%;height:100%">${PLANE}</div>`, w, w * .63); A.rider = o.querySelector('.rider'); seat(A.seat ?? A.seq[0]); move(o, XV(0), Y(0, 3), 0, 1); },
      hit(j, i, q) { const s = spot(j), pr = j ? spot(j - 1) : { x: s.x - A.z, y: s.y }; if (j) { const e = A.it[j] = pic(j % 3 === 1 ? 'chars/st_cloud.webp' : 'world/art/cloud_small.webp', pr.x, pr.y + A.z * .25, A.z * (j % 3 === 1 ? 1.15 : .85)); A.el.insertBefore(e, A.main); if (!q) pop(e, 120); }
        move(A.main, XV(s.u), s.y, 0, q); if (!q && j === A.n - 1) this.loop(); },
      loop() { go(A.main.firstElementChild, [{ rotate: '0deg', translate: '0 0' }, { rotate: '-180deg', translate: `0 -${A.H * .07}px` }, { rotate: '-360deg', translate: '0 0' }], 900, { easing: 'ease-in-out', delay: 420 }); },
      show(j, i, n) { const s = sway(j, n); move(A.main, XV(s.u), Y(s.u, i) - A.H * .01, s.d); const e = A.it[1 + Math.round(s.u * (A.n - 2))]; if (e) hop(e, 24); },
      fin() { this.loop(); A.it.forEach((e, k) => e && hop(e, 40, k * 45)); } },
    boat: {
      init() { A.y = A.H * .415; const [back, front] = water(A.y); back(); const w = Math.min(A.W * .15, A.H * .23); const o = A.main = mover(`<div class="ab rider" style="left:50%;top:24%;width:40%;height:46%"></div><img src="chars/ba_boat.webp" alt=""><i class="ab oar" style="left:46%;top:58%;width:7%;height:56%;border-radius:9px;background:linear-gradient(#c98a50 62%,#ffd65a 62%);transform-origin:50% 8%;transform:rotate(24deg)"></i>`, w, w * .87);
        A.rider = o.querySelector('.rider'); seat(A.seat ?? A.seq[0]); move(o, XV(0), A.y - w * .22, 0, 1); front(); },
      row(u, d, q) { const o = A.main; move(o, XV(u), A.y - o._w * .22, d, q); if (q) return; go(o.querySelector('.oar'), [{ transform: 'rotate(24deg)' }, { transform: 'rotate(-42deg)', offset: .45 }, { transform: 'rotate(24deg)' }], 460, { easing: 'ease-in-out' }); ring(XV(u), A.y + A.H * .035, o._w * 1.1); },
      hit(j, i, q) { this.row(A.n > 1 ? j / (A.n - 1) : 1, 0, q); },
      show(j, i, n) { const s = sway(j, n); this.row(s.u, s.d); fish(j); },
      fin() { for (let k = 0; k < 5; k++) fish(k * 3 + 1, k * 110); } },
    bridge: {
      init() { const [back, front] = water(A.H * .47); back(); front(); A.it = []; A.sv = el('land', `<svg class="ab" style="width:100%;height:100%;overflow:visible"></svg>`).firstElementChild;
        A.arc = u => { const a = Math.PI * (1 - u), rx = A.W * .37; return { x: A.W * .455 + Math.cos(a) * rx, y: A.H * .47 - Math.sin(a) * A.H * .2 }; };
        for (let j = 0; j < A.n; j++) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', this.seg(j)); p.setAttribute('fill', '#ffffff30'); p.setAttribute('stroke', '#fff'); p.setAttribute('stroke-width', 2.5); p.setAttribute('stroke-dasharray', '7 7'); A.sv.append(p); }
        [0, 1].forEach(u => { const p = A.arc(u); pic('chars/l_rock.webp', p.x + (u ? 1 : -1) * A.z * .15, p.y + A.z * .3, A.z * 1.7); }); },
      seg(j) { const g = .004, a = A.arc(j / A.n + g), m = A.arc((j + .5) / A.n), b = A.arc((j + 1) / A.n - g), t = A.H * .062, c = A.W * .455, f = p => ({ x: c + (p.x - c) * .93, y: p.y + t }), a2 = f(a), b2 = f(b), m2 = f(m); return `M${a.x} ${a.y}Q${2 * m.x - (a.x + b.x) / 2} ${2 * m.y - (a.y + b.y) / 2} ${b.x} ${b.y}L${b2.x} ${b2.y}Q${2 * m2.x - (a2.x + b2.x) / 2} ${2 * m2.y - (a2.y + b2.y) / 2} ${a2.x} ${a2.y}Z`; },
      hit(j, i, q) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', this.seg(j)); p.setAttribute('fill', MU_COL[j % 8]); p.setAttribute('stroke', '#ffffffcc'); p.setAttribute('stroke-width', 3); p.setAttribute('stroke-linejoin', 'round'); p.style.cssText = 'transform-box:fill-box;transform-origin:50% 50%'; A.sv.append(p); A.it[j] = p;
        if (!q) { go(p, [{ transform: `translateY(-${A.H * .3}px) rotate(-25deg)`, easing: 'ease-in' }, { transform: 'none', offset: .62 }, { transform: 'translateY(-6px)', offset: .8 }, { transform: 'none' }], 430); this.shake(j, 260); } },
      shake(c, d = 0) { A.it.forEach((p, k) => p && k !== c && go(p, [{ translate: '0 0' }, { translate: '0 5px' }, { translate: '0 -2px' }, { translate: '0 0' }], 260, { delay: d + Math.abs(k - c) * 28 })); },
      show(j, i, n) { const k = j % 3, N = Math.max(8, Math.round(n * .62)); A.wk = A.wk || []; for (let m = 0; m < 3; m++) { const s = j - m * 3; if (s < 0) continue; const e = 1 - m * .13, u = Math.min(e, s / N); let o = A.wk[m]; if (!o) { const z = A.z * 1.25; o = A.wk[m] = mover(`<img src="${face([5, 2, 7][m])}" alt="">`, z, z); if (!m) A.main = o; const p = A.arc(0); move(o, p.x, p.y - z * .5, 0, 1); void o.offsetWidth; }
          const p = A.arc(u); move(o, p.x, p.y - o._h * .42); if (u < e) go(o._f, [{ transform: 'none' }, { transform: 'translateY(-22%) rotate(6deg)' }, { transform: 'none' }], 320); }
        this.shake(j % A.n); },
      fin() { (A.wk || []).forEach((o, k) => o && go(o._f, [{ transform: 'none' }, { transform: 'translateY(-40%) rotate(12deg)' }, { transform: 'none' }], 460, { delay: k * 120, iterations: 2 })); } },
    pond: {
      init() { const { W, H } = A; el('land', hill(.37, .42) + `<svg class="ab" style="width:100%;height:100%"><ellipse cx="${W * .47}" cy="${H * .465}" rx="${W * .43}" ry="${H * .085}" fill="#e9d59b"/><ellipse cx="${W * .47}" cy="${H * .467}" rx="${W * .415}" ry="${H * .073}" fill="#46b4ea"/><ellipse cx="${W * .42}" cy="${H * .45}" rx="${W * .3}" ry="${H * .036}" fill="#7fd2f7"/></svg>`);
        A.it = []; A.main = mover('<img src="chars/duck.webp" alt="" style="transform:scaleX(-1)">', A.z * 1.35, A.z * 1.35); move(A.main, W * .84, H * .4, 0, 1); },
      at: j => { const u = (j * .618 + .12) % 1; return { x: A.W * (.13 + .62 * u), y: A.H * (.435 + (j % 3) * .022) }; },
      drop(i, p, then) { const w = A.z * .42, m = A; toss('<svg viewBox="0 0 40 40" width="100%" height="100%"><path d="M5 24Q4 8 20 6Q37 8 35 25Q30 36 18 35Q7 34 5 24Z" fill="#8d93ab" stroke="#6b708a" stroke-width="2.5"/><path d="M12 15q5-5 11-4" stroke="#c9cede" stroke-width="4" stroke-linecap="round" fill="none"/></svg>', w, i, p.x, p.y, () => {
          ring(p.x, p.y, A.z * 1.6); setTimeout(() => A === m && ring(p.x, p.y, A.z * 1.1), 150);
          if (!calm.matches) for (let k = 0; k < 5; k++) { const e = el('', '<i class="ab" style="width:100%;height:100%;border-radius:50%;background:#e4f8ff"></i>'), s = A.z * .13; put(e, p.x, p.y, s); const t = e.style.transform, a = (k - 2) * A.z * .22; e.animate([{ transform: t, easing: 'ease-out' }, { transform: `${t} translate(${a * .6}px,${-A.z * (.7 - Math.abs(k - 2) * .14)}px)`, offset: .45, easing: 'ease-in' }, { transform: `${t} translate(${a}px,0) scale(.4)` }], { duration: 460 }).finished.catch(() => {}).then(() => e.remove()); }
          then && then(); }); },
      hit(j, i, q) { const p = this.at(j), grow = () => { const e = A.it[j] = el('', `<div class="ab" style="width:100%;height:100%;transform-origin:50% 80%"><svg class="ab" style="width:100%;height:100%" viewBox="0 0 100 100"><path d="M50 80L88 66A46 17 0 1 1 78 63Z" fill="#4fae52" stroke="#3b9344" stroke-width="3"/></svg><img class="ab" src="chars/st_flower.webp" alt="" style="left:26%;top:22%;width:48%;height:52%"></div>`); put(e, p.x, p.y - A.z * .2, A.z * 1.05); if (!q) pop(e); };
        q ? grow() : this.drop(i, p, grow); if (!q) hop(A.main.firstElementChild, 16, 300); },
      show(j, i, n) { const s = sway(j, n), p = { x: A.W * (.1 + Math.random() * .74), y: A.H * (.44 + Math.random() * .045) }; this.drop(i, p); move(A.main, A.W * (.12 + .72 * s.u), A.H * .4, s.d); const e = A.it[j % A.n]; if (e) hop(e, 12, 280); },
      fin() { A.it.forEach((e, k) => e && hop(e, 40, k * 60)); } },
    farm: {
      init() { const { W, H, n } = A; A.it = []; A.g = u => H * (.4 + .12 * u); const pig = LAND.filter(c => c.id === 'pig'), rest = LAND.filter(c => c.id !== 'pig'); const on = new Set(muBand().map(c => c && c.id)); A.who = A.who || pig.concat(shuffle(rest.filter(c => !on.has(c.id))), shuffle(rest.filter(c => on.has(c.id))));   /* 악단에 없는 동물부터 */ const back = el('ac'); back.style.cssText = 'width:100%;height:100%'; A.top = back;
        const z = Math.min(W * .076, H * .13); A.fz = z; el('land', hill(.405, .515));
        const fw = W * .1; for (let k = 0; k < 11; k++) { const u = k / 10; pic('world/art/fence.webp', W * u * .98 + fw * .1, A.g(u) + H * .008, fw * 1.02); }
        for (let j = 0; j < n; j++) { const u = j / (n - 1), ch = A.who[j % A.who.length]; if (!ch) continue; const e = pic(charSrc(ch), X(u), A.g(X(u) / W) - z * .52, z, back); e.style.visibility = 'hidden'; A.it.push(e); } },
      up(e) { e.style.visibility = ''; go(inn(e), [{ transform: 'translateY(105%)' }, { transform: 'translateY(-26%) scale(.94,1.1)', offset: .5 }, { transform: 'translateY(4%) scale(1.08,.92)', offset: .78 }, { transform: 'none' }], 480); },
      hit(j, i, q) { const e = A.it[j]; if (!e) return; if (q) e.style.visibility = ''; else this.up(e); },
      show(j) { [j, j + 5].forEach((k, t) => { const e = A.it[k % A.n]; if (e) hop(e, t ? 14 : 34); }); },
      fin() { A.it.forEach((e, k) => e && hop(e, 40, k * 50)); } },
    jbell: { ...string('chars/xm_bell.webp', false), show(j, i, n) { const e = A.it[j % A.n]; if (e) go(inn(e), [{ transform: 'none' }, { transform: 'rotate(22deg)' }, { transform: 'rotate(-18deg)' }, { transform: 'rotate(9deg)' }, { transform: 'none' }], 620);
        if (!A.main) { const w = A.W * .24; A.main = mover('<img src="chars/xm_sleigh.webp" alt="">', w, w * .59); move(A.main, A.W * 1.15, A.H * .3, 1, 1); void A.main.offsetWidth; }
        const s = sway(j, n); move(A.main, X(s.u), A.H * (.29 + .06 * s.u) + (j % 2 ? 9 : -9), s.d); } }
  };
  const FISH = ['fish', 'crab', 'octo', 'dolphin'];
  function fish(j, d = 0) { if (calm.matches) return; const ch = CHARS.find(c => c.id === FISH[j % 4]); if (!ch) return; const z = A.z * .95, x = A.W * (.12 + (j * .37) % .72), y = A.y + A.H * .1, e = el('', `<img src="${charSrc(ch)}" alt="">`); A.el.insertBefore(e, A.el.lastElementChild === e ? A.wfront || A.main : null); put(e, x, y, z); const t = e.style.transform;
    e.animate([{ transform: t, opacity: 1, easing: 'ease-out' }, { transform: `${t} translate(${z * .5}px,${-A.H * .2}px) rotate(15deg)`, offset: .5, easing: 'ease-in' }, { transform: `${t} translate(${z}px,0) rotate(60deg)`, opacity: 1 }], { duration: 760, delay: d, fill: 'backwards' }).finished.catch(() => {}).then(() => e.remove()); }

  const safe = f => (...a) => { try { return f(...a); } catch (e) { console.warn('노래 장면', e); const x = A; A = null; x && x.el && x.el.remove(); return false; } };
  function build(id, seq, n, keep = {}) {
    const box = document.getElementById('muArea'); if (!box || !S[id] || !MU.geo) return false; if (A && A.el) A.el.remove();
    const W = box.clientWidth, H = box.clientHeight; A = { id, seq, n, W, H, z: Math.min(W * .062, H * .1), done: 0, seat: keep.seat, who: keep.who, el: document.createElement('div') };
    A.el.className = 'muact' + (keep.old ? '' : ' new'); const nt = box.querySelector('.munight'); nt ? nt.after(A.el) : box.prepend(A.el); S[id].init(); return true;
  }
  window.MuAct = {
    // 노래를 고르면 장면을 차려요
    start: safe(sg => { if (sg.echo !== undefined || !S[sg.id]) { MuAct.stop(); return; } build(sg.id, sg.seq, sg.kid || sg.seq.length); }),
    hit: safe((j, i) => { if (!A || j >= A.n || j < A.done) return; A.done = j + 1; S[A.id].hit(j, i, false); }),
    show: safe((j, i, n) => { if (A) S[A.id].show(j, i, n); }),
    fin: safe(() => { if (A && S[A.id].fin) S[A.id].fin(); }),
    ride: safe(i => { if (A && A.rider && A.seat !== i) seat(i); }),
    // 화면을 돌리거나 친구를 바꿔서 무대를 다시 지으면, 채운 만큼 그대로 다시 차려요
    redo: safe(() => { if (!A) return; const o = A; if (!build(o.id, o.seq, o.n, { old: true, seat: o.seat, who: o.who })) { A = null; return; } for (let j = 0; j < o.done; j++) S[A.id].hit(j, A.seq[j], true); A.done = o.done; }),
    // 비행기·배·나비·오리·썰매를 톡: 빙글 돌고 다른 친구가 타요
    tap: safe((x, y) => { const o = A && A.main; if (!o) return false; const r = o.getBoundingClientRect(); if (x < r.left - 12 || x > r.right + 12 || y < r.top - 12 || y > r.bottom + 12) return false;
      const now = Date.now(); if (now - (A.tapT || 0) < 260) return true; A.tapT = now; go(o.firstElementChild, [{ rotate: '0deg', scale: 1 }, { rotate: '180deg', scale: 1.25 }, { rotate: '360deg', scale: 1 }], 620, { easing: 'ease-in-out' });
      if (A.rider) seat(((A.seat || 0) + 1) % 8); bell(mtof(84), 0, .14, .5); bell(mtof(91), .1, .1, .5); return true; }),
    stop() { if (A && A.el) A.el.remove(); A = null; },
    get now() { return A && { id: A.id, done: A.done, n: A.n, kids: A.el.childElementCount }; }
  };
})();
