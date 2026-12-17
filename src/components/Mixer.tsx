import { useEffect, useId, useRef, useState, type ReactNode, type CSSProperties } from 'react';
import type { Recipe, Variant } from '../types';
import { Icon } from '../Icon';
import { BottleArt, BottleFront, BottleMouth, Funnel, HangingTag } from './Props';
import { ART_GRID } from '../art';
import { RANDOM_RECIPE } from '../catalog';
import { PixelScrollbar } from './PixelScrollbar';
import { scrollByPixels } from '../compat';
import { ArtImage } from './Artwork';

type MixerPhase='choose'|'pouring'|'withdrawing'|'closing'|'filled';
export interface MixerProps {
  current: Recipe;
  catalog: Recipe[];
  onPrepare: (recipe: Recipe) => Promise<Recipe>;
  onUse: (recipe: Recipe) => void;
  onClose: () => void;
  custom?: {
    draft?: {id:string; src:string; start:number; generate:()=>Promise<Recipe>; requestStart:()=>void};
    controls: ReactNode;
    overlay?: ReactNode;
    onBusyChange: (busy:boolean)=>void;
    onSave: (recipe:Recipe,variant:Variant)=>void;
  };
  onDropFile?: (file:File)=>void;
  showRandom?:boolean;
}
const delay=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
const MIXER_TIMING={withdraw:560,close:900,settle:350};
function PixelPour({src,source}:{src:string;source:DOMRect}){
  const canvas=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const el=canvas.current;if(!el)return;let raf=0,stopped=false;
    const image=new Image();
    const start=()=>{
      if(stopped)return;const width=el.clientWidth,height=el.clientHeight,p=3;
      el.width=Math.ceil(width/p);el.height=Math.ceil(height/p);const ctx=el.getContext('2d');if(!ctx)return;
      const sampler=document.createElement('canvas');sampler.width=sampler.height=10;
      const sample=sampler.getContext('2d')!;
      let pixels:Uint8ClampedArray|undefined;
      try{sample.drawImage(image,0,0,10,10);pixels=sample.getImageData(0,0,10,10).data;}catch{/* Cross-origin recipe thumbnails can fall back to the fixed palette. */}
      const stage=el.parentElement!,bounds=stage.getBoundingClientRect();
      const card=source;
      const funnel=stage.querySelector('.funnel')!.getBoundingClientRect();
      const mouth=stage.querySelector('.bottle-mouth')!.getBoundingClientRect();
      const fx=funnel.left-bounds.left+funnel.width*ART_GRID.funnel.outletX/ART_GRID.funnel.width;
      const fy=funnel.top-bounds.top+funnel.height*.1,my=mouth.top-bounds.top;
      const palette=['#dfc2f8','#7cc4ff','#858edd','#67b4be','#95d3c2','#feffff'];
      const started=performance.now();
      const tick=(now:number)=>{
        if(stopped)return;ctx.clearRect(0,0,el.width,el.height);ctx.imageSmoothingEnabled=false;
        const elapsed=(now-started)/1000;
        for(let i=0;i<100;i++){
          const t=Math.min(1,Math.max(0,(elapsed-(i%10)*.025)/1.5));
          const col=i%10,row=Math.floor(i/10),ix=i*4;
          if(t===1)continue;if(pixels&&pixels[ix+3]<80)continue;
          const sx=card.left-bounds.left+(col+.5)*card.width/10,sy=card.top-bounds.top+(row+.5)*card.height/10;
          let x:number,y:number;
          if(t<.55){const a=t/.55,e=a*a;x=sx+(fx-sx)*e+Math.sin(a*Math.PI)*(col-5)*2;y=sy+(fy-sy)*e;}
          else if(t<.75){const a=(t-.55)/.2;x=fx+(col-5)*.7*(1-a);y=fy+a*(my-fy);}
          else{const a=(t-.75)/.25;x=fx+(col-5)*a;y=my+a*40;}
          ctx.fillStyle=pixels?`rgb(${pixels[ix]},${pixels[ix+1]},${pixels[ix+2]})`:palette[i%palette.length];
          ctx.globalAlpha=t>.86?(1-t)/.14:1;ctx.fillRect(Math.round(x/p),Math.round(y/p),2,2);
        }
        ctx.globalAlpha=1;if(elapsed<2)raf=requestAnimationFrame(tick);
      };raf=requestAnimationFrame(tick);
    };
    image.onload=start;image.onerror=start;image.src=src;
    return()=>{stopped=true;cancelAnimationFrame(raf);};
  },[src,source]);
  return <canvas className="pour-particles" ref={canvas} aria-hidden="true"/>;
}


export function Mixer({current,catalog,onPrepare,onUse,onClose,custom,onDropFile,showRandom=true}:MixerProps){
  const [phase,setPhase]=useState<MixerPhase>('choose'),[result,setResult]=useState<Recipe>();
  const [error,setError]=useState(''),[pouring,setPouring]=useState<{src:string;source:DOMRect;id:string}>();
  const back=useRef<HTMLButtonElement>(null),ingredient=useRef<HTMLButtonElement>(null),pool=useRef<HTMLDivElement>(null);
  const poolId=useId();
  const alive=useRef(true),working=useRef(false);
  const mixing=phase==='pouring'||phase==='withdrawing'||phase==='closing';
  const choices=showRandom?[RANDOM_RECIPE,...catalog]:catalog;
  const bottleOpen=phase==='choose'||phase==='pouring'||phase==='withdrawing';
  useEffect(()=>{back.current?.focus();return()=>{alive.current=false;};},[]);
  useEffect(()=>{custom?.onBusyChange(mixing);},[mixing]);
  const pour=async(r:Recipe|undefined,element:HTMLElement)=>{
    if(working.current)return;
    working.current=true;setError('');setResult(undefined);
    const isCustom=!r,src=r?r.variants[r.variants.length-1].url:custom!.draft!.src;
    const image=element.querySelector('img')||element;
    setPouring({src,source:image.getBoundingClientRect(),id:r?.id||'custom'});setPhase('pouring');
    try{
      const [prepared]=await Promise.all([r?onPrepare(r):custom!.draft!.generate(),delay(2000)]);
      if(!alive.current)return;
      setResult(prepared);setPhase('withdrawing');await delay(MIXER_TIMING.withdraw);
      if(!alive.current)return;
      setPhase('closing');await delay(MIXER_TIMING.close+MIXER_TIMING.settle);
      if(!alive.current)return;
      setPhase('filled');
      if(!isCustom)onUse(prepared);
    }catch(e){if(alive.current){setError(e instanceof Error?e.message:'装瓶失败，请重试。');setPhase('choose');}}
    finally{working.current=false;}
  };
  useEffect(()=>{
    setPhase('choose');setResult(undefined);setError('');
    if(custom?.draft?.start&&ingredient.current)void pour(undefined,ingredient.current);
  },[custom?.draft?.id,custom?.draft?.start]);
  return <section className={`mixer-screen mixer-${phase}`} aria-label="装瓶场景" data-testid="mixer"
    style={{'--withdraw-duration':`${MIXER_TIMING.withdraw}ms`,'--cap-close-duration':`${MIXER_TIMING.close}ms`} as CSSProperties}
    onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(onDropFile&&!mixing&&e.dataTransfer.files[0])onDropFile(e.dataTransfer.files[0]);}}>
    <header className="mixer-header"><button ref={back} className="pixel-button glass" onClick={onClose}><Icon name="back"/>回海里</button><h1>泡泡水</h1><span aria-hidden="true"/></header>
    <div className="mixer-stage">
      {custom?.draft?<button ref={ingredient} className={`ingredient-card ${mixing?'dissolving':''}`} aria-label="投入图片" disabled={mixing||phase==='filled'} onClick={()=>custom.draft!.requestStart()}>
        <ArtImage src={custom.draft.src} alt="待投入的原图" draggable="false"/>
      </button>:<div className="preset-picker">
        <button className="icon-button preset-prev" aria-label="向左查看图案" disabled={mixing} onClick={()=>scrollByPixels(pool.current,-180)}><Icon name="back"/></button>
        <div id={poolId} ref={pool} className={`preset-pool ${choices.length<=3?'few-presets':''}`} aria-label="选择泡泡图案">{choices.map((r,i)=><button key={r.id} className={`preset-bubble ${mixing&&pouring?.id===r.id?'dissolving':''}`} style={{'--float-delay':`${i*-.7}s`} as CSSProperties}
          disabled={mixing} aria-label={`选择${r.name}`} aria-pressed={current.id===r.id} onClick={e=>void pour(r,e.currentTarget)}>
          <ArtImage src={r.variants[r.variants.length-1].url} alt="" draggable="false"/><span>{r.name}</span>
        </button>)}{choices.length===0&&<p className="empty-recipes">还没有自己的泡泡水</p>}</div>
        <button className="icon-button preset-next" aria-label="向右查看图案" disabled={mixing} onClick={()=>scrollByPixels(pool.current,180)}><Icon name="forward"/></button>
        <PixelScrollbar target={pool} contentKey={choices.map(r=>r.id).join(',')} disabled={mixing}/>
      </div>}
      {!custom?.draft&&phase==='choose'&&catalog.length>0&&<p className="mixer-prompt">点一个泡泡装瓶</p>}
      <div className="funnel" aria-hidden="true"><Funnel/></div>
      <button className="workshop-bottle" aria-label="使用这瓶泡泡水" disabled={phase!=='filled'} onClick={()=>result&&onUse(result)}>
        <BottleArt open={bottleOpen}/><BottleMouth/>{phase==='filled'&&<HangingTag src={result?.reference||current.reference}/>}
      </button>
      {bottleOpen&&<div className="workshop-occluder" aria-hidden="true"><BottleFront/></div>}
      {phase==='pouring'&&pouring&&<PixelPour src={pouring.src} source={pouring.source}/>}
    </div>
    <div className="mixer-controls">
      {phase==='filled'&&result&&custom?<>
        <div className="variant-previews" aria-label="生成结果">{result.variants.map(v=><div className="variant-preview" key={v.key}>
          <ArtImage src={v.url} alt={`${v.key} 尺寸预览`}/><span>{v.width} × {v.height}</span>
          <button className="pixel-button glass" onClick={()=>custom.onSave(result,v)} aria-label={`保存${v.key}图纸`}><Icon name="download" size={14}/>图纸</button>
        </div>)}</div>
        <button className="pixel-button cream" onClick={()=>onUse(result)}><Icon name="check"/>用这瓶</button>
      </>:null}
      {custom?.controls}
      {mixing&&<span className="loading-squares mixer-progress" role="status" aria-label="装瓶中"><i/><i/><i/></span>}
      {error&&<p role="alert" className="form-error">{error}</p>}
    </div>
    {custom?.overlay}
  </section>;
}
