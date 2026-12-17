import type { BubbleApi } from '../types';
import { mockApi } from './mock';
/** Backend handoff boundary. Replace this adapter; gameplay has no HTTP dependencies. */
export const api:BubbleApi=mockApi;
