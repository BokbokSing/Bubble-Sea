import {test,expect} from '@playwright/test';
import {clickFloatingBubble} from './helpers';

test.beforeEach(async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('bubble-sea.v1.tutorial.v1','"done"'));
});

test('only manual pops play a brief sound, without requesting microphone access',async({page})=>{
  await page.addInitScript(()=>{
    const observed={contexts:0,starts:0,microphones:0,peak:0};
    Object.assign(window,{popAudio:observed});
    const NativeAudio=window.AudioContext;
    window.AudioContext=class extends NativeAudio{
      constructor(options?:AudioContextOptions){
        super(options);observed.contexts++;
        const analyser=this.createAnalyser();analyser.fftSize=256;
        const createGain=this.createGain.bind(this);
        this.createGain=()=>{
          const gain=createGain(),connect=gain.connect.bind(gain);
          gain.connect=((target:AudioNode)=>{if(target===this.destination)connect(analyser);return connect(target);}) as typeof gain.connect;
          return gain;
        };
        const createOscillator=this.createOscillator.bind(this);
        this.createOscillator=()=>{const node=createOscillator(),start=node.start.bind(node);node.start=(when?:number)=>{observed.starts++;start(when);};return node;};
        const data=new Float32Array(analyser.fftSize);
        const inspect=()=>{analyser.getFloatTimeDomainData(data);for(const value of data)observed.peak=Math.max(observed.peak,Math.abs(value));if(this.state!=='closed')requestAnimationFrame(inspect);};
        requestAnimationFrame(inspect);
      }
    };
    navigator.mediaDevices.getUserMedia=async()=>{observed.microphones++;throw new Error('Unexpected microphone request');};
  });
  const status=()=>page.evaluate(()=>(window as unknown as {popAudio:{contexts:number;starts:number;microphones:number;peak:number}}).popAudio);
  await page.goto('/');await expect(page.getByTestId('bubble')).toHaveCount(3);
  expect((await status()).contexts).toBe(0);
  await clickFloatingBubble(page);await expect(page.getByTestId('bubble')).toHaveCount(2);
  await expect.poll(async()=>(await status()).peak).toBeGreaterThan(.001);
  expect((await status()).starts).toBe(1);
  await clickFloatingBubble(page);await expect(page.getByTestId('bubble')).toHaveCount(1);
  expect((await status()).contexts).toBe(1);expect((await status()).starts).toBe(2);
  await page.getByRole('button',{name:'捕捉泡泡',exact:true}).click();await clickFloatingBubble(page);
  await expect(page.getByLabel('我的泡泡收藏架')).toBeVisible();expect((await status()).starts).toBe(2);
  expect((await status()).microphones).toBe(0);expect((await status()).peak).toBeLessThan(1);
  await page.reload();await expect(page.getByTestId('bubble')).toHaveCount(3);
  await page.getByRole('button',{name:'清空海里的泡泡'}).click();
  await page.getByRole('button',{name:'清空海面',exact:true}).click();await expect(page.getByTestId('bubble')).toHaveCount(0);
  expect((await status()).contexts).toBe(0);
});

test('popping still works if device audio is unavailable',async({page})=>{
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{Object.defineProperty(window,'AudioContext',{value:class{constructor(){throw new Error('Audio unavailable');}}});});
  await page.goto('/');await expect(page.getByTestId('bubble')).toHaveCount(3);
  await clickFloatingBubble(page);await expect(page.getByTestId('bubble')).toHaveCount(2);
  expect(errors).toEqual([]);
});
