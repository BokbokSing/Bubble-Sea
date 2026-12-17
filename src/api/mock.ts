import { RECIPES } from '../catalog';
import { firstEmptySlot, JARS_PER_PAGE, normalizeShelf } from '../collection';
export { validateUpload } from '../upload';
import { validateUpload } from '../upload';
import type { BubbleApi, BubbleSnapshot, CollectionItem, DemoUser } from '../types';
import { readStored, writeStored, removeStored } from '../storage';
import { cloneData, newId } from '../compat';
const wait=(ms=350)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
export const mockApi:BubbleApi = {
  async listRecipes(){return RECIPES;},
  async generate({sampleId,file}){
    if(file) validateUpload(file);
    await wait(1500);
    const recipe=RECIPES.find(item=>item.id===sampleId);
    if(!recipe)throw new Error('没有找到这瓶泡泡水，请重新选择。');
    return {recipe,mode:'mock',uploadedFileName:file?.name};
  },
  async getSession(){return await readStored<DemoUser|null>('session',null)||{id:'local-demo',name:'我'};},
  async signIn(name){
    await wait();
    const cleaned=name.trim().slice(0,20);
    if(!cleaned)throw new Error('先给你的收藏架起个名字吧。');
    const user={id:'local-demo',name:cleaned};await writeStored('session',user);return user;
  },
  async signOut(){await removeStored('session');},
  async getCollection(userId){
    return normalizeShelf(await readStored<unknown>('collection.'+userId,[]));
  },
  async capture(userId,bubble:BubbleSnapshot,preferredSlot){
    await wait();
    const shelf=await this.getCollection(userId);
    const existing=shelf.items.find(item=>item.id===bubble.id);
    if(existing)return existing;
    const target=Number.isInteger(preferredSlot)&&preferredSlot!>=0&&preferredSlot!<shelf.pageCount*JARS_PER_PAGE?preferredSlot:undefined;
    const item:CollectionItem={...cloneData(bubble),slot:firstEmptySlot(shelf.items,target),collectionId:newId(),ownerId:userId,capturedAt:new Date().toISOString()};
    await writeStored('collection.'+userId,{items:[...shelf.items,item],pageCount:Math.max(shelf.pageCount,Math.floor(item.slot/JARS_PER_PAGE)+1)});return item;
  },
  async rename(userId,collectionId,name){
    const cleaned=name.trim();if(!cleaned||Array.from(cleaned).length>20)throw new Error('名字需要 1–20 个字。');
    await wait();const shelf=await this.getCollection(userId);const item=shelf.items.find(i=>i.collectionId===collectionId);
    if(!item)throw new Error('这只泡泡已经不在罐子里了。');
    const updated={...item,customName:cleaned};
    await writeStored('collection.'+userId,{...shelf,items:shelf.items.map(i=>i.collectionId===collectionId?updated:i)});return updated;
  },
  async release(userId,collectionId){
    await wait();const shelf=await this.getCollection(userId);const item=shelf.items.find(i=>i.collectionId===collectionId);
    if(!item)throw new Error('这只泡泡已经不在罐子里了。');
    const {id,recipeId,name,customName,variant,palette,createdAt,authorId}=item;
    await writeStored('collection.'+userId,{...shelf,items:shelf.items.filter(i=>i.collectionId!==collectionId)});
    return cloneData({id,recipeId,name,customName,variant,palette,createdAt,...(authorId?{authorId}:{})});
  }
};
