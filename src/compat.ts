/** Small fallbacks for the plain JSON snapshots and layout used by Bubble Sea. */
export function cloneData<T>(value:T):T {
  return typeof structuredClone==='function'?structuredClone(value):JSON.parse(JSON.stringify(value)) as T;
}
export function newId(){
  if(typeof crypto!=='undefined'&&typeof crypto.randomUUID==='function')return crypto.randomUUID();
  const bytes=new Uint8Array(16);
  if(typeof crypto!=='undefined'&&typeof crypto.getRandomValues==='function')crypto.getRandomValues(bytes);
  else for(let i=0;i<bytes.length;i++)bytes[i]=Math.floor(Math.random()*256);
  bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
  const hex=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}
export function observeSize(element:Element,changed:()=>void):{disconnect:()=>void}{
  if(typeof ResizeObserver==='function'){
    const observer=new ResizeObserver(changed);observer.observe(element);return observer;
  }
  // These views have fixed artwork sizes; viewport changes are the only resize
  // source on the legacy path. Content changes already rerun their layout effect.
  window.addEventListener('resize',changed);
  return {disconnect:()=>window.removeEventListener('resize',changed)};
}
export function scrollByPixels(element:HTMLElement|null,left:number){
  if(!element)return;
  if(typeof element.scrollBy==='function')element.scrollBy({left,behavior:'smooth'});
  else element.scrollLeft+=left;
}
export type LinearMatrix={a:number;b:number;c:number;d:number};
export const identityMatrix=():LinearMatrix=>({a:1,b:0,c:0,d:1});
export function multiplyMatrix(x:LinearMatrix,y:LinearMatrix):LinearMatrix{
  return {a:x.a*y.a+x.c*y.b,b:x.b*y.a+x.d*y.b,c:x.a*y.c+x.c*y.d,d:x.b*y.c+x.d*y.d};
}
export function photoMatrix(transform:string,rotate='none',scale='none'):LinearMatrix{
  let matrix=identityMatrix();
  if(transform&&transform!=='none'){
    const values=transform.slice(transform.indexOf('(')+1,-1).split(',').map(Number);
    matrix=transform.startsWith('matrix3d')?{a:values[0],b:values[1],c:values[4],d:values[5]}:{a:values[0],b:values[1],c:values[2],d:values[3]};
  }
  if(rotate&&rotate!=='none'){
    const angle=parseFloat(rotate)*(rotate.endsWith('rad')?1:rotate.endsWith('turn')?2*Math.PI:Math.PI/180);
    const c=Math.cos(angle),s=Math.sin(angle);matrix=multiplyMatrix({a:c,b:s,c:-s,d:c},matrix);
  }
  if(scale&&scale!=='none'){
    const [x,y]=scale.split(' ').map(Number);matrix=multiplyMatrix({a:x,b:0,c:0,d:y??x},matrix);
  }
  return matrix;
}
