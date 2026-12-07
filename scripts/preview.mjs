import http from 'node:http';
import path from 'node:path';
import { readFile, readdir } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import worker from '../dist/server/index.js';
const root=new URL('../dist/client/',import.meta.url);
const sqlDir=new URL('../drizzle/',import.meta.url);
const db=new DatabaseSync(':memory:');
for(const f of (await readdir(sqlDir)).filter(f=>f.endsWith('.sql')).sort()) db.exec(await readFile(new URL(f,sqlDir),'utf8'));
class Query {
  constructor(sql,values=[]){this.sql=sql;this.values=values;}
  bind(...v){return new Query(this.sql,v);}
  async first(key){const v=db.prepare(this.sql).get(...this.values)??null;return key?v?.[key]??null:v;}
  run(){const r=db.prepare(this.sql).run(...this.values);return {success:true,meta:{changes:Number(r.changes),last_row_id:Number(r.lastInsertRowid)}};}
  async all(){return {success:true,results:db.prepare(this.sql).all(...this.values)};}
}
const env={DB:{prepare:q=>new Query(q),async batch(qs){db.exec('BEGIN');try{const results=[];for(const q of qs)results.push(q.run());db.exec('COMMIT');return results;}catch(e){db.exec('ROLLBACK');throw e;}}},ASSETS:{async fetch(req){
 const p=new URL(req.url??req).pathname;
 const f=p==='/'?'index.html':p.slice(1);
 if(!f||f.includes('..')||!/^[-a-z0-9_/.]+$/i.test(f))return new Response('Not found',{status:404});
 try {
 const b=await readFile(new URL(f,root));
 return new Response(b,{headers:{'Content-Type':({'.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.html':'text/html; charset=utf-8','.webp':'image/webp','.svg':'image/svg+xml','.json':'application/json'})[path.extname(f)]??'application/octet-stream'}});
 }catch{return new Response('Not found',{status:404});}
}}};
const value=name=>{const i=process.argv.indexOf(name);return i>=0?process.argv[i+1]:null;};
const port=Number(value('--port')||process.env.PORT||4173);
const host=value('--host')||'0.0.0.0';
http.createServer(async(req,res)=>{
 try {
 const chunks=[];for await(const c of req)chunks.push(c);
 const headers=new Headers();for(let i=0;i<req.rawHeaders.length;i+=2)headers.append(req.rawHeaders[i],req.rawHeaders[i+1]);
 const url=new URL(req.url,'http://'+(req.headers.host||'localhost:'+port));
 const init={method:req.method,headers};
 if(req.method!=='GET'&&req.method!=='HEAD')init.body=Buffer.concat(chunks);
 const result=await worker.fetch(new Request(url,init),env,{waitUntil(){}});
 res.writeHead(result.status,Object.fromEntries(result.headers));
 res.end(Buffer.from(await result.arrayBuffer()));
 }catch(e){console.error(e);res.writeHead(500).end('Internal error');}
}).listen(port,host,()=>console.log('Preview listening on '+port));
