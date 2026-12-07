import {readdir,readFile,writeFile,mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
const cwd=process.cwd();
const esbuild=process.argv[2]||'esbuild';
const out=cwd+'/dist/server';
const from=cwd+'/dist/client';
const mime={
 '.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8',
 '.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
 '.webp':'image/webp','.svg':'image/svg+xml','.json':'application/json',
 '.png':'image/png','.woff2':'font/woff2'
};
async function tree(dir){let result=[];for(const e of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
 const f=path.join(dir,e.name);if(e.isDirectory())result.push(...await tree(f));else if(mime[path.extname(f)])result.push(f);
}return result;}
const assets={};
for(const file of await tree(from)){
 const key='/'+path.relative(from,file).replace(/\\/g,'/');
 const raw=await readFile(file);
 assets[key]=[mime[path.extname(file)],raw.toString('base64')];
}
if(Object.keys(assets).filter(s=>s.startsWith('/art/')&&s.endsWith('.webp')).length<31)throw Error('Missing arena or portrait');
const source=cwd+'/worker-source.mjs';
await mkdir(out,{recursive:true});
await writeFile(source,'import api from "./dist/server/app-hosted.mjs";\n'+
 'const assets='+JSON.stringify(assets)+';\n'+
 `const local={fetch(request){const path=new URL(request.url??request).pathname; const target=path==="/"?"/index.html":path; const value=Object.hasOwn(assets,target)?assets[target]:null;if(!value)return new Response("Not found",{status:404});let data; if(request.method!=="HEAD")data=Uint8Array.from(atob(value[1]),s=>s.charCodeAt(0));return new Response(data,{headers:{"Content-Type":value[0],"X-Content-Type-Options":"nosniff","Cache-Control":target.startsWith("/art/")?"public, max-age=3600":"no-cache"}});}};\n`+
 `export default {fetch(req,env,ctx){const bindings=Object.create(env||null);Object.defineProperty(bindings,"ASSETS",{value:local});return api.fetch(req,bindings,ctx);}};\n`);
const result=spawnSync(esbuild,[source,'--bundle','--platform=browser','--format=esm','--target=es2022','--minify','--outfile='+out+'/index.js'],{stdio:'inherit'});
if(result.status!==0)throw Error('Bundler failed');
