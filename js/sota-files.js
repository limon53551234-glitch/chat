// Persistent attachments and bounded, reorder-tolerant transfer over the existing encrypted mesh.
(function(global){'use strict';
const MAX=25*1024*1024,CHUNK=18000,MAX_PARTS=Math.ceil((MAX*4/3+256)/CHUNK);
function safeName(v){return String(v||'SOTA-file').replace(/[\x00-\x1f\x7f\\/<>:"|?*]/g,'_').slice(0,180)||'SOTA-file';}
function validMeta(m){return !!m&&typeof m.id==='string'&&/^[\w-]{1,100}$/.test(m.id)&&Number.isInteger(m.size)&&m.size>=0&&m.size<=MAX&&typeof m.name==='string'&&m.name.length<=180&&typeof m.mime==='string'&&/^[A-Za-z0-9.+_-]+\/[A-Za-z0-9.+_-]+$/.test(m.mime)&&typeof(m.caption||'')==='string'&&(m.caption||'').length<=3000&&Number.isFinite(m.ts);}
class Store{
 constructor(){this.mem=new Map();this.db=null;this.opening=null;}
 open(){if(this.opening)return this.opening;this.opening=new Promise((resolve,reject)=>{if(!global.indexedDB){reject(Error('Постоянное хранилище файлов недоступно'));return;}const q=indexedDB.open('sota-attachments-v44',1);q.onupgradeneeded=()=>q.result.createObjectStore('files',{keyPath:'key'});q.onsuccess=()=>{this.db=q.result;resolve(this.db);};q.onerror=()=>reject(q.error);q.onblocked=()=>reject(Error('Хранилище занято другой версией SOTA'));});return this.opening;}
 key(account,id){return account+':'+id;}
 async put(account,id,dataUrl,meta){const value={key:this.key(account,id),dataUrl,meta,at:Date.now()};const db=await this.open();await new Promise((resolve,reject)=>{const t=db.transaction('files','readwrite');t.objectStore('files').put(value);t.oncomplete=resolve;t.onerror=()=>reject(t.error||Error('Не удалось сохранить вложение'));t.onabort=()=>reject(t.error||Error('Недостаточно места'));});this.mem.set(value.key,value);if(this.mem.size>6)this.mem.delete(this.mem.keys().next().value);return value;}
 async get(account,id){const k=this.key(account,id);if(this.mem.has(k))return this.mem.get(k);const db=await this.open();return new Promise((resolve,reject)=>{const q=db.transaction('files').objectStore('files').get(k);q.onsuccess=()=>resolve(q.result||null);q.onerror=()=>reject(q.error);});}
}
class Transfer{
 constructor(o){this.o=o;this.closed=false;this.incoming=new Map();this.sending=false;this.resends=new Map();this.complete=new Set();this.timer=setInterval(()=>this.retryMissing(),7000);}
 async upload(file,ctx){if(this.closed)throw Error('Передача отменена');if(this.sending)throw Error('Дождитесь отправки предыдущего файла');if(file.size>MAX)throw Error('Максимальный размер вложения — 25 МБ');if(!ctx?.streamKey||!ctx.seed)throw Error('Откройте чат перед отправкой');this.sending=true;try{
 const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=()=>reject(Error('Не удалось прочитать файл'));r.onabort=()=>reject(Error('Чтение файла отменено'));r.readAsDataURL(file);});
 const meta={id:'f_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,10),name:safeName(file.name),size:file.size,mime:(file.type||'application/octet-stream').slice(0,150),caption:String(ctx.caption||'').slice(0,3000),fwdFrom:String(ctx.fwdFrom||'').slice(0,100),streamKey:ctx.streamKey,ts:Date.now()};
 await this.o.store.put(this.o.pub(),this.o.pub()+':'+meta.id,data,meta);this.o.message(ctx.streamKey,this.o.pub(),meta,true);await this.sendData(ctx,meta,data);return meta;
 }finally{this.sending=false;this.o.progress(null);}}
 async sendData(ctx,meta,data,indices=null){const total=Math.max(1,Math.ceil(data.length/CHUNK));const list=indices||Array.from({length:total},(_,i)=>i);for(let n=0;n<list.length;n++){if(this.closed)throw Error('Передача отменена');const i=list[n];if(!Number.isInteger(i)||i<0||i>=total)continue;this.o.progress(`Передача «${meta.name}»: ${Math.round((n+1)*100/list.length)}%`);await this.o.send(ctx.seed,{type:'FILE44',body:{act:'part',streamKey:ctx.streamKey,meta,idx:i,total,data:data.slice(i*CHUNK,(i+1)*CHUNK)}});if(n%3===0)await new Promise(r=>setTimeout(r,35));}}
 async packet(seed,pub,b){if(this.closed||!b||typeof b.streamKey!=='string'||b.streamKey.length>400||!this.o.allowed(seed,b.streamKey,pub))return;
 if(b.act==='retry'&&typeof b.id==='string'&&Array.isArray(b.missing)&&b.missing.length<=256){if(b.target!==this.o.pub())return;const key=pub+':'+b.id,now=Date.now();if(now-(this.resends.get(key)||0)<4000)return;this.resends.set(key,now);if(this.resends.size>2000)this.resends.delete(this.resends.keys().next().value);const stored=await this.o.store.get(this.o.pub(),this.o.pub()+':'+b.id);if(stored&&stored.meta?.streamKey===b.streamKey)await this.sendData({seed,streamKey:b.streamKey},stored.meta,stored.dataUrl,b.missing);return;}
 if(b.act!=='part'||!validMeta(b.meta)||!Number.isInteger(b.total)||b.total<1||b.total>MAX_PARTS||b.total>Math.max(1,Math.ceil((Math.ceil(b.meta.size/3)*4+220)/CHUNK))||!Number.isInteger(b.idx)||b.idx<0||b.idx>=b.total||typeof b.data!=='string'||b.data.length>CHUNK)return;
 const key=pub+':'+b.streamKey+':'+b.meta.id;if(this.complete.has(key))return;let e=this.incoming.get(key);
 if(!e){if(this.incoming.size>=2)return;e={seed,pub,meta:{...b.meta,name:safeName(b.meta.name),ts:Math.min(Date.now()+60000,Math.max(0,b.meta.ts)),streamKey:b.streamKey},streamKey:b.streamKey,total:b.total,parts:new Array(b.total),received:0,bytes:0,last:Date.now(),tries:0};this.incoming.set(key,e);this.o.message(b.streamKey,pub,e.meta,false);}
 if(e.persisting||e.total!==b.total||e.meta.size!==b.meta.size||e.meta.name!==b.meta.name)return;
 if(e.parts[b.idx]===undefined){e.parts[b.idx]=b.data;e.received++;e.bytes+=b.data.length;e.last=Date.now();e.tries=0;}if(e.bytes>Math.ceil(e.meta.size/3)*4+4096){this.incoming.delete(key);return;}
 if(e.received!==e.total)return;e.persisting=true;const account=this.o.pub();const data=e.parts.join('');const match=/^data:([^,]{0,200});base64,([A-Za-z0-9+/]*={0,2})$/.exec(data);
 if(!match||Math.floor(match[2].length*3/4)-(match[2].endsWith('==')?2:match[2].endsWith('=')?1:0)!==e.meta.size){this.incoming.delete(key);this.o.error('Повреждённое вложение отклонено');return;}
 try{await this.o.store.put(account,pub+':'+e.meta.id,data,e.meta);this.incoming.delete(key);this.complete.add(key);if(this.complete.size>200)this.complete.delete(this.complete.values().next().value);if(!this.closed&&account===this.o.pub())this.o.message(e.streamKey,pub,e.meta,true);}catch(err){this.incoming.delete(key);this.o.error(err.message||'Нет места для вложения');}
 }
 async retryMissing(){for(const[key,e]of this.incoming){if(e.persisting||Date.now()-e.last<6000)continue;if(e.tries++>=5||Date.now()-e.last>180000){this.incoming.delete(key);this.o.error('Передача прервана. Нажмите на вложение, чтобы запросить его заново.');continue;}const missing=[];for(let i=0;i<e.total&&missing.length<256;i++)if(e.parts[i]===undefined)missing.push(i);e.last=Date.now();try{await this.o.send(e.seed,{type:'FILE44',body:{act:'retry',id:e.meta.id,streamKey:e.streamKey,target:e.pub,missing}});}catch(_){} }}
 close(){this.closed=true;clearInterval(this.timer);this.incoming.clear();this.complete.clear();this.resends.clear();}
}
global.SotaFiles={Store,Transfer,MAX,safeName};
})(window);
