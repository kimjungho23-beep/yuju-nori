// 모래밭과 낙엽은 한 번 그려 둔 덮개예요. 손을 움직일 때는 작은 조각만 날려요.
window.ScratchArt = (() => {
  const TAU = Math.PI * 2;
  function oval(g, x, y, rx, ry, color, angle = 0) {
    g.beginPath(); g.ellipse(x, y, rx, ry, angle, 0, TAU);
    g.fillStyle = color; g.fill();
  }
  function wash(g, w, h, top, mid, base) {
    const c = g.createLinearGradient(0, 0, 0, h);
    c.addColorStop(0, top); c.addColorStop(.52, mid); c.addColorStop(1, base);
    g.fillStyle = c; g.fillRect(0, 0, w, h);
  }
  function motif(g, x, y, size, angle, draw) {
    g.save(); g.translate(x, y); g.rotate(angle); g.scale(size, size);
    draw(g); g.restore();
  }
  function shell(g) {
    oval(g, 0, 31, 50, 12, '#bc6a433d');
    for (let i = -3; i <= 3; ++i) {
      const a = i * .34;
      oval(g, Math.sin(a) * 34, 33 - Math.cos(a) * 34, 16, 39, '#d76b58', a);
      oval(g, Math.sin(a) * 34, 29 - Math.cos(a) * 34, 15, 38, '#ff9d8b', a);
      oval(g, Math.sin(a) * 46, 29 - Math.cos(a) * 46, 7, 23, '#ffd7bd', a);
    }
    oval(g, 0, 35, 19, 7, '#f58072');
  }
  function star(g) {
    for (let i = 0; i < 5; ++i) {
      g.rotate(TAU / 5);
      oval(g, 0, -22, 16, 40, '#ff784e');
      for (let j = 0; j < 3; ++j) oval(g, 0, -21 - j * 12, 4 - j * .7, 4 - j * .7, '#ffc68f');
    }
    oval(g, 0, 0, 19, 19, '#ff8655');
    oval(g, -6, -4, 5, 4, '#ffcf9d');
  }
  function sand(g, w, h) {
    wash(g, w, h, '#ffd28c', '#ffebbc', '#f8c483');
    // 한쪽은 멀리 물러난 파도, 다른 쪽은 조개가 남은 물가
    const edge = x => h * (.09 + .21 * (x / w) ** 3) + 26 * Math.cos(x / 113) + 10 * Math.sin(x / 41);
    const tide = (dy, color) => {
      g.beginPath(); g.moveTo(0, 0);
      for (let x = 0; x <= w; x += 8) g.lineTo(x, edge(x) + dy);
      g.lineTo(w, 0); g.closePath(); g.fillStyle = color; g.fill();
    };
    tide(52, '#d7925540'); tide(21, '#fffdf3'); tide(0, '#8deadd');
    tide(-29, '#57d4d4'); tide(-67, '#2db5d0');
    for (let i = 0; i < 85; ++i) {
      const x = Math.random() * w, r = 3 + Math.random() * 10;
      oval(g, x, edge(x) + 11 - Math.random() * 69, r, r * .8, '#ffffffaa');
    }
    for (let i = 0; i < w * h / 1400; ++i) {
      const x = Math.random() * w, y = Math.random() * h;
      if (y > edge(x) + 54) oval(g, x, y, 1 + Math.random() * 4, 2, i % 2 ? '#fff9dc' : '#c887524d');
    }
    for (const [u, v, s, a] of [[.12,.32,1.1,-.35],[.77,.86,.85,.44],[.92,.55,.58,-.8]])
      motif(g, w * u, h * v, s, a, shell);
    motif(g, .85 * w, .35 * h, 1.25, .46, star);
    motif(g, .15 * w, .84 * h, .83, -.3, star);
  }
  const leaves = [['#e5543d','#ff8e51'],['#f38a29','#ffb345'],['#ffbf35','#ffe568'],['#9eaf39','#c2d450']];
  function leaf(g, pair) {
    const [dark, light] = pair;
    g.beginPath(); g.moveTo(0, 42); g.bezierCurveTo(-48, 18, -35, -22, 0, -52);
    g.bezierCurveTo(35, -22, 48, 18, 0, 42); g.fillStyle = dark; g.fill();
    g.beginPath(); g.moveTo(0, 42); g.bezierCurveTo(-48, 18, -35, -22, 0, -52);
    g.fillStyle = light; g.fill();
    g.strokeStyle = '#fff3a8bd'; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(0, 54); g.lineTo(0, -31);
    for (let y = 23; y >= 0; y -= 22) {
      g.moveTo(-19, y - 18); g.lineTo(0, y); g.lineTo(19, y - 18);
    }
    g.stroke();
  }
  function acorn(g) {
    oval(g, 3, 13, 33, 40, '#ac4c22'); oval(g, -3, 10, 28, 39, '#e38330');
    oval(g, -18, 17, 5, 12, '#ffcb75');
    oval(g, 1, -38, 6, 15, '#844525', .25); oval(g, 0, -15, 41, 22, '#743c28');
    oval(g, -5, -20, 32, 13, '#a95a2f');
    for (let i = -2; i <= 2; ++i) oval(g, 12 * i, -16 - (i % 2) * 3, 3, 3, '#ffca7580');
  }
  function grove(g, w, h) {
    wash(g, w, h, '#fbbb57', '#ffe398', '#e79035');
    // 가장자리는 도톰하게 쌓고, 가운데는 햇살이 비치는 빈자리로 남겨요.
    for (let row = 0; row <= h; row += 78) {
      for (let column = 0; column <= w; column += 83) {
        const x = column + Math.random() * 58 - 22, y = row + Math.random() * 68 - 24;
        const edge = Math.min(x / w, 1 - x / w, y / h, 1 - y / h);
        if (edge > .16 && Math.random() < .81) continue;
        const size = (.8 + .6 * Math.random()) * (edge > .16 ? .58 : 1.32);
        const pair = leaves[Math.floor(Math.random() * leaves.length)];
        motif(g, x, y, size, Math.random() * TAU, x => leaf(x, pair));
      }
    }
    for (const [u, v, a] of [[.19,.22,-.55],[.24,.83,.32],[.82,.71,.7],[.71,.22,-.5]])
      motif(g, w * u, h * v, 1.05, a, acorn);
    for (let i = 0; i < 85; ++i) {
      const r = Math.random() * 12 + 2;
      oval(g, w * Math.random(), h * Math.random(), r, r, '#fffcd973');
    }
  }
  function cover(g, w, h, kind, target) {
    g.save(); g.globalCompositeOperation = 'source-over';
    const k = w / 1600;
    g.scale(k, k);
    (kind === 'sand' ? sand : grove)(g, 1600, h / k);
    if (target) {
      // 발자국이 숨은 친구 쪽으로 이어져요.
      const ink = kind === 'sand' ? '#bc754672' : '#a44b247d';
      for (let i = 0; i < 5; ++i) {
        const t = .18 + i * .146;
        const x = target.x * t / k, y = (h * .67 + (target.y - h * .67) * t) / k + (i % 2 ? 25 : -25);
        motif(g, x, y, .92 + .04 * i, Math.atan2(target.y - h * .67, target.x) + Math.PI / 2, c => {
          oval(c, 0, 9, 19, 14, ink);
          for (let j = -1; j <= 1; ++j) oval(c, j * 17, j ? -10 : -17, 6.5, 8, ink, j * .38);
        });
      }
    }
    g.restore();
  }
  function scatter(paper, kind, px, py) {
    if (!paper.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const sand = kind === 'sand';
    for (const side of [-1, 1]) {
      const c = document.createElement('canvas');
      c.width = c.height = 120;
      const g = c.getContext('2d');
      g.translate(60, 60);
      if (sand) {
        for (let i = 0; i < 6; ++i) {
          const r = 4 + Math.random() * 10;
          oval(g, Math.random() * 78 - 39, Math.random() * 78 - 39, r, r, i % 2 ? '#fff7cf' : '#ffbb55');
        }
      } else leaf(g, leaves[Math.floor(Math.random() * leaves.length)]);
      c.className = 'scrBit';
      c.style.left = px * 100 + '%'; c.style.top = py * 100 + '%';
      paper.appendChild(c);
      const dx = side * (90 + Math.random() * 100), angle = side * (sand ? 45 : 130);
      const fly = c.animate([0,.25,.5,.75,1].map(t => ({
        transform: 'translate(' + (dx * t - 50) + '%, ' + (320 * t * t - 300 * t - 50) +
          '%) rotate(' + angle * t + 'deg) scale(' + (1 - t * .42) + ')',
        opacity: Math.min(1, 2 - t * 2)
      })), sand ? 380 : 580);
      fly.onfinish = fly.oncancel = () => c.remove();
    }
  }
  return { cover, scatter };
})();
