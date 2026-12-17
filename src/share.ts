import { ARTWORK_AUTHORS } from './attribution';
import { APP_NAME } from './branding';

export const SHARE_AUTHOR=ARTWORK_AUTHORS['pixel-fiber-ball'].handle;

/** A public reference URL in the note body, not a native mini-tool attachment.
 * Keep empty until the real published entry is available; never share localhost. */
export function publicToolUrl(value:string|undefined){
  if(!value)return '';
  try{
    const url=new URL(value.trim());
    if(url.protocol!=='https:'||!['xiaohongshu.com','xhslink.com'].some(domain=>url.hostname===domain||url.hostname.endsWith('.'+domain)))return '';
    if(url.username||url.password)return '';
    return url.href;
  }catch{return '';}
}

export function buildPhotoNote(data:string,kind:'sea'|'shelf',toolUrl=import.meta.env.VITE_XHS_TOOL_URL){
  const entry=publicToolUrl(toolUrl);
  return {
    title:kind==='sea'?`我在${APP_NAME}吹出的这一刻`:'我的泡泡收藏架',
    // The documented API accepts plain text only. This credit does not claim
    // a resolved account mention; the user confirms @ and the tool in the app.
    content:`${kind==='sea'?`在${APP_NAME}吹了一海的像素泡泡。`:'把喜欢的泡泡收进了我的收藏架。'}\n图案作者：${SHARE_AUTHOR}\n#${APP_NAME}${entry?`\n小工具入口：${entry}`:''}`,
    pageType:'photo_publish',
    mediaInfo:{image_resources:[{url:data}]},
  };
}
