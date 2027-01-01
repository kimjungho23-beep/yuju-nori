// 건물과 이름은 실제 놀이 단추예요. 길과 나무는 그 뒤에만 그려요.
(() => {
  const island = document.querySelector('#home .v73-island');
  const art = (src, x, y, w, cls='') =>
    `<img alt="" class="map-prop ${cls}" style="left:${x}%;bottom:${100-y}%;--size:${w}" src="${src}.webp">`;
  const tree = (x,y,w) => art('train/img/tn_snowtree',x,y,w,'icy') + art('chars/tree',x,y,w,'warm');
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
  const boardwalk = Array.from({length:8},(_,i)=>
    `<rect x="${654-i*3}" y="${678+i*14}" width="${106+6*i}" height="18" rx="7" fill="#a55731"/>
     <rect x="${654-i*3}" y="${675+i*14}" width="${106+6*i}" height="14" rx="6" fill="url(#map-oak)"/>`).join('');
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
    art('world/art/cloud_wide',14,24,21,'sky-cloud') + art('world/art/cloud_small',58,21,16,'sky-cloud') +
    art('world/art/cloud_wide',89,28,25,'sky-cloud') + art('world/art/sky_sun',78,25,12,'map-sun') + hills;
  const ground = `<svg class="map-board" viewBox="0 0 1600 1000" preserveAspectRatio="none">
    <defs>
      <linearGradient id="map-turf" x2="0" y2="1">
        <stop stop-color="#78c22e"/><stop offset=".26" stop-color="#bfeb54"/><stop offset=".71" stop-color="#a9de38"/><stop offset="1" stop-color="#fcda6d"/>
      </linearGradient>
      <linearGradient id="map-sand" x2="0" y2="1">
        <stop stop-color="#fff7c5"/><stop offset="1" stop-color="#ffd77c"/>
      </linearGradient>
      <linearGradient id="map-oak" x2="0" y2="1">
        <stop stop-color="#ffdc8b"/><stop offset="1" stop-color="#e59241"/>
      </linearGradient>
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
    <path d="${path}" fill="none" stroke="#fff3bb" stroke-width="16" stroke-linecap="round" stroke-dasharray="12 35"/>
    ${spots(51,494,153,'#fffad6')}${spots(32,649,34,'#ecac52')}
    <g class="map-pier">
      <rect x="647" y="696" width="127" height="113" fill="#0c8eac" opacity=".38" rx="20"/>
      ${boardwalk}
      ${[651,764,634,781].map((x,i)=>`<rect x="${x-10}" y="${i<2?649:738}" width="21" height="61" fill="#974521" rx="10"/><circle cx="${x}" cy="${i<2?651:739}" r="12" fill="#ffe6a1" stroke="#b66a30" stroke-width="4"/>`).join('')}
    </g>
    <g class="map-glints" fill="none" stroke="#cefffe" stroke-width="4" stroke-linecap="round">
      <path d="M513 788 q30 6 71 -1 M537 800 h15 M1090 770 q73 5 111 -2 M1160 782 l17 -1 M152 747 q20 4 55 0 M766 880 q16 6 44 0 M788 893 h10 M1191 835 h28"/>
    </g>
    ${spots(28,750,226,'#98fcff')}
  </svg>`;
  island.querySelector('.map-terrain').innerHTML = ground +
    art('train/img/tn_balloon',22.8,15.5,8.9,'map-aerostat') + art('train/img/tn_bird1',69.9,11,5.6,'map-bird') +
    [[2,48,25],[7,46,14],[24,42,17],[27,43,10],[43,34,8],[57,35,9],[71,39,13.5],[74,41,9],[91,43,15],[98,39,23]]
      .map(a=>tree(...a)).join('') +
    art('chars/xm_snowman',30,47,7.6,'icy') + art('chars/l_mushroom',30,47,7.6,'warm') +
    fence(63,43,3);
  const plants = [[2,66,17],[7.5,64,8],[25,63,7],[30,57,5],[37,65,7],[56,64,6],[66,57,7],[87,67,8],[96,64,13],[100,68,14]];
  island.querySelector('.map-foreground').innerHTML =
    art('world/art/snowtunnel',96,46,20,'icy')+art('chars/tr_tunnel',96,46,20,'warm')+
    fence(3,59,3)+fence(22,58,3)+fence(84,56,3)+art('train/img/tn_palm',95,62,14)+
    plants.map(([x,y,w],i)=>art(i%3?'chars/l_flowers':'chars/l_bush',x,y,w)).join('')+
    art('chars/ba_boat',39,80,10,'map-boat')+
    art('chars/p_coral',1,102,22)+art('chars/p_weed',14,105,13)+art('chars/p_rock',69,105,15)+art('chars/p_weed',72,104,13)+
    art('chars/p_coral',99,106,21)+art('chars/p_rock',90.3,93,18,'map-gift-rock');
})();
