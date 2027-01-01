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
  entry.classList.add('w-building');
  entry.setAttribute('aria-label', '놀이 지도 열기');
  const bridge = new Image();
  bridge.src = 'chars/welcome_bridge.webp';
  const img = (src, name) => `<img class="${name}" src="${src}.webp" alt="" draggable="false">`;
  const art = (src, name = src) => img('chars/' + src, name);
  const winter = document.body.classList.contains('winter');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 3D 모형과 같은 직교 카메라로 차축을 투영해요. 열차의 어느 부분을 확대해도 바퀴는 축 위에 있어요.
  const az = 24 * Math.PI/180, el = 11.5 * Math.PI/180;
  const rail = Math.cos(az), tilt = Math.sin(az)*Math.sin(el), rise = Math.cos(el);
  const carriage = [-4.99,-1.99,1.01].flatMap(x => [x-.823, x+.823]);
  const engine = [4.597-1.105,4.597,4.597+1.105];
  const project = (x,z) => {
    const u = (x-.123)*rail - .982*Math.sin(az);
    const v = (1.915-z)*rise + (x-.123)*tilt + .982*rail*Math.sin(el);
    return `left:${50+100*u/13.5}%;top:${50+100*v/5.625}%;transform:matrix(${rail},${tilt},0,${rise},0,0)`;
  };
  function wheel(x, r) {
    const period = 2*Math.PI*r * 1.53/4.68;
    return `<span class="w-wheel" style="${project(x,r)};width:${100*1.445*r/13.5}%;--turn:${period}s">${art('welcome_wheel','w-spoke')}</span>`;
  }
  const wheels = carriage.map(x => wheel(x,.416)).join('') + engine.map(x => wheel(x,.504)).join('');
  const coupling = `<span class="w-crank" style="${project(engine[0],.504)};--turn:${2*Math.PI*.504*1.53/4.68}s">
    <span><i></i><i></i><i></i></span></span>`;
  // 눈과 머리는 같은 좌표계. 고개를 기울여도 눈웃음이 제자리를 지켜요.
  function friend(name,x,y,w,h,eyeX,eyeY,delay) {
    const eyes = `left:${(eyeX-5.1-x)/w*100}%;top:${(eyeY-4.3-y)/h*100}%;width:${1020/w}%;height:${860/h}%`;
    return `<span class="w-passenger" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%;--beat:${delay}s">
      ${art('welcome_'+name,'w-head')}<img src="chars/welcome_blink_${name}.webp" class="w-blink" alt="" style="${eyes}">
    </span>`;
  }
  const passengers = friend('bear',4.6,3,21.7,46,15.5,29.7,-1.2) +
    friend('elephant',23.8,13.5,22.3,41.3,35,34.3,-4) +
    friend('bunny',46.3,2.8,19.1,56.3,56.5,38.8,-2.7);
  // 반복 구간의 두 끝을 맞춘 그림을 한 칸씩 지나가게 해요.
  const loop = (name, content) => `<span class="w-loop ${name}"><span>${content}</span><span>${content}</span></span>`;
  const clouds = [[1,10.5,26,'wide'],[20,6.2,58,'small'],[33,8.4,8,'wide'],[55,7.4,40,'small'],[71,10,4,'wide'],[89,6.6,46,'small']]
    .map(([x,w,y,kind]) => `<img alt="" src="world/art/cloud_${kind}.webp" style="left:${x}%;width:${w}%;top:${y}%">`).join('');
  const flowers = [[0,17,-32],[26,12,-26],[51,19,-31],[78,15,-23],[91,12,-39]]
    .map(([x,w,y]) => `<img alt="" src="chars/welcome_blooms.webp" style="left:${x}%;width:${w}%;bottom:${y}%">`).join('');
  // 이름은 한 장이지만 글자 사이 틈을 따라 나눠서, 기차가 들어올 때 한 글자씩 통통 내려앉아요.
  const seam = [[-9999,0],[406,.25],[744,.05],[1092,0],[1524,-.25],[9999,0]]
    .map(([x,slope]) => [0,652].map(y => ((x+slope*(y-326))/19.44).toFixed(2)+'%'));
  const letters = seam.slice(1).map((right,i) => {
    const left = seam[i];
    return `<img class="w-name" src="chars/welcome_name.webp" alt="" draggable="false" ${i?'':'fetchpriority="high"'}
      style="--i:${i};transform-origin:${[11.5,29.5,47.5,67,88][i]}% 70%;clip-path:polygon(${left[0]} 0,${right[0]} 0,${right[1]} 100%,${left[1]} 100%)">`;
  }).join('');
  const season = winter?'welcome_valleysnow':'welcome_valley';
  entry.innerHTML = `
    <span class="w-view" aria-hidden="true">
      <span class="w-sunlight"></span>
      ${loop('w-clouds',clouds)}
      ${loop('w-peaks',art('welcome_peaks'))}
      ${img('world/art/sky_sun','w-sun')}
      ${art('welcome_balloon','w-balloon')}
      <span class="w-river"></span>
      ${loop('w-mirror',art(season+'_mirror'))}
      ${loop('w-village',art(season))}
      <span class="w-shore"></span>
      <span class="w-shimmer"></span>
      ${art('ba_boat','w-sail')}
      <span class="w-rail"><span class="w-bridge"></span></span>
      <span class="w-train">
        ${art('welcome_loco','w-coach')}
        ${passengers}${wheels}${coupling}
        <i></i><i></i><i></i><i></i>
      </span>
      ${loop('w-front',flowers)}
    </span>
    <span class="w-brand">
      ${letters}
      ${img('world/art/fo_star','w-star one')}${img('world/art/fo_star','w-star two')}
      <i class="w-glint"></i><i class="w-glint"></i>
    </span>
    <span class="w-action"><span class="w-go"><i></i>놀러 가기</span></span>
    ${art('welcome_curtain','w-mist left')}${art('welcome_curtain','w-mist right')}
    ${img('world/art/cloud_face','w-smile')}`;
  // 스타일이 아직 오지 않은 짧은 순간에도 첫 탭을 받아 둬요.
  entry.style.cssText = 'position:fixed;inset:0;z-index:10000;background:#91dfff;border:0;overflow:hidden';
  for (const child of entry.children) child.hidden = true;
  css.onload = () => {
    entry.removeAttribute('style');
    for (const child of entry.children) child.hidden = false;
  };
  css.onerror = () => { entry.textContent = '놀러 가기'; entry.style.fontSize = '8vmin'; };
  document.body.append(entry);
  // 본체·친구·바퀴를 모두 디코딩한 뒤 한꺼번에 올려요. 느린 첫 방문에도 얼굴만 먼저 뜨지 않아요.
  const decoded = img => img.decode ? img.decode().catch(() => {}) : Promise.resolve();
  const trainReady = Promise.all([bridge, ...entry.querySelectorAll('.w-coach,.w-head,.w-spoke,.w-name,.w-mist,.w-smile')].map(decoded));
  trainReady.then(() => entry.classList.remove('w-building'));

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
    if (!quick) home.classList.add('w-arriving');
    setTimeout(() => {
      entry.remove();
      home.inert = false;
      document.removeEventListener('visibilitychange', enter);
      // 구름이 걷히면 놀이를 시작할 수 있어요. 기차는 뒤에서 천천히 멈춰요.
      const ride = home.querySelector('.map-cars')?.getAnimations?.().find(a => a.animationName === 'w-park');
      const finish = () => {
        home.classList.remove('w-arriving');
        if (!sleeping && home.classList.contains('on')) hiOnce();
      };
      if (ride) ride.finished.then(finish, finish);
      else finish();
    }, quick ? 160 : 1050);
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
    // 터치를 보관하고 지도 지형과 건물이 준비되면 바로 전환해요. 네트워크가 멈춰도 첫 화면에 갇히지 않아요.
    const map = document.querySelectorAll('#home .map-board img,#home .homeic,#home .map-cars img');
    const painted = Promise.all([trainReady,...Array.from(map, decoded)]);
    Promise.race([painted, new Promise(resolve => setTimeout(resolve, 2200))]).then(() => {
      ready = true;
      enter();
    });
  }, {once:true});
})();
