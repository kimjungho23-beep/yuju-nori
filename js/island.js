// 건물과 이름은 실제 놀이 단추예요. 길과 나무는 그 뒤에만 그려요.
(() => {
  const island = document.querySelector('#home .v73-island');
  const names = {
    sun:'해님과 무지개', cloud:'구름 간질이기', balloon:'열기구 띄우기', bird:'파랑새 부르기',
    grove:'나무 흔들기', friend:'숨은 친구 찾기', garden:'나비 부르기', tunnel:'터널에서 나오는 친구',
    signal:'기차 신호 바꾸기', pier:'물고기 부르기', boat:'돛단배 띄우기'
  };
  function art(src, x, y, w, cls='', play='') {
    const style = `class="map-prop ${cls}" style="left:${x}%;bottom:${100-y}%;--size:${w}"`;
    const file = `src="${src}.webp" alt="" draggable="false"`;
    if (!play) return `<img ${style} ${file}>`;
    return `<button type="button" ${style} data-map="${play}" aria-label="${names[play]}"><img ${file}></button>`;
  }
  const tree = (x,y,w) => art('train/img/tn_snowtree',x,y,w,'icy','grove') + art('chars/tree',x,y,w,'warm','grove');
  const fence = (x,y,count) => Array.from({length:count}, (_,i) => art('world/art/fence',x+i*2.5,y-.32*i,4.26)).join('');
  const spots = (count, start, span, color) => Array.from({length:count},(_,i) => {
    const x = (i*347+101)%1600, y = start+(i*61)%span;
    return `<ellipse fill="${color}" cx="${x}" cy="${y}" rx="${4+i%6}" ry="${2+i%3}"/>`;
  }).join('');
  // 1600 × 1000 기준. 물거품과 모래사장은 같은 해안선을 따라가요.
  const shore = 'M-30 717 Q100 654 279 682 T590 691 Q693 672 837 707 T1151 714 Q1280 690 1398 716 T1634 697';
  const shoreShape = shore + ' V440 L-30 499 Z';
  const path = 'M-20 598 Q173 499 316 569 C525 667 550 492 786 529 S1049 658 1214 610 Q1452 531 1630 601 M700 536 Q787 564 714 715';
  const forestPath = 'M-20 378 Q160 398 265 321 T564 291 Q774 383 1006 276 Q1119 227 1337 351 T1630 283 M563 283 Q633 397 789 435 M1006 274 Q927 398 790 435';
  // 여러 그림의 그림자를 지형에 한 번만 그려 전환할 때마다 다시 계산하지 않아요.
  const trees = [[2,48,25],[7,46,14],[24,42,17],[27,43,10],[43,34,8],[57,35,9],[71,39,13.5],[74,41,9],[91,43,15],[98,39,23]];
  const plants = [[2,66,17],[7.5,64,8],[25,63,7],[30,56,5],[37,65,7],[56,64,6],[66,56,7],[87,67,8],[96,64,13],[100,68,14]];
  const shadows = [...trees,...plants,[30,47,8],[70,44,6],[96,46,18],[44,80,19],[39,81,10]].map(([x,y,w])=>
    `<ellipse cx="${x*16}" cy="${y*10-3}" rx="${w*4.7}" ry="${w*.92}" fill="url(#map-ground-shadow)"/>`).join('');
  const paws = [[186,398,34],[205,422,29],[236,418,44],[268,430,37],[296,413,51],[331,422,28],
    [1202,379,-26],[1230,393,-22],[1259,387,-35],[1289,406,-7],[1316,397,-21],[1340,414,-12]];
  const tracks = paws.map(([x,y,angle])=>`<g transform="translate(${x} ${y}) rotate(${angle})">
    <ellipse rx="8" ry="5"/><ellipse cx="-7" cy="-7" rx="3" ry="2.5"/><circle cy="-9" r="3"/><ellipse cx="7" cy="-7" rx="3" ry="2.5"/>
  </g>`).join('');
  const hills = `<svg class="map-hills" viewBox="0 0 1600 540" preserveAspectRatio="none">
    <defs>
      <linearGradient id="map-hill" x2=".07" y2="1">
        <stop stop-color="#c7fd70"/><stop offset=".74" stop-color="#72bd36"/>
      </linearGradient>
      <linearGradient id="map-hill-ice" x2=".07" y2="1">
        <stop stop-color="#ffffff"/><stop offset=".64" stop-color="#c1d8ff"/><stop offset="1" stop-color="#a5bfeb"/>
      </linearGradient>
      <linearGradient id="map-hill-ice-front" x2="0" y2="1">
        <stop stop-color="#fdfdff"/><stop offset=".8" stop-color="#e1eeff"/><stop offset="1" stop-color="#b6d3f6"/>
      </linearGradient>
    </defs>
    <path fill="#84dace" d="M0 141 Q118 48 245 158 Q397 79 512 151 Q639 38 732 165 Q875 37 969 184 Q1109 63 1214 178 Q1337 43 1469 139 Q1542 72 1600 112 V420 H0Z"/>
    <path class="map-hill" d="M0 222 Q110 31 275 227 Q375 86 495 237 Q621 140 728 219 Q869 68 1067 209 Q1227 128 1377 240 Q1518 18 1600 125 V400 H0Z"/>
    <path class="map-hill" d="M0 267 Q240 71 425 251 Q635 103 914 296 Q1085 91 1373 252 Q1545 127 1600 219 V463 H0Z"/>
    <path class="map-hill-front" d="M0 269 Q110 172 255 233 Q421 154 710 265 Q808 297 999 227 T1340 228 Q1480 151 1600 264 V540 H0Z"/>
  </svg>`;
  island.querySelector('.v73-land').innerHTML =
    art('world/art/cloud_wide',12,23,20,'sky-cloud','cloud') + art('world/art/cloud_small',58,21,16,'sky-cloud','cloud') +
    art('world/art/cloud_wide',89,28,25,'sky-cloud','cloud') + art('world/art/sky_sun',78,25,12,'map-sun','sun') + hills;
  const ground = `<svg class="map-board" viewBox="0 0 1600 1000" preserveAspectRatio="none">
    <defs>
      <linearGradient id="map-turf" x2="0" y2="1">
        <stop stop-color="#78c22e"/><stop offset=".26" stop-color="#bfeb54"/><stop offset=".71" stop-color="#a9de38"/><stop offset="1" stop-color="#fcda6d"/>
      </linearGradient>
      <linearGradient id="map-sand" x2="0" y2="1">
        <stop stop-color="#fff7c5"/><stop offset="1" stop-color="#ffd77c"/>
      </linearGradient>
      <radialGradient id="map-ground-shadow"><stop stop-color="#334565" stop-opacity=".33"/><stop offset="1" stop-color="#284862" stop-opacity="0"/></radialGradient>
      <linearGradient id="map-paving" x2=".19" y2="1"><stop stop-color="#fffae6"/><stop offset="1" stop-color="#ffe6a5"/></linearGradient>
    </defs>
    <g fill="none" stroke-linecap="round">
      <path d="${forestPath}" class="map-trail" stroke-width="30"/>
      <path d="${forestPath}" stroke="#ffffe6" opacity=".79" stroke-width="10" stroke-dasharray="9 32"/>
    </g>
    <path d="${shoreShape}" transform="translate(0 23)" fill="#89f9fb"/>
    <path d="${shoreShape}" class="map-foam" fill="#f6fffa"/>
    <path d="${shoreShape}" fill="url(#map-sand)"/>
    <path d="M-10 486 Q296 472 584 456 L1610 425 V611 Q1503 562 1401 621 C1228 711 1133 631 998 660 Q854 685 774 644 T585 630 Q450 691 263 641 T-10 659Z" fill="url(#map-turf)" stroke="#ddfa90" stroke-width="6"/>
    <path d="${path}" fill="none" stroke="#90bc2c" stroke-width="60"/>
    <path d="${path}" fill="none" stroke="#fff6b6" stroke-width="53"/>
    <path d="${path}" fill="none" stroke="#ffd479" stroke-width="39"/>
    <path d="${path}" fill="none" stroke="url(#map-paving)" stroke-width="14" stroke-linecap="round" stroke-dasharray="13 34"/>
    ${spots(51,494,153,'#fffad6')}${spots(32,649,34,'#ecac52')}
    <g class="map-prints">${tracks}</g>
    ${shadows}
    <g fill="none" stroke="#c9fffb" stroke-width="4" opacity=".84">
      <ellipse cx="710" cy="793" rx="106" ry="14"/><ellipse cx="427" cy="854" rx="127" ry="18"/>
      <ellipse cx="943" cy="874" rx="122" ry="19"/>
    </g>
    <g class="map-glints" fill="none" stroke="#cefffe" stroke-width="4" stroke-linecap="round">
      <path d="M513 788 q30 6 71 -1 M537 800 h15 M1090 770 q73 5 111 -2 M1160 782 l17 -1 M152 747 q20 4 55 0 M766 880 q16 6 44 0 M788 893 h10 M1191 835 h28"/>
    </g>
    ${spots(28,750,226,'#98fcff')}
  </svg>`;
  island.querySelector('.map-terrain').innerHTML = ground +
    art('train/img/tn_balloon',22.8,15.5,8.9,'map-aerostat','balloon') + art('train/img/tn_bird1',69.9,11,5.6,'map-bird','bird') +
    trees.map(a=>tree(...a)).join('') +
    art('chars/xm_snowman',30,47,7.6,'icy','friend') + art('chars/l_mushroom',30,47,7.6,'warm','friend') +
    fence(63,43,2)+art('chars/tr_signal_green',68,44,4.5,'map-signal','signal');
  island.querySelector('.map-foreground').innerHTML =
    art('world/art/snowtunnel',96,46,20,'icy','tunnel')+art('chars/tr_tunnel',96,46,20,'warm','tunnel')+
    fence(3,59,3)+fence(22,58,3)+fence(84,56,3)+art('train/img/tn_palm',95,62,14)+
    plants.map(([x,y,w],i)=>art(i%3?'chars/l_flowers':'chars/l_bush',x,y,w,'','garden')).join('')+
    art('chars/island_pier',44.3,80.5,20.7,'map-pier','pier')+
    art('chars/ba_boat',38.5,82,9.1,'map-boat','boat')+
    art('chars/p_coral',1,102,22)+art('chars/p_weed',14,105,13)+art('chars/p_rock',69,105,15)+art('chars/p_weed',72,104,13)+
    art('chars/p_coral',99,106,21)+art('chars/p_rock',90.3,93,18,'map-gift-rock');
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
  function move(el, frames, duration, delay=0, transient=false) {
    const motion = el.animate(frames, {duration,delay,fill:'both',easing:'ease-in-out'});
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
    island.querySelector('.map-hills').after(band);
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
  let nextFriend = 0;
  island.querySelector('.map-signal').setAttribute('aria-pressed','false');
  const friends = ['train/img/p_bear','train/img/p_cat','train/img/p_fox','train/img/p_chick'];
  const sounds = {sun:'pick',cloud:'bubble',balloon:'pick',bird:'peek',grove:'tap',friend:'giggle',garden:'pick',tunnel:'peek',signal:'drop',pier:'bubble',boat:'bubble'};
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
    }
    if (reduced.matches) {
      move(img,[{opacity:1},{opacity:.62},{opacity:1}],300);
      return;
    }
    const bounce = [{scale:1},{scale:'1.12 .83'},{scale:'.94 1.12'},{scale:1}];
    move(img,bounce,480);
    switch(kind) {
      case 'sun':
        rainbow();
        move(img,[{rotate:'0deg'},{rotate:'-17deg'},{rotate:'14deg'},{rotate:'0deg'}],790);
        break;
      case 'balloon':
        move(btn,[{transform:'none'},{transform:'translate(80%,-20%) rotate(8deg)'},{transform:'translate(28%,12%) rotate(-6deg)'},{transform:'none'}],2400);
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
  // 놀이 화면이 바뀌면 구름이나 물고기가 다른 놀이로 따라가지 않아요.
  new MutationObserver(() => { if (!home.classList.contains('on')) clear(); })
    .observe(home, {attributes:true,attributeFilter:['class']});
  document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); });
})();
