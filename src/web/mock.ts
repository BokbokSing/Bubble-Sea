import { mockApi } from '../api/mock';
import { readStored, writeStored } from '../storage';
import { validateUpload } from '../upload';
import { GENERATION_COST, INITIAL_CREDITS, type WebApi, type Workspace } from './types';

const KEY = 'web-workspace.v1';
const empty = (): Workspace => ({account:null, balance:0, generations:[]});
let queue: Promise<unknown> = Promise.resolve();
// This is a LOCAL demonstration, not an authentication or billing boundary.
function transaction<T>(work: () => Promise<T>): Promise<T> {
  const run = async ():Promise<T> => typeof navigator !== 'undefined' && navigator.locks
    ? await navigator.locks.request('bubble-sea.web-workspace', work) : await work();
  const result = queue.then(run, run); queue = result.catch(() => {}); return result;
}
async function checkImages(urls: string[]) {
  await Promise.all(urls.map(url => new Promise<void>((resolve,reject) => {
    const img = new Image(); img.onload = () => resolve();
    img.onerror = () => reject(new Error('生成图片未能加载，请重试。本次未扣积分。')); img.src = url;
  })));
}
export const mockWebApi: WebApi = {
  mode: 'mock',
  getWorkspace: () => readStored<Workspace>(KEY, empty()),
  authenticate: () => transaction(async () => {
    const state = await mockWebApi.getWorkspace();
    if (state.account) return state;
    // Preserve the existing guest collection. Real backend merges guest snapshots at sign-in.
    const next = {...state, account:{id:'local-demo', name:'内测账号'}, balance:INITIAL_CREDITS};
    await writeStored(KEY, next); return next;
  }),
  generate: request => transaction(async () => {
    const state = await mockWebApi.getWorkspace();
    if (!state.account) throw new Error('请先登录，再生成自己的泡泡。');
    const existing = state.generations.find(item => item.requestId === request.requestId);
    if (existing) return existing; // Network retries must never charge twice.
    if (state.balance < GENERATION_COST) throw new Error('内测积分已用完，可以继续使用已有图案；需要补充请联系内测组织者。');
    validateUpload(request.file);
    const output = await mockApi.generate({sampleId:'jellyfish', file:request.file});
    await checkImages(output.recipe.variants.map(v => v.url));
    const record = {
      requestId:request.requestId, createdAt:new Date().toISOString(), cost:GENERATION_COST, mode:output.mode,
      recipe:{...output.recipe, authorId:'official' as const, id:`custom-${request.requestId}`, name:request.file.name.replace(/\.[^.]+$/, '').slice(0,20)||'我的泡泡', reference:request.reference},
    };
    // One durable write: quota/storage errors retain the old balance AND history.
    await writeStored(KEY, {...state, balance:state.balance-GENERATION_COST, generations:[record,...state.generations]});
    return record;
  }),
};
