import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { seaCssCompat } from './scripts/sea-css-compat';

export default defineConfig({
  base:'./',publicDir:'public',
  define:{'import.meta.env.VITE_EDITION':JSON.stringify('xhs'),'import.meta.env.VITE_SEA_ART_DIR':JSON.stringify('artwork'),'navigator.connection':'undefined'},
  // All game artwork is small enough to ship with the main package. Preserve
  // local paths without opting into the platform's on-demand assets/ delivery.
  experimental:{renderBuiltUrl:filename=>filename.startsWith('assets/')?`./artwork/${filename.slice(7)}`:{relative:true}},
  plugins:[react(),{
    name:'pixel-bubble-sea-offline',apply:'build',
    transformIndexHtml:{order:'post',handler:html=>html.replace(/<script type="module" crossorigin/g,'<script defer')},
    closeBundle(){
      const output=resolve('dist/sea-xhs');
      const copy=(relative:string)=>{const to=resolve(output,relative.replace(/^assets\//,'artwork/'));mkdirSync(dirname(to),{recursive:true});cpSync(resolve('public',relative),to);};
      // Include only the sea's actual runtime artwork, never another tool or drafts.
      for(const folder of ['assets','assets/polished','assets/presets','assets/icons','assets/signature']){
        for(const name of readdirSync(resolve('public',folder))){
          if(!/\.(png|webp|svg)$/.test(name)||name.startsWith('typewriter-'))continue;
          copy(`${folder}/${name}`);
        }
      }
      copy('fonts/fusion-pixel.woff2');copy('favicon.svg');
      const licenses:Record<string,string>={};
      const visit=(directory:string)=>{for(const e of readdirSync(directory,{withFileTypes:true})){
        const path=`${directory}/${e.name}`;
        if(e.isDirectory())visit(path);else if(path.endsWith('.txt'))licenses[path.replace('public/','')]=readFileSync(path,'utf8');
      }};
      visit('public/fonts/licenses');
      writeFileSync(resolve(output,'font-licenses.json'),JSON.stringify(licenses,null,2));
      writeFileSync(resolve(output,'code-licenses.json'),JSON.stringify(Object.fromEntries(
        ['react','react-dom','scheduler'].map(name=>[name,readFileSync(`node_modules/${name}/LICENSE`,'utf8')])
      ),null,2));
      // Main-thread Canvas 2D only: no workers, OffscreenCanvas, WASM or engine.
      writeFileSync(resolve(output,'mini_tool.json'),JSON.stringify({is_high_consumption_scene:false}));
    },
  }],
  css:{postcss:{plugins:[seaCssCompat()]}},
  build:{outDir:'dist/sea-xhs',emptyOutDir:true,copyPublicDir:false,
    target:['es2017','chrome61'],cssTarget:'chrome61',modulePreload:false,
    // Entry code and artwork stay in the main package.
    rollupOptions:{output:{format:'iife',inlineDynamicImports:true,
      entryFileNames:'app-[hash].js',
      assetFileNames:asset=>asset.name?.endsWith('.css')?'style-[hash][extname]':'artwork/[name]-[hash][extname]',
    }},
  },
});
