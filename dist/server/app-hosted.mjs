import { act,advance,emptyRoom,join,randomKey,RuleError,snapshot,touch } from './room.mjs';
const COOKIE='tri_room_v1', MAX_BODY=4096, receiptAge=6*60*60*1000;
const CORS_HEADER='Content-Type', corsValue='application/json; charset=utf-8';
const allowed=new Map([['/api/state','GET'],['/api/join','POST'],['/api/action','POST']]);
function response(data,status=200,cookie=null,extra={}){
  const headers=new Headers({[CORS_HEADER]:corsValue,'cache-control':'private, no-store','x-content-type-options':'nosniff',...extra});
  if(cookie)headers.append('set-cookie',`${COOKIE}=${cookie}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=86400`);
  return new Response(JSON.stringify(data),{status,headers});
}
function cookieFor(req){
  const list=(req.headers.get('cookie')||'').split(';');
  for(const entry of list){
    const row=entry.trim(), prefix=COOKIE+'=';
    if(row.startsWith(prefix)){const key=row.slice(prefix.length);if(/^[a-f0-9]{64}$/.test(key))return key}
  }
  return null;
}
async function hash(key){
  const data=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
  return [...new Uint8Array(data)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
async function json(req){
  if(!(req.headers.get('content-type')||'').toLowerCase().startsWith('application/json'))throw new RuleError('Ожидается запрос JSON.',415);
  if(Number(req.headers.get('content-length'))>MAX_BODY)throw new RuleError('Запрос слишком длинный.',413);
  const bytes=new Uint8Array(MAX_BODY), reader=req.body?.getReader();
  if(!reader)throw new RuleError('Пустой запрос.',400);
  let length=0;
  try{
    while(true){
      const {done,value}=await reader.read();if(done)break;
      if(length+value.length>MAX_BODY){await reader.cancel();throw new RuleError('Запрос слишком длинный.',413)}
      bytes.set(value,length);length+=value.length;
    }
  }finally{reader.releaseLock()}
  let value;
  try{value=JSON.parse(new TextDecoder().decode(bytes.subarray(0,length)))}catch{throw new RuleError('Неверный JSON.',400)}
  if(!value||typeof value!=='object'||Array.isArray(value))throw new RuleError('Ожидается объект JSON.',400);
  return value;
}
const get= db=>db.prepare('SELECT revision, state FROM tri_room WHERE id=1').first();
const findReceipt=(db,token,id)=>db.prepare('SELECT updated_at FROM tri_receipts WHERE token=? AND command_id=?').bind(token,id).first();
async function save(db,rev,state,receipt,now){
  const mutation=randomKey();
  const encoded=JSON.stringify(state);
  if(!receipt){
    const r=await db.prepare('UPDATE tri_room SET revision=revision+1, state=?, mutation=? WHERE id=1 AND revision=?')
      .bind(encoded,mutation,rev).run();
    return r.meta.changes===1;
  }
  const [a,b]=await db.batch([
    db.prepare(`UPDATE tri_room SET revision=revision+1, state=?, mutation=? WHERE id=1 AND revision=?
      AND NOT EXISTS (SELECT 1 FROM tri_receipts WHERE token=? AND command_id=?)`).bind(encoded,mutation,rev,receipt.token,receipt.id),
    db.prepare(`INSERT INTO tri_receipts(token,command_id,updated_at)
      SELECT ?,?,? FROM tri_room WHERE id=1 AND revision=? AND mutation=?`)
      .bind(receipt.token,receipt.id,now,rev+1,mutation),
    ...(rev%127===0?[db.prepare('DELETE FROM tri_receipts WHERE updated_at < ?').bind(now-receiptAge)]:[])
  ]);
  if(a.meta.changes!==b.meta.changes)throw new Error('D1 receipt transaction mismatch');
  return a.meta.changes===1;
}
export async function serveAPI(req,env,route,clock=Date.now){
  if(!allowed.has(route))return response({error:'Адрес не найден.'},404);
  const method=allowed.get(route);
  if(req.method!==method)return response({error:'Метод не поддерживается.'},405,null,{allow:method});
  const old=cookieFor(req);
  if(route==='/api/action'&&!old)return response({error:'Сессия ещё не создана. Обнови страницу.'},403);
  const key=old||randomKey()+randomKey(), token=await hash(key), fresh=old?null:key;
  try{
    const origin=req.headers.get('origin'),isCross=req.headers.get('sec-fetch-site')==='cross-site';
    if(method==='POST'&&(isCross||origin&&origin!==new URL(req.url).origin))return response({error:'Запрос с другого сайта отклонён.'},403);
    const input=method==='POST'?await json(req):null;
    const cmd=route==='/api/action'?input.id:null;
    if(route==='/api/action'&&(typeof cmd!=='string'||!/^[A-Za-z0-9_-]{8,80}$/.test(cmd)))return response({error:'У команды нет корректного номера.'},400,fresh);
    if(!env.DB)throw new Error('D1 DB binding missing');
    const db=typeof env.DB.withSession==='function'?env.DB.withSession('first-primary'):env.DB;
    for(let i=0;i<8;i++){
      const row=await get(db);
      if(!row){
        await db.prepare('INSERT INTO tri_room(id,revision,state,mutation) VALUES(1,0,NULL,NULL) ON CONFLICT(id) DO NOTHING').run();
        continue;
      }
      const rev=+row.revision, now=clock();
      let room=row.state?JSON.parse(row.state):emptyRoom(),dirty=advance(room,now),error=null,receipt=null;
      if(route==='/api/state')dirty=touch(room,token,now)||dirty;
      else {
        const duplicate=cmd&&await findReceipt(db,token,cmd);
        if(!duplicate){
          const candidate=structuredClone(room);
          try{
            const changed=route==='/api/join'?join(candidate,token,input.name,now):act(candidate,token,input,now);
            if(changed) {
              room=candidate;dirty=true;
              if(cmd)receipt={token,id:cmd};
            }
          }catch(e){if(e instanceof RuleError)error=e;else throw e}
        }
      }
      if(dirty&&!await save(db,rev,room,receipt,now))continue;
      const state=snapshot(room,token,rev+(dirty?1:0),now);
      return error?response({error:error.message,state},error.status,fresh):response(state,200,fresh);
    }
    return response({error:'Комната обновляется. Повтори действие.'},503,fresh,{'retry-after':'1'});
  }catch(e){
    if(e instanceof RuleError)return response({error:e.message},e.status,fresh);
    console.error('Tri Lines worker error:',e?.name,e?.message);
    return response({error:'Сервер комнаты временно недоступен. Попробуй ещё раз.'},503,fresh,{'retry-after':'2'});
  }
}
export default {async fetch(req,env) {
  const url=new URL(req.url);
  if(url.pathname.startsWith('/api/'))return serveAPI(req,env,url.pathname);
  if(req.method!=='GET'&&req.method!=='HEAD')return new Response('Method not allowed',{status:405,headers:{allow:'GET, HEAD'}});
  if(!env.ASSETS)return new Response('Site assets unavailable',{status:503});
  return env.ASSETS.fetch(req);
}};
