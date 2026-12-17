import { useRef, useState } from 'react';
import { Dialog } from './Dialog';
import { Icon } from '../Icon';
import { isNativeCancel, nativeMethod, platformMessage, savePhotoImage } from '../platform';
import { buildPhotoNote, SHARE_AUTHOR } from '../share';
import { APP_NAME } from '../branding';

export interface CapturedPhoto {data:string;kind:'sea'|'shelf';filename:string}

export function PhotoDialog({photo,onClose}:{photo:CapturedPhoto;onClose:()=>void}){
  const [action,setAction]=useState<'save'|'share'|null>(null),[message,setMessage]=useState(''),[error,setError]=useState('');
  const working=useRef(false);
  const run=async(which:'save'|'share')=>{
    if(working.current)return;working.current=true;setAction(which);setMessage('');setError('');
    try{
      if(which==='save')setMessage(await savePhotoImage(photo.data,photo.filename));
      else{
        const post=nativeMethod('postNote');
        if(!post){setMessage('请在小红书小工具中打开后发笔记。');return;}
        await post(buildPhotoNote(photo.data,photo.kind));
        setMessage('已进入笔记发布流程。');
      }
    }catch(e){if(!isNativeCancel(e))setError(platformMessage(e,which==='save'?'照片没有保存好，请重试。':'暂时无法打开笔记发布页，请重试。'));}
    finally{working.current=false;setAction(null);}
  };
  return <Dialog title="照片" wide onClose={()=>{if(!working.current)onClose();}}>
    <div className="photo-preview"><img src={photo.data} alt={photo.kind==='sea'?'当前海面照片':'当前收藏架照片'}/></div>
    <div className="export-buttons photo-actions">
      <button className="pixel-button cream" disabled={!!action} onClick={()=>void run('save')}><Icon name="download" size={20} fit/>{action==='save'?'保存中':'保存照片'}</button>
      <button className="pixel-button mint" disabled={!!action} onClick={()=>void run('share')}><Icon name="share" size={20} fit/>{action==='share'?'准备中':'发笔记'}</button>
    </div>
    <p className="photo-publish-hint">发布前请确认 {SHARE_AUTHOR}，并添加「{APP_NAME}」小工具。</p>
    {message&&<p className="export-message" role="status">{message}</p>}
    {error&&<p className="form-error" role="alert">{error}</p>}
  </Dialog>;
}
