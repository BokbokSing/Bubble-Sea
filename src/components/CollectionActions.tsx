import { useEffect, useRef, useState } from 'react';
import type { CollectionItem } from '../types';
import { Icon } from '../Icon';
import { createPatternImage } from '../export/images';
import { isClientVersionAtLeast, isNativeCancel, nativeMethod, platformMessage, savePatternImage } from '../platform';
import { customGenerationEnabled } from '../edition';
import { artworkAuthor, patternFilename } from '../attribution';

export function CollectionActions({bubble,onBusy}:{bubble:CollectionItem;onBusy:(busy:boolean)=>void}){
  const webEdition=customGenerationEnabled();
  const [action,setAction]=useState(''),[message,setMessage]=useState(''),[error,setError]=useState('');
  const [follow,setFollow]=useState(-1);
  const working=useRef(false);
  useEffect(()=>{
    if(webEdition)return;
    let current=true;
    void isClientVersionAtLeast(9510).then(async supported=>{
      if(!supported)return;
      const result=await nativeMethod('getFollowStatus')?.();
      if(current&&result)setFollow(Number(result.follow_status));
    }).catch(()=>{});
    return()=>{current=false;};
  },[webEdition]);
  const run=async(which:string,operation:()=>Promise<void>)=>{
    if(working.current)return;working.current=true;setAction(which);onBusy(true);setMessage('');setError('');
    try{await operation();}catch(e){if(!isNativeCancel(e))setError(e instanceof Error?e.message:platformMessage(e,'操作没有完成，请重试。'));}
    finally{working.current=false;setAction('');onBusy(false);}
  };
  const save=()=>run('save',async()=>{
    const data=await createPatternImage(bubble);
    setMessage(await savePatternImage(data,patternFilename(bubble)));
  });
  const followAuthor=()=>run('follow',async()=>{
    const followApi=nativeMethod('followAuthor');
    if(!followApi||!await isClientVersionAtLeast(9510)){setMessage(window.xhs?.miniTool?'当前版本暂不支持关注作者，请更新小红书后重试。':'请在小红书小工具中关注作者。');return;}
    const result=await followApi(),status=Number(result.follow_status);setFollow(status);
    if(status!==1&&status!==2)throw new Error('暂时无法关注，请重试。');
  });
  return <div className="collection-actions">
    <div className="export-buttons export-buttons-single"><button className="pixel-button cream" disabled={!!action} onClick={()=>void save()}><Icon name="download"/>{action==='save'?'保存中':'保存图纸'}</button></div>
    {artworkAuthor(bubble).handle==='@像素纤维球'&&<p className="pattern-use-note">欢迎晒拼豆成品，完整图纸请留作自用。</p>}
    {webEdition?<p className="artwork-credit" aria-label="图纸作者">{artworkAuthor(bubble).handle}</p>:<button className="follow-author" disabled={!!action||follow===1||follow===2} onClick={()=>void followAuthor()}><Icon name={follow===1?'check':'user'} size={16}/>{follow===1?'已关注':follow===2?'作者本人':action==='follow'?'关注中':'关注作者'}</button>}
    {message&&<p className="export-message" role="status">{message}</p>}{error&&<p className="form-error" role="alert">{error}</p>}
  </div>;
}
