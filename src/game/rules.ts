import type { FloatingBubble, Recipe, Variant } from '../types';
export const RULES={maxBubbles:24,minBlowSeconds:0.12,mediumAt:0.95,largeAt:1.9,chargeCap:2.6};
export function variantAt(recipe:Recipe,seconds:number):Variant {
  const index=seconds>=RULES.largeAt?2:seconds>=RULES.mediumAt?1:0;
  return recipe.variants[Math.min(index,recipe.variants.length-1)];
}
export function reflect(value:number,velocity:number,min:number,max:number):[number,number]{
  if(max<=min)return [(min+max)/2,0];
  if(value<min)return [min,Math.abs(velocity)];
  if(value>max)return [max,-Math.abs(velocity)];
  return [value,velocity];
}
export function advanceBubble(b:FloatingBubble,dt:number,width:number,height:number,pixel:number){
  b.age+=dt;
  const desired=10+Math.sin(b.age*.5)*3;
  b.vy+=(Math.sign(b.vy||-1)*desired-b.vy)*dt*.35;
  b.x+=b.vx*dt;b.y+=b.vy*dt;
  const rx=b.variant.width*pixel/2,ry=b.variant.height*pixel/2;
  [b.x,b.vx]=reflect(b.x,b.vx,rx+12,width-rx-12);
  [b.y,b.vy]=reflect(b.y,b.vy,ry+100,Math.max(ry+110,height-150-ry));
}
