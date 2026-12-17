import { describe, expect, it } from 'vitest';
import { artworkAuthor, patternFilename } from '../src/attribution';
import { RECIPES } from '../src/catalog';
import type { BubbleSnapshot } from '../src/types';

const bubble: BubbleSnapshot = {id:'test',recipeId:'jellyfish',name:'水母',variant:RECIPES[0].variants[1],palette:[],createdAt:''};
describe('artwork credit and downloadable filename', () => {
  it('credits existing presets and keeps the author when the user renames a bubble', () => {
    expect(artworkAuthor(bubble).handle).toBe('@像素纤维球');
    expect(patternFilename(bubble)).toBe('水母 · M-@像素纤维球-拼豆图纸.png');
    expect(patternFilename({...bubble,customName:'我的/泡泡?'})).toBe('我的_泡泡_-@像素纤维球-拼豆图纸.png');
  });
  it('recognizes old custom recipes and explicit creator metadata on future backend IDs', () => {
    expect(artworkAuthor({...bubble,recipeId:'custom-legacy'}).handle).toBe('@TudesdayPark');
    expect(patternFilename({...bubble,recipeId:'backend-123',authorId:'official'})).toContain('@TudesdayPark');
    expect(artworkAuthor({...bubble,recipeId:'custom-reused-preset',authorId:'pixel-fiber-ball'}).handle).toBe('@像素纤维球');
  });
});
