import {beforeEach,afterEach,it,expect,vi} from 'vitest';

const requests:string[]=[];
let fail=true,stall=false;
beforeEach(()=>{
  vi.resetModules();vi.useFakeTimers();requests.length=0;fail=true;stall=false;
  vi.stubGlobal('Image',class {
    naturalWidth=10;onload:(()=>void)|null=null;onerror:(()=>void)|null=null;
    set src(url:string){requests.push(url);if(!stall)void Promise.resolve().then(()=>fail?this.onerror?.():this.onload?.());}
  });
});
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});

it('coalesces repeated jar layers and recovers after a transient failure without changing the URL',async()=>{
  const {loadArtwork}=await import('../src/art-loader');
  const a=loadArtwork('./artwork/jar.png?v=original'),b=loadArtwork('./artwork/jar.png?v=original');
  expect(a).toBe(b);await vi.advanceTimersByTimeAsync(1);fail=false;await vi.runAllTimersAsync();
  await expect(a).resolves.toBeDefined();expect(requests).toEqual(['./artwork/jar.png?v=original','./artwork/jar.png?v=original']);
});
it('stops after three failures and allows explicit recovery',async()=>{
  const {loadArtwork,failedArtworkCount,retryArtwork}=await import('../src/art-loader');
  const first=loadArtwork('./artwork/jar.png');const rejected=expect(first).rejects.toThrow('图片');
  await vi.runAllTimersAsync();await rejected;
  expect(requests).toHaveLength(3);expect(failedArtworkCount()).toBe(1);
  fail=false;retryArtwork();await vi.runAllTimersAsync();
  expect(requests).toHaveLength(4);expect(failedArtworkCount()).toBe(0);
});
it('times out stalled image requests instead of leaving recovery pending forever',async()=>{
  stall=true;const {loadArtwork}=await import('../src/art-loader');
  const rejected=expect(loadArtwork('./artwork/stalled.png')).rejects.toThrow('图片');
  await vi.runAllTimersAsync();await rejected;expect(requests).toHaveLength(3);
});
