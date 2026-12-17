import {clickFloatingBubble} from './helpers';
import {test,expect,type Page} from '@playwright/test';

async function capture(page:Page){
  await page.getByRole('button',{name:'捕捉泡泡',exact:true}).click();await clickFloatingBubble(page);
  await expect(page.getByLabel('我的泡泡收藏架')).toBeVisible();
  await page.getByRole('button',{name:/^欣赏/}).first().click();
}
async function skipGuide(page:Page){await page.addInitScript(()=>localStorage.setItem('bubble-sea.v1.tutorial.v1',JSON.stringify('done')));}

test('first visit learns by doing, saves without login and can replay the guide',async({page})=>{
  await page.goto('/');await expect(page.getByTestId('tutorial')).toHaveAttribute('data-step','dip');
  await page.getByRole('button',{name:'点击泡泡棒蘸水'}).focus();await page.keyboard.press('Enter');
  await expect(page.getByTestId('tutorial')).toHaveAttribute('data-step','blow');
  await page.getByRole('button',{name:'按住棒柄吹泡泡'}).focus();await page.keyboard.down('Space');await page.waitForTimeout(450);await page.keyboard.up('Space');
  await expect(page.getByTestId('tutorial')).toHaveAttribute('data-step','capture');
  await page.getByRole('button',{name:'捕捉泡泡',exact:true}).click();await expect(page.getByTestId('tutorial')).toHaveAttribute('data-step','pick');
  await clickFloatingBubble(page);await expect(page.getByLabel('我的泡泡收藏架')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);await expect(page.locator('[data-newly-collected="true"]')).toHaveCount(1);
  expect(await page.evaluate(()=>localStorage.getItem('bubble-sea.v1.tutorial.v1'))).toBe('"done"');
  await page.reload();await expect(page.getByTestId('bubble')).toHaveCount(3);await expect(page.getByTestId('tutorial')).toHaveCount(0);
  await page.getByRole('button',{name:'玩法说明'}).click();await page.getByRole('button',{name:'重新学习玩法'}).click();
  await expect(page.getByTestId('tutorial')).toHaveAttribute('data-step','dip');await page.getByRole('button',{name:'跳过引导'}).click();
  expect(await page.evaluate(()=>localStorage.getItem('bubble-sea.v1.tutorial.v1'))).toBe('"skipped"');
});

test('opening the cap stays near the neck and cancels closed when dragged away',async({page})=>{
  await skipGuide(page);await page.goto('/');
  const wand=page.locator('.wand'),bottle=page.locator('.bottle'),w=(await wand.boundingBox())!,b=(await bottle.boundingBox())!;
  await page.mouse.move(w.x+w.width/2,w.y+w.height*.75);await page.mouse.down();await page.mouse.move(b.x+b.width/2,b.y+20,{steps:8});
  await expect(page.locator('.bottle-cap-art')).toHaveClass(/cap-open/);await page.waitForTimeout(400);
  const cap=await page.locator('.bottle-cap-art').evaluate(el=>{
    const style=getComputedStyle(el),matrix=new DOMMatrix(style.transform),width=(el as HTMLElement).offsetWidth;
    return {visibility:style.visibility,opacity:style.opacity,translation:Math.abs(matrix.m41)/width};
  });
  expect(cap.visibility).toBe('visible');expect(cap.opacity).toBe('1');expect(cap.translation).toBeLessThan(.5);
  await page.mouse.move(30,250,{steps:8});await expect(page.locator('.bottle-cap-art')).not.toHaveClass(/cap-open/);await page.mouse.up();
});

test('rename input and save stay within a keyboard-sized visual viewport',async({page})=>{
  await skipGuide(page);await page.goto('/');await capture(page);await page.getByRole('button',{name:'修改泡泡名字'}).click();
  await expect(page.locator('.inspect-jar')).toHaveCount(0);
  await expect(page.locator('.toast')).toHaveCount(0);
  expect(await page.getByLabel('泡泡名字').evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
  await page.evaluate(()=>{
    const viewport=Object.assign(new EventTarget(),{width:innerWidth,height:300,offsetTop:80,offsetLeft:0,scale:1});
    Object.defineProperty(window,'visualViewport',{configurable:true,value:viewport});window.dispatchEvent(new Event('resize'));
  });
  await expect.poll(async()=>Math.round((await page.locator('.modal-backdrop').boundingBox())!.height)).toBe(300);
  const panel=(await page.getByRole('dialog',{name:'泡泡',exact:true}).boundingBox())!,input=(await page.getByLabel('泡泡名字').boundingBox())!,save=(await page.getByRole('button',{name:'保存名字'}).boundingBox())!;
  expect(panel.y).toBeGreaterThanOrEqual(80);expect(panel.y+panel.height).toBeLessThanOrEqual(380);
  expect(input.y).toBeGreaterThanOrEqual(panel.y);expect(save.y+save.height).toBeLessThanOrEqual(panel.y+panel.height);
  await page.getByLabel('泡泡名字').fill('海盐糖');await page.getByRole('button',{name:'保存名字'}).click();
  await expect(page.getByRole('button',{name:'修改泡泡名字'})).toHaveText('海盐糖');
});

test('native chart download stays separate from single-screen sharing and follow state',async({page})=>{
  await skipGuide(page);
  await page.addInitScript(()=>{
    const calls:{method:string;options:Record<string,unknown>}[]=[],data=new Map<string,string>();
    Object.assign(window,{nativeCalls:calls,xhs:{launchOptions:{miniToolEnv:{buildVersion:9510000}},miniTool:{
      getStorage:async({key}:{key:string})=>({data:data.get(key)??null}),setStorage:async({key,data:content}:{key:string;data:string})=>{data.set(key,content);calls.push({method:'setStorage',options:{key}});return {};},
      saveImageToPhotosAlbum:async(options:Record<string,unknown>)=>{calls.push({method:'save',options});return {errMsg:'saveImageToPhotosAlbum:ok'};},
      postNote:async(options:Record<string,unknown>)=>{calls.push({method:'post',options});return {errMsg:'postNote:ok'};},
      getFollowStatus:async()=>({follow_status:0}),followAuthor:async()=>{calls.push({method:'follow',options:{}});return {follow_status:1};},
    }}});
  });
  await page.goto('/');await capture(page);
  await page.getByRole('button',{name:'保存图纸',exact:true}).click();await expect(page.locator('.export-message')).toHaveText('图纸已保存到相册。');
  await expect(page.getByRole('button',{name:'发笔记',exact:true})).toHaveCount(0);
  await expect(page.getByText('欢迎晒拼豆成品，完整图纸请留作自用。')).toBeVisible();
  await page.getByRole('button',{name:'关注作者',exact:true}).click();await expect(page.getByRole('button',{name:'已关注',exact:true})).toBeDisabled();
  await page.getByRole('button',{name:'关闭',exact:true}).click();
  await page.getByRole('button',{name:'拍照保存收藏架',exact:true}).click();
  const preview=page.getByAltText('当前收藏架照片');await expect(preview).toBeVisible();
  const previewData=await preview.getAttribute('src');
  await page.getByRole('button',{name:'保存照片',exact:true}).click();await expect(page.locator('.export-message')).toHaveText('照片已保存到相册。');
  expect(await page.evaluate(()=>(window as any).nativeCalls.filter((c:any)=>c.method==='post').length)).toBe(0);
  await page.getByRole('button',{name:'发笔记',exact:true}).click();await expect(page.locator('.export-message')).toHaveText('已进入笔记发布流程。');
  const result=await page.evaluate(async()=>{
    const calls=(window as unknown as {nativeCalls:{method:string;options:any}[]}).nativeCalls;
    const saves=calls.filter(c=>c.method==='save'),post=calls.find(c=>c.method==='post')!;
    const images=post.options.mediaInfo.image_resources as {url:string}[];
    const sizes=await Promise.all(images.map(({url})=>new Promise<number[]>(resolve=>{const img=new Image();img.onload=()=>resolve([img.width,img.height]);img.src=url;})));
    const scale=Math.min(3,1200/innerWidth,2200/Math.max(innerWidth,innerHeight));
    return {saved:saves[0].options.filePath.startsWith('data:image/png'),sameChart:saves[0].options.filePath===images[0].url,
      samePhoto:saves[1].options.filePath===images[0].url,url:images[0].url,sizes,expected:[Math.round(innerWidth*scale),Math.round(innerHeight*scale)],
      content:post.options.content,titleLength:Array.from(post.options.title).length,stored:calls.some(c=>c.method==='setStorage'&&c.options.key==='bubble-sea.v1.collection.local-demo')};
  });
  expect(result.saved).toBe(true);expect(result.sameChart).toBe(false);expect(result.samePhoto).toBe(true);
  expect(result.sizes).toEqual([result.expected]);expect(result.url).toBe(previewData);
  expect(result.content).toContain('@像素纤维球');expect(result.content).not.toMatch(/图纸|第二张|localhost/);
  expect(result.titleLength).toBeLessThanOrEqual(20);expect(result.stored).toBe(true);
});

test('all registered sprites export with confirmed colors and consistent bead counts',async({page})=>{
  await skipGuide(page);await page.goto('/');
  const charts=await page.evaluate(async()=>{
    const {RECIPES}=await import('/src/catalog.ts');const {patternFor}=await import('/src/export/images.ts');
    return Promise.all(RECIPES.flatMap((recipe:any)=>recipe.variants.map(async(variant:any)=>{
      try{
        const p=await patternFor({id:'test',recipeId:recipe.id,name:recipe.name,variant,palette:recipe.palette,createdAt:''});
        return {id:recipe.id,size:variant.key,pending:[],expected:variant.width*variant.height,cells:p.cells.length,total:p.total,counted:p.counts.reduce((a:number,b:number)=>a+b,0),occupied:p.cells.filter((n:number|null)=>n!==null).length};
      }catch(e){if(!(e as any).colors)throw e;return {id:recipe.id,size:variant.key,pending:(e as any).colors};}
    })));
  });
  expect(charts).toHaveLength(30);
  expect(charts.filter(c=>c.pending.length).map(c=>`${c.id}-${c.size}`)).toEqual([]);
  for(const c of charts.filter(c=>!c.pending.length)){expect(c.cells).toBe(c.expected);expect(c.total).toBeGreaterThan(0);expect(c.total).toBe(c.counted);expect(c.total).toBe(c.occupied);}
});
