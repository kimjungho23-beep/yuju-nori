import {$,store,inside,home,GameTimer} from './engine.js';
import {quiet,sound,speak,newMusic,stopMedia} from './audio.js';

function hold(el,fn){
  let cancel,pointer;
  function stop(){
    el.classList.remove('holding');cancel?.();cancel=null;pointer=null;
  }
  el.onpointerdown=e=>{
    if(e.button!==0||cancel)return;
    pointer=e.pointerId;el.setPointerCapture(pointer);el.classList.add('holding');
    cancel=GameTimer.wait(3000,()=>{stop();if(!document.hidden&&el.offsetHeight)fn();});
  };
  el.onpointermove=e=>{if(e.pointerId===pointer&&!inside(el,e))stop();};
  el.onpointerup=el.onpointercancel=el.onlostpointercapture=stop;
  window.addEventListener('blur',stop);document.addEventListener('visibilitychange',stop);
  document.addEventListener('islandhome',stop);
  el.addEventListener('animationcancel',stop);
}
const today=()=>{const d=new Date();return [d.getFullYear(),d.getMonth()+1,d.getDate()].join('-');};
function record(){
  let r;
  try{r=JSON.parse(store.get('time','{}'));}catch{}
  return r?.d===today()?{d:r.d,s:+r.s||0,extra:+r.extra||0}:{d:today(),s:0,extra:0};
}
const options=[
  ['limit','하루 놀이 시간','0',[['0','제한 없음'],['15','15분'],['20','20분'],['30','30분'],['45','45분']]],
  ['guides','구글 녹음 안내','1',[['1','켜기'],['0','끄기']]],
  ['rate','말 빠르기','.9',[['.8','천천히'],['.9','보통'],['1','조금 빠르게']]],
  ['bgmvol','배경음악 크기','.12',[['.05','아주 작게'],['.12','작게'],['.22','보통'],['.35','크게']]],
  ['drawsnd','그리기 효과음','bubble',[['bubble','보글보글'],['bell','반짝반짝'],['scratch','슥슥'],['off','끄기']]],
  ['pieces','퍼즐 조각 수','4',[['4','4조각'],['6','6조각']]],
  ['shape','퍼즐 모양','jigsaw',[['jigsaw','직소'],['square','네모']]],
  ['mic','마이크','0',[['0','끄기'],['1','켜기']],'불기·지휘자·따라 해 버튼을 누른 때만 브라우저 권한을 요청해요. 소리를 최대 1.8초씩 기억해 높게 들려줘요. 마이크를 끄거나 거절해도 손으로 놀 수 있어요.'],
  ['cam','카메라 거울','0',[['0','끄기'],['1','켜기']],'거울이 있는 놀이에 들어가면 전면 카메라 권한을 요청해요. 얼굴과 소리는 기기 안에서만 처리하고 저장하거나 전송하지 않아요.']
];
export function settings(){
  const dialog=$('#parent'),sleep=$('#sleep'),out=$('#message');
  let active=false;
  document.addEventListener('pointerdown',()=>active=true,{once:true});
  function check(add=0){
    const r=record(),limit=+store.get('limit',0);
    if(add){r.s+=add;store.set('time',JSON.stringify(r));}
    const over=limit>0&&r.s>=(limit+r.extra)*60;
    if(over&&sleep.hidden){
      sleep.hidden=false;dialog.close();home();quiet();stopMedia();
    }else if(!over&&!sleep.hidden){sleep.hidden=true;newMusic('kids');}
  }
  hold($('#sleepHold'),()=>{
    const r=record();r.extra+=10;store.set('time',JSON.stringify(r));check();
  });
  setInterval(()=>{if(!document.hidden)check(active&&sleep.hidden&&!dialog.open?1:0);},1000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)check();});
  check();

  function render(){
    const r=record(),controls=$('#controls');
    controls.innerHTML='<p>오늘 '+Math.floor(r.s/60)+'분 놀았어요.'+(r.extra?' (추가 시간 '+r.extra+'분)':'')+'</p>';
    for(const [key,label,defaultValue,items,note] of options){
      const current=store.get(key,defaultValue);
      controls.insertAdjacentHTML('beforeend','<h3>'+label+'</h3>'+(note?'<p>'+note+'</p>':''));
      const row=document.createElement('div');row.id=key+'Seg';controls.append(row);
      for(const [value,title] of items){
        const b=document.createElement('button');b.textContent=title;b.value=value;row.append(b);
        b.classList.toggle('sel',current===value);b.setAttribute('aria-pressed',current===value);
        b.onclick=()=>{
          if(!store.set(key,value)){b.textContent='저장 공간 확인';return;}
          if(key==='mic'||key==='cam')stopMedia();
          if(key==='guides'||key==='rate'){quiet();speak('이 빠르기로 말할게요');}
          if(key==='bgmvol')newMusic('kids');
          if(key==='drawsnd'&&value!=='off')sound(({bell:'magic_sparkle',scratch:'bubble_rub'})[value]||'pop_soft');
          for(const opt of row.children){opt.classList.toggle('sel',b===opt);opt.setAttribute('aria-pressed',b===opt);}
        };
      }
    }
    controls.insertAdjacentHTML('beforeend','<h3>퍼즐 완성 '+(+store.get('v72_solved')||0)+'번</h3><button id="pzReset">퍼즐 기록 초기화</button>');
    let confirmUntil=0;
    $('#pzReset').onclick=function(){
      if(Date.now()>confirmUntil){
        confirmUntil=Date.now()+4000;this.textContent='이전 기록도 지울까요? 한 번 더 누르세요';
        GameTimer.wait(4000,()=>{this.textContent='퍼즐 기록 초기화';});return;
      }
      store.set('pz','{}');store.set('v72_solved',0);store.set('pieces',4);render();
    };
  }
  function photos(){
    const row=$('#photos'),list=store.list('photos');row.replaceChildren();
    list.forEach((p,i)=>{
      if(!/^data:image\/(jpeg|png|webp);base64,/.test(p?.src))return;
      const b=document.createElement('button'),img=new Image();
      img.src=p.src;img.alt=(i+1)+'번 사진 삭제';b.className='photo';b.append(img);row.append(b);
      b.onclick=()=>{
        list.splice(i,1);
        if(store.set('photos',JSON.stringify(list)))photos();
      };
    });
    if(list.length<8){
      const b=document.createElement('button');b.id='addPhoto';b.textContent='사진 추가';
      b.onclick=()=>$('#photoIn').click();row.append(b);
    }
  }
  $('#photoIn').onchange=async function(){
    const file=this.files?.[0];this.value='';
    if(!file)return;
    if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>15728640){out.textContent='15MB 이하의 JPG, PNG, WebP 사진을 골라 주세요.';return;}
    try{
      const bitmap=await createImageBitmap(file);
      const cv=document.createElement('canvas'),s=Math.min(1,480/Math.max(bitmap.width,bitmap.height));
      cv.width=Math.max(1,Math.round(s*bitmap.width));cv.height=Math.max(1,Math.round(s*bitmap.height));
      cv.getContext('2d').drawImage(bitmap,0,0,cv.width,cv.height);bitmap.close();
      const list=store.list('photos');
      if(!dialog.open||list.length>=8)return;
      list.push({id:'p'+Date.now(),src:cv.toDataURL('image/jpeg',.85)});
      if(!store.set('photos',JSON.stringify(list)))throw Error();
      photos();out.textContent='퍼즐에서 내 사진을 골라 보세요.';
    }catch{out.textContent='사진을 저장하지 못했어요. 다른 사진이나 저장 공간을 확인해 주세요.';}
  };
  hold($('#title'),()=>{
    if(!sleep.hidden||$('#home').hidden||dialog.open)return;
    out.textContent='';render();photos();dialog.showModal();dialog.scrollTop=0;
  });
  dialog.addEventListener('close',()=>{quiet();check();});
}
