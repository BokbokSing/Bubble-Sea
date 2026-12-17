import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Dialog } from '../components/Dialog';
import { clampCrop, cropImage, FULL_CROP, type Crop } from './crop';
import { GENERATION_COST } from './types';

export function CropDialog({source,onClose,onConfirm}:{source:{src:string;name:string};onClose:()=>void;onConfirm:(result:{file:File;reference:string})=>void}) {
  const [crop,setCrop]=useState<Crop>(FULL_CROP),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const plane=useRef<HTMLDivElement>(null),drag=useRef<{id:number;x:number;y:number;crop:Crop;kind:string}|null>(null),alive=useRef(true);
  useEffect(()=>()=>{alive.current=false;},[]);
  const close=()=>{if(!busy){alive.current=false;onClose();}};
  const point=(e:PointerEvent)=>{const b=plane.current!.getBoundingClientRect();return {x:Math.max(0,Math.min(1,(e.clientX-b.x)/b.width)),y:Math.max(0,Math.min(1,(e.clientY-b.y)/b.height))};};
  const down=(e:PointerEvent<HTMLDivElement>)=>{
    if(busy||e.button!==0)return;e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);
    const p=point(e),target=e.target as HTMLElement;
    drag.current={id:e.pointerId,...p,crop,kind:target.dataset.corner||((target.closest('.crop-selection'))?'move':'new')};
  };
  const move=(e:PointerEvent<HTMLDivElement>)=>{
    const d=drag.current;if(!d||d.id!==e.pointerId)return;
    const p=point(e),dx=p.x-d.x,dy=p.y-d.y,c=d.crop;
    if(d.kind==='move'){setCrop(clampCrop({...c,x:c.x+dx,y:c.y+dy}));return;}
    const anchor=d.kind==='new'?{x:d.x,y:d.y}:{x:d.kind.includes('w')?c.x+c.width:c.x,y:d.kind.includes('n')?c.y+c.height:c.y};
    setCrop(clampCrop({x:Math.min(anchor.x,p.x),y:Math.min(anchor.y,p.y),width:Math.abs(p.x-anchor.x),height:Math.abs(p.y-anchor.y)}));
  };
  const confirm=async()=>{
    if(busy)return;setBusy(true);setError('');
    try{const result=await cropImage(source.src,source.name,crop);if(alive.current)onConfirm(result);}
    catch(e){setError(e instanceof Error?e.message:'裁剪失败，请重试。');}
    finally{setBusy(false);}
  };
  return <Dialog title="选择想制作的部分" onClose={close}>
    <p className="crop-tip">拖动框角裁剪，框内拖动位置。</p>
    <div className="crop-viewport"><div className="crop-plane" ref={plane} onPointerDown={down} onPointerMove={move} onPointerUp={()=>drag.current=null} onPointerCancel={()=>drag.current=null} onLostPointerCapture={()=>drag.current=null}>
      <img src={source.src} alt="裁剪原图" draggable="false"/>
      <div className="crop-selection" tabIndex={0} role="group" aria-label="裁剪区域，方向键移动，按住 Shift 调整大小" style={{left:`${crop.x*100}%`,top:`${crop.y*100}%`,width:`${crop.width*100}%`,height:`${crop.height*100}%`}}
        onKeyDown={e=>{const dx=e.key==='ArrowLeft'?-.01:e.key==='ArrowRight'?.01:0,dy=e.key==='ArrowUp'?-.01:e.key==='ArrowDown'?.01:0;if(!dx&&!dy)return;e.preventDefault();setCrop(c=>clampCrop(e.shiftKey?{...c,width:c.width+dx,height:c.height+dy}:{...c,x:c.x+dx,y:c.y+dy}));}}>
        {['nw','ne','sw','se'].map(c=><i key={c} data-corner={c} className={`crop-corner crop-${c}`}/>)}
      </div>
    </div></div>
    {error&&<p role="alert" className="form-error">{error}</p>}
    <div className="dialog-actions"><button className="pixel-button pale" disabled={busy} onClick={()=>setCrop(FULL_CROP)}>使用整张</button><button className="pixel-button cream" disabled={busy} onClick={()=>void confirm()}>{busy?'处理中':`装瓶 · ${GENERATION_COST} 积分`}</button></div>
  </Dialog>;
}
