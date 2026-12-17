import {clickFloatingBubble} from './helpers';
import {test,expect,type Page} from '@playwright/test';
test.beforeEach(async({page})=>{await page.addInitScript(()=>localStorage.setItem('bubble-sea.v1.tutorial.v1',JSON.stringify('done')));});
async function dip(page:Page){
  const wand=page.getByRole('button',{name:'点击泡泡棒蘸水'});const w=await wand.boundingBox();const b=await page.getByRole('button',{name:'更换泡泡水图片'}).boundingBox();
  await page.mouse.move(w!.x+w!.width/2,w!.y+w!.height*.7);await page.mouse.down();
  await page.mouse.move(b!.x+b!.width/2,b!.y+b!.height*.3,{steps:12});await page.mouse.up();
  await expect(page.getByRole('button',{name:'按住棒柄吹泡泡'})).toBeEnabled();await page.waitForTimeout(700);
}
async function blow(page:Page,ms:number){
  const w=await page.getByRole('button',{name:'按住棒柄吹泡泡'}).boundingBox();
  await page.mouse.move(w!.x+w!.width/2,w!.y+w!.height*.75);await page.mouse.down();await page.waitForTimeout(ms);await page.mouse.up();await page.waitForTimeout(150);
}
test('one dip allows continuous S, M and L blows until the water changes',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');await expect(page.getByTestId('bubble')).toHaveCount(3);
  await page.getByRole('button',{name:'更换泡泡水',exact:true}).click();await page.getByRole('button',{name:'选择水母',exact:true}).click();await expect(page.getByTestId('mixer')).toHaveCount(0);
  await dip(page);await blow(page,240);await expect(page.locator('[data-testid="bubble"][data-recipe="jellyfish"][data-size="S"]')).toHaveCount(1);
  await blow(page,1150);await expect(page.locator('[data-testid="bubble"][data-recipe="jellyfish"][data-size="M"]')).toHaveCount(1);
  await blow(page,2200);await expect(page.getByTestId('bubble')).toHaveCount(6);await expect(page.getByRole('button',{name:'按住棒柄吹泡泡'})).toBeEnabled();
  await blow(page,240);await blow(page,240);await expect(page.getByTestId('bubble')).toHaveCount(8);
  await page.getByRole('button',{name:/^泡泡收藏架/}).click();await page.getByRole('button',{name:'回海里',exact:true}).click();await expect(page.locator('.sea')).toHaveClass(/phase-blow/);
  await page.getByRole('button',{name:'更换泡泡水',exact:true}).click();await page.getByRole('button',{name:'选择鸭子',exact:true}).click();await expect(page.getByTestId('mixer')).toHaveCount(0);await expect(page.getByRole('button',{name:'点击泡泡棒蘸水'})).toBeEnabled();
  await page.reload();await expect(page.getByRole('button',{name:'点击泡泡棒蘸水'})).toBeEnabled();
  expect(errors).toEqual([]);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('switching recipe preserves existing bubbles; capture persists and can be inspected',async({page})=>{
  await page.goto('/');await expect(page.getByTestId('bubble')).toHaveCount(3);
  await page.getByRole('button',{name:'更换泡泡水',exact:true}).click();await page.getByRole('button',{name:'选择鸭子'}).click();await expect(page.getByTestId('mixer')).toHaveCount(0);await expect(page.getByTestId('bubble')).toHaveCount(3);
  await page.getByRole('button',{name:'捕捉泡泡',exact:true}).click();await expect(page.getByRole('button',{name:'更换泡泡水图片'})).toBeHidden();await clickFloatingBubble(page);
  await expect(page.getByLabel('我的泡泡收藏架')).toBeVisible();await expect(page.getByRole('dialog',{name:'登录收藏'})).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);await expect(page.getByTestId('bubble')).toHaveCount(2);
  await expect(page.getByLabel('我的泡泡收藏架')).toBeVisible();await expect(page.getByRole('button',{name:/^欣赏/})).toHaveCount(1);await expect(page.locator('[data-newly-collected="true"]')).toHaveCount(1);
  await page.getByRole('button',{name:/^欣赏/}).click();await expect(page.locator('[data-newly-collected="true"]')).toHaveCount(0);await expect(page.getByRole('dialog')).toBeVisible();await expect(page.getByRole('button',{name:'修改泡泡名字'})).toBeVisible();
  await page.getByRole('button',{name:'关闭',exact:true}).click();await page.getByRole('button',{name:'回海里',exact:true}).click();await expect(page.getByTestId('bubble')).toHaveCount(2);
  await page.getByRole('button',{name:'清空海里的泡泡'}).click();await page.getByRole('button',{name:'清空海面',exact:true}).click();await expect(page.getByTestId('bubble')).toHaveCount(0);
  await page.reload();await page.getByRole('button',{name:/收藏架/}).click();await expect(page.getByRole('button',{name:/^欣赏/})).toHaveCount(1);
});
test('failed collection can restore the bubble, and microphone denial preserves long press',async({page})=>{
  await page.addInitScript(()=>{Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{throw new DOMException('Denied','NotAllowedError');}});});
  await page.goto('/');await expect(page.getByTestId('bubble')).toHaveCount(3);await expect(page.getByRole('button',{name:/切换为.*模式/})).toHaveCount(0);await dip(page);await page.getByRole('button',{name:'切换为吹气模式',exact:true}).click();await expect(page.getByRole('status')).toContainText('麦克风未开启');await expect(page.getByRole('button',{name:'切换为吹气模式',exact:true})).toHaveAttribute('aria-pressed','false');
  await page.evaluate(()=>{Storage.prototype.setItem=function(){throw new Error('quota');};});
  await page.getByRole('button',{name:'捕捉泡泡',exact:true}).click();await expect(page.getByRole('button',{name:/切换为.*模式/})).toHaveCount(0);await clickFloatingBubble(page);await expect(page.getByRole('dialog',{name:'没有存好'})).toBeVisible();await page.getByRole('button',{name:'关闭',exact:true}).click();await expect(page.getByTestId('bubble')).toHaveCount(3);await expect(page.getByRole('button',{name:'更换泡泡水图片'})).toBeVisible();
});
test('upload validates images and retains the original on the hanging tag',{tag:'@web'},async({page})=>{
  await page.goto('/');await page.getByRole('button',{name:'更换泡泡水',exact:true}).click();
  await page.getByLabel('上传图片').setInputFiles({name:'test.txt',mimeType:'text/plain',buffer:Buffer.from('hello')});await expect(page.getByRole('alert')).toContainText('PNG');
  await page.getByLabel('上传图片').setInputFiles('public/assets/jellyfish-s.png');
  await page.getByRole('button',{name:'装瓶 · 200 积分',exact:true}).click();
  await page.getByRole('button',{name:'使用内测账号',exact:true}).click();
  const original=await page.getByAltText('待投入的原图').getAttribute('src');expect(original).toMatch(/^data:image/);
  await expect(page.getByRole('button',{name:'用这瓶',exact:true})).toBeVisible();await expect(page.getByTestId('mixer')).toBeVisible();
  await page.getByRole('button',{name:'用这瓶',exact:true}).click();await expect(page.getByTestId('mixer')).toHaveCount(0);
  await expect(page.getByAltText('瓶颈挂牌原图')).toHaveAttribute('src',original!);
});
test('charge waits at L until release; cancelling does not emit a bubble',async({page})=>{
  await page.goto('/');await expect(page.getByTestId('bubble')).toHaveCount(3);await dip(page);
  const handle=page.getByRole('button',{name:'按住棒柄吹泡泡'});await handle.focus();
  await page.keyboard.down('Space');await page.waitForTimeout(3000);
  await expect(page.locator('.charge-meter')).toHaveAttribute('data-tier','L');await expect(page.getByTestId('bubble')).toHaveCount(3);
  await page.keyboard.up('Space');await expect(page.getByTestId('bubble')).toHaveCount(4);await expect(page.locator('.sea')).toHaveClass(/phase-blow/);
  const w=await handle.boundingBox();await page.mouse.move(w!.x+w!.width/2,w!.y+w!.height*.75);await page.mouse.down();await page.waitForTimeout(250);
  await handle.dispatchEvent('pointercancel',{pointerId:1});await page.mouse.up();
  await expect(page.getByTestId('bubble')).toHaveCount(4);await expect(page.locator('.sea')).toHaveClass(/phase-blow/);
});
test('mobile touch can dip and release a bubble',async({page,context},testInfo)=>{
  test.skip(testInfo.project.name!=='mobile','Touch-specific mobile check');
  await page.goto('/');await expect(page.getByTestId('bubble')).toHaveCount(3);
  const session=await context.newCDPSession(page);
  const wand=await page.getByRole('button',{name:'点击泡泡棒蘸水'}).boundingBox();const bottle=await page.getByRole('button',{name:'更换泡泡水图片'}).boundingBox();
  const from={x:wand!.x+wand!.width/2,y:wand!.y+wand!.height*.75};const to={x:bottle!.x+bottle!.width/2,y:bottle!.y+bottle!.height*.3};
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[from]});
  for(let i=1;i<=10;i++){await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:from.x+(to.x-from.x)*i/10,y:from.y+(to.y-from.y)*i/10}]});}
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await expect(page.getByRole('button',{name:'按住棒柄吹泡泡'})).toBeEnabled();await page.waitForTimeout(700);
  const w=await page.getByRole('button',{name:'按住棒柄吹泡泡'}).boundingBox();
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:w!.x+w!.width/2,y:w!.y+w!.height*.75}]});await page.waitForTimeout(400);
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await expect(page.getByTestId('bubble')).toHaveCount(4);await expect(page.locator('.sea')).toHaveClass(/phase-blow/);
});
test('audio envelope starts and releases a bubble and stops its track when disabled',async({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
      const audio=new AudioContext();await audio.resume();const oscillator=audio.createOscillator();const gain=audio.createGain();const destination=audio.createMediaStreamDestination();
      gain.gain.value=0;oscillator.connect(gain);gain.connect(destination);oscillator.start();
      Object.defineProperty(window,'testAudio',{configurable:true,value:{level:(n:number)=>gain.gain.value=n,track:destination.stream.getAudioTracks()[0]}});return destination.stream;
    }});
  });
  await page.goto('/');await expect(page.getByTestId('bubble')).toHaveCount(3);await dip(page);
  await page.getByRole('button',{name:'切换为吹气模式',exact:true}).click();await expect(page.getByRole('button',{name:'切换为长按模式',exact:true})).toBeVisible();await page.waitForTimeout(1200);
  await page.evaluate(()=>{(window as unknown as {testAudio:{level:(n:number)=>void}}).testAudio.level(.2);});await page.waitForTimeout(650);
  await page.evaluate(()=>{(window as unknown as {testAudio:{level:(n:number)=>void}}).testAudio.level(0);});
  await expect(page.getByTestId('bubble')).toHaveCount(4);await expect(page.locator('.sea')).toHaveClass(/phase-blow/);
  await page.getByRole('button',{name:'切换为长按模式',exact:true}).click();await expect(page.getByRole('button',{name:'切换为吹气模式',exact:true})).toBeVisible();
  expect(await page.evaluate(()=>(window as unknown as {testAudio:{track:MediaStreamTrack}}).testAudio.track.readyState)).toBe('ended');
  await page.getByRole('button',{name:'切换为吹气模式',exact:true}).click();await page.waitForTimeout(1200);
  for(const count of [5,6,7]){
    await page.evaluate(()=>(window as unknown as {testAudio:{level:(n:number)=>void}}).testAudio.level(.2));await page.waitForTimeout(550);
    await page.evaluate(()=>(window as unknown as {testAudio:{level:(n:number)=>void}}).testAudio.level(0));await expect(page.getByTestId('bubble')).toHaveCount(count);
  }
  await expect(page.locator('.sea')).toHaveClass(/phase-blow/);await expect(page.getByRole('button',{name:'切换为长按模式'})).toBeVisible();
  expect(await page.evaluate(()=>(window as unknown as {testAudio:{track:MediaStreamTrack}}).testAudio.track.readyState)).toBe('live');
  await page.getByRole('button',{name:'切换为长按模式'}).click();
  await expect.poll(()=>page.evaluate(()=>(window as unknown as {testAudio:{track:MediaStreamTrack}}).testAudio.track.readyState)).toBe('ended');
});
test('twelve fixed jars paginate, rename, release the same bubble and reuse the empty position',async({page})=>{
  test.setTimeout(60000);
  await page.addInitScript(()=>{
    if(localStorage.getItem('fixture-ready'))return;localStorage.setItem('fixture-ready','yes');
    localStorage.setItem('bubble-sea.v1.session',JSON.stringify({id:'local-demo',name:'小海'}));
    const items=Array.from({length:12},(_,slot)=>({id:`saved-${slot}`,recipeId:'jellyfish',name:'水母',variant:{key:'S',width:13,height:15,url:'/assets/jellyfish-s.png'},palette:['#feffff','#7cc4ff'],createdAt:'2026-10-19T00:00:00Z',collectionId:`jar-${slot}`,ownerId:'local-demo',capturedAt:'2026-10-19T00:00:00Z',slot}));
    localStorage.setItem('bubble-sea.v1.collection.local-demo',JSON.stringify({items,pageCount:1}));
  });
  await page.goto('/');await expect(page.getByTestId('bubble')).toHaveCount(3);
  const target=page.getByTestId('bubble').first(),id=await target.getAttribute('data-bubble-id'),size=await target.getAttribute('data-size');
  await page.getByRole('button',{name:'捕捉泡泡',exact:true}).click();await clickFloatingBubble(page,target);
  await expect(page.getByLabel('我的泡泡收藏架')).toBeVisible();
  await expect(page.getByTestId('jar-slot')).toHaveCount(12);await expect(page.getByLabel('泡泡收藏架翻页')).toContainText('2 / 2');await expect(page.locator('[data-newly-collected="true"]')).toHaveAttribute('data-slot','12');
  await expect(page.locator('[data-testid="jar-slot"][data-occupied="true"]')).toHaveCount(1);
  await page.getByRole('button',{name:/^欣赏/}).click();await page.getByRole('button',{name:'修改泡泡名字'}).click();await page.getByLabel('泡泡名字').fill('海盐糖');await page.getByRole('button',{name:'保存名字'}).click();
  await expect(page.getByRole('button',{name:'修改泡泡名字'})).toHaveText('海盐糖');
  await page.reload();await page.getByRole('button',{name:/收藏架/}).click();await page.getByRole('button',{name:'下一页',exact:true}).click();await page.getByRole('button',{name:'欣赏海盐糖',exact:true}).click();
  await page.getByRole('button',{name:'放回海里',exact:true}).click();await expect(page.getByTestId('release-animation')).toBeVisible();
  await expect(page.getByLabel('我的泡泡收藏架')).toHaveCount(0);
  const released=page.locator(`[data-bubble-id="${id}"]`);await expect(released).toHaveAttribute('data-name','海盐糖');await expect(released).toHaveAttribute('data-size',size!);
  await page.getByRole('button',{name:/收藏架/}).click();await expect(page.getByLabel('泡泡收藏架翻页')).toContainText('2 / 2');await expect(page.locator('[data-testid="jar-slot"][data-occupied="true"]')).toHaveCount(0);
  await page.getByRole('button',{name:'上一页',exact:true}).click();await page.locator('[data-slot="3"] button').click();await page.getByRole('button',{name:'放回海里',exact:true}).click();await expect(page.getByLabel('我的泡泡收藏架')).toHaveCount(0);
  await page.getByRole('button',{name:'捕捉泡泡',exact:true}).click();await released.focus();await page.keyboard.press('Enter');await expect(page.getByLabel('我的泡泡收藏架')).toBeVisible();
  await expect(page.locator('[data-slot="3"]')).toHaveAttribute('data-newly-collected','true');await expect(page.locator('[data-slot="3"]')).toContainText('海盐糖');await expect(page.getByTestId('jar-slot')).toHaveCount(12);
});
test('leaving a preset pour does not replace the current bottle',async({page})=>{
  await page.goto('/');const original=await page.getByAltText('瓶颈挂牌原图').getAttribute('src');
  await page.getByRole('button',{name:'更换泡泡水',exact:true}).click();await page.getByRole('button',{name:'选择蝴蝶'}).click();
  await expect(page.getByTestId('mixer')).toHaveClass(/mixer-pouring/);await page.getByRole('button',{name:'回海里',exact:true}).click();
  await page.waitForTimeout(3000);await expect(page.getByAltText('瓶颈挂牌原图')).toHaveAttribute('src',original!);await expect(page.getByTestId('bubble')).toHaveCount(3);
});

test('dipping stays opaque and places the ring inside the measured bottle mouth',async({page})=>{
  await page.goto('/');await expect(page.getByTestId('bubble')).toHaveCount(3);
  const handle=page.getByRole('button',{name:'点击泡泡棒蘸水'});await handle.focus();await page.keyboard.press('Enter');
  await page.evaluate(()=>{const animation=document.getAnimations().find(a=>a.id==='wand-dip')!;animation.pause();animation.currentTime=1500;});await expect(page.getByRole('button',{name:/切换为.*模式/})).toHaveCount(0);
  const geometry=await page.evaluate(()=>{
    const wand=document.querySelector('.wand')!,bottle=document.querySelector('.bottle')!,mouth=document.querySelector('.bottle-mouth')!;
    const w=wand.getBoundingClientRect(),m=mouth.getBoundingClientRect();
    return {dx:w.x+w.width/2-m.x,dy:w.y+w.height*.795-m.y,width:w.width,wandOpacity:getComputedStyle(wand).opacity,bottleOpacity:getComputedStyle(bottle).opacity,areaOpacity:getComputedStyle(bottle.parentElement!).opacity};
  });
  expect(Math.abs(geometry.dx)).toBeLessThan(1);expect(geometry.dy).toBeCloseTo(geometry.width*.18,0);
  const bottleWidth=(await page.locator('.bottle').boundingBox())!.width;
  expect(geometry.width).toBeLessThan(bottleWidth*6/24);
  expect(geometry.wandOpacity).toBe('1');expect(geometry.bottleOpacity).toBe('1');expect(geometry.areaOpacity).toBe('1');
  await page.evaluate(()=>{document.getAnimations().find(a=>a.id==='wand-dip')!.finish();});
  await expect(page.locator('.sea')).toHaveClass(/phase-blow/);await expect(page.getByRole('button',{name:'切换为吹气模式',exact:true})).toBeVisible();
  await expect(page.getByRole('progressbar',{name:'蓄力'})).toHaveText('');
  await expect(page.locator('.size-stages,.remaining')).toHaveCount(0);
});

test('green mixer bottle keeps the funnel in its mouth and closes only after withdrawal',async({page})=>{
  await page.goto('/');const body=await page.locator('.bottle-body-art').getAttribute('src');
  await page.getByRole('button',{name:'更换泡泡水',exact:true}).click();
  await expect(page.locator('.workshop-bottle .bottle-body-art')).toHaveAttribute('src',body!);
  const geometry=await page.evaluate(()=>{
    const b=document.querySelector('.workshop-bottle')!.getBoundingClientRect();
    const f=document.querySelector('.funnel')!.getBoundingClientRect(),m=document.querySelector('.workshop-bottle .bottle-mouth')!.getBoundingClientRect();
    return {dx:f.x+f.width*20.5/40-m.x,dy:f.bottom-(b.y+b.width*8/24)};
  });
  expect(Math.abs(geometry.dx)).toBeLessThan(1);expect(Math.abs(geometry.dy)).toBeLessThan(1);
  await page.evaluate(()=>{
    const mixer=document.querySelector('.mixer-screen')!;
    const stages:{phase:string;lid:string|null;funnelBottom:number;mouthY:number}[]=[];
    new MutationObserver(()=>{
      const f=mixer.querySelector('.funnel')!.getBoundingClientRect(),mouth=mixer.querySelector('.bottle-mouth')!.getBoundingClientRect();
      stages.push({phase:mixer.className,lid:mixer.querySelector('.bottle-art')!.getAttribute('data-lid'),funnelBottom:f.bottom,mouthY:mouth.y});
    }).observe(mixer,{attributes:true,attributeFilter:['class']});
    Object.assign(window,{mixStages:stages});
  });
  await page.getByRole('button',{name:'选择水母',exact:true}).click();
  await expect(page.getByTestId('mixer')).toHaveCount(0);
  const stages=await page.evaluate(()=>(window as unknown as {mixStages:{phase:string;lid:string;funnelBottom:number;mouthY:number}[]}).mixStages);
  expect(stages.map(s=>s.phase)).toEqual(['mixer-screen mixer-pouring','mixer-screen mixer-withdrawing','mixer-screen mixer-closing']);
  expect(stages.map(s=>s.lid)).toEqual(['open','open','closed']);
  await expect(page.locator('.bottle .bottle-art')).toHaveAttribute('data-lid','closed');
  const closing=stages[2];expect(closing.funnelBottom).toBeLessThan(closing.mouthY-40);
});

test('twelve layered jars use one continuous board per row',async({page},testInfo)=>{
  await page.goto('/');await page.getByRole('button',{name:/收藏架/}).click();
  await expect(page.getByTestId('jar-slot')).toHaveCount(12);
  await expect(page.locator('.jar-water')).toHaveCount(0);
  const mobile=testInfo.project.name==='mobile',columns=mobile?3:4;
  const boards=page.locator('.wood-board:visible');await expect(boards).toHaveCount(12/columns);
  const cells=await page.getByTestId('jar-slot').all();
  for(let row=0;row<12/columns;row++){
    const board=(await boards.nth(row).boundingBox())!,first=(await cells[row*columns].boundingBox())!,last=(await cells[row*columns+columns-1].boundingBox())!;
    expect(board.x).toBeCloseTo(first.x,0);expect(board.x+board.width).toBeCloseTo(last.x+last.width,0);
  }
  const image=page.locator('.jar-back-art').first();await expect(image).toHaveJSProperty('naturalWidth',400);await expect(image).toHaveJSProperty('naturalHeight',520);
  expect((await image.boundingBox())!.width).toBeLessThan(100);
  await expect(page.locator('.jar-front-art')).toHaveCount(12);await expect(page.locator('.jar-cap-art')).toHaveCount(12);
});

test('10x duck PNGs produce the same charge preview as native pixels',async({page})=>{
  await page.goto('/');await expect(page.getByTestId('bubble')).toHaveCount(3);
  const comparisons=await page.evaluate(async()=>{
    // Compare the actual renderer with equivalent 1x and 10x source images.
    const {BubbleScene}=await import('/src/game/scene.ts');
    const {RECIPES}=await import('/src/catalog.ts');
    const recipe=RECIPES.find((r:{id:string})=>r.id==='duck');
    const canvas=document.createElement('canvas');canvas.style.cssText='width:600px;height:400px;position:fixed;left:-1000px';document.body.append(canvas);
    const scene=new BubbleScene(canvas,()=>{});scene.paused=true;await scene.loadRecipe(recipe);
    await new Promise(r=>setTimeout(r,80));scene.bubbles=[];
    const comparisons=[];
    for(const [index,seconds] of [[0,.8],[1,1.3]]){
      const variant=recipe.variants[index],img=new Image();img.src=variant.url;await img.decode();
      const native=document.createElement('canvas');native.width=variant.width;native.height=variant.height;
      const n=native.getContext('2d')!;n.imageSmoothingEnabled=false;n.drawImage(img,0,0,native.width,native.height);
      const reference={...recipe,variants:recipe.variants.map((v:unknown,i:number)=>i===index?{...variant,url:native.toDataURL()}:v)};
      await scene.loadRecipe(reference);
      const render=async(r:unknown)=>{scene.setCharge(r,seconds,300,300);await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));return canvas.getContext('2d')!.getImageData(0,0,canvas.width,canvas.height).data;};
      const actual=await render(recipe),expected=await render(reference);
      comparisons.push({key:variant.key,matches:actual.every((v:number,i:number)=>v===expected[i]),visible:expected.some((v:number)=>v>0)});
    }
    scene.dispose();canvas.remove();return comparisons;
  });
  expect(comparisons).toEqual([{key:'S',matches:true,visible:true},{key:'M',matches:true,visible:true}]);
});
