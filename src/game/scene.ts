import { RECIPES } from '../catalog';
import type { BubbleSnapshot, FloatingBubble, Recipe, Variant } from '../types';
import { advanceBubble, RULES, variantAt } from './rules';
import { BURST_BUDGET, BURST_STYLES, launchBurst, splitBurstShape, type BurstShape } from './burst';
import { drawBurst, prepareBurstArtwork, type BurstArtwork, type ShapeBurst } from './burst-renderer';
import { cloneData, newId, observeSize } from '../compat';
import { ART_RETRY_EVENT, loadArtwork } from '../art-loader';

export class BubbleScene {
  bubbles:FloatingBubble[]=[];width=0;height=0;pixel=3;paused=false;
  private images=new Map<string,HTMLImageElement>();private bursts:ShapeBurst[]=[];
  private burstShapes=new Map<string,{shape:BurstShape;artwork?:BurstArtwork}>();
  private reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
  private raf=0;private last=0;private elapsed=0;private seeded=false;
  private observer:{disconnect:()=>void};private disposed=false;
  private loading=new Map<string,Promise<void>>();
  private charge?:{recipe:Recipe;seconds:number;x:number;y:number};
  private film?:{x:number;y:number;width:number};
  constructor(private canvas:HTMLCanvasElement,private changed:(bubbles:FloatingBubble[])=>void,private rendered?:(bubbles:FloatingBubble[])=>void){
    this.observer=observeSize(canvas,()=>this.resize());this.resize();
    void this.load();this.raf=requestAnimationFrame(this.tick);
    window.addEventListener(ART_RETRY_EVENT,this.retryImages);
  }
  async loadRecipe(recipe:Recipe){
    await Promise.all(recipe.variants.map(v=>{
      if(this.images.has(v.url))return Promise.resolve();
      if(this.loading.has(v.url))return this.loading.get(v.url)!;
      const pending=loadArtwork(v.url).then(im=>{this.images.set(v.url,im);this.loading.delete(v.url);},error=>{this.loading.delete(v.url);throw error;});
      this.loading.set(v.url,pending);return pending;
    }));
  }
  private retryImages=()=>{void this.load();};
  private async load(){
    await Promise.all(RECIPES.map(r=>this.loadRecipe(r).catch(()=>undefined)));
    if(!this.disposed&&!this.seeded){this.seeded=true;
      this.spawn(RECIPES[1],1.2,this.width*.27,this.height*.29);
      this.spawn(RECIPES[0],2.1,this.width*.72,this.height*.35);
      this.spawn(RECIPES[1],.3,this.width*.6,this.height*.18);
    }
  }
  private resize(){
    const rect=this.canvas.getBoundingClientRect();const oldW=this.width,oldH=this.height;
    this.width=rect.width;this.height=rect.height;this.pixel=rect.width<600?2:3;
    this.canvas.width=Math.ceil(rect.width/this.pixel);this.canvas.height=Math.ceil(rect.height/this.pixel);
    if(oldW&&oldH)for(const b of this.bubbles){b.x=b.x/oldW*this.width;b.y=b.y/oldH*this.height;}
    if(oldW&&oldH)for(const burst of this.bursts){burst.x=burst.x/oldW*this.width;burst.y=burst.y/oldH*this.height;burst.pixel=this.pixel;}
  }
  setFilm(film?:{x:number;y:number;width:number}){this.film=film;}
  setCharge(recipe:Recipe,seconds:number,x:number,y:number){this.charge={recipe,seconds,x,y};}
  cancelCharge(){this.charge=undefined;}
  spawn(recipe:Recipe,seconds:number,x:number,y:number){
    const variant=variantAt(recipe,seconds);
    const bubble:FloatingBubble={id:newId(),recipeId:recipe.id,name:recipe.name,authorId:recipe.authorId,variant:{...variant},palette:[...recipe.palette],createdAt:new Date().toISOString(),x,y,vx:(Math.random()>.5?1:-1)*(9+Math.random()*10),vy:-30-Math.random()*15,age:0};
    const live=this.bubbles.filter(b=>b.fading===undefined);
    if(live.length>=RULES.maxBubbles)live[0].fading=1;
    this.bubbles.push(bubble);this.notify();return bubble;
  }
  private notify(){this.changed(this.bubbles.map(b=>({...b})));}
  private burstShape(variant:Variant,image:HTMLImageElement,reducedMotion:boolean){
    const limit=reducedMotion?1:BURST_STYLES[variant.key].pieces;
    const key=`${variant.url}:${variant.width}x${variant.height}:${limit}`;
    const cached=this.burstShapes.get(key);if(cached)return cached;
    const sample=document.createElement('canvas');sample.width=variant.width;sample.height=variant.height;
    let rgba:Uint8ClampedArray|undefined;
    try{
      const ctx=sample.getContext('2d',{willReadFrequently:true});
      if(ctx){ctx.imageSmoothingEnabled=false;ctx.drawImage(image,0,0,variant.width,variant.height);rgba=ctx.getImageData(0,0,variant.width,variant.height).data;}
    }catch{/* Unreadable remote images use the original image for a short fade. */}
    const shape=splitBurstShape(variant.width,variant.height,rgba,limit);
    const prepared={shape,artwork:reducedMotion?undefined:prepareBurstArtwork(shape)};
    this.burstShapes.set(key,prepared);return prepared;
  }
  pop(id:string){const b=this.bubbles.find(item=>item.id===id);if(!b)return false;
    const image=this.images.get(b.variant.url);
    if(image){
      const reducedMotion=this.reducedMotion.matches,{shape,artwork}=this.burstShape(b.variant,image,reducedMotion);
      const pieces=launchBurst(shape,b.variant.key,reducedMotion);
      // Begin at the visible, bobbing sprite position, not its physics anchor.
      this.bursts.push({...this.visualPosition(b),image,shape,artwork,pieces,pixel:this.pixel,age:0,reducedMotion,duration:(reducedMotion||!artwork) ? .2 : BURST_STYLES[b.variant.key].duration});
      // Drop whole oldest effects under rapid taps; never cut holes into a new shape.
      while(this.bursts.length>8||this.bursts.reduce((sum,burst)=>sum+burst.pieces.length,0)>BURST_BUDGET)this.bursts.shift();
    }
    this.bubbles=this.bubbles.filter(item=>item.id!==id);this.notify();return true;
  }
  take(id:string):FloatingBubble|undefined{const b=this.bubbles.find(item=>item.id===id);this.bubbles=this.bubbles.filter(item=>item.id!==id);this.notify();return b;}
  restore(b:FloatingBubble){if(!this.bubbles.some(item=>item.id===b.id)){this.bubbles.push(b);this.notify();}}
  async loadSnapshot(snapshot:BubbleSnapshot){
    await this.loadRecipe({id:snapshot.recipeId,name:snapshot.name,description:'',reference:'',palette:snapshot.palette,variants:[snapshot.variant]});
  }
  release(snapshot:BubbleSnapshot){
    if(this.bubbles.some(b=>b.id===snapshot.id))return;
    const live=this.bubbles.filter(b=>b.fading===undefined);if(live.length>=RULES.maxBubbles)live[0].fading=1;
    this.bubbles.push({...cloneData(snapshot),x:this.width*.5,y:this.height*.48,vx:12,vy:-32,age:0});this.notify();
  }
  clear(){for(const b of [...this.bubbles])this.pop(b.id);}
  snapshot(b:FloatingBubble):BubbleSnapshot{const {id,recipeId,name,customName,variant,palette,createdAt,authorId}=b;return cloneData({id,recipeId,name,customName,variant,palette,createdAt,...(authorId?{authorId}:{})});}
  visualPosition(b:FloatingBubble){return {x:b.x,y:b.y+Math.sin(this.elapsed*1.2+b.age)*1.3*this.pixel};}
  private tick=(now:number)=>{
    if(this.disposed)return;
    const dt=Math.min((now-(this.last||now))/1000,.045);this.last=now;
    if(!this.paused&&!document.hidden){this.elapsed+=dt;for(const b of this.bubbles){advanceBubble(b,dt,this.width,this.height,this.pixel);if(b.fading!==undefined)b.fading-=dt*.7;}
      const count=this.bubbles.length;
      this.bubbles=this.bubbles.filter(b=>b.fading===undefined||b.fading>0);
      if(this.bubbles.length!==count)this.notify();
      for(const burst of this.bursts)burst.age+=dt;
      this.bursts=this.bursts.filter(burst=>burst.age<burst.duration);
    }
    this.draw();this.rendered?.(this.bubbles);
    this.raf=requestAnimationFrame(this.tick);
  };
  private draw(){
    const ctx=this.canvas.getContext('2d');if(!ctx)return;const p=this.pixel;
    ctx.clearRect(0,0,this.canvas.width,this.canvas.height);ctx.imageSmoothingEnabled=false;
    // Floating sprites are composited at fractional CSS positions by the view.
    // Only the contour flies apart; the interior dissolves within its alpha mask.
    for(const burst of this.bursts)drawBurst(ctx,burst,p);
    ctx.globalAlpha=1;
    // The persistent liquid film is attached to the wand, so its pixel opening
    // stays filled while charging, resizing and switching input modes.
    if(this.charge){
      const {recipe,seconds,x,y}=this.charge;const v=variantAt(recipe,seconds);const im=this.images.get(v.url);
      const s=Math.min(seconds,.6)/.6;const w=Math.max(10,Math.round(v.width*(.55+.45*s)));const h=Math.max(10,Math.round(v.height*(.45+.55*s)));
      const lift=Math.min(seconds/.65,1)*(this.film?.width??50)*.45/p;
      const cx=Math.round(x/p),bottom=Math.round(y/p-5-lift),top=bottom-h;
      const neck=seconds>.2?Math.max(2,Math.round(5-Math.min(seconds,2))):5;
      ctx.fillStyle='#bed2f4';ctx.beginPath();ctx.moveTo(cx-neck,bottom-4);ctx.lineTo(cx-2,Math.round(y/p+3));ctx.lineTo(cx+2,Math.round(y/p+3));ctx.lineTo(cx+neck,bottom-4);ctx.fill();
      ctx.fillStyle='#f4ffff';ctx.fillRect(cx-2,Math.round(y/p),1,3);
      if(seconds<.65){
        ctx.fillStyle='#e5c7fb';ctx.beginPath();ctx.ellipse(cx,top+h/2,w/2,h/2,0,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle='#faffff';ctx.lineWidth=1;ctx.stroke();
        ctx.fillStyle='#93d4d0';ctx.fillRect(cx-Math.round(w*.28),top+Math.round(h*.55),Math.round(w*.56),Math.max(2,Math.round(h*.18)));
        ctx.fillStyle='#fff';ctx.fillRect(cx-Math.round(w*.23),top+3,3,2);
      }
      if(im&&seconds>.18){
        ctx.globalAlpha=Math.min(1,(seconds-.18)/.42);
        const reveal=Math.min(1,(seconds-.18)/.5);const rows=Math.ceil(v.height*reveal);
        // A supplied PNG can be an integer enlargement of its logical pixel grid.
        ctx.drawImage(im,0,0,im.naturalWidth,im.naturalHeight*rows/v.height,cx-Math.floor(w/2),top,w,Math.ceil(h*reveal));ctx.globalAlpha=1;
      }
      if(seconds>=RULES.largeAt){ctx.fillStyle='#fcf5c8';const phase=Math.floor(this.elapsed*3)%4;
        if(phase<2){ctx.fillRect(cx+Math.round(w/2)+3,top+4,3,1);ctx.fillRect(cx+Math.round(w/2)+4,top+3,1,3);}
      }
    }
  }
  dispose(){this.disposed=true;cancelAnimationFrame(this.raf);window.removeEventListener(ART_RETRY_EVENT,this.retryImages);this.observer.disconnect();this.bursts=[];this.burstShapes.clear();}
}
