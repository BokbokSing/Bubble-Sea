import { asset } from '../catalog';
import { loadImage } from './images';
import { identityMatrix, multiplyMatrix, photoMatrix } from '../compat';

type Box={x:number;y:number;width:number;height:number};
type Layer={src:string;box:Box;opacity:number;a:number;b:number;c:number;d:number;repeat?:boolean};
export interface PhotoSnapshot {kind:'sea'|'shelf';region:Box;backgroundRegion?:Box;backgroundPosition:string;layers:Layer[]}
const box=(rect:DOMRect):Box=>({x:rect.left,y:rect.top,width:rect.width,height:rect.height});

// An explicit artwork allowlist keeps controls, labels, hints and selection outlines out.
// Geometry and canvas data are captured synchronously before loading any images.
export function snapshotPhoto(root:HTMLElement,kind:PhotoSnapshot['kind'],framing:'artwork'|'viewport'='artwork'):PhotoSnapshot{
  if(root.querySelector('[data-art-state="loading"],[data-art-state="failed"]'))throw new Error('图片还没加载完整，请稍后再拍照。');
  let region=box(root.getBoundingClientRect());
  const backgroundRegion=framing==='viewport'?{...region}:undefined;
  if(framing==='viewport'){
    const viewport=window.visualViewport,x=Math.max(region.x,viewport?.offsetLeft??0),y=Math.max(region.y,viewport?.offsetTop??0);
    region={x,y,width:Math.max(1,Math.min(region.x+region.width,(viewport?.offsetLeft??0)+(viewport?.width??innerWidth))-x),
      height:Math.max(1,Math.min(region.y+region.height,(viewport?.offsetTop??0)+(viewport?.height??innerHeight))-y)};
  }else if(kind==='shelf'){
    const pieces=[...root.querySelectorAll('.jar,.wood-board')].map(el=>el.getBoundingClientRect()).filter(r=>r.width&&r.height);
    if(!pieces.length)throw new Error('收藏架还在准备中，请稍后拍照。');
    const padding=24,x=Math.min(...pieces.map(r=>r.left))-padding,y=Math.min(...pieces.map(r=>r.top))-padding;
    region={x,y,width:Math.max(...pieces.map(r=>r.right))-x+padding,height:Math.max(...pieces.map(r=>r.bottom))-y+padding};
  }
  const layers:Layer[]=[];
  const add=(el:Element|null,repeat=false)=>{
    if(!el)return;
    const rect=el.getBoundingClientRect(),style=getComputedStyle(el);
    if(!rect.width||!rect.height||style.visibility==='hidden')return;
    let opacity=1,matrix=identityMatrix();
    for(let node:Element|null=el;node;node=node.parentElement){
      const css=getComputedStyle(node);
      if(css.display==='none')return;
      opacity*=Number(css.opacity);
      matrix=multiplyMatrix(photoMatrix(css.transform,css.rotate,css.scale),matrix);
      if(node===root)break;
    }
    if(opacity<=0)return;
    let src='';
    if(el instanceof HTMLImageElement)src=el.currentSrc||el.src;
    else if(el instanceof HTMLCanvasElement)src=el.toDataURL('image/png');
    else if(el instanceof SVGSVGElement){
      const copy=el.cloneNode(true) as SVGSVGElement;
      copy.setAttribute('xmlns','http://www.w3.org/2000/svg');
      copy.setAttribute('width',String(parseFloat(style.width)));copy.setAttribute('height',String(parseFloat(style.height)));
      src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(copy));
    }else if(repeat)src=style.backgroundImage.match(/^url\(["']?(.*?)["']?\)$/)?.[1]||'';
    if(!src)return;
    const w=parseFloat(style.width),h=parseFloat(style.height),{a,b,c,d}=matrix;
    const corners=[[0,0],[w,0],[0,h],[w,h]].map(([x,y])=>({x:a*x+c*y,y:b*x+d*y}));
    // Reconstruct the transformed element's local origin from its bounding box.
    const x=rect.left-Math.min(...corners.map(p=>p.x)),y=rect.top-Math.min(...corners.map(p=>p.y));
    let width=w,height=h,dx=0,dy=0;
    if(el instanceof HTMLImageElement&&style.objectFit==='contain'&&el.naturalWidth){
      const scale=Math.min(w/el.naturalWidth,h/el.naturalHeight);
      width=el.naturalWidth*scale;height=el.naturalHeight*scale;dx=(w-width)/2;dy=(h-height)/2;
    }
    layers.push({src,opacity,a,b,c,d,box:{x:x+a*dx+c*dy,y:y+b*dx+d*dy,width,height},repeat});
  };
  const jar=(el:Element)=>{
    for(const selector of ['.jar-back-art','.jar-contents img','.jar-front-art','.jar-cap-art'])add(el.querySelector(selector));
  };
  if(kind==='sea'){
    add(root.querySelector('.bubble-canvas'));
    root.querySelectorAll('.bubble-sprite').forEach(el=>add(el));
    for(const selector of ['.bottle .bottle-body-art','.bottle .bottle-cap-art','.wand-film','.wand>img','.bottle-decoration .tag-art','.bottle-decoration .tag-image-window img'])add(root.querySelector(selector));
    root.querySelectorAll('.capture-jar .jar').forEach(jar);
  }else{
    root.querySelectorAll('.wood-board').forEach(el=>{el.querySelectorAll('.wood-end,.wood-middle').forEach(part=>add(part,part.classList.contains('wood-middle')));});
    root.querySelectorAll('.shelf-grid .jar').forEach(jar);
  }
  return {kind,region,backgroundRegion,backgroundPosition:getComputedStyle(root).backgroundPosition,layers};
}

export async function renderPhoto(snapshot:PhotoSnapshot):Promise<string>{
  const {region,layers,kind}=snapshot;
  const [background,...images]=await Promise.all([asset('sea.webp'),...layers.map(l=>l.src)].map(loadImage));
  const scale=Math.min(3,1200/region.width,2200/Math.max(region.width,region.height));
  const w=Math.round(region.width*scale),h=Math.round(region.height*scale);
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('当前设备暂时无法生成照片。');
  ctx.save();ctx.scale(w/region.width,h/region.height);
  const bgRegion=snapshot.backgroundRegion??region;
  const bgScale=Math.max(bgRegion.width/background.width,bgRegion.height/background.height),bw=background.width*bgScale,bh=background.height*bgScale;
  const percent=(value:string|undefined,fallback:number)=>value?.endsWith('%')?parseFloat(value)/100:fallback;
  const [px,py]=snapshot.backgroundPosition.split(' ');
  ctx.imageSmoothingEnabled=true;
  ctx.drawImage(background,bgRegion.x-region.x+(bgRegion.width-bw)*percent(px,.5),bgRegion.y-region.y+(bgRegion.height-bh)*percent(py,1),bw,bh);
  if(kind==='shelf'){ctx.fillStyle='rgba(7,61,101,.788235)';ctx.fillRect(0,0,region.width,region.height);}
  ctx.imageSmoothingEnabled=false;
  layers.forEach((layer,i)=>{
    const image=images[i],b=layer.box;
    ctx.save();ctx.globalAlpha=layer.opacity;ctx.translate(b.x-region.x,b.y-region.y);ctx.transform(layer.a,layer.b,layer.c,layer.d,0,0);
    if(layer.repeat){
      ctx.beginPath();ctx.rect(0,0,b.width,b.height);ctx.clip();
      const tileWidth=image.width/image.height*b.height;
      for(let x=0;x<b.width;x+=tileWidth)ctx.drawImage(image,x,0,tileWidth,b.height);
    }else ctx.drawImage(image,0,0,b.width,b.height);
    ctx.restore();
  });
  ctx.restore();return canvas.toDataURL('image/png');
}
