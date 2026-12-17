import { describe,it,expect } from 'vitest';
import { variantAt,reflect,advanceBubble } from '../src/game/rules';
import { RECIPES } from '../src/catalog';
import { validateUpload } from '../src/api/mock';
import type { FloatingBubble } from '../src/types';
describe('breathing chooses real detail variants',()=>{
  it('chooses S, M, L at independent boundaries and caps at L',()=>{
    const r=RECIPES[0];expect(variantAt(r,.2).key).toBe('S');expect(variantAt(r,.94).key).toBe('S');
    expect(variantAt(r,.95).key).toBe('M');expect(variantAt(r,1.9).key).toBe('L');expect(variantAt(r,100).key).toBe('L');
    expect(new Set(r.variants.map(v=>v.url)).size).toBe(3);
  });
  it('reflects outward velocity and keeps bubbles within scene bounds',()=>{
    expect(reflect(-3,-10,0,100)).toEqual([0,10]);expect(reflect(104,10,0,100)).toEqual([100,-10]);
    const b:FloatingBubble={id:'test',name:'水母',recipeId:'jellyfish',variant:RECIPES[0].variants[2],palette:[],createdAt:'',x:1000,y:20,vx:80,vy:-50,age:0};
    advanceBubble(b,.04,390,844,2);expect(b.x).toBeLessThanOrEqual(338);expect(b.vx).toBeLessThan(0);expect(b.y).toBeGreaterThanOrEqual(140);expect(b.vy).toBeGreaterThan(0);
  });
});
describe('upload validation',()=>{
  it('accepts supported images, rejects unsupported formats and large uploads',()=>{
    expect(()=>validateUpload(new File(['abc'],'test.png',{type:'image/png'}))).not.toThrow();
    expect(()=>validateUpload(new File(['abc'],'test.txt',{type:'text/plain'}))).toThrow('PNG');
    expect(()=>validateUpload({size:11*1024*1024,type:'image/png'} as File)).toThrow('10 MB');
  });
});
