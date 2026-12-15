import {$,start,combo,pick,pic,home,burst} from './core/engine.js';
import party from './games/party.js';
import care from './games/care.js';
import train from './games/train.js';
import choir from './games/choir.js';
import magic,{visitors} from './games/magic.js';
import {sound} from './core/audio.js';
import {settings} from './core/settings.js';

const APP_VERSION='v72';
const games=[party,care,train,choir,magic];
const lands=[
  ['파티 주방','냠냠 요리와 파티 하우스','tr_station ic_cake ck_pot',5],
  ['돌봄 오두막','뽀득뽀득 돌봄 놀이터','tr_station st_cloud ic_bath',1],
  ['모험 기차','칙칙폭폭 모험 기차','tr_tunnel tr_station ic_train',1],
  ['음악 숲','랄랄라 동물 합창단','l_bush st_rainbow ic_music',1],
  ['마법 아틀리에','반짝반짝 마법 아틀리에','ic_draw sh_wand',2]
];
$('#ver').textContent=APP_VERSION;
$('#island').innerHTML=`
  <div class="beach"></div><div class="surf"></div><div class="track"></div>
  <div class="grove">${pic('l_bush')}${pic('l_flowers')}</div>
  ${lands.map(([name,label,art],i)=>'<button class="land" id="'+games[i].id+'" aria-label="'+label+'"><span class="house">'
    +(i===4?'<i></i><i></i>':'')+art.split(' ').map(id=>pic(id,id)).join('')+'</span><b>'+name+'</b></button>').join('')}
  <button class="toy" id="shark" aria-label="아기 상어">${pic('shark')}</button>
  <button class="toy" id="shell" aria-label="조개">${pic('p_pearl')}${pic('p_shell')}</button>
  <button class="toy" id="star" aria-label="불가사리">${pic('p_star')}</button>
  <div id="guests"></div>
  <button class="toy" id="gift" aria-label="깜짝 선물">${pic('gift','invite')}<b>깜짝 선물</b></button>`;
games.forEach(game=>$('#'+game.id).onclick=()=>start(game));
let previous=-1;
$('#gift').onclick=()=>{
  previous=pick(games.map((_,i)=>i).filter(i=>i!==previous));
  start(games[previous],lands[previous][3]);sound('magic_sparkle');
};
$('#shark').onclick=function(){combo(this,'fart_cute');burst(this,'○');};
$('#star').onclick=function(){combo(this,'boing_funny');burst(this,'★');};
$('#shell').onclick=function(){
  combo(this,'pop_big');
  this.firstChild.animate([{translate:'0 0'},{translate:'0 -145%'},{translate:'0 0'}],{duration:950});
};
document.addEventListener('islandhome',()=>{
  const el=$('#guests');el.replaceChildren();
  for(const v of visitors){
    const b=document.createElement('button'), img=new Image();
    img.src=v.image;img.alt='내가 색칠한 친구';img.className='dance';
    b.onclick=()=>{combo(b,'magic_sparkle');burst(b);};
    b.append(img);el.append(b);
  }
});
home();
settings();

if('serviceWorker' in navigator){
  const updating=!!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(!updating)return;
    if($('#home').hidden || $('#parent').open){
      document.addEventListener('islandhome',()=>location.reload(),{once:true});
    }else location.reload();
  },{once:true});
  navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
}
