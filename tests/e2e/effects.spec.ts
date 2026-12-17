import {test,expect} from '@playwright/test';

test.beforeEach(async({page})=>{await page.addInitScript(()=>localStorage.setItem('bubble-sea.v1.tutorial.v1','"done"'));});

test('charge color distinguishes all three durations and resets after release',async({page})=>{
  await page.goto('/');await page.getByRole('button',{name:'点击泡泡棒蘸水',exact:true}).click();
  const handle=page.getByRole('button',{name:'按住棒柄吹泡泡',exact:true});await expect(handle).toBeEnabled();
  await handle.focus();await page.keyboard.down('Space');
  const meter=page.getByRole('progressbar',{name:'蓄力'}),cell=meter.locator('.filled').first();
  for(const [tier,color] of [['S','rgb(149, 211, 194)'],['M','rgb(124, 196, 255)'],['L','rgb(223, 194, 248)']]){
    await expect(meter).toHaveAttribute('data-tier',tier);await expect(cell).toHaveCSS('background-color',color);
  }
  await expect(meter).toHaveAttribute('aria-valuenow','100');await expect(meter).toHaveText('');
  await page.keyboard.up('Space');await expect(meter.locator('.filled')).toHaveCount(0);
  await expect(page.getByTestId('bubble')).toHaveCount(4);
});

test('burst starts as the actual sprite, varies with size and stays bounded under rapid pops',async({page})=>{
  await page.goto('/');await expect(page.getByTestId('bubble')).toHaveCount(3);
  const results=await page.evaluate(async()=>{
    const {BubbleScene}=await import('/src/game/scene.ts');
    const {RECIPES}=await import('/src/catalog.ts');
    const {BURST_BUDGET}=await import('/src/game/burst.ts');
    const recipe=RECIPES.find((r:any)=>r.id==='duck')!;
    const canvas=document.createElement('canvas');canvas.style.cssText='position:fixed;left:-1000px;width:600px;height:400px';document.body.append(canvas);
    const scene=new BubbleScene(canvas,()=>{});scene.paused=true;await scene.loadRecipe(recipe);
    const frame=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
    const rows=[];
    try{
      for(const [index,seconds] of [[0,.3],[1,1.2],[2,2.2]]){
        const variant=recipe.variants[index],image=new Image();image.src=variant.url;await image.decode();
        const expected=document.createElement('canvas');expected.width=canvas.width;expected.height=canvas.height;
        const context=expected.getContext('2d')!;context.imageSmoothingEnabled=false;
        context.drawImage(image,300/scene.pixel-variant.width/2,210/scene.pixel-variant.height/2,variant.width,variant.height);
        const bubble=scene.spawn(recipe,seconds,300,210);scene.pop(bubble.id);await frame();
        const actual=canvas.getContext('2d')!.getImageData(0,0,canvas.width,canvas.height).data;
        const original=context.getImageData(0,0,canvas.width,canvas.height).data;
        const effect=(scene as any).bursts.at(-1);
        rows.push({key:variant.key,matches:actual.every((value,i)=>value===original[i]),pieces:effect.pieces.length,duration:effect.duration,cleared:false});
        effect.age=effect.duration;await frame();
        rows.at(-1)!.cleared=!canvas.getContext('2d')!.getImageData(0,0,canvas.width,canvas.height).data.some((value,i)=>i%4===3&&value);
      }
      for(let i=0;i<30;i++){const bubble=scene.spawn(recipe,2.2,300,210);scene.pop(bubble.id);}
      const effects=(scene as any).bursts;
      return {rows,active:effects.length,total:effects.reduce((sum:number,e:any)=>sum+e.pieces.length,0),budget:BURST_BUDGET};
    }finally{scene.dispose();canvas.remove();}
  });
  for(const row of results.rows){expect(row.matches,row.key).toBe(true);expect(row.cleared,row.key).toBe(true);}
  expect(results.rows[2].pieces).toBeGreaterThan(results.rows[0].pieces);
  expect(results.rows[2].duration).toBeGreaterThan(results.rows[0].duration);
  expect(results.active).toBeLessThanOrEqual(8);expect(results.total).toBeLessThanOrEqual(results.budget);
});

test('interior motes never escape the original silhouette or enter holes during the fast dissolve',async({page})=>{
  await page.goto('/');
  const result=await page.evaluate(async()=>{
    const {splitBurstShape,launchBurst,INTERIOR_LIFE,SPARK_CONTAIN,SPARK_LIFE}=await import('/src/game/burst.ts');
    const {prepareBurstArtwork,drawBurst}=await import('/src/game/burst-renderer.ts');
    const size=25,source=document.createElement('canvas');source.width=source.height=size;
    const sourceCtx=source.getContext('2d')!,rgba=sourceCtx.createImageData(size,size);
    for(let y=2;y<23;y++)for(let x=2;x<23;x++){
      if((x>=9&&x<=15&&y>=9&&y<=15)||(x<7&&y<7))continue;
      rgba.data.set([124,196,255,255],(y*size+x)*4);
    }
    sourceCtx.putImageData(rgba,0,0);
    const image=new Image();image.src=source.toDataURL();await image.decode();
    const shape=splitBurstShape(size,size,rgba.data,155),artwork=prepareBurstArtwork(shape)!;
    const all=launchBurst(shape,'L',false,()=>.5),mote=all.find((p:any)=>!p.edge&&!p.spark)!;
    // Force particles toward a transparent hole and over the outer edge. Their
    // complete drawn footprints, not just their centers, must still be clipped.
    const pieces=[7,21].map(x=>({...mote,sx:x,sy:11,vx:75,vy:0,life:INTERIOR_LIFE}));
    const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
    const ctx=canvas.getContext('2d')!,frames=[];
    for(const age of [.001,.01,.025,.04,.06,.09,.12,INTERIOR_LIFE]){
      ctx.clearRect(0,0,size,size);
      drawBurst(ctx,{x:size/2,y:size/2,pixel:1,age,duration:1.05,image,shape,artwork,pieces,reducedMotion:false},1);
      const data=ctx.getImageData(0,0,size,size).data;
      let escaped=0,visible=0;for(let i=3;i<data.length;i+=4)if(data[i]){visible++;if(!rgba.data[i])escaped++;}
      frames.push({age,escaped,visible});
    }
    const sparkFrames=[];
    for(const age of [.001,.016,.04,SPARK_CONTAIN-.001,SPARK_CONTAIN+.01,SPARK_LIFE]){
      ctx.clearRect(0,0,size,size);
      drawBurst(ctx,{x:size/2,y:size/2,pixel:1,age,duration:.36,image,shape,artwork,
        pieces:pieces.map(p=>({...p,spark:true,life:SPARK_LIFE})),reducedMotion:false},1);
      const data=ctx.getImageData(0,0,size,size).data;
      let escaped=0,visible=0;for(let i=3;i<data.length;i+=4)if(data[i]){visible++;if(!rgba.data[i])escaped++;}
      sparkFrames.push({age,escaped,visible});
    }
    // Even the non-reduced initial composite reconstructs the source exactly
    // from the interior and masked edge atlas (including transparent holes).
    ctx.clearRect(0,0,size,size);ctx.drawImage(artwork.interior,0,0);
    shape.pieces.forEach((p:any,i:number)=>{const t=artwork.tiles[i];ctx.drawImage(artwork.atlas,t.x,t.y,p.width,p.height,p.sx,p.sy,p.width,p.height);});
    const reconstructed=ctx.getImageData(0,0,size,size).data;
    return {frames,sparkFrames,reconstructed:reconstructed.every((v,i)=>v===rgba.data[i])};
  });
  expect(result.reconstructed).toBe(true);
  expect(result.frames[0].visible).toBeGreaterThan(0);
  for(const frame of result.frames)expect(frame.escaped,`age ${frame.age}`).toBe(0);
  expect(result.frames.at(-1)!.visible).toBe(0);
  for(const frame of result.sparkFrames.slice(0,4))expect(frame.escaped,`spark age ${frame.age}`).toBe(0);
  expect(result.sparkFrames[4].escaped).toBeGreaterThan(0);
  expect(result.sparkFrames.at(-1)!.visible).toBe(0);
});

test('reduced motion uses a stationary fade without flying particles',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/');
  const result=await page.evaluate(async()=>{
    const {BubbleScene}=await import('/src/game/scene.ts');const {RECIPES}=await import('/src/catalog.ts');
    const canvas=document.createElement('canvas');canvas.style.cssText='width:600px;height:400px';document.body.append(canvas);
    const scene=new BubbleScene(canvas,()=>{});scene.paused=true;await scene.loadRecipe(RECIPES[0]);
    try{
      const bubble=scene.spawn(RECIPES[0],2.2,300,210);scene.pop(bubble.id);
      const effect=(scene as any).bursts.at(-1);
      return {reduced:effect.reducedMotion,pieces:effect.pieces.length,duration:effect.duration};
    }finally{scene.dispose();canvas.remove();}
  });
  expect(result).toEqual({reduced:true,pieces:0,duration:.2});
});
