import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import { api } from './api';
import { asset, RECIPES, RANDOM_RECIPE, isRandomRecipe, randomRecipe } from './catalog';
import { Icon } from './Icon';
import { BubbleScene } from './game/scene';
import { BreathInput } from './game/microphone';
import { BubblePopSound } from './game/sound';
import { RULES, variantAt } from './game/rules';
import { JARS_PER_PAGE, bubbleName } from './collection';
import { Jar, BottleArt, BottleMouth, BottleFront, HangingTag, WoodShelf, WandFilm } from './components/Props';
import { ART_GRID } from './art';
import { Mixer } from './components/Mixer';
import { customGenerationEnabled } from './edition';
import { Dialog } from './components/Dialog';
import { CollectionActions } from './components/CollectionActions';
import { PhotoDialog, type CapturedPhoto } from './components/PhotoDialog';
import { Tutorial, useTutorial } from './components/Tutorial';
import { readStored, writeStored } from './storage';
import { snapshotPhoto, renderPhoto } from './export/photo';
import { isNativeCancel, savePhotoImage } from './platform';
import type { CollectionItem, DemoUser, FloatingBubble, Recipe } from './types';
import { APP_NAME } from './branding';
import { bindNativeViewport } from './native-viewport';
import { ArtImage, ArtworkNotice } from './components/Artwork';

type Phase='ready'|'dipping'|'lifting'|'blow';
type Modal='capture-error'|'help'|'clear'|null;
// Build-time branch keeps the web workshop and its mock account/credits out of the XHS bundle.
const WebMixer=import.meta.env.VITE_EDITION==='xhs'?null:lazy(()=>import('./web/WebMixer'));

export function App(){
  useLayoutEffect(()=>bindNativeViewport(),[]);
  const canGenerate=customGenerationEnabled();
  const [recipe,setRecipe]=useState(RANDOM_RECIPE);const [phase,setPhase]=useState<Phase>('ready');
  const [catalog,setCatalog]=useState(RECIPES);const [mixer,setMixer]=useState(false);const [initialFile,setInitialFile]=useState<File>();
  const [seconds,setSeconds]=useState(0);const [charging,setCharging]=useState(false);
  const [bubbles,setBubbles]=useState<FloatingBubble[]>([]);const [offset,setOffset]=useState({x:0,y:0});
  const [dragging,setDragging]=useState(false);const [nearBottle,setNearBottle]=useState(false);
  const [captureMode,setCaptureMode]=useState(false);const [caught,setCaught]=useState<FloatingBubble|null>(null);
  const [shelf,setShelf]=useState(false);const [modal,setModal]=useState<Modal>(null);
  const [items,setItems]=useState<CollectionItem[]>([]);const [selected,setSelected]=useState<CollectionItem|null>(null);
  const [highlightedId,setHighlightedId]=useState<string|null>(null);
  const [pageCount,setPageCount]=useState(1),[shelfPage,setShelfPage]=useState(0);
  const [editingName,setEditingName]=useState(false),[bubbleNameDraft,setBubbleNameDraft]=useState(''),[releasing,setReleasing]=useState(false);
  const [user,setUser]=useState<DemoUser|null>(null);
  const tutorial=useTutorial();
  const sessionLoad=useRef<Promise<DemoUser|null>|null>(null);
  const hints=useRef(new Set<string>());
  const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  const [photographing,setPhotographing]=useState(false);const photoBusy=useRef(false);
  const [photoPreview,setPhotoPreview]=useState<CapturedPhoto|null>(null);
  const photoTrigger=useRef<HTMLElement|null>(null);
  const collectionRoot=useRef<HTMLElement>(null);
  const [toast,setToast]=useState('');const [micOn,setMicOn]=useState(false);const [micStarting,setMicStarting]=useState(false);const [micLevel,setMicLevel]=useState(0);
  const canvas=useRef<HTMLCanvasElement>(null);const stage=useRef<HTMLElement>(null);const bottle=useRef<HTMLButtonElement>(null);const wand=useRef<HTMLButtonElement>(null);
  const scene=useRef<BubbleScene|null>(null);const breath=useRef<BreathInput|null>(null);
  const popSound=useRef<BubblePopSound|null>(null);
  const bubbleTargets=useRef(new Map<string,HTMLButtonElement>());
  const dipAnimation=useRef<Animation|null>(null);const dipStart=useRef<DOMRect|null>(null);
  const started=useRef<number|null>(null);const pointer=useRef<{id:number;x:number;y:number;kind:'drag'|'blow'}|null>(null);
  const blowRecipe=useRef<Recipe|null>(null);
  const pending=useRef<FloatingBubble|null>(null);const timers=useRef<ReturnType<typeof setTimeout>[]>([]);const msgTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const captureSlot=useRef<number|undefined>(undefined);
  const live=useRef({phase,recipe,catalog,modal,shelf,captureMode,caught,mixer,micOn,user,photoOpen:photographing||!!photoPreview});
  live.current={phase,recipe,catalog,modal,shelf,captureMode,caught,mixer,micOn,user,photoOpen:photographing||!!photoPreview};
  const later=(fn:()=>void,ms:number)=>{const id=setTimeout(fn,ms);timers.current.push(id);return id;};
  const say=(text:string)=>{setToast(text);clearTimeout(msgTimer.current);msgTimer.current=setTimeout(()=>setToast(''),4800);};
  const takePhoto=async(kind:'sea'|'shelf')=>{
    const root=kind==='sea'?stage.current:collectionRoot.current;
    if(!root||photoBusy.current)return;
    photoTrigger.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
    photoBusy.current=true;setPhotographing(true);
    try{
      const snapshot=snapshotPhoto(root,kind,canGenerate?'artwork':'viewport');
      if(!canGenerate){cancelBlow();stopMic();setToast('');clearTimeout(msgTimer.current);}
      const data=await renderPhoto(snapshot);
      const date=new Date().toISOString().replace(/[-:]/g,'').slice(0,15);
      const filename=`${APP_NAME}-${kind==='sea'?'海面':`收藏架-第${shelfPage+1}页`}-${date}.png`;
      if(canGenerate)say(await savePhotoImage(data,filename));
      else setPhotoPreview({data,kind,filename});
    }catch(e){if(!isNativeCancel(e))say(e instanceof Error?e.message:'照片没有保存好，请重试。');}
    finally{photoBusy.current=false;setPhotographing(false);}
  };
  const hintOnce=async(key:string,message:string)=>{
    if(hints.current.has(key))return;hints.current.add(key);
    try{if(await readStored('hint.'+key,false))return;await writeStored('hint.'+key,true);}catch{/* Hints remain usable without persistence. */}
    say(message);
  };
  const nozzle=()=>{
    const wr=wand.current?.getBoundingClientRect(),sr=stage.current?.getBoundingClientRect();
    return wr&&sr?{x:wr.left-sr.left+wr.width*.5,y:wr.top-sr.top+wr.height*.205,width:wr.width}:{x:0,y:0,width:60};
  };
  const stopMic=()=>{breath.current?.stop();breath.current=null;setMicOn(false);setMicStarting(false);setMicLevel(0);};
  const cancelBlow=()=>{started.current=null;blowRecipe.current=null;setCharging(false);setSeconds(0);scene.current?.cancelCharge();breath.current?.cancel();};
  const beginBlow=()=>{
    const s=live.current;
    if(started.current!==null||s.phase!=='blow'||s.modal||s.shelf||s.captureMode||s.caught||s.mixer||s.photoOpen)return;
    blowRecipe.current=isRandomRecipe(s.recipe)?randomRecipe(s.catalog):s.recipe;
    started.current=performance.now();setCharging(true);setSeconds(0);
  };
  const endBlow=(quiet=0)=>{
    if(started.current===null)return;
    const duration=Math.max(0,(performance.now()-started.current)/1000-quiet);const origin=nozzle();
    const chosen=blowRecipe.current||live.current.recipe;blowRecipe.current=null;
    started.current=null;setCharging(false);setSeconds(0);scene.current?.cancelCharge();
    if(duration<RULES.minBlowSeconds)return;
    const s=live.current;if(s.phase!=='blow')return;
    const v=variantAt(chosen,duration);const p=scene.current?.pixel||2;
    const lift=Math.min(duration/.65,1)*origin.width*.45;
    scene.current?.spawn(chosen,duration,origin.x,origin.y-v.height*p/2-5*p-lift);
    tutorial.blown();
  };
  useEffect(()=>{
    if(!canvas.current)return;
    const sound=new BubblePopSound();popSound.current=sound;
    const instance=new BubbleScene(canvas.current,setBubbles,frame=>{
      // Move the artwork and hit area together without re-rendering the whole app.
      for(const bubble of frame){
        const el=bubbleTargets.current.get(bubble.id);if(!el)continue;
        const p=instance.pixel,w=Math.max(42,bubble.variant.width*p),h=Math.max(42,bubble.variant.height*p);
        const {x,y}=instance.visualPosition(bubble);
        el.style.transform=`translate3d(${x-w/2}px,${y-h/2}px,0)`;
        el.style.width=`${w}px`;el.style.height=`${h}px`;el.style.opacity=String(bubble.fading??1);
        el.style.setProperty('--sprite-width',`${bubble.variant.width*p}px`);
        el.style.setProperty('--sprite-height',`${bubble.variant.height*p}px`);
      }
    });scene.current=instance;
    void api.listRecipes().then(list=>{if(list.length)setCatalog(list);}).catch(()=>say('示例列表暂时无法更新，先试试现有图案吧。'));
    sessionLoad.current=api.getSession().then(async u=>{setUser(u);if(u){const saved=await api.getCollection(u.id);setItems(saved.items);setPageCount(saved.pageCount);}return u;});
    void sessionLoad.current.catch(()=>say('收藏暂时无法读取，请稍后重试。'));
    let raf=0;
    const tick=()=>{
      const s=live.current;
      if(s.phase==='blow'&&!s.shelf&&!s.mixer&&!s.modal&&!s.captureMode&&!s.caught&&!s.photoOpen){
        const origin=nozzle();instance.setFilm(origin);
        if(started.current!==null){const time=Math.min((performance.now()-started.current)/1000,RULES.chargeCap);setSeconds(time);instance.setCharge(blowRecipe.current||s.recipe,time,origin.x,origin.y);}
      }else instance.setFilm(undefined);
      raf=requestAnimationFrame(tick);
    };raf=requestAnimationFrame(tick);
    const hide=()=>{if(document.hidden){cancelBlow();stopMic();sound.stop();}};
    const blur=()=>{cancelBlow();setDragging(false);setOffset({x:0,y:0});pointer.current=null;};
    document.addEventListener('visibilitychange',hide);window.addEventListener('blur',blur);
    return()=>{instance.dispose();sound.dispose();popSound.current=null;cancelAnimationFrame(raf);dipAnimation.current?.cancel();breath.current?.stop();timers.current.forEach(clearTimeout);clearTimeout(msgTimer.current);document.removeEventListener('visibilitychange',hide);window.removeEventListener('blur',blur);};
  },[]);
  useLayoutEffect(()=>{
    const el=wand.current,sr=stage.current?.getBoundingClientRect();if(!el||!sr)return;
    const frame=(x:number,y:number,w:number,h:number,angle=0)=>({left:`${x-sr.left}px`,top:`${y-sr.top}px`,bottom:'auto',width:`${w}px`,height:`${h}px`,transform:`translate(-50%,-50%) rotate(${angle}deg)`});
    if(phase==='dipping'&&dipStart.current){
      const start=dipStart.current,mouth=bottle.current?.querySelector('.bottle-mouth')?.getBoundingClientRect();if(!mouth)return;
      const opening=(bottle.current?.getBoundingClientRect().width||start.width)*ART_GRID.bottle.openingWidth/ART_GRID.bottle.width;
      const w=Math.min(start.width,opening*.92),h=start.height*w/start.width,x=mouth.left,y=mouth.top;
      // With the ring facing down, its centre is 29.5% below the sprite centre.
      const lifted=y-h*.5-10,inserted=y-h*.295+w*.18;
      el.style.transition='none';
      const easing='cubic-bezier(.45,0,.55,1)';
      const animation=el.animate([
        {...frame(start.left+start.width/2,start.top+start.height/2,start.width,start.height),offset:0,easing},
        {...frame(x,lifted,w,h,180),offset:.42,easing},
        {...frame(x,inserted,w,h,180),offset:.60,easing},
        {...frame(x,inserted,w,h,180),offset:.72,easing},
        {...frame(x,lifted,w,h,180),offset:1}
      ],{duration:2300,easing:'linear',fill:'forwards'});
      animation.id='wand-dip';dipAnimation.current=animation;
      animation.onfinish=()=>setPhase('lifting');
    }else if(phase==='lifting'){
      const from=el.getBoundingClientRect();dipAnimation.current?.cancel();
      const target=el.getBoundingClientRect();
      const animation=el.animate([
        frame(from.left+from.width/2,from.top+from.height/2,from.width,from.height,180),
        frame(target.left+target.width/2,target.top+target.height/2,target.width,target.height,360)
      ],{duration:1000,easing:'cubic-bezier(.45,0,.55,1)',fill:'forwards'});
      animation.id='wand-lift';dipAnimation.current=animation;
      animation.onfinish=()=>{setPhase('blow');tutorial.dipped();};
    }else if(phase==='blow'){
      dipAnimation.current?.cancel();dipAnimation.current=null;el.style.removeProperty('transition');
    }
  },[phase]);
  useEffect(()=>{if(phase==='ready')stopMic();},[phase]);
  useEffect(()=>{tutorial.capturing(captureMode);},[captureMode]);
  useEffect(()=>{if(scene.current)scene.current.paused=shelf||mixer||!!modal||!!selected||photographing||!!photoPreview;breath.current?.setEnabled(micOn&&phase==='blow'&&!shelf&&!mixer&&!modal&&!captureMode&&!caught&&!photographing&&!photoPreview);},[shelf,mixer,modal,selected,micOn,phase,captureMode,caught,photographing,photoPreview]);
  useEffect(()=>{const exit=(e:KeyboardEvent)=>{if(e.key==='Escape'&&captureMode){setCaptureMode(false);captureSlot.current=undefined;}};window.addEventListener('keydown',exit);return()=>window.removeEventListener('keydown',exit);},[captureMode]);
  const openModal=(which:Modal)=>{cancelBlow();setError('');stopMic();setModal(which);};
  const openMixer=(file?:File)=>{cancelBlow();stopMic();setCaptureMode(false);setToast('');clearTimeout(msgTimer.current);setInitialFile(canGenerate?file:undefined);setMixer(true);};
  const startDip=()=>{
    if(live.current.phase!=='ready'||mixer)return;
    live.current.phase='dipping';
    dipStart.current=wand.current?.getBoundingClientRect()||null;
    setOffset({x:0,y:0});setDragging(false);setNearBottle(false);setPhase('dipping');
  };
  const down=(e:ReactPointerEvent<HTMLButtonElement>)=>{
    if(e.button!==0||captureMode||caught||mixer||modal||phase==='dipping'||phase==='lifting'||(phase==='blow'&&micOn))return;
    if(phase==='blow'&&e.clientY<e.currentTarget.getBoundingClientRect().top+e.currentTarget.getBoundingClientRect().height*.38)return;
    e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);
    pointer.current={id:e.pointerId,x:e.clientX,y:e.clientY,kind:phase==='ready'?'drag':'blow'};
    if(phase==='ready')setDragging(true);else beginBlow();
  };
  const move=(e:ReactPointerEvent<HTMLButtonElement>)=>{
    const p=pointer.current;if(!p||p.id!==e.pointerId||p.kind!=='drag')return;
    setOffset({x:e.clientX-p.x,y:e.clientY-p.y});
    const b=bottle.current?.getBoundingClientRect();if(b)setNearBottle(e.clientX>b.left-55&&e.clientX<b.right+55&&e.clientY>b.top-70&&e.clientY<b.bottom+35);
  };
  const up=(e:ReactPointerEvent<HTMLButtonElement>,cancelled=false)=>{
    const p=pointer.current;if(!p||p.id!==e.pointerId)return;pointer.current=null;
    if(p.kind==='blow'){if(cancelled)cancelBlow();else endBlow();}
    else {const b=bottle.current?.getBoundingClientRect();const hit=b&&e.clientX>b.left-55&&e.clientX<b.right+55&&e.clientY>b.top-70&&e.clientY<b.bottom+35;
      const tap=Math.hypot(e.clientX-p.x,e.clientY-p.y)<=8;
      setDragging(false);setNearBottle(false);setOffset({x:0,y:0});if((hit||tap)&&!cancelled)startDip();}
  };
  const toggleMic=async()=>{
    if(micStarting)return;
    cancelBlow();if(micOn){stopMic();return;}
    setMicStarting(true);
    const controller=new BreathInput({onStart:beginBlow,onEnd:()=>endBlow(.35),onLevel:setMicLevel,onError:(message)=>{say(message);stopMic();cancelBlow();}});breath.current=controller;
    try{await controller.start();if(breath.current!==controller)return;setMicOn(true);say('先安静一秒，再朝手机麦克风轻轻吹气。');}
    catch(e){controller.stop();breath.current=null;say(e instanceof DOMException&&e.name==='NotAllowedError'?'麦克风未开启，仍然可以长按棒柄。':e instanceof Error?e.message:'麦克风暂时不可用，请使用长按。');setMicOn(false);}
    finally{setMicStarting(false);}
  };
  const prepareBottle=async(prepared:Recipe)=>{await scene.current?.loadRecipe(prepared);return prepared;};
  const bindAccount=async(account:DemoUser)=>{
    const saved=await api.getCollection(account.id);setUser(account);sessionLoad.current=Promise.resolve(account);
    setItems(saved.items);setPageCount(saved.pageCount);
  };
  const useBottle=(prepared:Recipe)=>{setRecipe(prepared);setPhase('ready');setMixer(false);};
  const saveCaught=async(b:FloatingBubble)=>{
    setBusy(true);setError('');
    try{
      const who=await sessionLoad.current?.catch(()=>null)||await api.getSession();
      if(!who)throw new Error('暂时无法读取收藏，请重试。');setUser(who);
      const item=await api.capture(who.id,scene.current!.snapshot(b),captureSlot.current);setItems(list=>[...list.filter(i=>i.id!==item.id),item].sort((a,z)=>a.slot-z.slot));const page=Math.floor(item.slot/JARS_PER_PAGE);setPageCount(count=>Math.max(count,page+1));setShelfPage(page);setHighlightedId(item.collectionId);captureSlot.current=undefined;pending.current=null;setCaught(null);setModal(null);setCaptureMode(false);setShelf(true);tutorial.saved();}
    catch(e){setError(e instanceof Error?e.message:'没有存好，请再试一次。');setModal('capture-error');}
    finally{setBusy(false);}
  };
  const clickBubble=(id:string)=>{
    if(started.current!==null||caught||pending.current)return;
    if(!captureMode){if(scene.current?.pop(id))popSound.current?.play();return;}
    cancelBlow();stopMic();const b=scene.current?.take(id);if(!b)return;
    pending.current=b;setCaught(b);setCaptureMode(false);
    later(()=>{void saveCaught(b);},850);
  };
  const closeModal=()=>{
    if(busy)return;
    if(modal==='capture-error'&&pending.current){scene.current?.restore(pending.current);pending.current=null;setCaught(null);captureSlot.current=undefined;}
    setModal(null);setError('');
  };
  const toggleCapture=()=>{cancelBlow();stopMic();if(caught)return;if(!bubbles.length){say('先吹出一只泡泡，再来收藏吧。');return;}const enabled=!captureMode;if(!enabled)captureSlot.current=undefined;setCaptureMode(enabled);tutorial.capturing(enabled);};
  const toShelf=()=>{cancelBlow();stopMic();captureSlot.current=undefined;setCaptureMode(false);setHighlightedId(null);setShelf(true);};
  const captureIntoJar=(slot:number)=>{
    cancelBlow();stopMic();captureSlot.current=slot;setHighlightedId(null);setShelf(false);
    const available=!!scene.current?.bubbles.length;setCaptureMode(available);tutorial.capturing(available);
    if(!available)say('先吹一只泡泡，再点“捕捉泡泡”装进这个瓶子。');
  };
  const inspect=(item:CollectionItem)=>{if(item.collectionId===highlightedId)setHighlightedId(null);setSelected(item);setEditingName(false);setBubbleNameDraft(bubbleName(item));setError('');void hintOnce('exports','可以保存这只泡泡的拼豆图纸。');};
  const closeInspection=()=>{if(!busy){setSelected(null);setEditingName(false);setError('');}};
  const rename=async()=>{
    if(!selected||!user||busy)return;setBusy(true);setError('');
    try{const updated=await api.rename(user.id,selected.collectionId,bubbleNameDraft);setSelected(updated);setItems(list=>list.map(i=>i.collectionId===updated.collectionId?updated:i));setEditingName(false);}
    catch(e){setError(e instanceof Error?e.message:'名字保存失败，请重试。');}finally{setBusy(false);}
  };
  const release=async()=>{
    if(!selected||!user||busy||!scene.current)return;setBusy(true);setError('');
    try{
      await scene.current.loadSnapshot(selected);
      const snapshot=await api.release(user.id,selected.collectionId);
      setItems(list=>list.filter(i=>i.collectionId!==selected.collectionId));setReleasing(true);
      later(()=>{scene.current?.release(snapshot);setSelected(null);setReleasing(false);setBusy(false);setShelf(false);},1000);
    }catch(e){setError(e instanceof Error?e.message:'暂时无法放回，请重试。');setBusy(false);}
  };
  const replayTutorial=()=>{
    cancelBlow();stopMic();captureSlot.current=undefined;dipAnimation.current?.cancel();setPhase('ready');setCaptureMode(false);setDragging(false);setNearBottle(false);setOffset({x:0,y:0});setModal(null);setShelf(false);tutorial.restart();
  };
  const tier=variantAt(blowRecipe.current||recipe,seconds).key;
  const dipping=phase==='dipping'||phase==='lifting';
  const chargeProgress=Math.min(1,seconds/RULES.largeAt);
  const shelfSlots=Array.from({length:JARS_PER_PAGE},(_,i)=>items.find(item=>item.slot===shelfPage*JARS_PER_PAGE+i));
  const wandStyle={'--drag-x':`${offset.x}px`,'--drag-y':`${offset.y}px`} as CSSProperties;

  return <div className={`app ${shelf?'showing-shelf':''}`} data-edition={canGenerate?'web':'xhs'}>
    <ArtworkNotice/>
    <main className={`sea phase-${phase} ${captureMode?'is-capturing':''} ${caught?'has-caught':''}`} ref={stage} aria-label={`${APP_NAME}互动场景`} inert={shelf||mixer||!!modal||!!selected||photographing||!!photoPreview}>
      <canvas className="bubble-canvas" ref={canvas} aria-hidden="true"/>
      <div className="bubble-targets">{bubbles.map(b=>{
        const p=scene.current?.pixel||2,w=Math.max(42,b.variant.width*p),h=Math.max(42,b.variant.height*p);
        const position=scene.current?.visualPosition(b)||b;
        return <button key={b.id} ref={el=>{if(el)bubbleTargets.current.set(b.id,el);else bubbleTargets.current.delete(b.id);}} className={`bubble-target ${captureMode?'target-capture':''}`}
          style={{width:w,height:h,transform:`translate3d(${position.x-w/2}px,${position.y-h/2}px,0)`,'--sprite-width':`${b.variant.width*p}px`,'--sprite-height':`${b.variant.height*p}px`} as CSSProperties}
          onClick={()=>clickBubble(b.id)} aria-label={`${captureMode?'收藏':'戳破'}${bubbleName(b)}`} data-testid="bubble" data-recipe={b.recipeId} data-size={b.variant.key} data-bubble-id={b.id} data-name={b.customName||''}>
          <ArtImage className="bubble-sprite" src={b.variant.url} alt="" draggable="false"/>
        </button>;
      })}</div>
      <header className="sea-header">
        <a className="wordmark" href="#" onClick={e=>e.preventDefault()} aria-label={`${APP_NAME}首页`}><span><Icon name="sparkle" size={24}/>{APP_NAME}</span><small>BUBBLE SEA</small></a>
        <div className="header-right"><button className="pixel-button cream shelf-button" onClick={toShelf} disabled={!!caught}><Icon name="shelf"/><span>泡泡收藏架</span><b>{items.length.toString().padStart(2,'0')}</b></button><button className="icon-button camera-button" aria-label="拍照保存海面" title="拍照" disabled={photographing||dipping||dragging||charging||!!caught} onClick={()=>void takePhoto('sea')}><Icon name="camera" size={24} fit/></button><button className="icon-button help-button" aria-label="玩法说明" onClick={()=>openModal('help')} disabled={!!caught}><Icon name="help" size={24} fit/></button></div>
      </header>
      <div className={`bottle-area ${nearBottle?'bottle-near':''}`}>
        <button className="bottle" ref={bottle} onClick={()=>{if(!dragging)openMixer();}} aria-label="更换泡泡水图片" disabled={dipping||!!caught} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const file=e.dataTransfer.files[0];if(canGenerate&&file)openMixer(file);}}>
          <BottleArt open={nearBottle||phase==='dipping'}/><BottleMouth/>
        </button>
      </div>
      {phase==='dipping'&&<div className="bottle-area bottle-occluder" aria-hidden="true"><BottleFront/></div>}
      <div className="bottle-area bottle-decoration"><HangingTag src={recipe.reference}/></div>
      <button ref={wand} className={`wand ${dragging?'dragging':''} ${charging?'charging':''}`} style={wandStyle} aria-label={phase==='ready'?'点击泡泡棒蘸水':'按住棒柄吹泡泡'} disabled={dipping||!!caught||captureMode} onClick={e=>{if(e.detail===0&&live.current.phase==='ready')startDip();}} onPointerDown={down} onPointerMove={move} onPointerUp={e=>up(e)} onPointerCancel={e=>up(e,true)} onLostPointerCapture={e=>{if(pointer.current?.id===e.pointerId)up(e,true);}} onContextMenu={e=>e.preventDefault()} onBlur={()=>{if(started.current!==null&&!pointer.current)cancelBlow();}} onKeyDown={e=>{if((e.key===' '||e.key==='Enter')&&!e.repeat){e.preventDefault();if(phase==='ready')startDip();else if(!micOn)beginBlow();}}} onKeyUp={e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();endBlow();}}}>
        {phase==='blow'&&<WandFilm/>}
        <ArtImage src={asset('wand.png')} alt="" draggable="false"/><span className="handle-hint"><Icon name="hand" size={32}/></span>
      </button>
      {(captureMode||caught)&&<div className={`capture-jar ${caught?'caught':''}`}><Jar bubble={caught||undefined} open={!caught}/></div>}
      {caught&&<ArtImage className="caught-ghost" src={caught.variant.url} alt="" aria-hidden="true" style={{left:caught.x,top:caught.y,width:caught.variant.width*(scene.current?.pixel||2),height:caught.variant.height*(scene.current?.pixel||2)}}/>}
      <div className={`charge-meter ${phase==='blow'&&!captureMode&&!caught?'visible':''}`} role="progressbar" aria-label="蓄力" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(chargeProgress*100)} data-tier={charging?tier:''}>
        <div className="charge-track" aria-hidden="true">{Array.from({length:16},(_,i)=><i key={i} className={chargeProgress>i/16?'filled':''}/>)}</div>
      </div>
      {tutorial.step&&!modal&&!shelf&&!mixer&&!caught&&<Tutorial step={tutorial.step} onSkip={tutorial.skip} acting={dragging||charging||dipping}/>}
      <footer className="sea-toolbar">
        <div className="toolbar-group"><button className={`pixel-button capture-button ${captureMode?'mint active':'glass'}`} onClick={toggleCapture} disabled={!!caught||dipping} aria-pressed={captureMode}><Icon name={captureMode?'close':'jar'}/><span>{captureMode?'结束捕捉':'捕捉泡泡'}</span></button>{phase==='blow'&&!captureMode&&!caught&&<button className={`pixel-button mode-toggle ${micOn?'mint':'glass'}`} onClick={()=>void toggleMic()} disabled={micStarting||captureMode||!!caught} aria-pressed={micOn}><Icon name={micOn?'hand':'mic'}/><span>{micStarting?'开启中':micOn?'切换为长按模式':'切换为吹气模式'}</span>{micOn&&<span className="mic-level"><i style={{height:`${Math.max(10,micLevel*100)}%`}}/></span>}</button>}</div>
        <div className="toolbar-group"><button className="pixel-button glass change-water-button" onClick={()=>openMixer()} disabled={!!caught||dipping} aria-label="更换泡泡水"><Icon name="upload" size={28} fit/><span>更换泡泡水</span></button><button className="icon-button clear-button" onClick={()=>openModal('clear')} disabled={!bubbles.length||!!caught} aria-label="清空海里的泡泡"><Icon name="clear" size={28} fit/></button></div>
      </footer>
    </main>

    {mixer&&(canGenerate&&WebMixer?<Suspense fallback={<div className="workshop-loading" role="status">装瓶台准备中…<button className="pixel-button glass" onClick={()=>setMixer(false)}>回海里</button></div>}><WebMixer current={recipe} catalog={catalog} initialFile={initialFile} onAccount={bindAccount} onPrepare={prepareBottle} onUse={useBottle} onClose={()=>setMixer(false)}/></Suspense>:<Mixer current={recipe} catalog={catalog} onPrepare={prepareBottle} onUse={useBottle} onClose={()=>setMixer(false)}/>)}
    {shelf&&<section ref={collectionRoot} className="collection-screen" aria-label="我的泡泡收藏架" inert={!!modal||!!selected||photographing||!!photoPreview}>
      <header className="collection-header"><button className="pixel-button glass" onClick={()=>{setHighlightedId(null);setShelf(false);}}><Icon name="back"/>回海里</button><button className="pixel-button glass" aria-label="拍照保存收藏架" disabled={photographing} onClick={()=>void takePhoto('shelf')}><Icon name="camera" size={24} fit/>拍照</button></header>
      <div className="collection-title"><h1>我的泡泡收藏架</h1></div>
      <div className="shelf-grid polished-shelf">
        {shelfSlots.map((item,i)=><div className="shelf-cell" key={shelfPage*JARS_PER_PAGE+i} data-testid="jar-slot" data-slot={shelfPage*JARS_PER_PAGE+i} data-occupied={!!item} data-newly-collected={!!item&&item.collectionId===highlightedId}>
          <button className={`jar-button ${item?'':'empty-jar'} ${item?.collectionId===highlightedId?'just-collected':''}`} onClick={()=>item?inspect(item):captureIntoJar(shelfPage*JARS_PER_PAGE+i)} title={item?undefined:'去捕捉泡泡'} aria-label={item?`欣赏${bubbleName(item)}`:`空罐 ${shelfPage*JARS_PER_PAGE+i+1}，捕捉泡泡`}><Jar bubble={item}/></button>
          <WoodShelf/>
          <div className="jar-caption">{item&&<b title={bubbleName(item)}>{bubbleName(item)}</b>}</div>
        </div>)}
      </div>
      <nav className="shelf-pagination" aria-label="泡泡收藏架翻页"><button className="icon-button" aria-label="上一页" disabled={shelfPage===0} onClick={()=>setShelfPage(page=>page-1)}><Icon name="back"/></button><span aria-live="polite">{shelfPage+1} / {pageCount}</span><button className="icon-button next-page" aria-label="下一页" disabled={shelfPage>=pageCount-1} onClick={()=>setShelfPage(page=>page+1)}><Icon name="forward"/></button></nav>
    </section>}

    {photoPreview&&<PhotoDialog photo={photoPreview} onClose={()=>{setPhotoPreview(null);later(()=>photoTrigger.current?.focus({preventScroll:true}),0);}}/>}
    {toast&&!selected&&!photoPreview&&<div className="toast pixel-panel" role="status"><Icon name="sparkle" size={16}/>{toast}</div>}
    {modal==='capture-error'&&<Dialog title="没有存好" onClose={closeModal}>
      <div className="login-jar"><Jar bubble={caught||undefined}/></div><p className="form-error" role="alert">{error}</p>
      <div className="dialog-actions"><button className="pixel-button pale" disabled={busy} onClick={closeModal}>放回海里</button><button className="pixel-button cream" disabled={busy} onClick={()=>{if(pending.current)void saveCaught(pending.current);}}>{busy?'保存中':'重试收藏'}</button></div>
    </Dialog>}
    {modal==='help'&&<Dialog title="玩法" onClose={closeModal}><button className="pixel-button cream full-button" onClick={replayTutorial}>重新学习玩法</button><ol className="help-steps"><li><b>01</b><span>首次进入或更换泡泡水后，点一下泡泡棒蘸水，之后就可以连续吹。</span></li><li><b>02</b><span>按住棒柄，松开放飞。时间越长，像素越多。</span></li><li><b>03</b><span>点泡泡戳破；点“捕捉泡泡”后再点泡泡，可装入罐子。</span></li><li><b>04</b><span>点瓶子换泡泡水，再点上方图案装瓶。点收藏罐可以命名或放回。</span></li></ol><p className="demo-note">蘸水后，点“切换为吹气模式”开启麦克风。声音只在本机分析，不录音、不上传；环境声音也可能触发。</p></Dialog>}
    {modal==='clear'&&<Dialog title="清空海面？" onClose={closeModal}><div className="dialog-actions"><button className="pixel-button cream" onClick={()=>{scene.current?.clear();setModal(null);setCaptureMode(false);}}>清空海面</button><button className="pixel-button pale" onClick={closeModal}>取消</button></div></Dialog>}
    {selected&&<Dialog title="泡泡" onClose={closeInspection}>
      {toast&&<p className="inspect-hint" role="status">{toast}</p>}
      {!editingName&&<div className="inspect-jar" data-testid={releasing?'release-animation':undefined}><Jar bubble={selected} large open={releasing} releasing={releasing}/></div>}
      {editingName?<form className="rename-form" onSubmit={e=>{e.preventDefault();void rename();}}><label className="field-label" htmlFor="bubble-name">泡泡名字</label><input className="pixel-input" id="bubble-name" value={bubbleNameDraft} onChange={e=>setBubbleNameDraft(e.target.value)} maxLength={20} disabled={busy} autoComplete="off" enterKeyHint="done" autoFocus/><div className="dialog-actions"><button type="button" className="pixel-button pale" onClick={()=>{setEditingName(false);setError('');}} disabled={busy}>取消</button><button type="submit" className="pixel-button cream" disabled={busy||!bubbleNameDraft.trim()}>保存名字</button></div></form>:<><button className="bubble-name-button" aria-label="修改泡泡名字" disabled={busy} onClick={()=>{setToast('');clearTimeout(msgTimer.current);setBubbleNameDraft(bubbleName(selected));setEditingName(true);}}>{bubbleName(selected)}<Icon name="edit" size={16}/></button>{!releasing&&<CollectionActions key={selected.collectionId+':'+bubbleName(selected)} bubble={selected} onBusy={setBusy}/>}<button className="pixel-button pale full-button release-button" onClick={()=>void release()} disabled={busy}>{releasing?'放回中':'放回海里'}<Icon name="upload" size={16}/></button></>}
      {error&&<p className="form-error" role="alert">{error}</p>}
    </Dialog>}
  </div>;
}
