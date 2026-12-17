import {test,expect,type Page} from '@playwright/test';
test.beforeEach(async({page})=>{await page.addInitScript(()=>localStorage.setItem('bubble-sea.v1.tutorial.v1','"done"'));});
const key='bubble-sea.v1.web-workspace.v1';
async function workshop(page:Page,url='/') {await page.goto(url);await page.getByRole('button',{name:'更换泡泡水',exact:true}).click();}
async function generate(page:Page){
  await page.getByLabel('上传图片', {exact:true}).setInputFiles('public/assets/butterfly-l.png');
  await page.getByRole('button',{name:'装瓶 · 200 积分',exact:true}).click();
  await page.getByRole('button',{name:'使用内测账号',exact:true}).click();
  await expect(page.getByRole('button',{name:'用这瓶',exact:true})).toBeVisible();
}
test('XHS has only clickable presets; file drops create no custom state or file inputs',async({page})=>{
  await workshop(page,'/?edition=xhs');await expect(page.locator('.app')).toHaveAttribute('data-edition','xhs');
  await expect(page.locator('input[type=file]')).toHaveCount(0);await expect(page.getByText('积分',{exact:false})).toHaveCount(0);
  await expect(page.locator('.preset-bubble')).toHaveCount(11);
  const image=(await page.locator('.preset-bubble img').first().boundingBox())!,funnel=(await page.locator('.funnel').boundingBox())!;
  expect(image.y+image.height).toBeLessThan(funnel.y);
  await page.getByTestId('mixer').evaluate(el=>{const dt=new DataTransfer();dt.items.add(new File(['not an image'],'image.png',{type:'image/png'}));el.dispatchEvent(new DragEvent('drop',{bubbles:true,dataTransfer:dt}));});
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button',{name:'选择蝴蝶',exact:true}).click();await expect(page.getByTestId('mixer')).toHaveCount(0);
  await expect(page.getByAltText('瓶颈挂牌原图')).toHaveAttribute('src',/butterfly-l/);
  expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBeNull();
});
test('crop cancel is free; first custom set saves three sizes and reuse/download never charge',{tag:'@web'},async({page})=>{
  await workshop(page);await page.getByLabel('上传图片',{exact:true}).setInputFiles('public/assets/butterfly-l.png');
  await page.getByRole('button',{name:'关闭',exact:true}).click();expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBeNull();
  await generate(page);await expect(page.getByTestId('credit-balance')).toHaveText('800 积分');
  await expect(page.locator('.variant-preview')).toHaveCount(3);await expect(page.getByTestId('mixer')).toBeVisible();
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'保存S图纸',exact:true}).click();expect((await download).suggestedFilename()).toContain('@TudesdayPark-拼豆图纸');
  await page.getByRole('button',{name:'用这瓶',exact:true}).click();await page.reload();
  await page.getByRole('button',{name:'更换泡泡水',exact:true}).click();await page.getByRole('button',{name:'我的泡泡水',exact:true}).click();
  await expect(page.locator('.preset-bubble')).toHaveCount(1);await page.locator('.preset-bubble').click();await expect(page.getByTestId('mixer')).toHaveCount(0);
  const state=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key);expect(state.balance).toBe(800);expect(state.generations).toHaveLength(1);
  await expect(page.getByAltText('瓶颈挂牌原图')).toHaveAttribute('src',state.generations[0].recipe.reference);
});
test('crop selection changes the actual stored image, and auth cancellation preserves the draft',{tag:'@web'},async({page})=>{
  await workshop(page);await page.getByLabel('上传图片',{exact:true}).setInputFiles('public/assets/butterfly-l.png');
  const selection=page.getByRole('group',{name:/裁剪区域/});await selection.focus();
  for(let i=0;i<40;i++)await selection.press('Shift+ArrowLeft');
  await page.getByRole('button',{name:'装瓶 · 200 积分',exact:true}).click();
  await page.getByRole('button',{name:'关闭',exact:true}).click();
  expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBeNull();
  await expect(page.getByAltText('待投入的原图')).toBeVisible();
  const ratio=await page.getByAltText('待投入的原图').evaluate((img:HTMLImageElement)=>img.naturalWidth/img.naturalHeight);expect(ratio).toBeCloseTo(.6,1);
  await page.getByRole('button',{name:'装瓶 · 200 积分',exact:true}).click();await page.getByRole('button',{name:'使用内测账号',exact:true}).click();
  await expect(page.getByRole('button',{name:'用这瓶',exact:true})).toBeVisible();await expect(page.getByTestId('credit-balance')).toHaveText('800 积分');
});
test('failed generation does not charge; retry succeeds, and leaving after success keeps the result',{tag:'@web'},async({page})=>{
  await workshop(page);
  await page.evaluate(async()=>{const url=performance.getEntriesByType('resource').map(e=>e.name).find(url=>new URL(url).pathname==='/src/api/mock.ts')!;const {mockApi}=await import(url);const original=mockApi.generate;let fail=true;mockApi.generate=async(...args:any[])=>{if(fail){fail=false;throw new Error('测试生成失败');}return original.apply(mockApi,args);};});
  await page.getByLabel('上传图片',{exact:true}).setInputFiles('public/assets/butterfly-l.png');await page.getByRole('button',{name:'装瓶 · 200 积分',exact:true}).click();await page.getByRole('button',{name:'使用内测账号',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('测试生成失败');await expect(page.getByTestId('credit-balance')).toHaveText('1000 积分');
  await page.getByRole('button',{name:'装瓶 · 200 积分',exact:true}).click();await expect(page.getByRole('button',{name:'用这瓶',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'回海里',exact:true}).click();await page.getByRole('button',{name:'更换泡泡水',exact:true}).click();await page.getByRole('button',{name:'我的泡泡水',exact:true}).click();
  await expect(page.locator('.preset-bubble')).toHaveCount(1);await expect(page.getByTestId('credit-balance')).toHaveText('800 积分');
});
test('empty credits block custom requests while presets remain playable',{tag:'@web'},async({page})=>{
  await page.addInitScript(k=>localStorage.setItem(k,JSON.stringify({account:{id:'local-demo',name:'内测'},balance:0,generations:[]})),key);
  await workshop(page);await page.getByLabel('上传图片',{exact:true}).setInputFiles('public/assets/butterfly-l.png');await page.getByRole('button',{name:'装瓶 · 200 积分',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('积分已用完');await expect(page.getByTestId('mixer')).toHaveClass(/mixer-choose/);
  await page.getByRole('button',{name:'泡泡图鉴',exact:true}).click();await page.getByRole('button',{name:'选择鸭子',exact:true}).click();await expect(page.getByTestId('mixer')).toHaveCount(0);
  expect((await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),key)).balance).toBe(0);
});
