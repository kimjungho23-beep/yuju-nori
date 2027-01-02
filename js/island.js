// 지형, 철도, 건널목을 한 모형으로 그려 둬요. 놀이와 움직이는 소품은 그 위에 놓아요.
(() => {
  const island = document.querySelector('#home .v73-island');
  const names = {
    sun:'해님과 무지개', cloud:'구름 간질이기', balloon:'열기구 띄우기', bird:'파랑새 부르기',
    grove:'나무 흔들기', friend:'숨은 친구 찾기', garden:'나비 부르기', tunnel:'터널에서 나오는 친구',
    signal:'기차 신호 바꾸기', pier:'물고기 부르기', boat:'돛단배 띄우기',
    mill:'풍차 돌리기', fountain:'별 분수에서 물놀이', beacon:'등대 불 켜기', duck:'아기 오리와 길 따라 산책'
  };
  function art(src, x, y, w, cls='', play='') {
    const style = `class="map-prop ${cls}" style="left:${x}%;bottom:${100-y}%;--size:${w}"`;
    const file = `src="${src}.webp" alt="" draggable="false"`;
    if (!play) return `<img ${style} ${file}>`;
    const rotor = play==='mill' ? '<img class="map-rotor" src="chars/island_rotor.webp" alt="">' : '';
    return `<button type="button" ${style} data-map="${play}" aria-label="${names[play]}"><img ${file}>${rotor}</button>`;
  }
  const winter = document.body.classList.contains('winter');
  const prop = (key,x,y,w,kind='') => art('chars/island_'+key,x,y,w,'map-'+kind,kind);
  const tree = (x,y,w) => prop(winter?'treesnow':'tree',x,y,w,'grove');
  const garden = (x,y,w) => prop('bed',x,y,w,'garden');
  const sea = island.querySelector('.v73-sea');
  const ripples = [[41.2,81.9,14],[89.5,88.1,20],[34.6,80,8]];
  sea.innerHTML = ripples.map(([x,y,w]) =>
    `<i class="map-ripple" style="left:${x}%;top:${y}%;width:${w}vmin"></i>`).join('') +
    `<picture class="map-foam"><source media="(min-aspect-ratio:19/10)" srcset="chars/island_foamwide.webp"><img src="chars/island_foam.webp" alt=""></picture>
    <span class="map-glints"></span>`;
  island.querySelector('.v73-land').innerHTML =
    '<span class="map-sky"></span><span class="map-peaks"></span>' +
    art('world/art/cloud_wide',11.6,13.7,14.5,'sky-cloud','cloud') +
    art('world/art/cloud_small',57,17,7,'sky-cloud','cloud') +
    art('world/art/cloud_wide',85.6,11.3,11.8,'sky-cloud','cloud') +
    // 그림들의 볕이 모두 왼쪽 위에서 들어서 해도 왼쪽에 떠요.
    art('world/art/sky_sun',22.2,11.8,10.5,'map-sun','sun') +
    art('chars/welcome_balloon',79.3,15,8.2,'map-aerostat','balloon') +
    art('train/img/tn_bird1',70.8,7.1,6.5,'map-bird','bird');
  // 두 폭의 지형 모두 왼쪽 건널목 28.625%, 오른쪽 71.375%, 선로 45.25%, 부두 41.2%예요.
  const board = winter ? 'boardsnow' : 'board';
  const wide = winter ? 'boardwidesnow' : 'boardwide';
  island.querySelector('.map-terrain').innerHTML =
    `<picture class="map-board"><source media="(min-aspect-ratio:19/10)" srcset="chars/island_${wide}.webp">
      <img src="chars/island_${board}.webp" alt="" fetchpriority="high"></picture>` +
    tree(2.9,42.9,13) + tree(7.9,43.9,8.8) + tree(79.2,42.4,8) +
    prop('windmill',42.9,26.6,7.2,'mill') +
    art(winter?'chars/xm_snowman':'chars/l_mushroom',23.9,43.3,7,'map-friend','friend') +
    art('chars/tr_signal_green',74,43.3,4,'map-signal','signal') +
    prop(winter?'tunnelsnow':'tunnel',95.7,49.9,23.7,'tunnel');
  island.querySelector('.map-foreground').innerHTML =
    prop('fountain',50,65.2,12,'fountain') +
    prop('beacon',71.2,73,7,'beacon') +
    // 꽃밭은 놀이 집 옆을 비우고 빈 들판에만 작게
    garden(36.2,56.6,6.4) + garden(62.4,57,6.4) + garden(97,68.5,7.4) + garden(2.6,69,7.4) +
    prop('pier',41.2,83.7,19.3,'pier') +
    art('chars/ba_boat',34.6,80.6,6.6,'map-boat','boat') +
    prop('duck',41.2,70.4,6.9,'duck');
  // 물결은 늘 배와 나무 부두보다 뒤에 머물러요.
  island.querySelector('.map-board').after(sea);
  // 한 번에 한 곳만 크게 반응해요. 길을 떠나거나 다른 곳을 누르면 깔끔하게 정리해요.
  const home = island.closest('#home');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const running = new Set();
  let last = -Infinity;
  function clear() {
    for (const animation of running) animation.cancel();
    running.clear();
    home.querySelectorAll('.map-particle,.map-rainbow').forEach(el => el.remove());
  }
  function move(el, frames, duration, delay=0, transient=false, easing='ease-in-out') {
    const motion = el.animate(frames, {duration,delay,fill:'both',easing});
    running.add(motion);
    motion.onfinish = () => {
      running.delete(motion);
      if (transient) el.remove();
      motion.cancel();
    };
  }
  function fly(src,x,y,size,path,duration,delay=0) {
    const img = document.createElement('img');
    img.className = 'map-particle';
    img.src = src + '.webp';
    img.alt = '';
    img.style.cssText = `left:${x}px;top:${y}px;width:${size}vmin`;
    home.append(img);
    move(img,path,duration,delay,true);
  }
  function rainbow() {
    // 하늘에만 뜨고 건물 위를 가리지 않아요.
    const band = document.createElementNS('http://www.w3.org/2000/svg','svg');
    band.setAttribute('class','map-rainbow');
    band.setAttribute('viewBox','0 0 480 220');
    band.setAttribute('preserveAspectRatio','none');
    band.setAttribute('aria-hidden','true');
    band.innerHTML = ['#ff729e','#ffae43','#fff065','#6df2a0','#45cbff','#ab8aff'].map((color,i) =>
      `<path d="M${16+12*i} 220 C${16+12*i} ${-52+16*i} ${464-12*i} ${-52+16*i} ${464-12*i} 220" fill="none" stroke="${color}" stroke-width="13"/>`).join('');
    island.querySelector('.map-board').after(band);
    move(band,[{opacity:0,scale:'.7 .2'},{opacity:1,scale:'1 1',offset:.24},{opacity:1,offset:.77},{opacity:0}],3700,0,true);
  }
  const jump = (dx,dy) => [
    {transform:'translate(0,0) scale(.16)',opacity:0},
    {transform:`translate(${dx*.25}vmin,${dy*.8}vmin) rotate(-28deg) scale(.9)`,opacity:1,offset:.28},
    {transform:`translate(${dx*.5}vmin,${dy}vmin) rotate(-6deg) scale(1)`,opacity:1,offset:.5},
    {transform:`translate(${dx*.76}vmin,${dy*.8}vmin) rotate(19deg) scale(.94)`,opacity:1,offset:.72},
    {transform:`translate(${dx}vmin,0) rotate(38deg) scale(.45)`,opacity:0}
  ];
  function flutter(x,y,src,count=3) {
    for(let i=0;i<count;i++) {
      const dx = x < innerWidth*.5 ? 1 : -1;
      fly(src,x,y,4+i*.72,[
        {transform:'scale(.28)',opacity:0},
        {transform:`translate(${dx*3}vmin,-6vmin) rotate(-13deg)`,opacity:1,offset:.25},
        {transform:`translate(${dx*(i*5+5)}vmin,-11vmin) rotate(15deg)`,opacity:1,offset:.62},
        {transform:`translate(${dx*(i*8+9)}vmin,-16vmin) scale(.6)`,opacity:0}
      ],1540,i*185);
    }
  }
  // 산책할 때만 길을 따라갈 좌표를 구해요. 가로·세로가 달라져도 길은 같은 비율로 이어져요.
  // 부두에서 출발해 왼쪽은 버섯집, 오른쪽은 화실을 찾아가요.
  let right = false;
  function parade(btn) {
    const route = document.createElementNS('http://www.w3.org/2000/svg','path');
    const path = right
      ? 'C704 638 758 660 800 662 S888 638 946 614 C1040 582 1094 556 1159 561'
      : 'C548 609 523 569 441 561';
    route.setAttribute('d','M659 704 C637 671 669 654 652 613 '+path+(right
      ? ' C1140 524 1142 509 1142 456 C1142 402 1151 372 1137 354 C1257 380 1333 344 1363 300'
      : ' C460 524 458 509 458 456 C458 402 449 372 463 354 C343 380 267 344 237 300'));
    const length = route.getTotalLength(), duration = length * 8.9;
    // 3.4초 입역 중에 눌러도 기차가 먼저 지나가고 오리들이 건너요.
    const trip = [], facing = [];
    for (let i=0;i<=80;i++) {
      const t = i/80, p = route.getPointAtLength(length*t);
      const ahead = route.getPointAtLength(Math.min(length,length*t+8));
      const uphill = p.y - ahead.y > 5;
      trip.push({transform:`translate3d(${p.x/16}vw,${p.y/10}vh,0)`,opacity:Math.min(1,t*40,(1-t)*13)});
      facing.push({opacity:uphill ? 1 : 0});
    }
    for (let i=0;i<3;i++) {
      const bird = document.createElement('span');
      bird.className='map-particle map-parade';
      bird.style.width = (i ? 4.7 : 6.9)+'vmin';
      bird.innerHTML=`<span style="scale:${right?1:-1} 1"><img src="chars/island_walk.webp" alt=""><img src="chars/island_tail.webp" alt=""></span>`;
      home.appendChild(bird);
      const [side,back] = bird.querySelectorAll('img');
      move(back, facing, duration, i*482, false, 'steps(1)');
      move(side, facing.map(f=>({opacity:1-f.opacity})), duration, i*482, false, 'steps(1)');
      move(bird, trip, duration, i*482, true, 'linear');
    }
    move(btn.firstElementChild,[{opacity:0},{opacity:0,offset:.94},{opacity:1}],duration+1000);
    right=!right;
  }
  function splash(x,y) {
    for (let i=-4;i<=4;i++) {
      const drop = document.createElement('i');
      drop.className='map-particle map-drop';
      drop.style.left=x+'px';drop.style.top=y+'px';
      home.appendChild(drop);
      move(drop, jump(1.46*i,-10+Math.abs(i)*1.55),1270,102*Math.abs(i),true);
    }
    fly('world/art/fo_star',x,y,5.4,jump(0,-13),1500,0);
  }
  // 빨간불엔 객차가 살짝 기울며 쉬고 초록불엔 다시 김을 내뿜어요.
  // 입역 동작과 놀이로 들어가는 단추는 그대로 두고 그림만 움직여요.
  const cars = home.querySelector('.map-cars');
  function signal(stop) {
    cars.classList.toggle('at-stop',stop);
    if (reduced.matches) return;
    move(cars.querySelector('img'),stop ? [
      {transform:'none'}, {transform:'translateX(2.6%) skewX(4deg) scaleY(.95)',offset:.32},
      {transform:'translateX(-.7%) skewX(-2deg)',offset:.7}, {transform:'none'}
    ] : [
      {transform:'none'}, {transform:'translateY(-6%) rotate(-2deg)',offset:.24},
      {transform:'translateY(1%) scaleY(.97)',offset:.47}, {transform:'translateY(-3%)',offset:.68}, {transform:'none'}
    ],stop?660:920);
    if (!stop) {
      const r=cars.getBoundingClientRect();
      for (let i=0;i<3;i++) fly('world/art/cloud_small',r.left+r.width*.9,r.top+r.height*.25,5+i,[
        {opacity:0,scale:.08}, {opacity:.96,scale:.7,offset:.25},
        {opacity:0,scale:1.1,translate:`${-5-i*2}vmin -10vmin`}
      ],1250,i*190);
    }
  }
  let nextFriend = 0;
  island.querySelector('.map-signal').setAttribute('aria-pressed','false');
  const friends = ['train/img/p_bear','train/img/p_cat','train/img/p_fox','train/img/p_chick'];
  const sounds = {sun:'pick',cloud:'bubble',balloon:'pick',bird:'peek',grove:'tap',friend:'giggle',garden:'pick',tunnel:'peek',signal:'drop',pier:'bubble',boat:'bubble',mill:'pick',fountain:'bubble',beacon:'pick',duck:'pick'};
  island.addEventListener('click', e => {
    const btn = e.target.closest('button[data-map]');
    if (!btn || home.inert || !home.classList.contains('on') || sleeping) return;
    const now = performance.now();
    if (now-last < 150) return;
    last = now;
    clear();
    const kind = btn.dataset.map, img = btn.firstElementChild;
    const rect = btn.getBoundingClientRect(), x=rect.left+rect.width/2, y=rect.top+rect.height/2;
    sfx[sounds[kind]]();
    if (kind === 'signal') {
      const stop = btn.getAttribute('aria-pressed') !== 'true';
      btn.setAttribute('aria-pressed', String(stop));
      img.src = stop ? 'chars/tr_signal_red.webp' : 'chars/tr_signal_green.webp';
      signal(stop);
    }
    if (reduced.matches) {
      move(img,[{opacity:1},{opacity:.62},{opacity:1}],300);
      return;
    }
    if (kind==='duck') return parade(btn);
    const bounce = [{scale:1},{scale:'1.12 .83'},{scale:'.94 1.12'},{scale:1}];
    move(img,bounce,480);
    switch(kind) {
      case 'sun':
        rainbow();
        move(img,[{rotate:'0deg'},{rotate:'-17deg'},{rotate:'14deg'},{rotate:'0deg'}],790);
        break;
      case 'balloon':
        move(btn,[{transform:'none'},{transform:'translate(-70%,-16%) rotate(-8deg)'},{transform:'translate(-24%,10%) rotate(6deg)'},{transform:'none'}],2400);
        for(let i=0;i<5;i++)fly('world/art/fo_star',x+rect.width*i*.13,y+rect.height*.39,3.6,[
          {opacity:0,scale:.22},{opacity:1,scale:1,offset:.22},{opacity:0,translate:`${i%2?2:-2}vmin 7vmin`,rotate:'65deg',scale:.46}
        ],1000,i*162);
        break;
      case 'bird':
        for(let i=0;i<3;i++)fly('train/img/tn_bird'+(i+1),x,y,5.8-i*.7,[
          {transform:'scale(.42)',opacity:0},{transform:'translate(4vmin,2vmin)',opacity:1,offset:.2},
          {transform:'translate(18vmin,5vmin) rotate(-12deg)',opacity:1,offset:.65},
          {transform:'translate(28vmin,-4vmin)',opacity:0}
        ],1900,i*250);
        break;
      case 'cloud':
      case 'grove':
        move(img,[{rotate:'0deg'},{rotate:'-8deg'},{rotate:'6deg'},{rotate:'-4deg'},{rotate:'0deg'}],600);
        for(let i=-3;i<=3;i++)fly(document.body.classList.contains('winter')?'chars/rd_snow':'chars/st_flower',
          x+rect.width*i*.094,y,2.8+Math.abs(i)*.26,[
            {opacity:0,scale:.5},{opacity:1,scale:1,offset:.18},
            {opacity:0,translate:`${i*1.6}vmin 12vmin`,rotate:'100deg'}
          ],1120+Math.abs(i)*126,Math.abs(i)*64);
        break;
      case 'mill':
        move(btn.querySelector('.map-rotor'),[{rotate:'0deg'},{rotate:'720deg'}],2500);
        flutter(x,y,'chars/st_butterfly',2);
        break;
      case 'fountain':
        splash(x,y);
        break;
      case 'beacon':
        move(btn,[{filter:'none'},{filter:'drop-shadow(0 0 1vmin #fff463) brightness(1.15)'},{filter:'none'}],1450);
        for (const dir of [-1,1]) {
          const ray=document.createElement('span');
          ray.className='map-particle map-beam';
          ray.style.cssText=`left:${x}px;top:${y-rect.height*.26}px;scale:${dir} 1`;
          home.append(ray);
          move(ray,[{opacity:0,rotate:'-32deg'},{opacity:1,rotate:'-12deg',offset:.43},{opacity:0,rotate:'6deg'}],1580,0,true);
        }
        for (let i=0;i<5;i++) fly('world/art/fo_star',x,y-rect.height*.26,3.5,[
          {opacity:0,scale:.3},{opacity:1,scale:1,offset:.22},
          {opacity:0,translate:`${(i-2)*6}vmin ${Math.abs(i-2)*3-10}vmin`,rotate:'90deg',scale:.7}
        ],1200,i*166);
        break;
      case 'garden':
        flutter(x,y,'chars/st_butterfly');
        break;
      case 'tunnel':
      case 'friend':
        fly(friends[nextFriend++ % friends.length],x-(kind==='tunnel'?rect.width*.19:0),y,10,[
          {opacity:0,transform:'translateY(20%) scale(.1)'},
          {opacity:1,transform:'translateY(-48%) rotate(-9deg)',offset:.27},
          {opacity:1,transform:'translateY(-40%) rotate(8deg)',offset:.49},
          {opacity:1,transform:'translateY(-47%) rotate(-4deg)',offset:.7},
          {opacity:0,transform:'translateY(10%) scale(.3)'}
        ],1700);
        break;
      case 'signal':
        flutter(x,y,'world/art/fo_star',2);
        break;
      case 'pier':
        for(let i=0;i<3;i++)fly('chars/fish'+i,x-rect.width*.48,y+rect.height*.83,9.5-i,jump(22,-13+i*1.5),1430,i*360);
        break;
      case 'boat':
        move(btn,[{transform:'none'},{transform:'translate(-32%,52%) rotate(-9deg)'},{transform:'translate(54%,86%) rotate(8deg)'},{transform:'none'}],2500);
        for(let i=0;i<3;i++)fly('chars/fish'+(4+i),x,y+rect.height*.45,5,jump(-8,-9),1050,i*392);
        break;
    }
  });
  // 손을 쉬면 놀이 집이 하나씩 차례로 통 뛰어 '여기도 있어요' 하고 알려요. 늘 한 집만 움직여서 가벼워요.
  const houses = ['goTown','goPeek','goMusic','goTrain','goShadow','goDraw','goHosp','goPuzzle','goBubble'].map(id => document.getElementById(id)).filter(Boolean);
  houses.forEach((house,i) => house.style.setProperty('--pop', i*.05+'s'));
  let turn = 0, touched = performance.now();
  home.addEventListener('pointerdown', () => { touched = performance.now(); }, {passive:true});
  setInterval(() => {
    if (document.hidden || home.inert || reduced.matches || sleeping || !home.classList.contains('on') ||
      home.classList.contains('w-arriving') || performance.now()-touched < 2600 || running.size) return;
    const house = houses[turn++ % houses.length], body = house.querySelector('.homeic');
    if (!body || !house.offsetWidth) return;
    move(body,[{transform:'none'},{transform:'scale(1.05,.93)',offset:.18},{transform:'translateY(-7%) scale(.97,1.05)',offset:.45},
      {transform:'scale(1.045,.95)',offset:.72},{transform:'none'}],860);
    const at = house.getBoundingClientRect();
    for (const [dx,dy,wait] of [[-.44,.2,120],[.42,.08,220],[.5,.52,330]])
      fly('world/art/fo_star',at.left+at.width*(.5+dx),at.top+at.height*(dy+.1),2.9,[
        {opacity:0,transform:'scale(.2) rotate(-30deg)'},{opacity:1,transform:'scale(1)',offset:.35},{opacity:0,transform:'translateY(-2.4vmin) scale(.5) rotate(50deg)'}],760,wait);
  }, 3400);
  // 놀이 화면이 바뀌면 구름이나 물고기가 다른 놀이로 따라가지 않아요.
  new MutationObserver(() => { if (!home.classList.contains('on')) clear(); })
    .observe(home, {attributes:true,attributeFilter:['class']});
  document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); });
})();
