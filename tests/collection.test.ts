import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApi } from '../src/api/mock';
import { RECIPES } from '../src/catalog';
import { normalizeShelf } from '../src/collection';
import type { BubbleSnapshot } from '../src/types';
const user='local-demo',shelfPath='bubble-sea.v1.collection.'+user;
const bubble=(id:string):BubbleSnapshot=>({id,recipeId:'jellyfish',name:'水母',variant:{...RECIPES[0].variants[1]},palette:[...RECIPES[0].palette],createdAt:'2026-10-19T00:00:00.000Z'});
const finish=async<T>(job:Promise<T>)=>{await vi.runAllTimersAsync();return job;};
beforeEach(()=>{const data=new Map<string,string>();vi.stubGlobal('localStorage',{getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v),removeItem:(k:string)=>data.delete(k)});vi.useFakeTimers();});
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});
describe('stable twelve-jar pages',()=>{
  it('captures into the requested empty jar and never replaces an occupied jar',async()=>{
    const chosen=await finish(mockApi.capture(user,bubble('chosen'),7));expect(chosen.slot).toBe(7);
    const fallback=await finish(mockApi.capture(user,bubble('next'),7));expect(fallback.slot).toBe(0);
    expect((await mockApi.getCollection(user)).items.find(item=>item.slot===7)?.id).toBe('chosen');
    expect((await finish(mockApi.capture(user,bubble('chosen'),4))).slot).toBe(7);
  });
  it('accepts an empty jar on an existing later page and ignores slots outside the shelf',async()=>{
    localStorage.setItem(shelfPath,JSON.stringify({items:[],pageCount:2}));
    expect((await finish(mockApi.capture(user,bubble('page-two'),15))).slot).toBe(15);
    expect((await finish(mockApi.capture(user,bubble('out-of-range'),99))).slot).toBe(0);
    expect((await mockApi.getCollection(user)).pageCount).toBe(2);
  });
  it('keeps creator metadata through capture, rename, release and recapture',async()=>{
    const original={...bubble('created'),recipeId:'generated-by-backend',authorId:'official' as const};
    const saved=await finish(mockApi.capture(user,original));
    const renamed=await finish(mockApi.rename(user,saved.collectionId,'小水母'));expect(renamed.authorId).toBe('official');
    const released=await finish(mockApi.release(user,saved.collectionId));expect(released.authorId).toBe('official');
    expect((await finish(mockApi.capture(user,released))).authorId).toBe('official');
  });
  it('migrates an existing array without losing bubbles or names',()=>{
    const old=[{...bubble('old'),collectionId:'old-jar',ownerId:user,capturedAt:'',customName:'小蓝'}];
    const shelf=normalizeShelf(old);expect(shelf.pageCount).toBe(1);expect(shelf.items[0]).toMatchObject({id:'old',customName:'小蓝',slot:0});
  });
  it('rebinds a stored preset to current package artwork without losing its identity or position',()=>{
    const old={...bubble('old-package'),collectionId:'saved-jar',ownerId:user,capturedAt:'',customName:'小蓝',slot:7,
      variant:{...bubble('old-package').variant,url:'https://old-container.invalid/package/assets/jellyfish-m.png'}};
    expect(normalizeShelf([old]).items[0]).toEqual({...old,variant:RECIPES[0].variants[1]});
  });
  it('keeps custom image URLs and dimensions intact',()=>{
    const custom={...bubble('custom'),recipeId:'custom-user-art',collectionId:'custom-jar',ownerId:user,capturedAt:'',slot:3,
      variant:{key:'M',url:'data:image/png;base64,custom',width:33,height:41}};
    expect(normalizeShelf([custom]).items[0]).toEqual(custom);
  });
  it('opens page two for the thirteenth capture and preserves empty pages after release',async()=>{
    for(let i=0;i<13;i++)await finish(mockApi.capture(user,bubble(`bubble-${i}`)));
    const before=await mockApi.getCollection(user);expect(before.items.map(i=>i.slot)).toEqual(Array.from({length:13},(_,i)=>i));expect(before.pageCount).toBe(2);
    const last=before.items[12];await finish(mockApi.rename(user,last.collectionId,'月亮糖'));
    const released=await finish(mockApi.release(user,last.collectionId));expect(released).toEqual({...bubble('bubble-12'),customName:'月亮糖'});
    const emptyPage=await mockApi.getCollection(user);expect(emptyPage.pageCount).toBe(2);expect(emptyPage.items).toHaveLength(12);
    await finish(mockApi.release(user,before.items[3].collectionId));
    const recaptured=await finish(mockApi.capture(user,released));expect(recaptured.slot).toBe(3);expect(recaptured.customName).toBe('月亮糖');
    expect((await mockApi.getCollection(user)).items.find(i=>i.id==='bubble-4')?.slot).toBe(4);
  });
  it('does not duplicate captures, and keeps a jar if saving a release fails',async()=>{
    const first=await finish(mockApi.capture(user,bubble('same')));const retry=await finish(mockApi.capture(user,bubble('same')));expect(retry.collectionId).toBe(first.collectionId);
    const stored=localStorage.getItem(shelfPath);const original=localStorage.setItem;localStorage.setItem=()=>{throw new Error('quota');};
    const rejection=expect(mockApi.release(user,first.collectionId)).rejects.toThrow('保存');await vi.runAllTimersAsync();await rejection;
    expect(localStorage.getItem(shelfPath)).toBe(stored);localStorage.setItem=original;
  });
});
