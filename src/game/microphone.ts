export interface BreathCallbacks { onStart:()=>void; onEnd:()=>void; onLevel:(level:number)=>void; onError:(message:string)=>void }
/** A local audio envelope detector, never a recorder or a measure of physical airflow. */
export class BreathInput {
  private stream?:MediaStream;private context?:AudioContext;private raf=0;private stopped=false;
  private active=false;private enabled=false;private noise=.008;private above=0;private quiet=0;private last=0;
  constructor(private callbacks:BreathCallbacks){}
  setEnabled(enabled:boolean){this.enabled=enabled;if(!enabled)this.cancel();}
  cancel(){this.active=false;this.above=0;this.quiet=0;this.callbacks.onLevel(0);}
  async start(){
    if(!navigator.mediaDevices?.getUserMedia)throw new Error('这个页面无法使用麦克风。手机需要通过 HTTPS 打开，也可以继续长按吹泡泡。');
    this.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false});
    if(this.stopped){this.stream.getTracks().forEach(t=>t.stop());return;}
    this.context=new AudioContext();await this.context.resume();
    const source=this.context.createMediaStreamSource(this.stream);const analyser=this.context.createAnalyser();
    analyser.fftSize=1024;source.connect(analyser);const samples=new Float32Array(analyser.fftSize);const calibration=performance.now()+900;
    this.stream.getTracks().forEach(t=>t.onended=()=>{if(!this.stopped){this.callbacks.onError('麦克风已断开，可以重新开启，或改用长按。');this.stop();}});
    const tick=(now:number)=>{
      if(this.stopped)return;
      const dt=Math.min((now-(this.last||now))/1000,.1);this.last=now;
      analyser.getFloatTimeDomainData(samples);let sum=0;for(const s of samples)sum+=s*s;
      const rms=Math.sqrt(sum/samples.length);
      if(now<calibration){this.noise=this.noise*.93+rms*.07;}
      const threshold=Math.max(.018,this.noise*3.2);
      this.callbacks.onLevel(Math.min(rms/(threshold*2.5),1));
      if(this.enabled && now>=calibration){
        if(rms>threshold){this.above+=dt;this.quiet=0;if(!this.active&&this.above>.12){this.active=true;this.callbacks.onStart();}}
        else {this.above=0;if(this.active){this.quiet+=dt;if(this.quiet>.35){this.active=false;this.quiet=0;this.callbacks.onEnd();}}}
      }
      this.raf=requestAnimationFrame(tick);
    };this.raf=requestAnimationFrame(tick);
  }
  stop(){if(this.stopped)return;this.stopped=true;cancelAnimationFrame(this.raf);this.cancel();this.stream?.getTracks().forEach(t=>t.stop());void this.context?.close().catch(()=>{});}
}
