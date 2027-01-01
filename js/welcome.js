// 첫 실행 전용. 이미 그려 둔 실제 놀이 지도를 구름 사이로 보여 줍니다.
(() => {
  if (location.hash !== '#start') return;
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = 'css/welcome.css';
  document.head.append(css);

  const entry = document.createElement('button');
  entry.type = 'button';
  entry.id = 'welcome';
  entry.setAttribute('aria-label', '놀이 지도 열기');
  const img = (src, name) => `<img class="${name}" src="${src}.webp" alt="" draggable="false">`;
  const art = (src, name = src) => img('chars/' + src, name);
  const train = (src, name) => img('train/img/' + src, name);
  const logo = '유주네마을';
  const letters = [...logo].map((ch, i) => {
    const x = [79, 226, 375, 575, 747][i], y = [212, 183, 166, 180, 211][i];
    const colors = [['#ff8974','#ff4747','#ce3535'],['#ffd444','#ff9b0a','#dc6815'],['#75ebaa','#17bf87','#139876'],['#6cdfff','#2399f9','#1b72cf'],['#ff9ecb','#fa569a','#d33679']][i];
    return `<g transform="translate(${x} ${y}) rotate(${[-12,-6,0,5,12][i]})">
      <linearGradient id="candy${i}" x2="0" y2="1"><stop stop-color="${colors[0]}"/><stop offset="1" stop-color="${colors[1]}"/></linearGradient>
      <text y="5" stroke="${colors[2]}" stroke-width="4" fill="${colors[2]}">${ch}</text>
      <text stroke="url(#candy${i})" stroke-width="2" fill="url(#candy${i})">${ch}</text>
    </g>`;
  }).join('');
  // 1600 × 1000 그림 안의 좌표. 선로가 앞으로 휘면서 객차도 조금씩 커져요.
  const railY = x => 534 + .095*x + .000041*x*x;
  const em = n => (n / 160).toFixed(4) + 'em';
  function car(name, x, size, phase) {
    const engine = name === 'loco';
    const pos = `left:${em(x-size/2)};top:${em(railY(x)-size*.937)};width:${em(size)};--phase:${phase}s;--turn:${size*.00126}s`;
    const wheels = engine ? [[20.5,82.6],[39.1,87.3],[57.5,89.7]] : [[25.1,85.2],[54.4,89.6]];
    const hubs = wheels.map(([a,b]) => `<span class="w-hub" style="left:${a}%;top:${b}%"></span>`).join('');
    return `<span class="w-car w-${name}" style="${pos}"><span class="w-body">${art('welcome_'+name,'w-coach')}${hubs}</span>
      ${engine ? '<i></i><i></i><i></i><i></i>' : ''}</span>`;
  }
  // 똑같은 풍경 두 벌을 이어 붙이고 한 벌의 길이만큼 움직이면 경계에서 끊기지 않아요.
  const loop = (name, content) => `<span class="w-loop ${name}"><span>${content}</span><span>${content}</span></span>`;
  const scenery = (src,x,width,y=0) => `<img src="${src}.webp" alt="" style="left:${em(x)};width:${em(width)};bottom:${em(y)}">`;
  const houses = [
    ['chars/tree',30,156],['train/img/tn_house1',148,182],['train/img/tn_house2',306,132],
    ['world/art/fence',254,57,-6],['world/art/fence',308,57,-6],['chars/tree',411,98],
    ['chars/tree',842,174],['chars/tr_station',946,274],['chars/tree',1190,142],
    ['chars/tr_tunnel',1524,310],['chars/tree',1821,106],['chars/tree',1890,152],
    ['train/img/tn_house2',2212,198],['chars/tree',2386,139]
  ].map(a => scenery(...a)).join('');
  const hills = `<svg viewBox="0 0 2560 320" width="100%" height="100%" preserveAspectRatio="none">
    <defs><linearGradient id="w-meadow" x2="0" y2="1">
      <stop stop-color="#cef969"/><stop offset=".32" stop-color="#97d93c"/><stop offset="1" stop-color="#559d31"/>
    </linearGradient></defs>
    <path fill="#80dccc" d="M0 148 Q175 -135 356 120 Q515 2 703 131 Q951 -106 1090 123 Q1240 -32 1370 136 Q1575 -91 1790 124 Q1960 -53 2140 143 Q2360 -143 2560 148 V320H0Z"/>
    <path fill="#70cb89" d="M0 164 Q180 85 360 169 Q620 -59 930 183 Q1100 -14 1450 156 Q1722 54 1910 156 Q2130 -28 2400 185 Q2480 208 2560 164 V320H0Z"/>
    <path fill="url(#w-meadow)" d="M0 191 Q280 24 650 173 Q880 32 1220 207 Q1500 42 1790 175 Q2070 12 2360 190 Q2460 254 2560 191 V320H0Z"/>
    </svg>`;
  const meadow = Array.from({length:46},(_,i) => {
    const x = (i * 437) % 2500, y = 13 + (i * 83) % 200;
    return `<i style="left:${em(x)};bottom:${em(y)};rotate:${i%3*12-14}deg"></i>`;
  }).join('');
  const cloud = side => `<span class="w-wipe ${side}">${[0,1,2,3].map(() => '<i></i>').join('')}</span>`;
  entry.innerHTML = `
    <span class="w-view">
      ${loop('w-clouds',scenery('world/art/cloud_wide',-5,270,52)+scenery('world/art/cloud_small',561,171,133)+scenery('world/art/cloud_wide',1410,248,76)+scenery('world/art/cloud_small',2006,186,26))}
      ${img('world/art/sky_sun','w-sun')}
      ${train('tn_balloon','w-balloon')}
      ${loop('w-hills',hills)}
      <span class="w-field"></span>
      ${loop('w-village',houses)}
      ${loop('w-grass',meadow)}
      <span class="w-track">
        <canvas width="2560" height="590"></canvas>
        <span class="w-train">${car('bear',330,345,-.41)}${car('elephant',598,398,-.22)}${car('bunny',890,424,-.07)}${car('loco',1234,516,-.29)}</span>
      </span>
      ${loop('w-front',scenery('chars/l_flowers',80,365,-120)+scenery('chars/l_flowers',940,220,-54)+scenery('chars/l_flowers',1740,410,-148)+scenery('chars/l_flowers',2095,233,-75))}
    </span>
    <span class="w-brand">
      <svg viewBox="-24 -12 880 300" aria-hidden="true">
        <defs><filter id="w-border" x="-20%" y="-20%" width="140%" height="155%" color-interpolation-filters="sRGB">
          <feMorphology in="SourceAlpha" operator="dilate" radius="9" result="edge"/>
          <feFlood flood-color="#fffdf1"/><feComposite in2="edge" operator="in" result="rim"/>
          <feMerge><feMergeNode in="rim"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter></defs>
        <g font-family="Jua,sans-serif" font-size="184" text-anchor="middle" stroke-linejoin="round" filter="url(#w-border)">${letters}</g>
      </svg>
      ${img('world/art/fo_star','w-star one')}${img('world/art/fo_star','w-star two')}
      <i class="w-glint"></i><i class="w-glint"></i>
    </span>
    <span class="w-action"><span class="w-go"><i></i>놀러 가기</span></span>
    ${cloud('w-left')}${cloud('w-right')}
    <span class="w-hello">${img('world/art/cloud_face','w-cloud-face')}${img('world/art/fo_star','w-left-star')}${img('world/art/fo_star','w-right-star')}</span>`;
  // 스타일이 아직 오지 않은 짧은 순간에도 첫 탭을 받아 둬요.
  entry.style.cssText = 'position:fixed;inset:0;z-index:10000;background:#91dfff;border:0;overflow:hidden';
  for (const child of entry.children) child.hidden = true;
  css.onload = () => {
    entry.removeAttribute('style');
    for (const child of entry.children) child.hidden = false;
  };
  css.onerror = () => { entry.textContent = '놀러 가기'; entry.style.fontSize = '8vmin'; };
  document.body.append(entry);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const track = entry.querySelector('canvas').getContext('2d');
  // 프레임별 이동량 대신 시계로 침목 간격을 정해 60Hz와 120Hz에서 같은 속도로 달려요.
  let lastFrame = -50;
  function railway(now) {
    if (!entry.isConnected) return;
    if (!reduced) requestAnimationFrame(railway);
    if (now-lastFrame < 15) return;
    lastFrame = now;
    const c = track;
    c.setTransform(1,0,0,1,480,-314);
    c.clearRect(-480,314,2560,590);
    function band(offset, color, width) {
      c.beginPath(); c.strokeStyle=color; c.lineWidth=width;
      c.moveTo(-480,railY(-480)+offset);
      c.quadraticCurveTo(800,railY(-480)+offset+1280*(.095-.000082*480),2080,railY(2080)+offset);
      c.stroke();
    }
    band(-6,'#56702540',112);
    band(-16,'#cd9448',111);
    band(-19,'#ffda83',103);
    const distance = reduced ? 0 : (now*.33)%80;
    for (let x=-530-distance; x<2160; x+=80) {
      c.save(); c.translate(x,railY(x)-21); c.transform(1,.095+.000082*x,-.56,1,0,0);
      for(const [y,col] of [[-43,'#864526'],[-51,'#b96932'],[-54,'#eca65c']]) {
        c.fillStyle=col;c.beginPath();c.roundRect(-21,y,43,101,6);c.fill();
      }
      c.restore();
    }
    for(const y of [-47,0]) {
      band(y+6,'#764a3d',18); band(y+1,'#485568',16); band(y-4,'#adbbc9',11); band(y-7,'#f0fbff',4);
    }
  }
  if (track) railway(0);

  let requested = false, ready = false;
  function enter() {
    if (!requested || !ready || document.hidden || entry.classList.contains('w-leaving')) return;
    entry.classList.add('w-leaving');
    const home = document.getElementById('home');
    const quick = reduced;
    if (!sleeping) {
      audioKick();
      sfx.tap();
      window.APP?.vibration?.pulse();
    }
    home.classList.add('w-arriving');
    setTimeout(() => {
      entry.remove();
      home.inert = false;
      home.classList.remove('w-arriving');
      document.removeEventListener('visibilitychange', enter);
      if (!sleeping) hiOnce();
    }, quick ? 160 : 1250);
  }
  entry.onclick = () => {
    if (requested) return;
    requested = true;
    if (!ready) entry.classList.add('w-waiting');
    enter();
  };
  document.addEventListener('visibilitychange', enter);
  document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('home').inert = true;
    try { history.replaceState(history.state, '', location.pathname + location.search); } catch {}
    ready = true;
    enter();
  }, {once:true});
})();
