import {describe,it,expect} from 'vitest';
import {RECIPES,RANDOM_RECIPE,randomRecipe} from '../src/catalog';
describe('preset catalog',()=>{
  it('registers all authored sets with three actual native sizes and excludes the random icon from artwork',()=>{
    expect(RECIPES).toHaveLength(10);
    for(const id of ['bubble-buddy','bubble-elephant','bubble-ship','bubble-son','bubble-crown','bubble-cock','bubble-hot-dog']){
      const r=RECIPES.find(r=>r.id===id)!;expect(r.variants.map(v=>v.key)).toEqual(['S','M','L']);
      expect(r.variants.every(v=>v.width>0&&v.height>0&&new URL(v.url,'https://assets.invalid').pathname.endsWith('.png'))).toBe(true);
    }
    expect(RECIPES.find(r=>r.id==='bubble-ship')!.variants[1]).toMatchObject({width:39,height:27});
  });
  it('samples all presets without allowing the random symbol or custom generations as a result',()=>{
    const pool=[RANDOM_RECIPE,...RECIPES,{...RECIPES[0],id:'custom-test'}];
    expect(RECIPES.map((_,i)=>randomRecipe(pool,(i+.5)/RECIPES.length).id)).toEqual(RECIPES.map(r=>r.id));
  });
});
