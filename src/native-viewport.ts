import { isClientVersionAtLeast, nativeMethod } from './platform';

/** Native button rectangles are container coordinates, never guessed device sizes. */
export function bindNativeViewport(){
  let stopped=false,request=0,timer:ReturnType<typeof setTimeout>|undefined;
  const root=document.documentElement;
  const update=async()=>{
    const sequence=++request;
    root.style.setProperty('--app-height',`${window.innerHeight}px`);
    // Older containers cannot report their controls. Reserve one of our own
    // 44px control rows after the supplied safe area until real bounds arrive.
    if(window.xhs?.miniTool)root.style.setProperty('--native-menu-bottom','calc(var(--safe-area-inset-top,0px) + 44px)');
    const getInfo=nativeMethod('getWindowInfo');
    if(!getInfo||!await isClientVersionAtLeast(9490))return;
    try{
      const info=await getInfo();if(stopped||sequence!==request)return;
      const height=Number(info.windowHeight),safe=info.safeArea as {top?:number;bottom?:number}|undefined;
      const buttons=info.menuButtons as Record<string,{bottom:number}|null>|undefined;
      const bottoms=Object.values(buttons||{}).filter((b):b is {bottom:number}=>!!b&&Number.isFinite(b.bottom)).map(b=>b.bottom);
      const top=Math.max(Number(safe?.top)||0,...bottoms,0);
      if(top>=0&&top<(height||innerHeight)/2)root.style.setProperty('--native-menu-bottom',`${top}px`);
      const bottom=height-Number(safe?.bottom);
      if(Number.isFinite(bottom)&&bottom>=0&&bottom<height/2)root.style.setProperty('--native-safe-bottom',`${bottom}px`);
    }catch{/* Static safe-area defaults preserve the layout if the native query fails. */}
  };
  const schedule=()=>{clearTimeout(timer);timer=setTimeout(()=>void update(),80);};
  void update();window.addEventListener('resize',schedule);
  const flex=document.createElement('div');flex.style.cssText='position:absolute;visibility:hidden;display:flex;flex-direction:column;row-gap:1px';
  flex.append(document.createElement('div'),document.createElement('div'));document.body.appendChild(flex);
  root.classList.toggle('no-flex-gap',flex.scrollHeight!==1);flex.remove();
  return()=>{stopped=true;clearTimeout(timer);window.removeEventListener('resize',schedule);};
}
