import {test,expect} from '@playwright/test';
import {clickFloatingBubble} from './helpers';

test.beforeEach(async({page})=>{await page.addInitScript(()=>localStorage.setItem('bubble-sea.v1.tutorial.v1','"done"'));});

test('web details show creator text instead of social actions and download a credited filename',{tag:'@web'},async({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:'捕捉泡泡',exact:true}).click();await clickFloatingBubble(page);
  await page.getByRole('button',{name:/^欣赏/}).first().click();
  await expect(page.getByRole('button',{name:'发笔记',exact:true})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'关注作者',exact:true})).toHaveCount(0);
  await expect(page.getByLabel('图纸作者')).toHaveText('@像素纤维球');
  const pending=page.waitForEvent('download');await page.getByRole('button',{name:'保存图纸',exact:true}).click();
  expect((await pending).suggestedFilename()).toContain('-@像素纤维球-拼豆图纸.png');
  await expect(page.locator('.share-preview')).toHaveCount(0);
});

test('old generated collections use the provisional official ID and filename',{tag:'@web'},async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('bubble-sea.v1.collection.local-demo',JSON.stringify({items:[{
    id:'custom-bubble',recipeId:'custom-legacy',name:'我的泡泡',customName:'海盐糖',
    variant:{key:'S',width:13,height:15,url:'/assets/jellyfish-s.png'},palette:[],createdAt:'',
    collectionId:'custom-jar',ownerId:'local-demo',capturedAt:'',slot:0,
  }],pageCount:1})));
  await page.goto('/');await page.getByRole('button',{name:/泡泡收藏架/}).click();
  await page.getByRole('button',{name:'欣赏海盐糖',exact:true}).click();
  await expect(page.getByLabel('图纸作者')).toHaveText('@TudesdayPark');
  const pending=page.waitForEvent('download');await page.getByRole('button',{name:'保存图纸',exact:true}).click();
  expect((await pending).suggestedFilename()).toBe('海盐糖-@TudesdayPark-拼豆图纸.png');
});

test('floating sprites and their capture targets move together on successive frames',async({page})=>{
  await page.goto('/');await expect(page.locator('.bubble-sprite')).toHaveCount(3);
  const motion=await page.getByTestId('bubble').first().evaluate(async el=>{
    const image=el.querySelector('img')!;await image.decode();
    const samples:{x:number;y:number;dx:number;dy:number;time:number}[]=[];
    for(let i=0;i<45;i++)await new Promise<void>(resolve=>requestAnimationFrame(time=>{
      const a=el.getBoundingClientRect(),b=image.getBoundingClientRect();
      samples.push({x:b.x,y:b.y,dx:Math.abs(a.x+a.width/2-b.x-b.width/2),dy:Math.abs(a.y+a.height/2-b.y-b.height/2),time});resolve();
    }));
    return {samples,imageRendering:getComputedStyle(image).imageRendering};
  });
  expect(motion.imageRendering).toBe('pixelated');
  const moved=motion.samples.slice(1).filter((p,i)=>Math.abs(p.x-motion.samples[i].x)+Math.abs(p.y-motion.samples[i].y)>.001);
  expect(moved.length).toBeGreaterThanOrEqual(40);
  for(const p of motion.samples){expect(p.dx).toBeLessThan(.1);expect(p.dy).toBeLessThan(.1);}
  // Verify a real pointer click still reaches the moving sprite.
  await clickFloatingBubble(page);await expect(page.getByTestId('bubble')).toHaveCount(2);
});

test('capture jar stays centred while catching a bubble and opening the shelf',async({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:'捕捉泡泡',exact:true}).click();
  const jar=page.locator('.capture-jar');await expect(jar).toBeVisible();
  const motion=jar.evaluate(async el=>{
    const art=el.querySelector('.jar')!;
    const samples:{caught:boolean;cx:number;cy:number;width:number}[]=[];
    const sample=()=>{
      const rect=art.getBoundingClientRect();
      samples.push({caught:el.classList.contains('caught'),cx:rect.x+rect.width/2,cy:rect.y+rect.height/2,width:rect.width});
    };
    sample();const started=performance.now();
    while(el.isConnected&&performance.now()-started<1800){
      await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
      if(el.isConnected)sample();
    }
    return samples;
  });
  await clickFloatingBubble(page);
  const samples=await motion,baseline=samples[0];
  expect(samples.filter(s=>s.caught).length).toBeGreaterThan(20);
  for(const sample of samples){
    expect(Math.abs(sample.cx-baseline.cx),'jar must not move sideways').toBeLessThan(.1);
    expect(Math.abs(sample.cy-baseline.cy),'jar must stay on its anchor').toBeLessThan(.1);
  }
  // The first caught frame must not abruptly shrink the existing jar.
  expect(Math.abs(samples.find(s=>s.caught)!.width-baseline.width)).toBeLessThan(1);
  await expect(page.getByLabel('我的泡泡收藏架')).toBeVisible();
  await expect(page.locator('[data-newly-collected="true"]')).toHaveCount(1);
});

test('cap closes smoothly and rests before returning to the sea',async({page})=>{
  await page.goto('/');await page.getByRole('button',{name:'更换泡泡水',exact:true}).click();
  await page.getByRole('button',{name:'选择水母',exact:true}).click();
  await expect(page.getByTestId('mixer')).toHaveClass(/mixer-closing/);
  const animation=await page.locator('.workshop-bottle .bottle-cap-art').evaluate(el=>{
    const animation=el.getAnimations().find(a=>(a as CSSAnimation).animationName==='mixer-close-cap')!;
    const timing=animation.effect!.getTiming();
    return {duration:timing.duration,started:animation.startTime,easing:getComputedStyle(el).animationTimingFunction};
  });
  expect(animation.duration).toBe(900);expect(animation.easing).toContain('cubic-bezier');
  await page.waitForTimeout(500);await expect(page.getByTestId('mixer')).toBeVisible();
  await expect(page.getByTestId('mixer')).toHaveCount(0);
  const elapsed=await page.evaluate(start=>performance.now()-Number(start),animation.started);
  expect(elapsed).toBeGreaterThanOrEqual(1200);
  await expect(page.locator('.bottle .bottle-art')).toHaveAttribute('data-lid','closed');
});
