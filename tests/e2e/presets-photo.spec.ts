import {test,expect} from '@playwright/test';
test.beforeEach(async({page})=>{await page.addInitScript(()=>localStorage.setItem('bubble-sea.v1.tutorial.v1','"done"'));});

test('random is the default and first choice; each blow selects real artwork',async({page})=>{
  await page.goto('/');await expect(page.getByTestId('bubble')).toHaveCount(3);
  await expect(page.getByAltText('瓶颈挂牌原图')).toHaveAttribute('src',/icons\/random\.png/);
  await page.getByRole('button',{name:'更换泡泡水',exact:true}).click();
  await expect(page.locator('.preset-bubble').first()).toHaveAttribute('aria-label','选择随机');
  await expect(page.locator('.preset-bubble').first()).toHaveAttribute('aria-pressed','true');
  for(const name of ['泡泡伙伴','泡泡大象','泡泡船','泡泡小子','泡泡皇冠','泡泡公鸡','泡泡热狗'])await expect(page.getByRole('button',{name:'选择'+name,exact:true})).toHaveCount(1);
  await page.getByRole('button',{name:'回海里',exact:true}).click();
  const ready=page.getByRole('button',{name:'点击泡泡棒蘸水'});await ready.click();
  await expect(page.locator('.sea')).toHaveClass(/phase-dipping/);
  const dip=await page.evaluate(()=>{const a=document.getAnimations().find(a=>a.id==='wand-dip')!;return {duration:a.effect!.getTiming().duration,keyframes:(a.effect as KeyframeEffect).getKeyframes().map(f=>f.easing)};});
  expect(dip.duration).toBe(2300);expect(dip.keyframes.slice(0,-1).every(e=>e.includes('cubic-bezier'))).toBe(true);
  const handle=page.getByRole('button',{name:'按住棒柄吹泡泡'});await expect(handle).toBeEnabled();
  await page.evaluate(()=>{Math.random=()=>.35;});await handle.focus();await page.keyboard.down('Space');await page.waitForTimeout(250);await page.keyboard.up('Space');
  await expect(page.locator('[data-recipe="bubble-buddy"][data-size="S"]')).toHaveCount(1);
  await page.evaluate(()=>{Math.random=()=>.99;});await page.keyboard.down('Space');await page.waitForTimeout(1200);await page.keyboard.up('Space');
  await expect(page.locator('[data-recipe="bubble-hot-dog"][data-size="M"]')).toHaveCount(1);
  await expect(page.getByAltText('瓶颈挂牌原图')).toHaveAttribute('src',/icons\/random\.png/);
});

test('scene and whole shelf download borderless PNGs without controls or text',{tag:'@web'},async({page},info)=>{
  await page.goto('/');await expect(page.getByTestId('bubble')).toHaveCount(3);
  const seaDownload=page.waitForEvent('download');await page.getByRole('button',{name:'拍照保存海面',exact:true}).click();
  const sea=await seaDownload;expect(sea.suggestedFilename()).toContain('泡泡海-海面');await sea.saveAs(info.outputPath('sea-photo.png'));
  await expect(page.getByRole('status')).toContainText('照片已下载');
  const imageGeometry=await page.evaluate(async()=>{
    const {snapshotPhoto,renderPhoto}=await import('/src/export/photo.ts');
    const snapshot=snapshotPhoto(document.querySelector('.sea') as HTMLElement,'sea');
    const image=new Image();image.src=await renderPhoto(snapshot);await image.decode();
    const scale=Math.min(3,1200/snapshot.region.width,2200/Math.max(snapshot.region.width,snapshot.region.height));
    const c=document.createElement('canvas');c.width=image.width;c.height=image.height;const ctx=c.getContext('2d')!;ctx.drawImage(image,0,0);
    return {actual:[image.width,image.height],expected:[Math.round(snapshot.region.width*scale),Math.round(snapshot.region.height*scale)],corners:[[0,0],[image.width-1,0],[0,image.height-1],[image.width-1,image.height-1]].map(([x,y])=>Array.from(ctx.getImageData(x,y,1,1).data))};
  });
  expect(imageGeometry.actual).toEqual(imageGeometry.expected);
  for(const pixel of imageGeometry.corners){expect(pixel[3]).toBe(255);expect(pixel.slice(0,3)).not.toEqual([255,249,233]);}
  await page.getByRole('button',{name:/^泡泡收藏架/}).click();
  const comparison=await page.evaluate(async()=>{
    const {snapshotPhoto,renderPhoto}=await import('/src/export/photo.ts');
    const root=document.querySelector('.collection-screen') as HTMLElement;
    const snapshot=snapshotPhoto(root,'shelf');
    const first=await renderPhoto(snapshot);
    root.querySelectorAll('.collection-header,.collection-title,.jar-caption,.shelf-pagination').forEach(el=>{(el as HTMLElement).style.opacity='0';});
    root.scrollTop=root.scrollHeight;
    const second=snapshotPhoto(root,'shelf'),secondData=await renderPhoto(second);
    return {same:first===secondData,jars:snapshot.layers.filter((l:any)=>l.src.includes('jar-back.png')).length,
      boards:snapshot.layers.filter((l:any)=>l.repeat).length,sameSize:snapshot.region.width===second.region.width&&snapshot.region.height===second.region.height,
      hasText:snapshot.layers.some((l:any)=>l.src.includes('help')||l.src.includes('camera'))};
  });
  expect(comparison).toEqual({same:true,jars:12,boards:info.project.name==='mobile'?4:3,sameSize:true,hasText:false});
  await page.evaluate(()=>{const root=document.querySelector('.collection-screen') as HTMLElement;root.scrollTop=0;root.querySelectorAll('.collection-header,.collection-title,.jar-caption,.shelf-pagination').forEach(el=>(el as HTMLElement).style.removeProperty('opacity'));});
  const shelfDownload=page.waitForEvent('download');await page.getByRole('button',{name:'拍照保存收藏架',exact:true}).click();
  const shelf=await shelfDownload;expect(shelf.suggestedFilename()).toContain('收藏架-第1页');await shelf.saveAs(info.outputPath('shelf-photo.png'));
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('XHS camera previews the current screen, then saves only on request without publishing',async({page})=>{
  await page.addInitScript(()=>{Object.assign(window,{photoSaves:[],xhs:{launchOptions:{miniToolEnv:{buildVersion:9530000}},miniTool:{saveImageToPhotosAlbum:async(options:unknown)=>{(window as any).photoSaves.push(options);return {};}}}});});
  await page.goto('/?edition=xhs');await expect(page.getByTestId('bubble')).toHaveCount(3);
  await page.getByRole('button',{name:'拍照保存海面',exact:true}).click();
  const preview=page.getByAltText('当前海面照片');await expect(preview).toBeVisible();
  expect(await page.evaluate(()=>(window as any).photoSaves.length)).toBe(0);
  await page.getByRole('button',{name:'保存照片',exact:true}).click();
  await expect(page.getByRole('status')).toHaveText(/照片已保存到相册/);
  expect(await page.evaluate(()=>(window as any).photoSaves[0].filePath)).toBe(await preview.getAttribute('src'));
});

test('XHS browser preview does not pretend to publish; its photo has viewport framing and no UI',async({page})=>{
  await page.goto('/?edition=xhs');await expect(page.getByTestId('bubble')).toHaveCount(3);
  await page.getByRole('button',{name:'拍照保存海面',exact:true}).click();
  const image=page.getByAltText('当前海面照片');await expect(image).toBeVisible();
  const before=await image.getAttribute('src');
  await page.getByRole('button',{name:'发笔记',exact:true}).click();
  await expect(page.getByRole('status')).toHaveText('请在小红书小工具中打开后发笔记。');
  expect(await image.getAttribute('src')).toBe(before);
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'保存照片',exact:true}).click();
  expect((await download).suggestedFilename()).toContain('泡泡海-海面');
  const framing=await page.evaluate(async()=>{
    const {snapshotPhoto}=await import('/src/export/photo.ts');
    const snapshot=snapshotPhoto(document.querySelector('.sea') as HTMLElement,'sea','viewport');
    const image=document.querySelector('.photo-preview img') as HTMLImageElement;
    const scale=Math.min(3,1200/snapshot.region.width,2200/Math.max(snapshot.region.width,snapshot.region.height));
    return {image:[image.naturalWidth,image.naturalHeight],expected:[Math.round(snapshot.region.width*scale),Math.round(snapshot.region.height*scale)],
      hasUI:snapshot.layers.some(l=>/icons\/(camera|help|share)|signature/.test(l.src))};
  });
  expect(framing.image).toEqual(framing.expected);expect(framing.hasUI).toBe(false);
  await page.getByRole('button',{name:'关闭',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'照片'})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'拍照保存海面',exact:true})).toBeFocused();
});

test('cancelled or failed native publishing preserves the frozen photo for retry',async({page})=>{
  await page.addInitScript(()=>Object.assign(window,{postAttempts:0,xhs:{miniTool:{postNote:async()=>{
    const n=++(window as any).postAttempts;if(n===1)throw {errCode:20002};if(n===2)throw {errCode:500};
    await new Promise(resolve=>setTimeout(resolve,250));return {};
  }}}}));
  await page.goto('/?edition=xhs');await expect(page.getByTestId('bubble')).toHaveCount(3);
  await page.getByRole('button',{name:'拍照保存海面',exact:true}).click();
  const image=page.getByAltText('当前海面照片');await expect(image).toBeVisible();const original=await image.getAttribute('src');
  const share=page.getByRole('button',{name:'发笔记',exact:true});await share.click();await expect(share).toBeEnabled();
  await expect(page.getByRole('alert')).toHaveCount(0);await expect(page.getByText('已进入笔记发布流程。')).toHaveCount(0);
  await share.click();await expect(page.getByRole('alert')).toContainText('暂时无法打开笔记发布页');
  await share.evaluate(el=>{(el as HTMLButtonElement).click();(el as HTMLButtonElement).click();});
  await expect(page.getByRole('status')).toHaveText('已进入笔记发布流程。');
  expect(await page.evaluate(()=>(window as any).postAttempts)).toBe(3);
  expect(await image.getAttribute('src')).toBe(original);
});

test('pixel scrollbar follows arrows, dragging and keyboard navigation without choosing a recipe',{tag:'@web'},async({page})=>{
  await page.goto('/');await page.getByRole('button',{name:'更换泡泡水',exact:true}).click();
  const bar=page.getByRole('scrollbar',{name:'浏览泡泡图鉴'}),pool=page.locator('.preset-pool');
  await expect(bar).toBeVisible();await expect(page.getByRole('button',{name:'泡泡图鉴',exact:true})).toBeVisible();
  await expect(bar).toHaveAttribute('aria-valuenow','0');
  await page.getByRole('button',{name:'向右查看图案'}).click();
  await expect.poll(()=>pool.evaluate(el=>el.scrollLeft)).toBeGreaterThan(100);
  await expect.poll(async()=>Number(await bar.getAttribute('aria-valuenow'))).toBeGreaterThan(0);
  await bar.focus();await page.keyboard.press('Home');await expect(bar).toHaveAttribute('aria-valuenow','0');
  const thumb=(await bar.locator('.pixel-scroll-thumb').boundingBox())!,track=(await bar.boundingBox())!;
  await page.mouse.move(thumb.x+thumb.width/2,thumb.y+thumb.height/2);await page.mouse.down();
  await page.mouse.move(track.x+track.width-1,thumb.y+thumb.height/2,{steps:12});await page.mouse.up();
  await expect.poll(async()=>Number(await bar.getAttribute('aria-valuenow'))).toBeGreaterThan(90);
  await expect(page.getByTestId('mixer')).toHaveClass('mixer-screen mixer-choose');
  await bar.focus();await page.keyboard.press('End');await expect(bar).toHaveAttribute('aria-valuenow','100');
  const geometry=await page.evaluate(()=>{
    const bar=document.querySelector('.pixel-scrollbar')!.getBoundingClientRect(),prompt=document.querySelector('.mixer-prompt')!.getBoundingClientRect(),funnel=document.querySelector('.funnel')!.getBoundingClientRect();
    return {barBottom:bar.bottom,promptTop:prompt.top,promptBottom:prompt.bottom,funnelTop:funnel.top};
  });
  expect(geometry.barBottom).toBeLessThan(geometry.promptTop);expect(geometry.promptBottom).toBeLessThan(geometry.funnelTop);
  await page.getByRole('button',{name:'选择泡泡热狗',exact:true}).click();await expect(page.getByTestId('mixer')).toHaveCount(0);
  await expect(page.getByAltText('瓶颈挂牌原图')).toHaveAttribute('src',/hot-dog-l/);
});

test('authored tag stays on the bottle pixel grid and is included in photos',async({page})=>{
  await page.goto('/');await expect(page.locator('.tag-art')).toHaveAttribute('src',/polished\/bottle-tag\.png\?v=/);
  const geometry=await page.evaluate(async()=>{
    const {snapshotPhoto}=await import('/src/export/photo.ts');
    const bottle=document.querySelector('.bottle')!.getBoundingClientRect(),tag=document.querySelector('.tag-art')!.getBoundingClientRect(),window=document.querySelector('.tag-image-window')!.getBoundingClientRect();
    const photo=snapshotPhoto(document.querySelector('.sea') as HTMLElement,'sea');
    return {bottle,tag,window,tagInPhoto:photo.layers.some(l=>l.src.includes('bottle-tag.png'))};
  });
  expect(geometry.tag.x).toBeCloseTo(geometry.bottle.x,1);expect(geometry.tag.y).toBeCloseTo(geometry.bottle.y,1);
  expect(geometry.tag.width/26).toBeCloseTo(geometry.bottle.width/24,2);
  expect(geometry.window.x-geometry.bottle.x).toBeCloseTo(geometry.bottle.width*17/24,1);
  expect(geometry.tagInPhoto).toBe(true);
});
