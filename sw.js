// 유주 놀이터 오프라인 저장소. 앱을 고치면 VERSION 숫자를 올려주세요 (index.html의 APP_VERSION도 같이).
const MUSIC_CACHE = 'yuju-music-2';
const VERSION = 'yuju-v71';
const CORE = ['./', './index.html', './manifest.json', './chars/chars.js', './chars/motion.js', './chars/tr_tunnel_inside.jpg', './voice/list.js',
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

// 첫 접속부터 10개 놀이의 첫말과 새 조작 안내를 오프라인에 남겨요.
// 전체 녹음은 화면의 voiceWarm이 이어받아요. 일부 MP3 실패가 본체 설치를 막지 않게 분리해요.
const VOICE_FIRST = '0058be84 0229e17f 02f95f36 030a2374 0343af18 05a8da0f 065f8177 06dd990f 074c45b9 09099b58 090d47cc 0abe3e31 0c75791c 0da494f5 0ddea875 0e50fbc5 0ee475e8 0ee6a376 0f37aa35 187ca5a4 18e717fc 1c17c497 1dd32774 2004ca9d 201e62df 223b7493 22a99596 22f0aaec 23290f6b 23790f78 24bed9de 2896124c 2a002195 2b63151b 2b66f31e 2d467dc8 2dfdb22b 2e78e617 2ed14ceb 30f74839 315ac0f6 31cc04fe 31f84fc4 31f8b088 34543801 351f766f 35e802e2 36edaa6f 3912725a 39556bcc 39af4a01 39ef2a01 3c7e8c00 434c0334 438d42c9 44086ba3 44208a1d 4700c17c 485fa0bc 4b3e68ed 4caf8887 4cd3dbdd 4ea7cda6 4faac515 50cc9668 50eca9a4 51013673 51286259 517567d6 530a37a1 544aa08c 54c92d2c 54efd128 55825df8 5b25e9c1 5bb2d997 5caf2ba0 5e541d52 5f728773 619f8690 643fa7c7 6473a8a1 661015e3 6629647c 673d654d 675ce950 68004364 6892b2ba 69a10d56 69fc57c4 6a677134 6a8ad9a5 6abf31fb 6adb12f6 6c34fe2f 6cb5b03d 6d3857a5 6d3f55b5 6dc6b186 6e1dd8be 6e87b064 705f45be 709ed523 70b4b680 713bc12a 720e24e6 72f81a10 7461766f 75b72e84 775bfe68 790f92f4 7a95f898 7c7738a4 7e6723ed 7f1f1697 7f2adb6d 7f45f005 7fa5bd02 806011a7 813986bf 825766fe 82b5c5d3 836d3cca 857ceebc 85ff0bde 868a37ef 877875c1 87abf02b 8a1258a7 8c64b98e 8ce1c439 8e2dadf6 8e48735a 8e91950f 9176bd54 925115ce 939f0c3c 944e7d0e 94578e78 94a83d0d 951eecae 95bf1222 9ab439cd 9ac14948 9b0244a6 9b413da6 9cae7244 9ce19f3c a233e8d8 a3f0651f a47c7357 a47fc95d aa73d39e aa75eb33 abe5c5de ac263114 ace2a7d0 ad2464e5 af0bc314 b065fbfe b10f1eab b1d2f303 b361406d b89995fb b98ef7b6 bb3fcf57 bbd28ffa bbe1eb59 bc4fcc6f bdfe5e3c be35ab59 be56257e bf71d391 c23803bb c2ea105b c67ede5f c6ac6a63 c6d349d6 ca9a3f39 cbfa4ea0 cda5b38a ce3c0b5d ceb1bf76 cebe323b cfc50c5e d0d5e90d d21b470e d3d062bc d6cd2fb9 d74323b7 d7e4082d d925180d dbcccfbb dc558227 dd4ce133 ddae04e5 df67b1c8 e18c3575 e2236e28 e78499ad e7883d89 e901e823 ea79502a eab8e51e eb7b3307 ebd066e1 ecbe1044 ed5ce967 edb03804 f0a50922 f1eac770 f3e47fa1 f4445313 f895005e f911c040 f94de8ed f97bb330 fa65d64b'.split(' ');
async function cacheFirstVoices(){
  const c=await caches.open('yuju-voice-g5');
  const saved=new Set((await c.keys()).map(r=>r.url));
  const todo=VOICE_FIRST.map(h=>new URL('./voice/g5/'+h+'.mp3',location.href).href).filter(u=>!saved.has(u));
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),30000);
  let i=0;
  async function fill(){
    while(i<todo.length){
      const url=todo[i++];
      try{
        const res=await fetch(url,{signal:controller.signal});
        if(res.status===200)await c.put(url,res);
      }catch(_){return;}
    }
  }
  try{await Promise.all([fill(),fill(),fill(),fill()]);}finally{clearTimeout(timeout);}
}
self.addEventListener('install', e => {
  // cache:'reload' = 브라우저에 남은 옛 파일 말고 서버에서 새로 받기
  e.waitUntil(caches.open(VERSION)
    .then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => cacheFirstVoices().catch(()=>{}))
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
      const hit = await c.match(key);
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
  const isPage = req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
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
    const net = fetch(req, { cache: 'no-cache' }).then(res => {
      if (res.ok) c.put(req, res.clone());
      return res;
    }).catch(() => hit);
    return hit || net;
  }));
});
