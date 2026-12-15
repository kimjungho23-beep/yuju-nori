// Only an explicit "talk" gesture retains samples. No disk storage or speaker loopback.
class Listener extends AudioWorkletProcessor {
  constructor(opts){
    super();
    this.talk=opts.processorOptions.mode==='talk';
    this.heard=false;this.pos=this.hot=this.silence=this.elapsed=0;
    if(this.talk)this.audio=new Float32Array(Math.floor(sampleRate*1.8));
  }
  process(inputs){
    const a=inputs[0][0]; if(!a)return true;
    this.elapsed+=a.length;
    if(this.elapsed<.14*sampleRate)return true;
    let sum=0;for(const v of a)sum+=v*v;
    const active=Math.sqrt(sum/a.length)>(this.talk?.018:.067);
    if(!this.talk){
      this.hot=active?this.hot+a.length:Math.max(0,this.hot-a.length);
      if(this.hot>.135*sampleRate){this.port.postMessage('blow');return false;}
      return true;
    }
    if(!this.heard){
      if(!active)return true;
      this.heard=true;this.port.postMessage('record');
    }
    const n=Math.min(a.length,this.audio.length-this.pos);
    this.audio.set(a.subarray(0,n),this.pos); this.pos+=n;
    this.silence=active?0:this.silence+n;
    if(this.pos===this.audio.length||this.silence>.35*sampleRate) {
      const out=this.audio.slice(0,this.pos);this.audio.fill(0);
      this.port.postMessage(out,[out.buffer]);return false;
    }
    return true;
  }
}
registerProcessor('yuju-listener',Listener);
