import {$,stage,tip,pic,mirror,combo,burst,bounce,gesture,xy,GameTimer,celebrate,next,pick,frame,on,store,trayTools,clamp} from '../core/engine.js';
import {sound,speak,note,listen,echo,wind,stopMic} from '../core/audio.js';

const colors=['#ff7fa1','#ff995e','#ffd05b','#b0dd47','#4bdeaa','#55bcff','#8988ff','#ed7bfc'];
const sea=['shark','penguin','whale','octo','crab','fish','dolphin','turtle'];
const forest=['rabbit','puppy','deer','raccoon','tiger','giraffe','rabbit','puppy'];
const songs=[[0,0,4,4,5,5,4,3,3,2,2,1,1,0],[2,1,0,1,2,2,2,1,1,1,2,4,4],[0,1,2,3,4,4,5,5,5,5,4]];
export default {
  id:'choir',music:()=>null,init:()=>({animals:pick([sea,forest]),song:0}),
  steps:[['mu_bar2','연주'],['bb_wand','버블'],['note_pink','합창']],
  render(i,data){
    const animals=data.animals;
    stage.innerHTML='<div id="chorus"></div><div id="sky"></div>';
    const sky=$('#sky'),band=$('#chorus'),keys=[];
    let seq=null, index=0,serial=0;
    function bubble(k){
      if(sky.childElementCount>=8)sky.firstChild.remove();
      const b=document.createElement('button');b.setAttribute('aria-label','화음 '+(k+1)); b.className='rhythm';
      const occupied=new Set(Array.from(sky.children,b=>+b.dataset.seat));
      let seat=k;
      while(occupied.has(seat))seat=(seat+3)%8;
      b.dataset.seat=seat;
      const x=(seat%2?10:2)+Math.floor(seat/2)*23;
      const y=(seat%2?52:4)+Math.random()*4;
      b.style.cssText='--bubble:'+colors[k]+';left:' + x + '%;bottom:-4%;';
      b.innerHTML=serial++%4===0?mirror(data.animals[k]):pic(['note_pink','note_blue','note_yellow','note_purple'][k%4]);
      sky.append(b);
      b.animate([{bottom:'-4%'},{bottom:y+'%'}],{duration:650,easing:'ease-out',fill:'forwards'});
      const pop=()=>{
        if(!b.isConnected)return;
        note(k,true);sound('pop_big',1,.23);burst(b,'♪');bounce(keys[k]);b.remove();
      };
      b.onclick=pop;
      GameTimer.wait(17000,()=>b.remove());
    }
    function mark(){
      keys.forEach((b,k)=>b.classList.toggle('lit',!!seq&&k===seq[index]));
    }
    for(let k=0;k<8;k++){
      const b=document.createElement('button');keys.push(b);
      b.innerHTML=pic(animals[k])+'<b>'+['도','레','미','파','솔','라','시','도'][k]+'</b>';
      b.style.setProperty('--note',colors[k]); b.setAttribute('aria-label','음표 '+(k+1));
      band.append(b);
      b.onclick=()=>{
        note(k);combo(b,'pop_soft');bubble(k);
        if(seq?.[index]===k){
          if(++index===seq.length){
            seq=null;burst(band,'♪',18);sound('fanfare_short');tip('한 번 더 해 볼까?','와! 정말 잘 쳤어요!');
          }mark();
        }
      };
    }
    if(i===0)tip('친구를 눌러 연주해요','실로폰으로 연주해요!');
    if(i===1){
      [0,3,5,7].forEach(bubble);tip('방울 속에는 어떤 소리가 날까?','방울이 많아졌어요! 이제 톡톡 터뜨려요!');
      wind(()=>[1,4,6].forEach(bubble));
    }
    if(i===2)tip('지휘봉을 톡! 목소리를 따라 해요','동물 친구 목소리로 노래해요!');
    trayTools([['star','ic_star','작은 별'],['play','bb_wand','방울'],['lead','sh_wand','지휘자'],['other','note_pink','다른 곡'],['friends','l_bush','친구']],(id,b)=>{
      if(id==='friends'){
        data.animals=data.animals===sea?forest:sea;
        keys.forEach((b,j)=>$('img',b).src='chars/'+data.animals[j]+'.webp');sound('magic_sparkle');
      }else if(id==='play'){[1,4,6].forEach(bubble); sound('bubble_rub');}
      else if(id==='lead'){
        const alternate=()=>{
          tip('반짝이는 친구를 따라 해 봐!','잘 듣고 따라 해요!');
          seq=pick([[0,4,2],[2,1,0],[3,4,5]]);index=0;mark();
          seq.forEach((n,j)=>GameTimer.wait(300+j*400,()=>{note(n);bounce(keys[n],1.22);}));
        };
        if(store.get('mic')!=='1')alternate();
        else listen(b,'talk',buffer=>{tip('유주 목소리 합창단!');echo(buffer,[keys[2],keys[4],keys[6]]);},alternate);
      }else{
        data.song=id==='star'?0:(data.song+1)%songs.length;
        seq=songs[data.song];index=0;mark();sound('step_jump');tip('반짝이는 친구와 같이 연주해!','반짝이는 친구를 눌러요!');
      }
    });
  }
};
