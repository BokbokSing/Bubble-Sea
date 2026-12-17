import {describe,it,expect} from 'vitest';
import {BEAD_COLORS,EXTENDED_BEAD_COLORS,makePattern,UnmappedBeadColorsError} from '../src/export/pattern';
import {chartLayout} from '../src/export/chart';
describe('fixed bubble bead chart',()=>{
  it('uses the authors seven exact MARD codes and counts white as beads',()=>{
    const rgba=BEAD_COLORS.flatMap(c=>[...([1,3,5].map(i=>parseInt(c.hex.slice(i,i+2),16))),255]);
    rgba.push(254,255,255,255,0,0,0,0);
    const chart=makePattern(3,3,rgba);
    expect(BEAD_COLORS.map(c=>c.code)).toEqual(['H2','D26','C24','D2','C22','B10','D17']);
    expect(chart.cells).toEqual([0,1,2,3,4,5,6,0,null]);expect(chart.counts).toEqual([2,1,1,1,1,1,1,0,0,0]);expect(chart.total).toBe(8);expect(chart.normalizedPixels).toBe(0);
  });
  it('normalizes old near-colors within the fixed palette and excludes transparent edges',()=>{
    const chart=makePattern(2,2,[255,255,255,255,224,194,248,255,124,196,255,127,124,196,255,128]);
    expect(chart.cells).toEqual([0,1,null,2]);expect(chart.total).toBe(3);expect(chart.normalizedPixels).toBe(2);
    expect(chart.counts.reduce((a,b)=>a+b,0)).toBe(chart.cells.filter(c=>c!==null).length);
  });
  it('rejects malformed image dimensions before allocating a chart',()=>{
    expect(()=>makePattern(10,10,[255,255,255,255])).toThrow();expect(()=>makePattern(300,300,[])).toThrow();
  });
  it.each([undefined,{colors:EXTENDED_BEAD_COLORS,strict:true}])('keeps light blue C24 separate from both C6 shades in every export mode (%j)',options=>{
    const chart=makePattern(3,1,[124,196,255,255,80,170,240,255,61,163,240,255],options);
    expect(chart.cells.map(c=>chart.colors[c!])).toEqual([{hex:'#7CC4FF',code:'C24'},{hex:'#50AAF0',code:'C6'},{hex:'#3DA3F0',code:'C6'}]);
    expect(chartLayout(chart).colors.map(c=>[c.code,c.count])).toEqual([['C24',1],['C6',2]]);
    expect(chart.normalizedPixels).toBe(0);
  });
  it('does not silently recolor unconfirmed authored colors or invent bead codes',()=>{
    expect(()=>makePattern(1,1,[139,139,139,255],{colors:EXTENDED_BEAD_COLORS,strict:true})).toThrow(UnmappedBeadColorsError);
  });
});
