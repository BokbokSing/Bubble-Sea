import type { Plugin, Declaration, Rule } from 'postcss';
import { list } from 'postcss';

/** Expand the few modern shortcuts in the established artwork stylesheet. */
export function seaCssCompat():Plugin{return {
  postcssPlugin:'sea-chrome61-baseline',
  Once(root){
    root.walkRules(rule=>{
      if(rule.selector.includes(':is(')){
        const expand=(selector:string):string[]=>{
          const match=/:is\(([^()]+)\)/.exec(selector);
          return match?list.comma(match[1]).reduce<string[]>((all,part)=>all.concat(expand(selector.slice(0,match.index)+part+selector.slice(match.index+match[0].length))),[]):[selector];
        };
        rule.selector=expand(rule.selector).join(',');
      }
    });
    root.walkDecls((d:Declaration)=>{
      if(d.value.includes('env('))d.value=d.value.replace(/env\((safe-area-inset-[a-z]+)(?:,\s*[^)]+)?\)/g,'var(--$1,0px)');
      // These exact values are the only min/max expressions in the sea source.
      const values:Record<string,string>={
        'min(100%,440px)':'100%','min(100%,620px)':'100%',
        'min(620px,90vw)':'90vw','min(680px,100%)':'100%',
        'min(52svh,480px)':'52vh',
        'max(24px,var(--safe-area-inset-top,0px))':'calc(24px + var(--safe-area-inset-top,0px))',
        'max(18px,var(--safe-area-inset-top,0px))':'calc(18px + var(--safe-area-inset-top,0px))',
        'max(18px,var(--safe-area-inset-bottom,0px))':'calc(18px + var(--safe-area-inset-bottom,0px))',
        'max(24px,var(--safe-area-inset-bottom,0px))':'calc(24px + var(--safe-area-inset-bottom,0px))',
      };
      for(const [modern,baseline] of Object.entries(values))if(d.value.includes(modern)){
        d.value=d.value.replace(modern,baseline);
        const caps:Record<string,string>={'min(100%,440px)':'440px','min(100%,620px)':'620px','min(620px,90vw)':'620px','min(680px,100%)':'680px'};
        if(caps[modern])(d.parent as Rule).append({prop:'max-width',value:caps[modern]});
      }
      d.value=d.value.replace(/\b(\d+(?:\.\d+)?)(?:s|d|l)vh\b/g,'$1vh');
      if(d.prop==='inset'){
        const v=list.space(d.value),[top,right=top,bottom=top,left=right]=v;
        for(const [prop,value] of Object.entries({top,right,bottom,left}))d.cloneBefore({prop,value});
        d.remove();
      }else if(['gap','row-gap','column-gap'].includes(d.prop))d.cloneBefore({prop:'grid-'+d.prop});
    });
  },
};}
