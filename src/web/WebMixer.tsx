import { useEffect, useRef, useState } from 'react';
import { Mixer, type MixerProps } from '../components/Mixer';
import { Dialog } from '../components/Dialog';
import { Icon } from '../Icon';
import { readUpload } from '../upload';
import type { DemoUser, Recipe, Variant } from '../types';
import { createPatternImage } from '../export/images';
import { savePatternImage } from '../platform';
import { patternFilename } from '../attribution';
import { CropDialog } from './CropDialog';
import { webApi } from './api';
import { GENERATION_COST, type CustomRequest, type Workspace } from './types';

export default function WebMixer(props:MixerProps&{initialFile?:File;onAccount:(user:DemoUser)=>Promise<void>}) {
  const [workspace,setWorkspace]=useState<Workspace>(),[tab,setTab]=useState<'presets'|'mine'>('presets');
  const [crop,setCrop]=useState<{src:string;name:string}>(),[draft,setDraft]=useState<CustomRequest>();
  const [start,setStart]=useState(0),[auth,setAuth]=useState(false),[authBusy,setAuthBusy]=useState(false);
  const [mixing,setMixing]=useState(false),[reading,setReading]=useState(false),[exporting,setExporting]=useState(false);
  const [message,setMessage]=useState(''),[error,setError]=useState(''),[generated,setGenerated]=useState(false);
  const input=useRef<HTMLInputElement>(null),alive=useRef(true),version=useRef(0);
  const refresh=async()=>{
    const state=await webApi.getWorkspace();if(alive.current)setWorkspace(state);return state;
  };
  const loadFile=async(file:File)=>{
    const token=++version.current;setError('');setMessage('');setReading(true);
    try{const src=await readUpload(file);if(alive.current&&token===version.current)setCrop({src,name:file.name});}
    catch(e){if(alive.current&&token===version.current)setError(e instanceof Error?e.message:'图片无法打开。');}
    finally{if(alive.current&&token===version.current)setReading(false);}
  };
  useEffect(()=>{
    void refresh().then(state=>{if(state.account)return props.onAccount(state.account);}).catch(e=>{if(alive.current)setError(e.message);});
    if(props.initialFile)void loadFile(props.initialFile);
    const update=()=>{void refresh().catch(()=>{});};window.addEventListener('storage',update);
    return()=>{alive.current=false;version.current++;window.removeEventListener('storage',update);};
  },[]);
  const begin=()=>{
    setError('');setMessage('');if(!workspace)return;
    if(!workspace.account){setAuth(true);return;}
    if(workspace.balance<GENERATION_COST){setError('内测积分已用完，可以继续使用已有图案；需要补充请联系内测组织者。');return;}
    setStart(value=>value+1);
  };
  const confirmCrop=(image:{file:File;reference:string})=>{
    setDraft({requestId:crypto.randomUUID(),...image});setCrop(undefined);setGenerated(false);setStart(0);
    if(!workspace?.account)setAuth(true);
    else if(workspace.balance>=GENERATION_COST)setStart(1);
    else setError('内测积分已用完，可以继续使用已有图案；需要补充请联系内测组织者。');
  };
  const authenticate=async()=>{
    if(authBusy)return;setAuthBusy(true);setError('');
    try{
      const state=await webApi.authenticate();if(!alive.current)return;
      setWorkspace(state);if(state.account)await props.onAccount(state.account);
      if(!alive.current)return;setAuth(false);setStart(value=>value+1);
    }catch(e){if(alive.current)setError(e instanceof Error?e.message:'登录暂时不可用。');}
    finally{if(alive.current)setAuthBusy(false);}
  };
  const generate=async()=>{
    const record=await webApi.generate(draft!);
    // A successful durable result stays successful even if the subsequent balance refresh fails.
    if(alive.current){
      setGenerated(true);
      setWorkspace(s=>s&&s.generations.some(g=>g.requestId===record.requestId)?s:s?{...s,balance:s.balance-record.cost,generations:[record,...s.generations]}:s);
      void refresh().catch(()=>{});
    }
    return props.onPrepare(record.recipe);
  };
  const save=async(recipe:Recipe,variant:Variant)=>{
    if(exporting)return;setExporting(true);setError('');
    try{
      const bubble={id:recipe.id,recipeId:recipe.id,name:recipe.name,authorId:recipe.authorId,variant,palette:recipe.palette,createdAt:new Date().toISOString()};
      const data=await createPatternImage(bubble);
      await savePatternImage(data,patternFilename(bubble));
    }catch(e){setError(e instanceof Error?e.message:'图纸暂时无法保存。');}
    finally{setExporting(false);}
  };
  const chooseTab=(next:'presets'|'mine')=>{setTab(next);setDraft(undefined);setStart(0);setGenerated(false);setError('');setMessage('');};
  const controls=<>
    <div className="recipe-tabs" aria-label="泡泡水来源">
      <button className="pixel-button glass" aria-pressed={tab==='presets'&&!draft} disabled={mixing||reading} onClick={()=>chooseTab('presets')}>泡泡图鉴</button>
      <button className="pixel-button glass" aria-pressed={tab==='mine'&&!draft} disabled={mixing||reading} onClick={()=>chooseTab('mine')}>我的泡泡水</button>
      <button className="pixel-button cream" disabled={mixing||reading||!workspace} onClick={()=>input.current?.click()}><Icon name="upload" size={24} fit/>上传图片</button>
    </div>
    <div className="credit-line">{webApi.mode==='mock'&&<span className="mock-label">MOCK 内测</span>}<span data-testid="credit-balance">{workspace?.account?`${workspace.balance} 积分`:'首次登录赠送 1000 积分'}</span></div>
    {draft&&!mixing&&!generated&&<button className="pixel-button cream" disabled={!workspace} onClick={begin}>装瓶 · {GENERATION_COST} 积分</button>}
    {generated&&webApi.mode==='mock'&&<span className="mock-result-note">当前为预设图案演示结果</span>}
    <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden aria-label="上传图片" onChange={e=>{const file=e.target.files?.[0];if(file)void loadFile(file);e.target.value='';}}/>
    {reading&&<span role="status">读取图片中</span>}{message&&<span role="status">{message}</span>}
    {error&&!auth&&<p className="form-error" role="alert">{error}</p>}
    {!workspace&&error&&<button className="pixel-button glass" onClick={()=>{setError('');void refresh().catch(e=>setError(e.message));}}>重新读取</button>}
  </>;
  const overlay=<>
    {crop&&<CropDialog source={crop} onClose={()=>setCrop(undefined)} onConfirm={confirmCrop}/>}
    {auth&&<Dialog title="自定义泡泡" onClose={()=>{if(!authBusy){setAuth(false);setError('');}}}>
      <p className="auth-note">{webApi.mode==='mock'?'登录方式待定，当前使用本机模拟账号。':'登录后生成自己的泡泡，保存到你的账号。'}</p>
      <p className="auth-note">首次赠送 1000 积分，成功生成一套消耗 200。</p>
      {error&&<p className="form-error" role="alert">{error}</p>}
      <button className="pixel-button cream full-button" disabled={authBusy} onClick={()=>void authenticate()}>{authBusy?'准备中':webApi.mode==='mock'?'使用内测账号':'登录后继续'}</button>
    </Dialog>}
  </>;
  return <Mixer {...props} showRandom={tab==='presets'} catalog={tab==='presets'?props.catalog:workspace?.generations.map(g=>g.recipe)||[]} onDropFile={loadFile}
    custom={{draft:draft?{id:draft.requestId,src:draft.reference,start,generate,requestStart:begin}:undefined,controls,overlay,onBusyChange:setMixing,onSave:(r,v)=>void save(r,v)}}/>;
}
