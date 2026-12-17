import {describe,it,expect} from 'vitest';
import {BURST_STYLES,INTERIOR_FADE,INTERIOR_LIFE,SPARK_LIFE,burstPose,interiorOpacity,launchBurst,splitBurstShape} from '../src/game/burst';

function pixels(rows:string[]){
  const rgba=new Uint8ClampedArray(rows.length*rows[0].length*4);
  rows.forEach((row,y)=>[...row].forEach((cell,x)=>{if(cell!=='.')rgba.set([x*20,y*20,140,cell==='+'?100:255],(y*row.length+x)*4);}));
  return rgba;
}
function random(seed:number){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}

describe('contour breakup and interior dissolve',()=>{
  it('partitions actual alpha pixels exactly once, with fragments only on the contour',()=>{
    const rows=['.....#.....','..#######..','.#########.','.###...###.','.###...###.','.#########.','..#######..','...+...+...','...#...#...'];
    const width=rows[0].length,rgba=pixels(rows),before=rgba.slice(),shape=splitBurstShape(width,rows.length,rgba,12);
    const visits=new Uint8Array(width*rows.length),alpha=(x:number,y:number)=>x<0||y<0||x>=width||y>=rows.length?0:rgba[(y*width+x)*4+3];
    for(const piece of shape.pieces){
      expect(piece.pixels.length).toBeGreaterThan(0);
      for(const index of piece.pixels){
        visits[index]++;const x=index%width,y=Math.floor(index/width);
        expect(alpha(x,y)).toBeGreaterThan(0);
        expect([-1,0,1].some(dy=>[-1,0,1].some(dx=>!alpha(x+dx,y+dy)))).toBe(true);
      }
    }
    for(const index of shape.interior){
      visits[index]++;const x=index%width,y=Math.floor(index/width);
      expect([-1,0,1].every(dy=>[-1,0,1].every(dx=>alpha(x+dx,y+dy)>0))).toBe(true);
    }
    expect(shape.interior.length).toBeGreaterThan(0);
    expect([...visits]).toEqual([...rgba].filter((_,i)=>i%4===3).map(a=>a?1:0));
    expect(rgba).toEqual(before);expect(shape.rgba).toEqual(before);expect(shape.pieces.length).toBeLessThanOrEqual(12);
    expect(shape.cx).toBeCloseTo(5.5);
  });

  it('keeps the interior as a fast fade and sparse motes, while larger outlines travel further',()=>{
    const rgba=pixels(Array.from({length:32},()=> '#'.repeat(32)));
    const results=(['S','M','L'] as const).map(size=>{
      const shape=splitBurstShape(32,32,rgba,BURST_STYLES[size].pieces);
      const pieces=launchBurst(shape,size,false,()=>.5),edges=pieces.filter(p=>p.edge),motes=pieces.filter(p=>!p.edge);
      expect(pieces.length).toBeLessThanOrEqual(BURST_STYLES[size].pieces);
      expect(shape.interior).toHaveLength(30*30);
      expect(motes.length).toBeLessThanOrEqual(Math.floor(BURST_STYLES[size].pieces*.25));
      expect(new Set(motes.map(p=>p.pixels[0])).size).toBe(motes.length);
      for(const mote of motes){
        expect(shape.interior).toContain(mote.pixels[0]);expect(mote.pixels).toHaveLength(1);
        const life=mote.spark?SPARK_LIFE:INTERIOR_LIFE;
        expect(mote.life).toBeLessThanOrEqual(life);expect(burstPose(mote,0).opacity).toBe(0);
        expect(burstPose(mote,life).opacity).toBe(0);
      }
      return {count:pieces.length,life:edges[0].life,speed:edges.reduce((sum,p)=>sum+Math.hypot(p.vx,p.vy),0)/edges.length};
    });
    for(let i=1;i<results.length;i++){
      expect(results[i].count).toBeGreaterThan(results[i-1].count);
      expect(results[i].life).toBeGreaterThan(results[i-1].life);
      expect(results[i].speed).toBeGreaterThan(results[i-1].speed);
    }
    expect(interiorOpacity(0)).toBe(1);expect(interiorOpacity(INTERIOR_FADE/2)).toBe(.25);
    expect(interiorOpacity(INTERIOR_FADE)).toBe(0);
  });

  it('uses short random impulses without curling, oscillation or frame-dependent motion',()=>{
    const shape=splitBurstShape(7,7,pixels(Array.from({length:7},()=> '#######')),40);
    const first=launchBurst(shape,'L',false,random(1)),second=launchBurst(shape,'L',false,random(2));
    expect(first.map(p=>[p.vx,p.vy,p.life])).not.toEqual(second.map(p=>[p.vx,p.vy,p.life]));
    expect(launchBurst(shape,'L',false,random(1))).toEqual(first);
    const piece=first[0],start=burstPose(piece,0);
    expect(start.dx).toBeCloseTo(0);expect(start.dy).toBeCloseTo(0);expect(start).toMatchObject({opacity:1,scale:1});
    const expected=burstPose(piece,.15);
    for(let age=0;age<.15;age+=1/120)burstPose(piece,age);
    expect(burstPose(piece,.15)).toEqual(expected);expect(burstPose(piece,piece.life).opacity).toBe(0);
    for(const particle of first){
      const early=burstPose(particle,.04),later=burstPose(particle,particle.life);
      expect(early.dx*later.dy-early.dy*later.dx).toBeCloseTo(0);
      expect(Math.hypot(later.dx,later.dy)).toBeLessThan(9);
      expect(particle.life).toBeLessThanOrEqual(.36);
    }
    expect(launchBurst(shape,'L',true,random(1))).toEqual([]);
  });

  it('adds a few balanced colored sparks from the actual artwork instead of white highlights',()=>{
    const width=12,height=12,rgba=new Uint8ClampedArray(width*height*4);
    for(let i=0;i<width*height;i++)rgba.set([254,255,255,255],i*4);
    const colors=[[223,194,248],[124,196,255],[149,211,194]];
    for(let y=3;y<9;y++)for(let x=3;x<9;x++)rgba.set([...colors[x%3],255],(y*width+x)*4);
    const shape=splitBurstShape(width,height,rgba,BURST_STYLES.L.pieces);
    const sparks=launchBurst(shape,'L',false,random(22)).filter(p=>p.spark);
    const sampled=sparks.map(p=>[...rgba.slice(p.pixels[0]*4,p.pixels[0]*4+3)].join(','));
    expect(sparks).toHaveLength(12);expect(new Set(sampled)).toEqual(new Set(colors.map(c=>c.join(','))));
    for(const color of colors)expect(sampled.filter(c=>c===color.join(','))).toHaveLength(4);
    expect(sparks.every(p=>burstPose(p,.03).opacity>.5)).toBe(true);
    const white=splitBurstShape(8,8,new Uint8ClampedArray(8*8*4).fill(255),40);
    expect(launchBurst(white,'S').some(p=>p.spark)).toBe(false);
  });

  it('creates no fabricated shape for transparent or unreadable images',()=>{
    const transparent=splitBurstShape(2,2,new Uint8ClampedArray(16),40);
    expect(transparent.pieces).toEqual([]);expect(transparent.interior).toEqual([]);
    const unreadable=splitBurstShape(2,2,undefined,40);
    expect(unreadable.pieces).toEqual([]);expect(launchBurst(unreadable,'S')).toEqual([]);
  });
});
