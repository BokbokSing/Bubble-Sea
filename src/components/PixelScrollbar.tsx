import { useLayoutEffect, useRef, useState, type RefObject, type PointerEvent } from 'react';
import { observeSize } from '../compat';

/** The native list still handles swipes; this pixel track mirrors and controls it. */
export function PixelScrollbar({target,contentKey,disabled=false}:{target:RefObject<HTMLDivElement|null>;contentKey:string;disabled?:boolean}){
  const [metrics,setMetrics]=useState({position:0,max:0,fraction:1});
  const drag=useRef<{id:number;offset:number;snap:string}|null>(null);
  useLayoutEffect(()=>{
    const el=target.current;if(!el)return;
    const update=()=>{
      const max=Math.max(0,el.scrollWidth-el.clientWidth);
      setMetrics({position:Math.max(0,Math.min(max,el.scrollLeft)),max,fraction:el.clientWidth?Math.min(1,Math.max(32/el.clientWidth,el.clientWidth/el.scrollWidth)):1});
    };
    update();el.addEventListener('scroll',update,{passive:true});
    const resize=observeSize(el,update);
    return()=>{el.removeEventListener('scroll',update);resize.disconnect();if(drag.current){el.style.scrollSnapType=drag.current.snap;drag.current=null;}};
  },[target,contentKey]);
  const seek=(event:PointerEvent<HTMLDivElement>,offset:number)=>{
    const el=target.current;if(!el)return;
    const rect=event.currentTarget.getBoundingClientRect(),travel=rect.width*(1-metrics.fraction);
    el.scrollLeft=travel>0?Math.max(0,Math.min(1,(event.clientX-rect.left-offset)/travel))*metrics.max:0;
  };
  const finish=(event:PointerEvent<HTMLDivElement>)=>{
    if(drag.current?.id!==event.pointerId)return;
    if(target.current)target.current.style.scrollSnapType=drag.current.snap;
    drag.current=null;
  };
  return <div className="pixel-scrollbar" role="scrollbar" aria-label="浏览泡泡图鉴" aria-controls={target.current?.id} aria-orientation="horizontal"
    aria-valuemin={0} aria-valuemax={100} aria-valuenow={metrics.max?Math.round(metrics.position/metrics.max*100):0}
    aria-disabled={disabled} hidden={metrics.max<=1} tabIndex={disabled?-1:0}
    onPointerDown={event=>{
      if(disabled||event.button!==0||!target.current)return;
      event.preventDefault();event.currentTarget.focus();event.currentTarget.setPointerCapture(event.pointerId);
      const thumb=event.currentTarget.querySelector('.pixel-scroll-thumb')!.getBoundingClientRect();
      const offset=event.clientX>=thumb.left&&event.clientX<=thumb.right?event.clientX-thumb.left:thumb.width/2;
      drag.current={id:event.pointerId,offset,snap:target.current.style.scrollSnapType};
      target.current.style.scrollSnapType='none';seek(event,offset);
    }}
    onPointerMove={event=>{if(drag.current?.id===event.pointerId)seek(event,drag.current.offset);}}
    onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}
    onKeyDown={event=>{
      const el=target.current;if(disabled||!el)return;
      const positions:Record<string,number>={ArrowLeft:el.scrollLeft-64,ArrowRight:el.scrollLeft+64,PageUp:el.scrollLeft-el.clientWidth,PageDown:el.scrollLeft+el.clientWidth,Home:0,End:metrics.max};
      if(event.key in positions){event.preventDefault();el.scrollLeft=positions[event.key];}
    }}>
    <span className="pixel-scroll-track" aria-hidden="true"/>
    <span className="pixel-scroll-thumb" aria-hidden="true" style={{width:`${metrics.fraction*100}%`,left:`${metrics.max?metrics.position/metrics.max*(1-metrics.fraction)*100:0}%`}}><i/><i/><i/></span>
  </div>;
}
