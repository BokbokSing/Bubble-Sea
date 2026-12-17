import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {mockWebApi} from '../src/web/mock';
import {mockApi} from '../src/api/mock';
import {RECIPES} from '../src/catalog';
import {clampCrop} from '../src/web/crop';
const key='bubble-sea.v1.web-workspace.v1';
const request=(id:string)=>({requestId:id,file:new File(['png'],'test.png',{type:'image/png'}),reference:'data:image/png;base64,crop'});
beforeEach(()=>{
  const data=new Map<string,string>();
  vi.stubGlobal('localStorage',{getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v)});
  vi.stubGlobal('Image',class{onload?:()=>void;set src(_value:string){queueMicrotask(()=>this.onload?.());}});
  vi.spyOn(mockApi,'generate').mockResolvedValue({recipe:RECIPES[0],mode:'mock'});
});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
it('starts as a guest; account creation grants 1000 once, never refills on login',async()=>{
  expect((await mockWebApi.getWorkspace()).account).toBeNull();
  await expect(mockWebApi.generate(request('guest'))).rejects.toThrow('登录');
  expect((await mockWebApi.authenticate()).balance).toBe(1000);
  await mockWebApi.generate(request('one'));
  expect((await mockWebApi.authenticate()).balance).toBe(800);
});
it('saves all sizes with one deduction and concurrent retries return the same result',async()=>{
  await mockWebApi.authenticate();
  const [a,b]=await Promise.all([mockWebApi.generate(request('same')),mockWebApi.generate(request('same'))]);
  expect(a).toEqual(b);expect(a.recipe.variants).toHaveLength(3);expect(a.recipe.reference).toBe(request('same').reference);
  const state=await mockWebApi.getWorkspace();expect(state.balance).toBe(800);expect(state.generations).toHaveLength(1);
  expect(mockApi.generate).toHaveBeenCalledTimes(1);
});
it('allows exactly five successful sets; existing results stay usable at zero balance',async()=>{
  await mockWebApi.authenticate();
  for(let i=0;i<5;i++)await mockWebApi.generate(request(String(i)));
  expect((await mockWebApi.getWorkspace()).balance).toBe(0);
  await expect(mockWebApi.generate(request('sixth'))).rejects.toThrow('积分');
  await expect(mockWebApi.generate(request('0'))).resolves.toHaveProperty('requestId','0');
  expect((await mockWebApi.getWorkspace()).generations).toHaveLength(5);
});
it('generation and persistence failures cannot lose credits or partially save a record',async()=>{
  await mockWebApi.authenticate();const before=localStorage.getItem(key);
  vi.mocked(mockApi.generate).mockRejectedValueOnce(new Error('generation failed'));
  await expect(mockWebApi.generate(request('failure'))).rejects.toThrow('generation failed');
  expect(localStorage.getItem(key)).toBe(before);
  const write=localStorage.setItem;localStorage.setItem=()=>{throw new Error('storage full');};
  await expect(mockWebApi.generate(request('storage'))).rejects.toThrow('保存');
  expect(localStorage.getItem(key)).toBe(before);localStorage.setItem=write;
  await mockWebApi.generate(request('storage'));expect((await mockWebApi.getWorkspace()).balance).toBe(800);
});
it('a corrupt workspace fails visibly instead of replacing existing records',async()=>{
  localStorage.setItem(key,'broken');await expect(mockWebApi.authenticate()).rejects.toThrow('读取');
  expect(localStorage.getItem(key)).toBe('broken');
});
it('crop coordinates remain inside the image when moved or resized beyond its edges',()=>{
  expect(clampCrop({x:-1,y:2,width:.4,height:.3})).toEqual({x:0,y:.7,width:.4,height:.3});
  expect(clampCrop({x:.4,y:.5,width:2,height:3})).toEqual({x:0,y:0,width:1,height:1});
  expect(clampCrop({x:1,y:1,width:0,height:0})).toEqual({x:.98,y:.98,width:.02,height:.02});
});
