import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Icon } from '../Icon';
import { readStored, writeStored } from '../storage';
export type GuideStep='dip'|'blow'|'capture'|'pick';
type SavedStep=GuideStep|'done'|'skipped';
export function useTutorial(){
  const [step,setStep]=useState<GuideStep|null>(null);
  const current=useRef<GuideStep|null>(null);
  const saving=useRef(Promise.resolve());
  const set=(next:SavedStep)=>{
    current.current=next==='done'||next==='skipped'?null:next;setStep(current.current);
    saving.current=saving.current.then(()=>writeStored('tutorial.v1',next)).catch(()=>{});
  };
  useEffect(()=>{
    let live=true;
    void readStored<SavedStep>('tutorial.v1','dip').then(saved=>{
      if(!live)return;
      current.current=saved==='done'||saved==='skipped'?null:saved==='pick'?'capture':saved==='blow'?'dip':saved;
      setStep(current.current);
    }).catch(()=>{if(live){current.current='dip';setStep('dip');}});
    return()=>{live=false;};
  },[]);
  return {step,skip:()=>set('skipped'),restart:()=>set('dip'),
    dipped:()=>{if(current.current==='dip')set('blow');},
    blown:()=>{if(current.current==='blow')set('capture');},
    capturing:(enabled:boolean)=>{if(current.current==='capture'&&enabled)set('pick');else if(current.current==='pick'&&!enabled)set('capture');},
    saved:()=>{if(current.current==='pick'||current.current==='capture')set('done');},
  };
}
const labels:Record<GuideStep,string>={dip:'点一下泡泡棒，自动蘸水',blow:'按住棒柄，再松开放飞',capture:'点「捕捉泡泡」，留住喜欢的泡泡',pick:'点一只泡泡，收进收藏罐'};
export function Tutorial({step,onSkip,acting}:{step:GuideStep;onSkip:()=>void;acting:boolean}){
  const [position,setPosition]=useState({x:0,y:0,dx:0,dy:0,ready:false});
  useLayoutEffect(()=>{
    const update=()=>{
      const sea=document.querySelector('.sea')?.getBoundingClientRect();
      const selector=step==='dip'||step==='blow'?'.wand':step==='capture'?'.capture-button':'.bubble-target';
      const tip=document.querySelector('.tutorial-tip')?.getBoundingClientRect();
      const element=step==='pick'?[...document.querySelectorAll(selector)].find(el=>{
        const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
        return !(tip&&x>=tip.left&&x<=tip.right&&y>=tip.top&&y<=tip.bottom)&&document.elementFromPoint(x,y)?.closest('.bubble-target')===el;
      }):document.querySelector(selector);
      const target=element?.getBoundingClientRect();
      const mouth=document.querySelector('.bottle-mouth')?.getBoundingClientRect();
      if(!sea||!target){setPosition(p=>({...p,ready:false}));return;}
      const x=target.left+target.width*.5,y=target.top+target.height*(step==='dip'||step==='blow'?.75:.5);
      setPosition({x:x-sea.left,y:y-sea.top,dx:step==='dip'&&mouth?mouth.x-x:0,dy:step==='dip'&&mouth?mouth.y-y+30:0,ready:true});
    };
    update();const timer=setInterval(update,180);window.addEventListener('resize',update);
    return()=>{clearInterval(timer);window.removeEventListener('resize',update);};
  },[step]);
  const index=step==='dip'?0:step==='blow'?1:2;
  const style={left:position.x,top:position.y,'--guide-dx':`${position.dx}px`,'--guide-dy':`${position.dy}px`} as CSSProperties;
  return <>
    <aside className="tutorial-tip pixel-panel" data-testid="tutorial" data-step={step} aria-label="新手引导">
      <div className="tutorial-dots" aria-label={`第 ${index+1} 步，共 3 步`}>{[0,1,2].map(i=><i key={i} className={i<=index?'active':''}/>)}</div>
      <p aria-live="polite">{labels[step]}</p><button onClick={onSkip} className="tutorial-skip">跳过引导</button>
    </aside>
    {position.ready&&!acting&&<span className={`tutorial-hand tutorial-${step}`} style={style} aria-hidden="true"><Icon name="hand" size={48}/></span>}
  </>;
}
