import {$,stage,tray,tip,pic,combo,burst,bounce,gesture,xy,drag,trayTools,GameTimer,celebrate,next,pick,store,lifetime,home,jumpToStep,inside,prank} from '../core/engine.js';
import {sound,speak} from '../core/audio.js';
const pals=['rabbit','puppy','shark','penguin','whale','tiger','giraffe','deer','dolphin','octo','turtle'];
const src=id=>'chars/'+id+'.webp';
const shades=['#fd6c80','#ffbf39','#56cc9c','#42bafa','#ae7cfd'];
export const visitors=[];
function shuffle(list){
  for(let i=list.length-1;i;i--){const j=Math.floor((i+1)*Math.random());[list[i],list[j]]=[list[j],list[i]];}
  return list;
}
function shadow(d){
  tip('누구 그림자일까?','그림자랑 똑같은 친구를 찾아요!');
  stage.innerHTML='<button class="friend shade" aria-label="그림자">'+pic(d.id)+'</button>';
  const target=$('.shade');
  const pool=shuffle(pals.filter(p=>p!==d.id));
  const group=shuffle([d.id,...pool.slice(0,2)]);
  let missed=0;
  function help(){target.classList.add('hint');bounce(target);sound('magic_sparkle'); $('[data-tool="'+d.id+'"]').classList.add('invite');}
  target.onclick=help;
  trayTools(group.map((p,i)=>[p,p,['하나','둘','셋'][i]]),(id,b)=>{
    if(id!==d.id){combo(b,'boing_funny');if(++missed>=2)help();return;}
    d.photo=null;target.classList.add('found');celebrate('맞았다! 퍼즐도 만들어 볼까?');
  },target);
}
function fromImage(url,fn){
  const img=new Image(),signal=lifetime();
  img.onload=()=>{if(!signal.aborted)fn(img);};
  img.onerror=()=>{if(!signal.aborted)tip('다른 친구를 골라요');};
  img.src=url;
}
function printFit(c,img,size){
  const ratio=Math.min(size/img.naturalWidth,size/img.naturalHeight);
  const w=img.naturalWidth*ratio,h=img.naturalHeight*ratio;
  c.drawImage(img,(size-w)/2,(size-h)/2,w,h);
}
function line(ctx,x,y,u,v,bump){
  const dx=u-x,dy=v-y;
  const point=(t,k=0)=>[x+t*dx-k*bump*dy,y+t*dy+k*bump*dx];
  ctx.lineTo(...point(.36)); if(bump)ctx.bezierCurveTo(...point(.19,.25),...point(.81,.25),...point(.64));
  ctx.lineTo(u,v);
}
function drawPiece(image,k,cols){
  const size=480, w=size/cols,h=size/2, col=k%cols,row=Math.floor(k/cols),x=w*col,y=h*row;
  const c=document.createElement('canvas');c.width=w+112;c.height=h+112;
  const g=c.getContext('2d');g.translate(56-x,56-y);
  const flip=(a,b)=>(a+b)%2?1:-1;
  const j=store.get('shape')==='square'?0:1;
  g.beginPath();g.moveTo(x,y);
  line(g,x,y,x+w,y,row?j*flip(col,row):0);
  line(g,x+w,y,x+w,y+h,col===cols-1?0:j*flip(col,row));
  line(g,x+w,y+h,x,y+h,row?0:-j*flip(col,row+1));
  line(g,x,y+h,x,y,col?-j*flip(col-1,row):0);
  g.closePath();g.clip();g.fillStyle='#fffcef';g.fillRect(0,0,size,size);
  printFit(g,image,size);g.strokeStyle='#83b3de';g.lineWidth=5;g.stroke();
  return c;
}
function puzzle(d){
  stage.innerHTML='<div id="puzzle"></div><div class="parts"></div>';
  const board=$('#puzzle'),parts=$('.parts');
  const cols=d.count/2;
  tip('조각을 끌거나 톡!','반짝이는 자리에 맞는 조각을 골라요!');
  const photos=store.list('photos').map(p=>p?.src).filter(src=>/^data:image\/(jpeg|png|webp);base64,/.test(src));
  const items=[['friend','gift','다른 친구'],['count','ic_puzzle',cols===2?'여섯 조각':'네 조각'],['skip','ic_draw','칠하기']];
  if(photos.length)items.splice(1,0,['photo','pk_camera','내 사진']);
  trayTools(items,id=>{
    if(id==='skip')return next();
    if(id==='photo'){d.photo=photos[(photos.indexOf(d.photo)+1)%photos.length];}
    if(id==='friend'){d.id=pick(pals.filter(x=>x!==d.id));d.photo=null;d.art=null;}
    if(id==='count'){d.count=cols===2?6:4;store.set('pieces',d.count);}
    jumpToStep(1);
  });
  fromImage(d.photo||src(d.id),img=>{
    const order=shuffle(Array.from({length:d.count},(_,i)=>i));
    const slots=[];
    for(let k=0;k<d.count;k++){
      const s=document.createElement('div'); s.className='slot';
      const c=drawPiece(img,k,cols);s.append(c);
      s.style.cssText='left:'+100*(k%cols)/cols+'%;top:'+50*Math.floor(k/cols)+'%;width:'+100/cols+'%;';
      c.style.width=(100+112*100/(480/cols))+'%';slots.push(s);board.append(s);
    }
    let count=0;
    function offer(){
      parts.replaceChildren();
      if(count===order.length){
        store.set('v72_solved',(+store.get('v72_solved',0)||0)+1);
        return celebrate('퍼즐 완성! 마법을 부려 볼까?');
      }
      const choices=shuffle(order.slice(count,count+2));slots[order[count]].classList.add('goal');
      for(const k of choices){
        const piece=document.createElement('button');piece.className='piece';
        piece.setAttribute('aria-label','퍼즐 조각 '+(k+1));piece.dataset.k=k;
        piece.append(drawPiece(img,k,cols));parts.append(piece);
        let moving=false;
        function put(){
          const slot=slots[k];
          if(slot.classList.contains('put'))return;
          slot.className='slot put';burst(slot);sound('magic_sparkle');
          const ix=order.indexOf(k);[order[ix],order[count]]=[order[count],order[ix]];
          count++;offer();
        }
        piece.dataset.drag='1';piece.onclick=put;
        function reset(){piece.style.transform='';piece.style.zIndex='';}
        gesture(piece,{
          begin:()=>{moving=false;},
          move:e=>{
            reset();const r=piece.getBoundingClientRect();
            const dx=e.clientX-r.x-r.width/2,dy=e.clientY-r.y-r.height/2;
            if(Math.hypot(dx,dy)>15)moving=true;
            if(moving){piece.style.transform='translate('+dx+'px,'+dy+'px) scale(1.1)';piece.style.zIndex='10';}
          },cancel:reset,
          end:e=>{reset();if(!moving||inside(slots[k],e))put();else{prank(piece);bounce(slots[k]);}}
        });
      }
    }
    offer();
  });
}
function paint(d){
  tip('색칠하고 마법을 걸어 봐!','그림 그려요');
  stage.innerHTML='<div id="easel"><canvas id="art" width="480" height="480" aria-label="친구 색칠하기"></canvas><canvas id="foil" width="480" height="480" hidden></canvas></div><div id="swatches"></div><button id="alive" class="invite">살아나라!</button>';
  const cv=$('#art'), foil=$('#foil'), c=cv.getContext('2d',{willReadFrequently:true}), f=foil.getContext('2d',{willReadFrequently:true});
  let mode='magic',color=0,ready=false,last,pitch=0,recent=0;
  const undo=[];
  function load(img){
    c.clearRect(0,0,480,480);printFit(c,img,480);ready=true;d.art=cv.toDataURL('image/webp',.94);
  }
  fromImage(d.art||src(d.id),load);
  function choose(k){
    color=k;mode='magic';foil.hidden=true;
    [...$('#swatches').children].forEach((b,j)=>b.classList.toggle('chosen',k===j));
    sound('pop_soft');
  }
  shades.forEach((s,k)=>{
    const b=document.createElement('button');b.style.background=s;b.setAttribute('aria-label',['분홍','노랑','초록','파랑','보라'][k]);
    b.onclick=()=>choose(k);$('#swatches').append(b);
  });
  $('#swatches').firstChild.classList.add('chosen');
  function save(){
    const source=foil.hidden?cv:document.createElement('canvas');
    if(!foil.hidden){
      source.width=source.height=480;
      const x=source.getContext('2d');x.drawImage(cv,0,0);x.drawImage(foil,0,0);
    }
    d.art=source.toDataURL('image/webp',.94);
  }
  function draw(e,begin){
    if(!ready)return;
    const [x,y]=xy(cv,e).map(v=>v*480);
    if(begin){
      last=[x,y];undo.push([c.getImageData(0,0,480,480),foil.hidden?null:f.getImageData(0,0,480,480)]);if(undo.length>8)undo.shift();
    }
    const g=mode==='scratch'?f:c;
    g.save();g.globalCompositeOperation=mode==='scratch'?'destination-out':'source-atop';
    if(mode==='stamp'){
      if(begin||Math.hypot(x-last[0],y-last[1])>53){
        g.fillStyle=shades[color];g.font='bold 74px sans-serif';g.textAlign='center';g.fillText(pick(['★','♥','✿']),x,y+26);
        last=[x,y];
      }
    }else{
      g.globalAlpha=mode==='scratch'?1:.78;g.strokeStyle=mode==='rainbow'?shades[Math.floor(pitch++/4)%shades.length]:shades[color];
      g.lineWidth=mode==='scratch'?76:32;g.lineCap='round';g.beginPath();g.moveTo(...last);g.lineTo(x+.01,y+.01);g.stroke();last=[x,y];
    }
    g.restore();const snd=store.get('drawsnd','bubble');
    if(snd!=='off'&&e.timeStamp-recent>190){recent=e.timeStamp;sound(({bell:'magic_sparkle',scratch:'bubble_rub'})[snd]||'pop_soft',1,.22);}
  }
  gesture($('#easel'),{begin:e=>draw(e,true),move:e=>draw(e,false),end:save,cancel:save});
  trayTools([['rainbow','st_rainbow','무지개'],['stamp','ic_star','도장'],['scratch','sh_wand','긁기'],['undo',':↶','한 번 뒤'],['clear','st_cloud','다시']],(what,b)=>{
    if(!ready)return;
    sound('step_jump');
    if(what==='undo'){
      const prev=undo.pop();if(prev){c.putImageData(prev[0],0,0);foil.hidden=!prev[1];if(prev[1])f.putImageData(prev[1],0,0);mode=prev[1]?'scratch':'magic';save();}return;
    }
    if(what==='clear'){foil.hidden=true;mode='magic';undo.length=0;ready=false;fromImage(src(d.id),load);return;}
    mode=what;foil.hidden=mode!=='scratch';
    if(mode==='scratch'){
      f.clearRect(0,0,480,480);f.drawImage(cv,0,0);
      f.save();f.globalCompositeOperation='source-in';const g=f.createLinearGradient(0,0,480,480);
      shades.forEach((s,k)=>g.addColorStop(k/4,s));f.fillStyle=g;f.fillRect(0,0,480,480);f.restore();
      tip('쓱쓱 긁으면 친구가 짠!','쓱쓱 문질러요!');
    }else tip(mode==='stamp'?'별과 하트를 콕콕!':'무지개를 그려요!');
    [...tray.children].forEach(t=>t.classList.toggle('chosen',t===b));
  });
  $('#alive').onclick=()=>{
    if(!ready)return;
    ready=false;save();
    visitors.push({id:d.id,image:d.art});if(visitors.length>3)visitors.shift();
    $('#easel').classList.add('dance');celebrate('유주 친구가 춤을 춰요!',home,2300);
  };
}
export default {
  id:'magic',music:i=>i===2?'lofi':'fairy',init:()=>({id:pick(pals),count:store.get('pieces')==='6'?6:4}),
  steps:[['ic_shadow','그림자'],['ic_puzzle','퍼즐'],['ic_draw','색칠']],
  render(i,d){[shadow,puzzle,paint][i](d);}
};
