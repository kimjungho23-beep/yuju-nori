import {$,store,bounce,GameTimer,lifetime} from './engine.js';

// MP3 effects are mixed with a bounded pool. Only use the oscillator if decoding fails.
export const effects='pop_soft pop_big water_splash bubble_rub crunch_bite slurp_drink fire_breath freeze_ice giggle_kid giggle_char boing_funny fart_cute train_horn magic_sparkle fanfare_short step_jump'.split(' ');
const clips=new Map(), pool=new Set();
let context, generation=0, captionCancel, music, desired='kids', unlocked=false, playing=false;
const voice=new Audio();
const volume=()=>Math.min(.5,Math.max(0,+store.get('bgmvol','.12')||.12));
const enabled=()=>store.get('music','1')==='1';
function syncMusic(){
  if(!unlocked)return;
  if(!desired||!enabled()||document.hidden||media||!$('#sleep').hidden){music?.pause();return;}
  if(music?.dataset.name!==desired){
    music?.pause(); music=new Audio('music/'+desired+'.mp3'); music.loop=true; music.dataset.name=desired;
  }
  music.volume=volume()*(playing?.34:1);
  if(music.paused)music.play().catch(()=>{});
}
export function newMusic(name){desired=name;syncMusic();}
export function musicButton(el){
  el.textContent=enabled()?'♫':'♩'; el.classList.toggle('muted',!enabled());
  el.setAttribute('aria-pressed',enabled()); el.title=enabled()?'배경음악 끄기':'배경음악 켜기';
  el.onclick=()=>{store.set('music',enabled()?'0':'1');document.querySelectorAll('.musicBtn').forEach(musicButton);syncMusic();sound('pop_soft');};
}
function clip(id){
  if(!clips.has(id))clips.set(id,fetch('assets/sfx/'+id+'.mp3').then(r=>{
    if(!r.ok)throw Error('missing');return r.arrayBuffer();
  }).then(buf=>context.decodeAudioData(buf)).catch(()=>null));
  return clips.get(id);
}
export function wake(){
  if(!unlocked){
    unlocked=true;
    const AC=window.AudioContext||window.webkitAudioContext;
    if(AC){context=new AC();effects.forEach(clip);}
    syncMusic();
  }
  if(context?.state==='suspended'&&!document.hidden)context.resume().catch(()=>{});
}
function emit(buffer,rate,level,delay,done){
  const ctx=context;if(!ctx||document.hidden)return;
  if(pool.size>=12){const first=pool.values().next().value; first.stop();pool.delete(first);}
  const gain=ctx.createGain(), t=ctx.currentTime+delay;
  const src=buffer?ctx.createBufferSource():ctx.createOscillator();
  if(buffer){src.buffer=buffer;src.playbackRate.value=rate;}
  else {src.frequency.value=490*rate;gain.gain.exponentialRampToValueAtTime(.0001,t+.14);}
  gain.gain.setValueAtTime(level,t);
  src.connect(gain);gain.connect(ctx.destination);
  pool.add(src);src.onended=()=>{pool.delete(src);src.disconnect();gain.disconnect();done?.();};
  src.start(t); if(!buffer)src.stop(t+.15);
  return src;
}
export function sound(id,rate=1,level=.42,delay=0){
  if(!context||document.hidden)return;
  const gen=generation;
  clip(id).then(b=>{if(gen===generation)emit(b,rate,level,delay);});
}
export function note(n,chord=false,delay=0){
  const third=[4,3,3,4,4,3,3,4][n]||4;
  (chord?[0,third,7]:[0]).forEach((delta,i)=>sound('magic_sparkle',.355*2**(([0,2,4,5,7,9,11,12][n]+delta)/12),chord?.19:.36,delay+i*.045));
}
export function hash(t){
  let h=0x811c9dc5;
  for(let i=0;i<t.length;i++){h^=t.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0;}
  return h.toString(16).padStart(8,'0');
}
const pack=window.VOICE_PACK, lines=new Set((pack?.h||'').split(' '));
let voiceId=0;
function hush(){voiceId++;voice.pause(); voice.onended=voice.onerror=null;playing=false;captionCancel?.();$('#caption').hidden=true;syncMusic();}
export function speak(line){
  hush(); if(!unlocked||document.hidden||!line||store.get('guides','1')==='0')return;
  const id=voiceId, h=hash(line);
  const end=()=>{if(voiceId===id){playing=false;syncMusic();}};
  const caption=()=>{if(voiceId!==id)return;end(); $('#caption').textContent=line; $('#caption').hidden=false;
    captionCancel=GameTimer.wait(2600,()=>$('#caption').hidden=true);};
  if(!lines.has(h)){caption();return;}
  playing=true;syncMusic();
  voice.src='voice/'+pack.id+'/'+h+'.'+pack.ext;
  voice.playbackRate=({'.8':.95,'.9':1.1,'1':1.25})[store.get('rate','.9')]||1.1;
  voice.onended=end;voice.onerror=caption;voice.play().catch(caption);
}
export function quiet(){
  hush();generation++;
  for(const s of pool){s.onended=null;s.stop();s.disconnect();}
  pool.clear();
}
let camera=null,camPromise=null,camEpoch=0;
export function closeCam(){
  camEpoch++; camera?.getTracks().forEach(t=>t.stop()); camera=camPromise=null;
  document.querySelectorAll('yuju-mirror video').forEach(v=>v.remove());
}
class YujuMirror extends HTMLElement {
  connectedCallback(){this.open();}
  disconnectedCallback(){
    this.querySelector('video')?.remove();
    if(!document.querySelector('yuju-mirror'))closeCam();
  }
  async open(){
    if(store.get('cam','0')!=='1'||document.hidden||this.querySelector('video'))return;
    const epoch=camEpoch;
    try{
      const stream=await(camPromise??=navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640}},audio:false}));
      if(epoch!==camEpoch){stream.getTracks().forEach(t=>t.stop());return;}
      camera=stream;
      if(!this.isConnected||this.querySelector('video'))return;
      const v=document.createElement('video'); v.muted=true;v.playsInline=true;v.autoplay=true;this.append(v);
      v.srcObject=stream;await v.play();
    }catch{if(camEpoch===epoch){this.dataset.error='1';camPromise=null;}}
  }
}
customElements.define('yuju-mirror',YujuMirror);
let media=null, worklet;
export function stopMic(){
  const m=media;media=null;
  if(!m)return;
  m.cancel?.();m.src?.disconnect();m.node?.disconnect();m.stream?.getTracks().forEach(t=>t.stop());
  if(m.node){m.node.port.onmessage=null;m.node.port.close();}
  if(m.button.isConnected){m.button.classList.remove('hearing');m.button.setAttribute('aria-pressed','false');m.button.replaceChildren(...m.initial);}
  syncMusic();
}
export function stopMedia(){stopMic(); closeCam();}
export async function listen(button, mode, done, denied) {
  if(media){stopMic();return;}
  if(!context||!navigator.mediaDevices?.getUserMedia||!context.audioWorklet||store.get('mic','0')!=='1'||document.hidden){
    denied();return;
  }
  quiet();
  const m=media={button,initial:Array.from(button.childNodes)};
  button.classList.add('hearing');button.textContent='듣는 중…';button.setAttribute('aria-pressed','true');syncMusic();
  m.cancel=GameTimer.wait(8200,()=>{if(media===m){stopMic();denied();}});
  try {
    await(worklet??=context.audioWorklet.addModule(new URL('./mic.js',import.meta.url)));
    if(media!==m)return;
    const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:mode!=='wind',autoGainControl:false},video:false});
    if(media!==m){stream.getTracks().forEach(t=>t.stop());return;}
    m.stream=stream; m.src=context.createMediaStreamSource(stream);
    m.node=new AudioWorkletNode(context,'yuju-listener',{numberOfOutputs:0,processorOptions:{mode}});
    m.node.port.onmessage=({data})=>{
      if(media!==m)return;
      if(data==='record'){button.textContent='말해 봐!';return;}
      stopMic();
      if(mode==='wind'){done();return;}
      const buffer=context.createBuffer(1,data.length,context.sampleRate);buffer.copyToChannel(data,0);
      data.fill(0);
      done(buffer);
    };
    m.src.connect(m.node);
  } catch{if(media===m){stopMic();denied();}}
}
export function echo(buffer,cast) {
  const signal=lifetime();
  function turn(i){
    if(signal.aborted||document.hidden||!cast[i]?.isConnected)return;
    const who=cast[i]; who.classList.add('singing');bounce(who);
    emit(buffer,1.32,.94,0,()=>{who.classList.remove('singing');turn(i+1);});
  }
  turn(0);
}
export function wind(done){
  const b=$('#listen');
  b.hidden=store.get('mic','0')!=='1'; b.textContent='후~ 불기';
  b.onclick=()=>listen(b,'wind',done,()=>{$('#tip').textContent='손으로 톡 눌러도 돼요!';});
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){stopMedia();quiet();context?.suspend().catch(()=>{});}
  else { if(unlocked)wake();syncMusic();document.querySelectorAll('yuju-mirror').forEach(el=>el.open()); }
});
window.addEventListener('pagehide',()=>{stopMedia();quiet();music?.pause();});
