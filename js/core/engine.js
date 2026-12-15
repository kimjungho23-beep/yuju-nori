// One lifetime per step. A jump aborts its listeners, timers, frames and media.
import {sound, speak, quiet, newMusic, stopMedia, wake, musicButton} from './audio.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const pick = list => list[Math.floor(Math.random()*list.length)];
export const clamp = (n,lo,hi) => Math.max(lo,Math.min(hi,n));
export const store = {
  get(key, fallback='') { try { return localStorage.getItem('yj_'+key) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem('yj_'+key,value); return true; } catch { return false; } },
  list(key) { try { const v=JSON.parse(this.get(key,'[]')); return Array.isArray(v)?v:[]; } catch { return []; } }
};
export const pic = (id,cl='') => '<img draggable="false" alt="" class="'+cl+'" src="chars/'+id+'.webp">';
export const tool = (id,art,name,cl='') => '<button type="button" data-tool="'+id+'" class="tool '+cl+'" aria-label="'+name+'">'+(art.startsWith(':')?'<span>'+art.slice(1)+'</span>':pic(art))+'<b>'+name+'</b></button>';
export const mirror = (fallback='yuju') => '<yuju-mirror>'+pic(fallback)+'</yuju-mirror>';
export const stage=$('#stage'), tray=$('#tray'), bar=$('#stepBar'), play=$('#play');
export const state={game:null,step:-1,data:{}};
let controller=new AbortController(),skip=null;
export function on(target,event,fn,opts={}) {
  (typeof target==='string'?$(target):target).addEventListener(event,fn,{...opts,signal:controller.signal});
}
export const lifetime=()=>controller.signal;
export const GameTimer = {
  wait(ms, onComplete, {skippable=false}={}) {
    const scope=lifetime();
    function finish() {
      cancel(); if(!scope.aborted) onComplete();
    }
    function cancel() {
      scope.removeEventListener('abort',cancel); clearTimeout(handle);
      if(skip?.finish===finish){ skip=null; $('#skip').hidden=true; }
    }
    const handle=setTimeout(finish,ms);
    scope.addEventListener('abort',cancel,{once:true});
    if(skippable) {
      skip?.cancel();
      skip={start:performance.now(),finish,cancel}; $('#skip').hidden=false;
    }
    return cancel;
  },
  skip() { if(skip && performance.now()-skip.start>=450){skip.finish();return true;} return false; }
};
export function frame(fn) {
  let id=0,prev=performance.now();
  const scope=lifetime();
  function tick(now){ if(scope.aborted)return; id=requestAnimationFrame(tick); fn(Math.min(.06,(now-prev)/1000),now); prev=now; }
  id=requestAnimationFrame(tick);
  scope.addEventListener('abort',()=>cancelAnimationFrame(id),{once:true});
}
function clear() {
  combos=new WeakMap();
  document.querySelectorAll('.surprise').forEach(el=>el.classList.remove('surprise'));
  controller.abort(); controller=new AbortController();
  quiet(); stopMedia(); $('#fx').replaceChildren();
  stage.replaceChildren(); tray.replaceChildren(); $('#tip').textContent='';
  $('#listen').hidden=true; $('#caption').hidden=true;
}
export function tip(label, line) {
  $('#tip').textContent=label;
  if(line) speak(line);
}
export function jumpToStep(i) {
  const {game,data}=state;
  if(!game||!game.steps[i])return;
  clear(); state.step=i;
  play.dataset.game=game.id; play.dataset.step=i;
  stage.className=''; tray.className='';
  bar.replaceChildren();
  game.steps.forEach(([art,label],n)=>{
    const b=document.createElement('button');
    b.innerHTML=pic(art)+'<span>'+label+'</span>'; b.setAttribute('aria-label',label);
    b.setAttribute('aria-pressed',n===i); b.onclick=()=>jumpToStep(n); bar.append(b);
    if(n===i)bounce(b);
  });
  sound('step_jump'); newMusic(game.music(i));
  game.render(i,data);
}
export function start(game,step=0) {
  if(!$('#sleep').hidden||$('#parent').open)return;
  state.game=game; state.data=game.init(); $('#home').hidden=true;
  play.hidden=false; jumpToStep(step);
}
export function home() {
  clear(); state.game=null; state.data={}; state.step=-1;
  play.hidden=true; $('#home').hidden=false;
  newMusic('kids'); document.dispatchEvent(new Event('islandhome'));
}
export function next() { jumpToStep((state.step+1)%state.game.steps.length); }
export function celebrate(label,fn=next,ms=1750) {
  tip(label);sound('fanfare_short');burst(stage,'★',22);
  GameTimer.wait(ms,fn,{skippable:true});
}
export function bounce(el,scale=1.14) {
  if(!el?.isConnected)return;
  el.getAnimations().filter(a=>a.id==='boop').forEach(a=>a.cancel());
  el.animate([{scale:'1'},{scale:'1.08 .86'},{scale:String(scale)},{scale:'.96 1.05'},{scale:'1'}],
    {duration:400,easing:'ease-out',id:'boop'});
}
export function burst(el,mark='✦',n=8) {
  const r=el.getBoundingClientRect(); particles(r.left+r.width/2,r.top+r.height*.38,mark,n);
}
export function particles(x,y,mark,n=5) {
  const fx=$('#fx');
  while(fx.childElementCount+n>72)fx.firstChild.remove();
  for(let i=0;i<n;i++){
    const dot=document.createElement('i'), a=2*Math.PI*(i+Math.random()*.65)/n, radius=30+Math.random()*68;
    dot.textContent=mark; dot.style.cssText='left:'+x+'px;top:'+y+'px;color:'+pick(['#ffb637','#fb6085','#48d5d9','#fff','#ad74ff'])+';--x:'+radius*Math.cos(a)+'px;--y:'+(radius*Math.sin(a)-36)+'px';
    dot.onanimationend=()=>dot.remove();fx.append(dot);
  }
}
let combos=new WeakMap();
export function combo(el,fx='pop_soft') {
  let v=combos.get(el)||{count:0};
  v.reset?.(); v.count++;
  v.reset=GameTimer.wait(1500,()=>combos.delete(el));combos.set(el,v);
  if(v.count===5){
    combos.delete(el); bounce(el,1.32); sound(pick(['fart_cute','giggle_kid']));
    burst(el,pick(['♡','💦','★']),17); speak(pick(['꺼억! 아이, 시원해!','에취! 방울이 코에 닿았어요! 히히!']));
  }else if(v.count===3) {
    bounce(el,1.3); sound('giggle_char'); burst(el,'♥');
    el.classList.add('surprise'); GameTimer.wait(500,()=>el.classList.remove('surprise'));
  }else { bounce(el); sound(fx); }
  return v.count;
}
export function prank(el) {
  const obj=el?.closest?.('[data-prop],yuju-mirror,button') || $('.friend',stage) || stage;
  obj.animate([{rotate:'0deg'},{rotate:'-6deg'},{rotate:'6deg'},{rotate:'0deg'}],{duration:260});
  sound(pick(['boing_funny','fart_cute','giggle_char'])); burst(obj,'✧');
}
export function inside(el,e,pad=28){
  const r=el.getBoundingClientRect();
  return e.clientX>=r.left-pad&&e.clientX<=r.right+pad&&e.clientY>=r.top-pad&&e.clientY<=r.bottom+pad;
}
export function xy(el,e){
  const r=el.getBoundingClientRect();
  return [clamp((e.clientX-r.left)/r.width,0,1),clamp((e.clientY-r.top)/r.height,0,1)];
}
// Independent pen/touch captures. Cancel never scores or drops a tool.
export function gesture(el,{begin,move,end,cancel}) {
  if(typeof el==='string')el=$(el);
  let pid=null;
  on(el,'pointerdown',e=>{
    if(pid!==null||e.button>0)return;
    pid=e.pointerId; el.setPointerCapture(pid); begin?.(e);
  });
  on(el,'pointermove',e=>{if(e.pointerId===pid)move?.(e);});
  on(el,'pointerup',e=>{if(e.pointerId===pid){pid=null;end?.(e);}});
  function stop(e){if(pid!==null&&(!e||pid===e.pointerId)){pid=null;cancel?.();}}
  on(el,'pointercancel',stop); on(el,'lostpointercapture',stop);
  on(window,'blur',()=>stop());on(lifetime(),'abort',()=>stop(),{signal:undefined});
}
export function drag(button,target,apply) {
  let startAt,clone;
  const remove=()=>{clone?.remove();clone=null;};
  gesture(button,{
    begin(e){startAt=e;},
    move(e){
      if(!clone&&Math.hypot(startAt.clientX-e.clientX,startAt.clientY-e.clientY)<13)return;
      if(!clone){clone=button.cloneNode(true); clone.removeAttribute('id'); clone.className='carry'; $('#fx').append(clone);}
      clone.style.left=e.clientX+'px';clone.style.top=e.clientY+'px';
    },
    cancel:remove,
    end(e){
      const dragged=!!clone;remove();
      if(!dragged||inside(target,e))apply(e,dragged);
      else prank(document.elementFromPoint(e.clientX,e.clientY));
    }
  });
  button.onclick=e=>{if(e.detail===0)apply(e,false);};
  button.dataset.drag='1';
}
export function trayTools(items,fn,target) {
  tray.innerHTML=items.map(t=>tool(...t)).join('');
  for(const b of tray.children){
    const use=(e,moved)=>{bounce(b);fn(b.dataset.tool,b,e,moved);};
    if(target)drag(b,target,use);else b.onclick=use;
  }
}
const tapB=new Map();
document.addEventListener('pointerdown',e=>{
  if(e.button>0)return;
  wake();
  const b=e.target.closest('button');
  if(skip&&play.contains(e.target)&&!e.target.closest('header')&&!(state.game?.id==='party'&&e.target.closest('#tray,#water'))){
    GameTimer.skip(); e.preventDefault(); e.stopImmediatePropagation(); return;
  }
  if(b&&!b.disabled&&!b.dataset.drag)tapB.set(e.pointerId,{b});
  if(e.target===stage || e.target.closest('[data-prank]'))prank(e.target);
},true);
document.addEventListener('pointerup',e=>{
  const t=tapB.get(e.pointerId); tapB.delete(e.pointerId);
  if(t&&t.b.isConnected&&inside(t.b,e)&&!t.b.disabled)t.b.click();
},true);
document.addEventListener('pointercancel',e=>tapB.delete(e.pointerId),true);
window.addEventListener('blur',()=>tapB.clear());
// Consume native follow-up clicks, even when the target has just been replaced.
document.addEventListener('click',e=>{
  if(e.detail&&e.target.closest('button')){e.stopImmediatePropagation();e.preventDefault();}
},true);
document.addEventListener('contextmenu',e=>{if(!e.target.closest('dialog'))e.preventDefault();});
$('#back').onclick=home; $('#skip').onclick=()=>GameTimer.skip();
document.querySelectorAll('.musicBtn').forEach(musicButton);
