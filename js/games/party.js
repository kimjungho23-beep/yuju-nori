import {$,stage,tip,pic,mirror,combo,burst,particles,bounce,gesture,xy,drag,trayTools,GameTimer,celebrate,next,clamp,pick,on} from '../core/engine.js';
import {sound,speak,note,wind,stopMic} from '../core/audio.js';

const tricks=[['hot','fd_pepper','고추'],['cold','fd_icecream','얼음'],['sour','fd_lemon','레몬'],['cream','cake','크림']];
const fruit=['fr_strawberry','fr_grape','fr_apple','fr_banana'];
function prankTray(face){
  let pressed=0,endPrank;
  const clear=()=>{
    endPrank?.();face.classList.remove('frozen','sour','blush');
    $('#water').hidden=true; $('.mask',face).replaceChildren();
    pressed=0;
  };
  const relief=()=>{
    const ice=face.classList.contains('frozen'); clear();
    sound(ice?'magic_sparkle':'slurp_drink');speak(ice?'따뜻해졌어!':'꿀꺽, 시원해!');burst(face,'♡');
  };
  drag($('#water'),face,relief);
  gesture(face,{
    begin:()=>{if(face.classList.contains('frozen'))pressed++;},
    move:()=>{if(face.classList.contains('frozen')&&++pressed>=6)relief();},
    end:()=>{if(pressed>=3)relief();}
  });
  face.onclick=()=>{
    if(!$('#water').hidden)return relief();
    if(!face.classList.contains('frozen'))combo(face,'giggle_char');
  };
  trayTools(tricks,(id,b)=>{
    clear(); const mask=$('.mask',face);bounce(face);
    switch(id){
      case 'hot':
        mask.innerHTML=pic('fd_fire'); $('#water').hidden=false;
        sound('fire_breath');speak('매워! 물을 줘요!');break;
      case 'cold':
        face.classList.add('frozen'); mask.textContent='❄';
        sound('freeze_ice');speak('꽁꽁! 쓱쓱 문질러요!');break;
      case 'sour':
        face.classList.add('sour');mask.textContent='>﹏<';sound('boing_funny');speak('아이 셔!');
        endPrank=GameTimer.wait(1300,clear);break;
      case 'cream':
        mask.innerHTML='<i class="fluff"></i>';face.classList.add('blush');
        sound('giggle_kid');speak('달콤해!');endPrank=GameTimer.wait(1700,clear);break;
    }
  },face);
  return clear;
}
function soup(area,face,clear){
  const choices=['ck_carrot','ck_mushroom','ck_tofu','ck_potato'];
  const ing=pick(choices), other=pick(choices.filter(c=>c!==ing));
  area.innerHTML='<button id="pot" aria-label="냄비">'+pic('ck_pot')+'<i></i></button><div class="options">'+[ing,other].map(x=>'<button aria-label="재료">'+pic(x)+'</button>').join('')+'</div>';
  tip('냄비에 퐁당! 톡 눌러도 돼요','냄비를 톡 눌러요!');
  const pot=$('#pot');let count=0;
  function cook(){
    if(++count===1){
      pot.innerHTML=pic('ck_pot')+pic('ck_ladle','ladle');
      tip('휘휘 저어요','국자로 휘휘 저어요!');sound('water_splash');
    }else if(count===2){
      pot.innerHTML=pic(pick(['ck_bowl_miyeok','ck_bowl_carrot']))+'<em class="steam">♨</em>';
      tip('뜨거워! 그릇을 톡, 또는 후~','앗, 뜨거워요! 후우 불어서 식혀 줘요!');
      wind(cook);
    }else if(count===3){
      stopMic();$('#listen').hidden=true;$('.steam').remove();sound('water_splash');
      tip('식었어요! 한입 줄까?','냠냠!');burst(pot);
    }else {
      clear(); bounce(face);sound('slurp_drink');speak('냠냠, 맛있어요!');celebrate('다 먹었다!',next,1250);
    }
  }
  let moves=0;
  gesture(pot,{begin:()=>moves=0,move:()=>{if(count===1)pot.style.rotate=Math.round(Math.sin(++moves*.33)*9)+'deg';},end:()=>{pot.style.rotate='';cook();}});
  pot.dataset.drag='1';pot.onclick=()=>cook();
  area.querySelectorAll('.options button').forEach(b=>drag(b,pot,()=>{
    if(count<2){sound('pop_big');b.hidden=true;cook();}else combo(pot);
  }));
}
function snack(area,face,clear) {
  tip('좋아하는 과일을 나눠 먹어요','친구한테 과일을 줘요!');
  area.innerHTML='<div class="fruitPlate">'+pic('fd_tray')+[...fruit].map(f=>'<button aria-label="과일">'+pic(f)+'</button>').join('')+'</div>';
  let n=0;
  area.querySelectorAll('button').forEach(b=>drag(b,face,()=>{
    clear();b.hidden=true;combo(face,'crunch_bite');burst(face,'♥');
    if(++n===4){speak('배불러요! 고마워요!');celebrate('치카치카 할까?');}
    else speak(pick(['냠냠!','아 냠! 한 번 더!','달콤해!']));
  }));
}
function teeth(area,face,clear) {
  tip('칫솔로 쓱쓱 닦아요','칫솔을 톡 눌러요! 치카치카');
  area.innerHTML='<div class="smile">'+pic('teeth_sea')+[0,1,2,3].map(i=>pic('fd_dirt'+(i+1),'stain')).join('')+'</div><button id="brush" aria-label="칫솔">'+pic('fd_brush')+'</button>';
  const brush=$('#brush'),smile=$('.smile');let n=0;
  function scrub(){
    if(n<4){
      sound('bubble_rub');burst(smile,'○');$('.stain',smile)?.remove();
      if(++n===4){brush.innerHTML=pic('fd_cup');brush.setAttribute('aria-label','물 컵');tip('가글가글 퉤!','컵을 톡 눌러요! 가글가글');}
    }else {clear();sound('slurp_drink');speak('퉤!');celebrate('반짝반짝!');}
  }
  drag(brush,smile,scrub);let moves=0,done=false;
  gesture(smile,{begin(){moves=0;done=false;},move(e){particles(e.clientX,e.clientY,'○',1);if(!(++moves%6)&&n<4){scrub();done=true;}},end(){if(!done)scrub();}});
}
function stamp(canvas,x,y){
  const ctx=canvas.getContext('2d');
  const gradient=ctx.createRadialGradient(x-8,y-10,3,x,y,31);
  gradient.addColorStop(0,'#fff');gradient.addColorStop(.62,'#fff6e0');gradient.addColorStop(.87,'#ffcebd');gradient.addColorStop(1,'#d58089');
  ctx.fillStyle=gradient;ctx.beginPath();ctx.arc(x,y,30,0,2*Math.PI);ctx.fill();
}
function cake(area,data,i) {
  const board=document.createElement('div'); board.className='cakeBoard'; area.append(board);
  board.innerHTML=pic(data.cake)+'<canvas aria-label="크림 바르기" width="600" height="600"></canvas><div id="berries"></div>';
  const canvas=$('canvas',board);const ctx=canvas.getContext('2d');
  ctx.save();ctx.beginPath();ctx.ellipse(300,128,266,101,0,0,Math.PI*2);ctx.clip();
  const dab=([x,y])=>stamp(canvas,x,y);
  const berries=$('#berries');
  const place=([id,x,y])=>{
    const b=document.createElement('div');b.innerHTML=id==='choco'?'<i></i>':pic(id);
    b.style.left=x*100+'%';b.style.top=y*100+'%';berries.append(b);bounce(b);
  };
  data.cream.forEach(dab);data.berries.forEach(place);
  if(i===3) {
    tip('쓱쓱 크림을 짜고 토핑을 콕!',({cake:'딸기 케이크! 예쁘게 꾸며 줘요!',cake2:'초코 케이크! 예쁘게 꾸며 줘요!',cake3:'포도 케이크! 예쁘게 꾸며 줘요!'})[data.cake]);
    let last;
    const paint=e=>{
      let [x,y]=xy(canvas,e); x=clamp(x,.12,.88)*600; y=clamp(y,.1,.33)*600;
      const n=last?Math.ceil(Math.hypot(x-last[0],y-last[1])/12):1;
      for(let j=1;j<=n;j++){
        const pos=last?[last[0]+(x-last[0])*j/n,last[1]+(y-last[1])*j/n]:[x,y];
        if(data.cream.length<800){data.cream.push(pos);dab(pos);}
      }
      last=[x,y];
    };
    gesture(canvas,{begin:e=>{last=null;paint(e);sound('bubble_rub');},move:paint});
    area.insertAdjacentHTML('beforeend','<div class="options"><button aria-label="딸기">'+pic('fr_strawberry')+'</button><button aria-label="초코"><i class="choco"></i></button><button aria-label="다 꾸몄어요" class="go">'+pic('candle')+'</button></div>');
    const items=area.querySelectorAll('.options button');
    [...items].slice(0,2).forEach((b,k)=>drag(b,board,(e,moved)=>{
      const [x,y]=moved?xy(canvas,e):[.24+(data.berries.length%4)*.17,.18+.08*(data.berries.length%2)];
      const row=[k?'choco':'fr_strawberry',clamp(x,.2,.8),clamp(y,.12,.31)];
      if(data.berries.length>=10){data.berries.shift();berries.firstChild.remove();}
      data.berries.push(row);place(row);sound('pop_soft');
    }));
    items[2].onclick=next;
  }else{
    const candles=document.createElement('div');candles.className='candles';
    board.append(candles);
    for(let k=1;k<=3;k++){const b=document.createElement('button');b.setAttribute('aria-label','촛불 '+k);b.innerHTML=pic('candle')+'<i></i>';candles.append(b);}
    if(i===4){
      tip('짝짝! 다 같이 노래해요','다 같이 생일 축하 노래 불러요! 톡톡 박수 쳐요!');
      [0,0,1,0,3,2,0,0,1,0,4,3,0,0,7,5,3,2,1,6,6,5,3,4,3].forEach((n,k)=>GameTimer.wait(k*240,()=>{note(n);bounce(board,1.04);}));
      on(board,'pointerdown',()=>{sound('pop_big');burst(board,'♫');});
      GameTimer.wait(6400,next,{skippable:true});
    }else {
      tip('촛불마다 톡, 한 번에 후~!','촛불을 톡 눌러요! 후우');
      let ended=false;
      const blow=()=>{
        if(ended)return;
        sound('pop_big');burst(board,'✧');
        if(!$('.candles button:not(.out)')){
          ended=true;stopMic();$('#listen').hidden=true;
          speak('다 같이 짝짝짝!');celebrate('생일 축하해, 유주야!',()=>{data.cream=[];data.berries=[];next();},3000);
        }
      };
      for(const b of candles.children)b.onclick=()=>{b.classList.add('out');blow();};
      canvas.onpointerdown=()=>$('.candles button:not(.out)')?.click();
      wind(()=>{[...candles.children].forEach(b=>b.classList.add('out'));blow();});
    }
  }
}
export default {
  id:'party',init:()=>({cake:pick(['cake','cake2','cake3']),cream:[],berries:[],pal:pick(['shark','rabbit','penguin','puppy'])}),
  music:i=>i>=4?null:'playful',
  steps:[['ck_pot','요리'],['fr_apple','간식'],['fd_brush','양치'],['cake','크림'],['note_pink','노래'],['candle','촛불']],
  render(i,data){
    stage.innerHTML='<div class="host">'+mirror('penguin')+'<button class="friend" aria-label="친구">'+pic(data.pal)+'<span class="mask"></span></button><button hidden id="water" aria-label="물 주세요">'+pic('fd_cup')+'</button></div><div class="counter"></div>';
    const face=$('.friend',stage),area=$('.counter');
    const clear=prankTray(face);
    if(i<3)[soup,snack,teeth][i](area,face,clear);else cake(area,data,i);
  }
};
