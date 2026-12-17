import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Icon } from '../Icon';

export function Dialog({title,onClose,children,wide=false}:{title:string;onClose:()=>void;children:ReactNode;wide?:boolean}){
  const panel=useRef<HTMLDivElement>(null),backdrop=useRef<HTMLDivElement>(null);
  const closeRef=useRef(onClose);closeRef.current=onClose;
  useLayoutEffect(()=>{
    const previous=document.activeElement as HTMLElement|null;
    const el=panel.current,layer=backdrop.current;
    const oldOverflow=document.body.style.overflow;document.body.style.overflow='hidden';
    let frame=0;
    const layout=()=>{
      const viewport=window.visualViewport;
      if(layer){
        layer.style.top=`${viewport?.offsetTop||0}px`;layer.style.left=`${viewport?.offsetLeft||0}px`;
        layer.style.width=`${viewport?.width||window.innerWidth}px`;layer.style.height=`${viewport?.height||window.innerHeight}px`;
      }
      // Scroll the panel, never the whole sea, when the keyboard reduces the visible area.
      const active=document.activeElement;
      if(el&&active instanceof HTMLInputElement&&el.contains(active)){
        const r=active.getBoundingClientRect(),p=el.getBoundingClientRect();
        if(r.bottom>p.bottom-72)el.scrollTop+=r.bottom-p.bottom+72;
        else if(r.top<p.top+12)el.scrollTop-=p.top+12-r.top;
      }
    };
    const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(layout);};
    layout();el?.focus({preventScroll:true});
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape')closeRef.current();
      if(e.key==='Tab'&&el){
        const list=Array.from(el.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),[tabindex="0"]'));
        if(!list.length){e.preventDefault();return;}
        const first=list[0],last=list[list.length-1];
        if(e.shiftKey&&(document.activeElement===first||document.activeElement===el)){e.preventDefault();last.focus();}
        else if(!e.shiftKey&&(document.activeElement===last||document.activeElement===el)){e.preventDefault();first.focus();}
      }
    };
    document.addEventListener('keydown',key);el?.addEventListener('focusin',schedule);
    window.addEventListener('resize',schedule);window.visualViewport?.addEventListener('resize',schedule);window.visualViewport?.addEventListener('scroll',schedule);
    return()=>{
      cancelAnimationFrame(frame);document.body.style.overflow=oldOverflow;document.removeEventListener('keydown',key);el?.removeEventListener('focusin',schedule);
      window.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('scroll',schedule);
      if(previous?.isConnected)previous.focus({preventScroll:true});
    };
  },[]);
  return <div className="modal-backdrop" ref={backdrop} onPointerDown={e=>{if(e.target===e.currentTarget)onClose();}}>
    <div className={`pixel-panel dialog ${wide?'dialog-wide':''}`} ref={panel} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
      <div className="dialog-heading"><h2>{title}</h2><button className="icon-button" aria-label="关闭" onClick={onClose}><Icon name="close"/></button></div>
      {children}
    </div>
  </div>;
}
