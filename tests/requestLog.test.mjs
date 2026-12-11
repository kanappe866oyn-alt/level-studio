import test from 'node:test';
import assert from 'node:assert/strict';
import {readRequestLog,recordRequest,clearRequestLog,REQUEST_LOG_KEY,MAX_REQUESTS} from '../src/core/requestLog.js';

const memory=()=>{const data=new Map();return {getItem:k=>data.has(k)?data.get(k):null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k),data};};

test('the typed request is kept on this machine, newest first, once, with nothing but its text and time',()=>{
 const storage=memory();
 assert.equal(recordRequest(storage,'  忍者っぽいところ。  ','2026-11-05T10:00:00.000Z'),true);
 assert.equal(recordRequest(storage,'武骨な男の秘密基地みたいな場所。','2026-11-05T11:00:00.000Z'),true);
 assert.equal(recordRequest(storage,'忍者っぽいところ。','2026-11-05T12:00:00.000Z'),true,'a repeat moves to the front, not twice');
 assert.deepEqual(readRequestLog(storage),[{text:'忍者っぽいところ。',when:'2026-11-05T12:00:00.000Z'},{text:'武骨な男の秘密基地みたいな場所。',when:'2026-11-05T11:00:00.000Z'}]);
 assert.deepEqual(Object.keys(JSON.parse(storage.getItem(REQUEST_LOG_KEY))),['version','requests']);
 assert.equal(clearRequestLog(storage),true);assert.deepEqual(readRequestLog(storage),[]);
});

test('too short, too long, a missing or refusing storage and a damaged record never get in the way',()=>{
 const storage=memory();
 for(const text of ['','机','a'.repeat(601),undefined,null,42])assert.equal(recordRequest(storage,text),false);
 assert.deepEqual(readRequestLog(storage),[]);
 assert.equal(recordRequest(undefined,'十分に長い依頼の文です'),false);
 const refusing={getItem:()=>null,setItem:()=>{throw new Error('quota');},removeItem:()=>{throw new Error('x');}};
 assert.equal(recordRequest(refusing,'十分に長い依頼の文です'),false);assert.equal(clearRequestLog(refusing),false);
 storage.setItem(REQUEST_LOG_KEY,'{broken');assert.deepEqual(readRequestLog(storage),[]);
 assert.equal(recordRequest(storage,'十分に長い依頼の文です'),true,'a damaged record is replaced');
 storage.setItem(REQUEST_LOG_KEY,JSON.stringify({version:1,requests:[{text:'ok text',when:'t'},{text:5},null,{when:'x'}]}));
 assert.deepEqual(readRequestLog(storage).map(r=>r.text),['ok text']);
});

test('only the newest 300 distinct requests are kept',()=>{
 const storage=memory();
 for(let i=0;i<MAX_REQUESTS+25;i++)recordRequest(storage,`依頼の文その${i}番`,`2026-11-05T00:00:${String(i%60).padStart(2,'0')}.000Z`);
 const log=readRequestLog(storage);
 assert.equal(log.length,MAX_REQUESTS);
 assert.equal(log[0].text,`依頼の文その${MAX_REQUESTS+24}番`);
 assert.ok(!log.some(r=>r.text==='依頼の文その0番'));
});
