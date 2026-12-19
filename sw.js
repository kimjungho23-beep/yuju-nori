// 유주 놀이터 오프라인 저장소. 앱을 고치면 VERSION 숫자를 올려주세요 (index.html의 APP_VERSION도 같이).
const MUSIC_CACHE = 'yuju-music-2';
const VERSION = 'yuju-v81';
const CORE = ['./', './index.html', './manifest.json', './chars/chars.js', './chars/motion.js', './css/ego.css', './js/ego.js', './js/round.js', './chars/tr_tunnel_inside.jpg', './voice/list.js', './voice/friends.js',
  './chars/bg_land.webp', './chars/bg_land_winter.webp', './chars/bg_sea.webp', './chars/bg_kitchen.webp', './chars/tr_rail.webp', './chars/ck_table.webp', './chars/fx_puff.webp', './chars/fx_leaf.webp', './chars/fx_drop.webp',
  './chars/fx_turtle.webp', './chars/fx_shark.webp', './chars/fx_shark_open.webp', './chars/fx_shark_closed.webp', './chars/fx_rabbit_open.webp', './chars/fx_fish.webp', './chars/fx_whale.webp', './chars/fx_penguin.webp', './chars/fx_octo.webp', './chars/fx_crab.webp', './chars/fx_dolphin.webp', './chars/fx_rabbit.webp', './chars/fx_deer.webp', './chars/fx_raccoon.webp', './chars/fx_tiger.webp', './chars/fx_puppy.webp', './chars/fx_giraffe.webp', './chars/fx_yuju.webp', './chars/fx_yuju_play.webp', './chars/fx_cat.webp', './chars/fx_bear.webp', './chars/fx_panda.webp', './chars/fx_elephant.webp', './chars/fx_lion.webp', './chars/fx_monkey.webp', './chars/fx_fox.webp', './chars/fx_squirrel.webp', './chars/fx_chick.webp', './chars/fx_pig.webp', './chars/fx_sheep.webp', './chars/fx_koala.webp',
  './chars/bb_wand.webp', './chars/bb_tub.webp', './chars/sh_wand.webp', './chars/pk_torch.webp', './chars/pk_leaf1.webp', './chars/pk_leaf2.webp', './chars/pk_leaf3.webp', './chars/pk_sand.webp',
  './chars/bg_land_winter_peek.webp', './chars/ck_pot.webp', './chars/ck_stove.webp', './chars/ck_ladle.webp', './chars/ck_bowl_empty.webp', './chars/ck_bowl_carrot.webp', './chars/ck_bowl_miyeok.webp', './chars/ck_carrot.webp', './chars/ck_potato.webp', './chars/ck_broccoli.webp', './chars/ck_seaweed.webp', './chars/ck_tofu.webp', './chars/ck_mushroom.webp', './chars/bg_sea_peek.webp', './chars/bg_land_peek.webp', './chars/crab.webp', './chars/deer.webp', './chars/dolphin.webp',
  './chars/dress_blue.webp', './chars/dress_pink.webp', './chars/dress_yellow.webp', './chars/fish.webp', './chars/fish0.webp',
  './chars/fish1.webp', './chars/fish2.webp', './chars/fish4.webp', './chars/fish5.webp', './chars/fish6.webp',
  './chars/fr_apple.webp', './chars/fr_banana.webp', './chars/fr_blueberry.webp', './chars/fr_grape.webp', './chars/fr_orange.webp',
  './chars/fr_peach.webp', './chars/giraffe.webp', './chars/ic_bubble.webp', './chars/ic_draw.webp', './chars/ic_dress.webp',
  './chars/ic_peek.webp', './chars/ic_puzzle.webp',
  './chars/ic_music.webp', './chars/ic_shadow.webp', './chars/ic_train.webp', './chars/ic_fruit.webp', './chars/ic_cake.webp', './chars/ic_xmas.webp', './chars/xm_tree.webp', './chars/xm_star.webp', './chars/xm_ball_r.webp', './chars/xm_ball_b.webp', './chars/xm_bell.webp', './chars/xm_cane.webp', './chars/xm_cookie.webp', './chars/xm_sock.webp', './chars/xm_santa.webp', './chars/xm_sleigh.webp', './chars/xm_snowman.webp', './chars/ic_bath.webp', './chars/ba_mud1.webp', './chars/ba_mud2.webp', './chars/ba_mud3.webp', './chars/ba_bomb1.webp', './chars/ba_bomb2.webp', './chars/ba_bomb3.webp',
  './chars/mu_bar0.webp', './chars/mu_bar1.webp', './chars/mu_bar2.webp', './chars/mu_bar3.webp', './chars/mu_bar4.webp', './chars/mu_bar5.webp', './chars/mu_bar6.webp', './chars/mu_bar7.webp', './chars/l_bush.webp', './chars/l_flowers.webp', './chars/l_hay.webp',
  './chars/l_mushroom.webp', './chars/l_rock.webp', './chars/l_stump.webp', './chars/octo.webp', './chars/p_chest.webp',
  './chars/p_coral.webp', './chars/p_pearl.webp', './chars/p_rock.webp', './chars/p_shell.webp', './chars/p_star.webp',
  './chars/p_weed.webp', './chars/penguin.webp', './chars/puppy.webp', './chars/rabbit.webp', './chars/rabbit_closed.webp',
  './chars/rabbit_open.webp', './chars/raccoon.webp', './chars/shark.webp', './chars/shark_closed.webp', './chars/shark_open.webp',
  './chars/sleep_shark.webp', './chars/st_apple.webp', './chars/st_butterfly.webp', './chars/st_carrot.webp', './chars/st_cloud.webp',
  './chars/st_crown.webp', './chars/st_flower.webp', './chars/st_heart.webp', './chars/st_mushroom.webp', './chars/st_rainbow.webp',
  './chars/rd_rain.webp', './chars/rd_night.webp', './chars/rd_snow.webp', './chars/rd_wind.webp', './chars/rd_rainbow.webp',
  './chars/st_sun.webp', './chars/tiger.webp', './chars/turtle.webp', './chars/whale.webp', './chars/yuju.webp',
  './chars/tr_balloons.webp', './chars/tr_coal.webp', './chars/tr_cow_sleep.webp', './chars/tr_cow_up.webp', './chars/tr_face_hard.webp', './chars/tr_face_wow.webp', './chars/tr_face_yum.webp', './chars/tr_fallen.webp', './chars/tr_sign_sea.webp', './chars/tr_sign_snow.webp', './chars/tr_signal_green.webp', './chars/tr_signal_red.webp', './chars/tr_stop.webp',
  './chars/tr_engine.webp', './chars/tr_car.webp', './chars/tree.webp', './chars/basket.webp', './chars/cake.webp', './chars/cake2.webp', './chars/cake3.webp', './chars/candle.webp',
  './chars/fr_strawberry.webp', './chars/gift.webp', './chars/ba_tub.webp', './chars/sponge.webp', './chars/shower.webp', './chars/duck.webp',
  './chars/tr_signal.webp', './chars/tr_tunnel.webp', './chars/tr_station.webp',
  './chars/ba_whale.webp', './chars/ba_boat.webp',
  './chars/fr_basin.webp', './chars/ba_towel.webp', './chars/ba_bed.webp', './chars/ba_puddle.webp', './chars/ba_paints.webp',
  './chars/fd_tray.webp', './chars/fd_fire.webp', './chars/fd_lemon.webp', './chars/fd_honey.webp', './chars/fd_icecream.webp', './chars/fd_pepper.webp',
  './chars/fd_brush.webp', './chars/fd_cup.webp', './chars/pk_box.webp', './chars/pk_box_open.webp', './chars/pk_bucket.webp', './chars/pk_clam.webp', './chars/pk_clam_open.webp', './chars/pk_log.webp',
  './chars/pk_camera.webp', './chars/fd_mirror.webp',
  './chars/zz_turtle.webp', './chars/zz_shark.webp', './chars/zz_fish.webp', './chars/zz_whale.webp', './chars/zz_penguin.webp', './chars/zz_octo.webp', './chars/zz_crab.webp', './chars/zz_dolphin.webp', './chars/zz_rabbit.webp', './chars/zz_deer.webp', './chars/zz_raccoon.webp', './chars/zz_tiger.webp', './chars/zz_puppy.webp', './chars/zz_giraffe.webp', './chars/zz_yuju.webp', './chars/zz_yuju_play.webp', './chars/zz_cat.webp', './chars/zz_bear.webp', './chars/zz_panda.webp', './chars/zz_elephant.webp', './chars/zz_lion.webp', './chars/zz_monkey.webp', './chars/zz_fox.webp', './chars/zz_squirrel.webp', './chars/zz_chick.webp', './chars/zz_pig.webp', './chars/zz_sheep.webp', './chars/zz_koala.webp', './chars/acc_crown.webp', './chars/acc_bow.webp', './chars/acc_flower.webp', './chars/acc_ears.webp', './chars/acc_hat.webp', './chars/acc_hglass.webp', './chars/acc_rglass.webp', './chars/acc_pearl.webp', './chars/acc_heartn.webp', './chars/acc_bowtie.webp', './chars/acc_tutu.webp', './chars/acc_tutup.webp', './chars/acc_wings.webp', './chars/acc_wand.webp', './chars/acc_bag.webp', './chars/acc_balloon.webp', './chars/note_pink.webp', './chars/note_blue.webp', './chars/note_yellow.webp', './chars/note_purple.webp', './chars/ic_star.webp', './chars/ba_paint1.webp', './chars/ba_paint2.webp', './chars/ba_paint3.webp', './chars/ba_paint4.webp', './chars/ba_paint5.webp', './chars/teeth_sea.webp', './chars/teeth_land.webp', './chars/fd_dirt1.webp', './chars/fd_dirt2.webp', './chars/fd_dirt3.webp', './chars/fd_dirt4.webp',
  './chars/bg_hosp.webp', './chars/ic_hospital.webp', './chars/ho_bag.webp', './chars/ho_bag_open.webp', './chars/ho_icepack.webp', './chars/ho_roll.webp',
  './chars/ho_bed.webp', './chars/ho_cart.webp', './chars/ho_steth.webp', './chars/ho_thermo.webp', './chars/ho_syrup.webp', './chars/ho_spoon.webp', './chars/ho_spoon0.webp', './chars/ho_cream.webp', './chars/ho_band.webp', './chars/ho_band2.webp', './chars/ho_band3.webp', './chars/ho_tbox.webp', './chars/ho_tissue.webp', './chars/ho_scrape.webp', './chars/ho_drip.webp', './chars/ho_swirl.webp', './chars/ho_badge.webp',
  './chars/cr_shark.webp', './chars/cr_penguin.webp', './chars/cr_whale.webp', './chars/cr_octo.webp', './chars/cr_turtle.webp', './chars/cr_crab.webp', './chars/cr_fish.webp', './chars/cr_dolphin.webp', './chars/cr_rabbit.webp', './chars/cr_deer.webp', './chars/cr_raccoon.webp', './chars/cr_tiger.webp', './chars/cr_puppy.webp', './chars/cr_giraffe.webp', './chars/cr_yuju_play.webp', './chars/cr_cat.webp', './chars/cr_bear.webp', './chars/cr_panda.webp', './chars/cr_elephant.webp', './chars/cr_lion.webp', './chars/cr_monkey.webp', './chars/cr_fox.webp', './chars/cr_squirrel.webp', './chars/cr_chick.webp', './chars/cr_pig.webp', './chars/cr_sheep.webp', './chars/cr_koala.webp',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png'];

CORE.push('./chars/tub.webp', './music/baby.mp3', './music/comedy.mp3', './music/dell.mp3', './music/fairy.mp3', './music/kids.mp3', './music/lofi.mp3', './music/musicbox.mp3', './music/playful.mp3', './music/sleep.mp3', './music/spider.mp3', './music/toyhouse.mp3', './music/xmas.mp3');

// 새 기차(v79): train/ 폴더의 화면·코드·그림. 목소리는 voice/g5를 같이 써요
CORE.push('./train/index.html', './train/train.css', './train/train.js', './train/voice_lines.json',
  './train/img/deer.webp', './train/img/duck.webp', './train/img/fish0.webp', './train/img/fish1.webp', './train/img/fish2.webp', './train/img/fish5.webp',
  './train/img/giraffe.webp', './train/img/l_bush.webp', './train/img/l_flowers.webp', './train/img/l_hay.webp', './train/img/l_mushroom.webp', './train/img/l_rock.webp',
  './train/img/l_stump.webp', './train/img/penguin.webp', './train/img/puppy.webp', './train/img/rabbit.webp', './train/img/raccoon.webp', './train/img/rd_night.webp',
  './train/img/rd_rain.webp', './train/img/rd_rainbow.webp', './train/img/rd_snow.webp', './train/img/tiger.webp', './train/img/tn_balloon.webp', './train/img/tn_bird1.webp',
  './train/img/tn_bird2.webp', './train/img/tn_bird3.webp', './train/img/tn_board.webp', './train/img/tn_bridge.webp', './train/img/tn_dino.webp', './train/img/tn_dino_egg.webp',
  './train/img/tn_fern.webp', './train/img/tn_gauge.webp', './train/img/tn_horn.webp', './train/img/tn_house1.webp', './train/img/tn_house2.webp', './train/img/tn_lever_green.webp',
  './train/img/tn_lever_red.webp', './train/img/tn_light.webp', './train/img/tn_light_on.webp', './train/img/tn_palm.webp', './train/img/tn_piece_curve.webp', './train/img/tn_piece_straight.webp',
  './train/img/tn_pole.webp', './train/img/tn_sign_dino.webp', './train/img/tn_sign_field.webp', './train/img/tn_snowtree.webp', './train/img/tn_st_dino.webp', './train/img/tn_st_sea.webp',
  './train/img/tn_st_snow.webp', './train/img/tn_volcano.webp', './train/img/tr_cow_sleep.webp', './train/img/tr_cow_up.webp', './train/img/tr_fallen.webp', './train/img/tr_signal_green.webp',
  './train/img/tr_signal_red.webp', './train/img/tree.webp', './train/img/whale.webp');
// 동물 소리와 물소리(v81). 친구 목소리(voice/f1)는 앱이 열린 뒤 voiceWarm이 천천히 받아 두고, 그 전에는 안내 목소리로 말해요
CORE.push('./sfx/cry_puppy.mp3', './sfx/cry_cat.mp3', './sfx/cry_chick.mp3', './sfx/cry_cow.mp3', './sfx/cry_duck.mp3', './sfx/cry_sheep.mp3', './sfx/cry_pig.mp3', './sfx/cry_tiger.mp3', './sfx/cry_lion.mp3', './sfx/cry_bear.mp3', './sfx/cry_elephant.mp3', './sfx/cry_monkey.mp3', './sfx/cry_whale.mp3', './sfx/cry_dolphin.mp3', './sfx/cry_penguin.mp3', './sfx/cry_fox.mp3', './sfx/cry_squirrel.mp3', './sfx/cry_raccoon.mp3', './sfx/cry_deer.mp3', './sfx/cry_rabbit.mp3', './sfx/cry_panda.mp3', './sfx/cry_shark.mp3', './sfx/cry_fish.mp3', './sfx/cry_octo.mp3', './sfx/cry_turtle.mp3', './sfx/cry_crab.mp3');
const TRAIN_DIR = new URL('./train/', location.href).pathname;

// The original Google voice pack is immutable. Reuse it from previous caches and
// finish saving it before claiming the new offline app. No synthetic replacements.
async function cacheFirstVoices(){
  const c=await caches.open('yuju-voice-g5');
  const pack=await (await caches.match('./voice/list.js',{cacheName:VERSION})).text();
  const match=pack.match(/"h"\s*:\s*"([0-9a-f ]+)"/);
  if(!match)throw Error('Invalid v73 Google voice list');
  const saved=new Set((await c.keys()).map(r=>r.url)),legacy='yuju-v72';
  const urls=match[1].trim().split(/\s+/).map(h=>new URL('./voice/g5/'+h+'.mp3',location.href).href);
  const todo=urls.filter(u=>!saved.has(u));let i=0;
  async function fill(){
    while(i<todo.length){
      const url=todo[i++];
      if(await c.match(url))continue;
      const hit=await caches.match(url,{cacheName:legacy});
      if(hit?.status===200){await c.put(url,hit);continue;}
      const res=await fetch(url,{cache:'no-cache'});
      if(res.status!==200)throw Error('Voice pack asset failed: '+url);
      await c.put(url,res);
    }
  }
  await Promise.all(Array.from({length:12},fill));
}
self.addEventListener('install', e => {
  // cache:'reload' = 브라우저에 남은 옛 파일 말고 서버에서 새로 받기
  e.waitUntil(caches.open(VERSION)
    .then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' }))))
    .then(cacheFirstVoices)
    .then(() => self.skipWaiting()));
});

// 같은 출처에 있는 다른 앱, 음성, 배경음악은 보존하고 이 앱의 구버전만 정리해요.
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION && /^yuju-v[0-9]+$/.test(k)).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Range 요청이면 저장본에서 그 부분만 잘라서 206으로 돌려줘요
async function part(req, res) {
  const m = /^bytes=(\d*)-(\d*)$/.exec((req.headers.get('range') || '').trim());
  if (!m || res.status !== 200 || (m[1] === '' && m[2] === '')) return res;
  const buf = await res.arrayBuffer(), n = buf.byteLength;
  const s = m[1] === '' ? Math.max(0, n - +m[2]) : +m[1];
  const e = m[1] === '' || m[2] === '' ? n - 1 : Math.min(+m[2], n - 1);
  if (s >= n || s > e) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${n}` } });
  return new Response(buf.slice(s, e + 1), { status: 206, headers: {
    'Content-Type': res.headers.get('Content-Type') || 'audio/mpeg', 'Accept-Ranges': 'bytes',
    'Content-Range': `bytes ${s}-${e}/${n}`, 'Content-Length': String(e - s + 1) } });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 글씨체(Google Fonts): 한 번 받으면 계속 저장본 사용
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(VERSION).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') c.put(req, res.clone());
      return res;
    }));
    return;
  }

  if (url.origin !== location.origin) return;

  // 배경음악: 한 번 받으면 계속 저장본으로 (음악 재생은 일부분씩 요청해서 전체 파일로 받아 저장).
  // 요청한 부분만 잘라 줘야(206) 듣던 곳부터 이어 들을 수 있어요 — 통째로(200) 주면 크롬이 곡 안에서 위치를 못 옮겨요
  if (url.pathname.includes('/music/')) {
    e.respondWith(caches.open(MUSIC_CACHE).then(async c => {
      const key = new Request(url.href);
      const hit = await c.match(key) || await caches.match(key,{cacheName:VERSION});
      if (hit) return part(req, hit);
      const res = await fetch(url.href);
      if (res.status === 200) { c.put(key, res.clone()); return part(req, res); }
      return res;
    }));
    return;
  }

  // 녹음 목소리(voice/<목소리>/<번호>.mp3): 파일 이름이 문장마다 달라서 한 번 받으면 계속 저장본으로.
  // 목소리마다 저장소가 따로라서 앱 버전이 바뀌어도 다시 받지 않아요 (목록 voice/list.js는 아래 '나머지'로)
  const vm = url.pathname.match(/\/voice\/([^/]+)\/[^/]+$/);
  if (vm) {
    e.respondWith(caches.open('yuju-voice-' + vm[1]).then(async c => {
      const key = new Request(url.href);
      const hit = await c.match(key);
      if (hit) return part(req, hit);
      const res = await fetch(url.href);
      if (res.status === 200) {
        await c.put(key, res.clone()).catch(()=>{});
        return part(req, res);
      }
      return res;
    }));
    return;
  }

  // 앱 화면(index.html): 인터넷이 되면 항상 최신으로, 안 되면(3.5초) 저장본으로
  // 새 기차 화면(train/)은 앱 화면과 다른 페이지라 아래 '나머지'로 보내요 (코드·그림과 같은 버전으로 열리게)
  const isPage = !url.pathname.startsWith(TRAIN_DIR) && (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html'));
  if (isPage) {
    e.respondWith((async () => {
      const c = await caches.open(VERSION);
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 3500);
        const res = await fetch('./index.html', { cache: 'no-cache', signal: ctrl.signal });
        clearTimeout(t);
        if (!res.ok) throw new Error(res.status);
        c.put('./index.html', res.clone());
        return res;
      } catch (_) {
        return (await c.match('./index.html')) || Response.error();
      }
    })());
    return;
  }

  // 아이콘 등 나머지: 저장본 먼저, 뒤에서 새로 받아두기
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(req, { ignoreSearch: true });
    if (hit && url.pathname.startsWith(TRAIN_DIR)) return hit;   // 새 기차는 화면·코드·그림이 한 묶음: 앱 버전이 오를 때만 한꺼번에 바뀌어요
    const net = fetch(req, { cache: 'no-cache' }).then(res => {
      if (res.ok) c.put(req, res.clone());
      return res;
    }).catch(() => hit);
    return hit || net;
  }));
});
