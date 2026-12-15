import {$,stage,tip,pic,mirror,combo,burst,bounce,gesture,xy,drag,trayTools,GameTimer,celebrate,next,pick,frame,particles,on} from '../core/engine.js';
import {sound,speak,note} from '../core/audio.js';

function mud(pal,data){
  tip('진흙이랑 물감, 마음껏 콕콕!','뭐 하고 놀까요? 진흙 놀이? 물감 놀이? 톡 골라요!');
  stage.insertAdjacentHTML('beforeend','<button class="obj muddy" aria-label="웅덩이">'+pic('ba_puddle')+'</button><button class="obj paint" aria-label="물감통">'+pic('ba_paints')+'</button>');
  function spot(kind){
    const tag=kind==='mud'?'ba_mud'+pick([1,2,3]):'ba_paint'+pick([1,2,3,4,5]);
    data.stains.push([tag,24+Math.random()*51,20+Math.random()*55]);data.stains=data.stains.slice(-8);
    stains(pal,data); combo(pal,'water_splash');
    if(data.stains.length===3)speak(kind==='mud'?'어머나, 진흙투성이가 됐어요! 목욕하러 가요!':'어머나, 물감투성이가 됐어요! 목욕하러 가요!');
    if(data.stains.length>=6)celebrate('목욕하러 가자!',next,1600);
  }
  $('.muddy').onclick=()=>spot('mud');$('.paint').onclick=()=>spot('paint');
  trayTools([['mud','ba_mud1','진흙'],['paint','ba_paints','물감'],['bath','ba_tub','목욕']],id=>id==='bath'?next():spot(id),pal);
}
function stains(pal,data){
  pal.querySelectorAll('.smudge').forEach(el=>el.remove());
  data.stains.forEach(([tag,x,y])=>{
    const s=document.createElement('i');s.className='smudge';s.innerHTML=pic(tag);
    s.style.left=x+'%';s.style.top=y+'%';pal.append(s);
  });
}
function bath(pal,data){
  stage.classList.add('tubtime');
  stage.insertAdjacentHTML('beforeend','<div id="tub">'+pic('ba_tub')+'<canvas id="waterline" aria-label="물결" width="560" height="160"></canvas><div class="foam"></div></div>');
  const cv=$('#waterline'), brush=cv.getContext('2d'), foam=$('.foam');
  tip('물을 휘저어 봐! 오리도 퐁당!','보글보글!');
  const levels=new Float32Array(29), speed=levels.slice();
  function ripple(x,y){speed[Math.round(x*28)]=(y-.38)*46+8;}
  let last=0;
  function splash(e){
    ripple(...xy(cv,e));
    if(e.timeStamp-last>130){sound('water_splash',1,.28);last=e.timeStamp;particles(e.clientX,e.clientY,'○');}
  }
  gesture(cv,{begin:splash,move:splash});
  frame(()=>{
    for(let i=0;i<29;i++)speed[i]=.89*(speed[i]+.25*((levels[i-1]||0)+(levels[i+1]||0)-2.3*levels[i]));
    brush.clearRect(0,0,560,160);brush.beginPath();brush.moveTo(0,160);
    for(let i=0;i<29;i++){levels[i]+=speed[i];brush.lineTo(i*20,58+levels[i]);}
    brush.lineTo(560,160);brush.closePath();
    brush.fillStyle='#57dffcce';brush.fill();brush.lineWidth=6;brush.strokeStyle='white';brush.stroke();
  });
  ['duck','ba_whale'].forEach((a,k)=>{
    const b=document.createElement('button');b.className='obj floater';
    b.setAttribute('aria-label',k?'고래':'오리');b.innerHTML=pic(a);b.style.left=k?'73%':'5%';
    $('#tub').append(b);
    const up=()=>{b.style.transform='';b.animate([{transform:'translateY(48%)'},{transform:'translateY(-62%) rotate(-17deg)'},{transform:'translateY(7%)'},{transform:'none'}],{duration:610});ripple(k?.8:.15,.9);};
    gesture(b,{begin:()=>{b.style.transform='translateY(48%)';ripple(k?.8:.15,0);},cancel:()=>{b.style.transform='';},end:up});
    b.onclick=()=>{combo(b,'water_splash'); if(!k)speak('꽥꽥!');bubble();};
  });
  function bubble(){
    const dot=document.createElement('i'); dot.style.left=(Math.random()*91)+'%';dot.style.bottom=(5+Math.random()*56)+'%';
    foam.append(dot); if(foam.childElementCount>40)foam.firstChild.remove();
    if(data.stains.length){data.stains.pop();stains(pal,data);}
  }
  trayTools([['pink','ba_bomb1','분홍'],['mint','ba_bomb2','연두'],['sky','ba_bomb3','하늘'],['rinse','shower','쏴아']],id=>{
    if(id==='rinse')return next();
    foam.style.setProperty('--bubble',({pink:'#ffa7db',mint:'#87f7b9',sky:'#80dcff'})[id]);
    sound('bubble_rub'); for(let j=0;j<8;j++)bubble();ripple(.5,.9);
  });
  let x=0;on(pal,'pointermove',e=>{if(e.buttons&&++x%4===0)bubble();});
  pal.onclick=()=>{combo(pal,'bubble_rub');bubble();};
}
function rinse(pal,data){
  tip('쏴아! 샤워하고 수건으로 쓱쓱','샤워기를 톡 눌러요!');
  let wet=false,washed=0;
  function work(id){
    if(!wet&&id!=='dry'){
      wet=true;data.stains=[];stains(pal,data);
      pal.insertAdjacentHTML('beforeend','<div id="drops">'+Array.from({length:9},(_,k)=>'<i style="left:'+(10+k*9)+'%;animation-delay:-'+k*.12+'s"></i>').join('')+'</div>');
      sound('water_splash');tip('수건으로 쓱쓱 문질러 줘','수건으로 쓱쓱 닦아요!');
      $('[data-tool=dry]').classList.add('chosen');return;
    }
    if(!wet||id==='wash'){combo(pal,'water_splash');return;}
    sound('bubble_rub');burst(pal,'♡',4);$('#drops').style.opacity=1- ++washed/3;
    if(washed===3){speak('깨끗해졌어요! 반짝반짝!');celebrate('뽀송뽀송!');}
  }
  trayTools([['wash','shower','샤워'],['dry','ba_towel','수건']],work,pal);
  let n=0;
  pal.onclick=()=>work();
  on(pal,'pointermove',e=>{if(wet&&e.buttons&&washed<3&&++n%5===0)work('dry');});
}
function clinic(pal){
  const needs=[['band','ho_scrape','상처'],['nose','fx_drop','콧물'],['cool','ho_thermo','열']];
  stage.insertAdjacentHTML('beforeend','<button data-prop data-prank class="obj cot" aria-label="침대">'+pic('ho_bed')+'</button><button data-prop data-prank class="obj cart" aria-label="진료 카트">'+pic('ho_cart')+'</button><div data-prank data-prop class="clinicMirror">'+mirror('duck')+'</div>');
  for(const [id,art] of needs)pal.insertAdjacentHTML('beforeend','<i class="hurt '+id+'">'+pic(art)+'</i>');
  tip('어디가 아플까? 도구를 골라요','병원 놀이해요');
  const kit=[['listen','ho_steth','콩콩'],['shot',':💉','주사'],['band','ho_cream','연고'],['nose','ho_tissue','휴지'],['cool','ho_icepack','얼음']];
  trayTools(kit,id=>{
    if(id==='listen'){combo(pal,'pop_big');sound('pop_big',.8,.37,.19);speak('히히! 간지러워요! 청진기가 차가워요!');return;}
    if(id==='shot'){sound('pop_soft');burst(pal,'♡');speak('고마워요!');return;}
    const spot=$('.hurt.'+id);
    if(!spot){combo(pal,'boing_funny');return;}
    spot.remove();sound(id==='cool'?'freeze_ice':'magic_sparkle');burst(pal,'✦');bounce(pal);
    if(!$('.hurt')){speak('고마워요!');celebrate('다 나았어요!');}
  },pal);
}
function sleep(pal,data){
  stage.insertAdjacentHTML('beforeend','<div class="nightBed">'+pic('ba_bed')+'</div>');
  pal.classList.add('resting');
  tip('잘 자, 토닥토닥…','토닥토닥 해 줘요!');
  let n=0;
  function pat(){
    if(++n<=3){note(6-n);burst(pal,'☾',4);bounce(pal,1.08);}
    if(n===3){
      pal.firstElementChild.src='chars/zz_'+data.id+'.webp';speak('쿨쿨!');
      tip('새근새근…');GameTimer.wait(3500,()=>{pal.firstElementChild.src='chars/'+data.id+'.webp';tip('아침이야! 톡 눌러 봐','아침이 됐어요! 톡 눌러서 깨워 줘요!');}, {skippable:true});
    }else if(n>3){data.stains=[];celebrate('좋은 아침!',next);}
  }
  pal.onclick=pat;
  trayTools([['pat','st_heart','토닥'],['song','note_blue','자장가']],id=>{
    if(id==='song')[4,2,3,1,0].forEach((n,i)=>GameTimer.wait(i*350,()=>note(n)));else pat();
  });
}
export default {
  id:'care',init:()=>({id:pick(['rabbit','puppy','penguin','shark']),stains:[]}),
  music:i=>i===4?'sleep':'baby',
  steps:[['ba_paints','물감'],['ba_tub','목욕'],['ba_towel','수건'],['ho_bag','병원'],['ba_bed','코~']],
  render(i,data){
    stage.innerHTML='<button class="friend" aria-label="친구">'+pic(data.id)+'</button>';
    const pal=$('.friend',stage);
    pal.onclick=()=>combo(pal,'giggle_kid');
    if(i<3)stains(pal,data);
    [mud,bath,rinse,clinic,sleep][i](pal,data);
  }
};
