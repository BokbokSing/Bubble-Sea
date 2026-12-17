import {afterEach,beforeEach,it,expect,vi} from 'vitest';
import {readStored,writeStored} from '../src/storage';
beforeEach(()=>{const data=new Map<string,string>();vi.stubGlobal('localStorage',{getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v)});});
afterEach(()=>vi.unstubAllGlobals());
it('imports the old local collection once into native storage without overwriting native data',async()=>{
  const native=new Map<string,string>(),key='bubble-sea.v1.collection.local-demo';
  localStorage.setItem(key,JSON.stringify({items:[{id:'old'}],pageCount:2}));
  vi.stubGlobal('window',{xhs:{launchOptions:{miniToolEnv:{buildVersion:9510000}},miniTool:{getStorage:async({key}:{key:string})=>({data:native.get(key)??null}),setStorage:async({key,data}:{key:string;data:string})=>{native.set(key,data);return {};}}}});
  expect(await readStored('collection.local-demo',{})).toMatchObject({pageCount:2});expect(native.has(key)).toBe(true);
  native.set(key,JSON.stringify({items:[],pageCount:4}));expect(await readStored('collection.local-demo',{})).toMatchObject({pageCount:4});
});
it('never reports native write failure as a successful browser fallback',async()=>{
  vi.stubGlobal('window',{xhs:{launchOptions:{miniToolEnv:{buildVersion:9510000}},miniTool:{getStorage:async()=>({data:null}),setStorage:async()=>{throw new Error('full');}}}});
  await expect(writeStored('collection.local-demo',{items:[]})).rejects.toThrow('保存');
  expect(localStorage.getItem('bubble-sea.v1.collection.local-demo')).toBeNull();
});
it('uses working native storage when the simulator reports an older client version',async()=>{
  const data=new Map<string,string>();
  vi.stubGlobal('localStorage',{getItem:()=>{throw new Error('SecurityError');},setItem:()=>{throw new Error('SecurityError');}});
  vi.stubGlobal('window',{xhs:{launchOptions:{miniToolEnv:{buildVersion:9400000}},miniTool:{
    getStorageInfo:async()=>({keys:[...data.keys()],usedBytes:0,limitBytes:10485760}),
    getStorage:async({key}:{key:string})=>({data:data.get(key)??null}),
    setStorage:async({key,data:value}:{key:string;data:string})=>{data.set(key,value);return {};},
  }}});
  expect(await readStored('session',null)).toBeNull();
  const shelf={items:[{id:'captured'}],pageCount:1};
  await writeStored('collection.local-demo',shelf);
  expect(await readStored('collection.local-demo',{})).toEqual(shelf);
});
it('preserves values already decoded by the simulator storage bridge',async()=>{
  const shelf={items:[{id:'saved'}],pageCount:2},setStorage=vi.fn();
  vi.stubGlobal('window',{xhs:{launchOptions:{miniToolEnv:{buildVersion:9510000}},miniTool:{getStorage:async()=>({data:shelf}),setStorage}}});
  expect(await readStored('collection.local-demo',{})).toEqual(shelf);
  expect(setStorage).not.toHaveBeenCalled();
});
it('accepts an empty first-launch storage result',async()=>{
  vi.stubGlobal('window',{xhs:{launchOptions:{miniToolEnv:{buildVersion:9510000}},miniTool:{getStorage:async()=>({data:''}),setStorage:async()=>({})}}});
  expect(await readStored('session',null)).toBeNull();
});
it('treats a rejected missing key as empty only after the native key list confirms absence',async()=>{
  vi.stubGlobal('window',{xhs:{launchOptions:{miniToolEnv:{buildVersion:9510000}},miniTool:{getStorage:async()=>{throw {errMsg:'getStorage:fail key missing'};},getStorageInfo:async()=>({keys:[]}),setStorage:async()=>({})}}});
  expect(await readStored('session',null)).toBeNull();
});
it('does not replace an unreadable existing collection with an empty shelf',async()=>{
  const setStorage=vi.fn();
  vi.stubGlobal('window',{xhs:{launchOptions:{miniToolEnv:{buildVersion:9510000}},miniTool:{getStorage:async()=>{throw new Error('storage unavailable');},getStorageInfo:async()=>({keys:['bubble-sea.v1.collection.local-demo']}),setStorage}}});
  await expect(readStored('collection.local-demo',[])).rejects.toThrow('读取');
  expect(setStorage).not.toHaveBeenCalled();
});
it('does not silently discard malformed nonempty stored JSON',async()=>{
  vi.stubGlobal('window',{xhs:{launchOptions:{miniToolEnv:{buildVersion:9510000}},miniTool:{getStorage:async()=>({data:'{broken'}),setStorage:async()=>({})}}});
  await expect(readStored('collection.local-demo',[])).rejects.toThrow('读取');
});
