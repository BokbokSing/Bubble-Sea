import type { DemoUser, Recipe } from '../types';

export const INITIAL_CREDITS = 1000;
export const GENERATION_COST = 200;
export interface GenerationRecord {
  requestId: string;
  recipe: Recipe;
  createdAt: string;
  cost: number;
  mode: 'mock' | 'live';
}
export interface Workspace {
  account: DemoUser | null;
  balance: number;
  generations: GenerationRecord[];
}
export interface CustomRequest {
  requestId: string;
  file: File;
  reference: string;
}
export interface WebApi {
  mode: 'mock' | 'live';
  getWorkspace(): Promise<Workspace>;
  /** Provider-neutral login boundary. Production replaces the complete flow. */
  authenticate(): Promise<Workspace>;
  /** Server must atomically save ALL sizes and deduct once per requestId. */
  generate(request: CustomRequest): Promise<GenerationRecord>;
}
