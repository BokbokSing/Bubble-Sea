import { hasNativeStorage, nativeMethod } from './platform';
const PREFIX = 'bubble-sea.v1.';
async function readNative(key:string){
  try { return await nativeMethod('getStorage')!({key}); }
  catch(error){
    // Some containers reject an unset key. Only treat that as a fresh shelf
    // when the native inventory independently confirms the key is absent.
    try {
      const info=await nativeMethod('getStorageInfo')?.();
      if(Array.isArray(info?.keys)&&info.keys.every(k=>typeof k==='string')&&!info.keys.includes(key))return {data:null};
    }catch{/* Preserve the original failure; never overwrite an unreadable save. */}
    throw error;
  }
}
/** Native storage failures must not silently fall back and pretend a collection was saved. */
export async function readStored<T>(key: string, fallback: T): Promise<T> {
  const fullKey = PREFIX + key;
  try {
    if (await hasNativeStorage()) {
      const result = await readNative(fullKey);
      if(!result||!('data' in result))throw new Error('Invalid storage response');
      const data=result.data;
      if(typeof data==='string'&&data.trim())return JSON.parse(data) as T;
      // Native clients return JSON strings; the simulator can also return an
      // already-decoded JSON value. Preserve it rather than replacing it.
      if(data!==null&&data!==undefined&&typeof data!=='string')return data as T;
      // Import the old web save only when the new native key is absent.
      let legacy: string | null = null;
      try { legacy = localStorage.getItem(fullKey); } catch { /* Native-only environments. */ }
      if (legacy !== null) {
        const value = JSON.parse(legacy) as T;
        await nativeMethod('setStorage')!({key: fullKey, data: legacy});
        return value;
      }
      return fallback;
    }
    const value = localStorage.getItem(fullKey);
    return value === null ? fallback : JSON.parse(value) as T;
  } catch { throw new Error('收藏暂时无法读取，请稍后重试。'); }
}
export async function writeStored(key: string, value: unknown) {
  try {
    const data = JSON.stringify(value);
    if (await hasNativeStorage()) await nativeMethod('setStorage')!({key: PREFIX + key, data});
    else localStorage.setItem(PREFIX + key, data);
  } catch { throw new Error('暂时无法保存，请检查存储空间后重试。'); }
}
export async function removeStored(key: string) {
  if (await hasNativeStorage()) {
    const remove = nativeMethod('removeStorage');
    if (!remove) throw new Error('暂时无法清除数据。');
    await remove({key: PREFIX + key});
  }
  try { localStorage.removeItem(PREFIX + key); } catch { /* Native-only environments. */ }
}
