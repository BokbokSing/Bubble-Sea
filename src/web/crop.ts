export interface Crop {x:number; y:number; width:number; height:number}
export const FULL_CROP: Crop = {x:0,y:0,width:1,height:1};
export function clampCrop(crop:Crop):Crop {
  const width=Math.max(.02,Math.min(1,crop.width)),height=Math.max(.02,Math.min(1,crop.height));
  return {width,height,x:Math.max(0,Math.min(1-width,crop.x)),y:Math.max(0,Math.min(1-height,crop.y))};
}
export async function cropImage(src:string,name:string,crop:Crop) {
  const img=await new Promise<HTMLImageElement>((resolve,reject)=>{
    const el=new Image();el.onload=()=>resolve(el);el.onerror=()=>reject(new Error('图片无法打开，请换一张。'));el.src=src;
  });
  const c=clampCrop(crop),sx=Math.round(c.x*img.naturalWidth),sy=Math.round(c.y*img.naturalHeight);
  const sw=Math.min(img.naturalWidth-sx,Math.max(1,Math.round(c.width*img.naturalWidth))),sh=Math.min(img.naturalHeight-sy,Math.max(1,Math.round(c.height*img.naturalHeight)));
  const scale=Math.min(1,1024/Math.max(sw,sh)),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(sw*scale));canvas.height=Math.max(1,Math.round(sh*scale));
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('暂时无法裁剪图片。');
  ctx.drawImage(img,sx,sy,sw,sh,0,0,canvas.width,canvas.height);
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('图片裁剪失败。')),'image/png'));
  const preview=document.createElement('canvas'),ratio=Math.min(1,256/Math.max(canvas.width,canvas.height));
  preview.width=Math.max(1,Math.round(canvas.width*ratio));preview.height=Math.max(1,Math.round(canvas.height*ratio));
  preview.getContext('2d')!.drawImage(canvas,0,0,preview.width,preview.height);
  return {file:new File([blob],name.replace(/\.[^.]+$/,'')+'.png',{type:'image/png'}),reference:preview.toDataURL('image/png')};
}
