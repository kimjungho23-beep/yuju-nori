import {$,stage,tip,pic,mirror,combo,burst,bounce,gesture,xy,trayTools,GameTimer,celebrate,next,pick,frame,on,store,drag} from '../core/engine.js';
import {sound,speak,listen,echo} from '../core/audio.js';

function board(data){
  stage.innerHTML='<div class="station">'+pic('tr_station')+'</div><div class="obj waiting">'+pic('tr_car')+'<div id="riders"></div></div><button id="engine" class="obj" aria-label="출발">'+pic('tr_engine')+'</button>';
  tip('같이 탈 친구를 골라요','누가 기차 탈까요?');
  data.riders=[];
  const car=$('.waiting');
  const depart=()=>{sound('train_horn');next();};
  $('#engine').onclick=depart;
  trayTools([['rabbit','rabbit','토끼'],['puppy','puppy','강아지'],['shark','shark','상어'],['penguin','penguin','펭귄'],['go','tr_engine','출발']],(id,b)=>{
    if(id==='go')return depart();
    data.riders.push(id);b.hidden=true;
    $('#riders').insertAdjacentHTML('beforeend',pic(id));combo(car);
    if(data.riders.length===3){speak('모두 탔어요! 칙칙폭폭 출발!');celebrate('출발!',next,1850);}
  },car);
}
function ride(data){
  const sea=data.to==='sea', snow=data.to==='snow';
  const bg=sea?'bg_sea':snow?'bg_land_winter':'bg_land';
  stage.innerHTML='<div class="trackWorld"><div class="distant" style="background-image:url(chars/'+bg+'.webp)"></div><div class="ridge"></div><div class="sleepers"></div><div class="grass"></div></div>'+
    '<div id="express"><div class="coach">'+pic('tr_car')+'<div id="riders">'+(data.riders.length?data.riders:['shark','rabbit']).map(id=>pic(id)).join('')+'</div></div>'+
    '<button id="engine" aria-label="기차 경적">'+pic('tr_engine')+mirror('penguin')+'</button><button id="steam" aria-label="연기">'+pic('fx_puff')+'</button></div>'+
    '<div id="explore"></div><input aria-label="기차 속도" type="range" min="0" max="4" step=".1" value="1.5" id="speed">';
  const engine=$('#engine'),steam=$('#steam'),speed=$('#speed'),train=$('#express');
  const track=[...$('.trackWorld').children];
  let target=1.5, motion=1.5, distance=0,found=0;
  const horn=()=>combo(engine,'train_horn');
  engine.onclick=horn; steam.onclick=()=>{combo(steam,'pop_big');burst(steam,'○',8);};
  on(speed,'input',()=>{target=+speed.value;});
  on(speed,'change',()=>sound('step_jump'));
  frame((dt,t)=>{
    motion+=(target-motion)*Math.min(1,dt*5);
    if(document.hidden)return;
    distance+=dt*motion*52;
    track.forEach((el,n)=>el.style.backgroundPositionX=(-distance*[.11,.44,1,1.66][n])+'px');
    train.style.transform='translateY('+Math.sin(t*.014)*motion*.76+'px)';
    steam.style.opacity=String(.6+.1*motion);
  });
  const hideouts=$('#explore');
  ['tr_tunnel','l_rock','l_bush'].forEach((id,i)=>{
    const b=document.createElement('button');b.setAttribute('aria-label',['터널','바위','수풀'][i]);
    b.className='hideout';b.innerHTML=pic(id);hideouts.append(b);
    let hide,dx=0,open=false;
    function reveal(){
      if(open){combo(b);return;}
      open=true; combo(b,'magic_sparkle'); burst(b,'✦');
      const pal=pick(['turtle','rabbit','puppy','penguin','shark','octo']);
      const face=document.createElement('span');face.className='peekFace';
      face.innerHTML=(i===0||Math.random()<.25)?mirror(pal):pic(pal);b.prepend(face);
      b.classList.add('peekOpen');
      found++;if(found%3===0){tip('어디로 갈까? 역으로 출발!','바다로 갈까요? 눈나라로 갈까요?');}
      else speak('어? 까꿍! 나도 여기 숨어 있었지롱!');
      hide=GameTimer.wait(2800,()=>{face.remove();b.classList.remove('peekOpen');open=false;});
    }
    b.onclick=reveal;
    on(b,'pointerdown',()=>dx=0);
    on(b,'pointermove',e=>{if(e.buttons&&!open&&++dx>3)reveal();});
  });
  tip('터널·바위·수풀 속에 누가 숨었지?','어디 숨었을까요?');
  trayTools([['horn','tr_engine','빵빵'],['echo','pk_camera','따라 해'],['slow','tr_stop','멈춰'],['go','tr_signal_green','출발'],['station','tr_station','도착']],(id,b)=>{
    if(id==='horn')horn();
    else if(id==='echo'){
      const head=$('#riders img')?.parentElement;
      if(store.get('mic')!=='1'){speak('까꿍 놀이해요');burst(head,'♫');return;}
      listen(b,'talk',buffer=>echo(buffer,[head]),()=>{tip('마이크 대신 경적을 눌러요');horn();});
    }else if(id==='station')next();
    else {speed.value=target=id==='slow'?0:3.6;sound('step_jump');}
  });
}
function destination(data){
  tip('다음은 어디로 갈까?','바다로 갈까요? 눈나라로 갈까요?');
  stage.innerHTML='<button class="obj port" aria-label="바다">'+pic('tr_sign_sea')+'</button><button class="obj snow" aria-label="눈나라">'+pic('tr_sign_snow')+'</button>';
  function route(id){
    data.to=id;sound('train_horn');speak(id==='sea'?'바다로 가요!':'눈나라로 가요!');celebrate(id==='sea'?'파란 바다로!':'눈나라로!',()=>next(),1380);
  }
  $('.port').onclick=()=>route('sea');$('.snow').onclick=()=>route('snow');
  trayTools([['again','tr_station','다시 타기']],next);
}
export default {
  id:'train',init:()=>({to:'land',riders:[]}),music:()=> 'toyhouse',
  steps:[['tr_station','승차'],['tr_engine','달려'],['tr_sign_sea','여행']],
  render(i,data){[board,ride,destination][i](data);}
};
