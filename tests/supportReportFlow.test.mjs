import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {HubConnectionBuilder,HttpTransportType,LogLevel} from '@microsoft/signalr';
const base=process.env.REPORT_FLOW_API_URL;
test('Citizen -> support API, photos, metadata, idempotency, ownership and SignalR',{skip:!base,timeout:60000},async()=>{
 assert.ok(['localhost','127.0.0.1'].includes(new URL(base).hostname));
 assert.equal((await (await fetch(base+'/api/health')).json()).databaseProvider,'inmemory');
 const json=async(path,token,body)=>{const res=await fetch(base+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},...(body?{body:JSON.stringify(body)}:{})});assert.equal(res.status,200,await res.clone().text());return res.json();};
 const account=async(role)=>{const a=await json('/api/auth/register',null,{DisplayName:'Same test name',Email:randomUUID()+'@example.invalid',Password:'Report-flow-2026!'});return role==='user'?a:json('/api/auth/select-role',a.Token,{Role:role});};
 const user=await account('user'),support=await account('support'),other=await account('user'),police=await account('police');
 const feed=()=>json('/api/support/incidents',support.Token);
 for(const token of [null,user.Token,police.Token])assert.equal((await fetch(base+'/api/support/incidents',{headers:token?{Authorization:`Bearer ${token}`}:{}})).status,token?403:401);
 const hub=new HubConnectionBuilder().withUrl(base+'/hubs/incidents',{accessTokenFactory:()=>support.Token,transport:HttpTransportType.LongPolling}).configureLogging(LogLevel.Error).build();let events=0;hub.on('SupportReportsChanged',()=>{events++;});await hub.start();
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
 const submit=(count,id,camera=false,token=user.Token)=>{const f=new FormData();for(const [k,v]of Object.entries({title:'Hỗ trợ hiện trường',detail:'Disposable integration test',category:'Hỗ trợ',latitude:'10.7769',longitude:'106.7009',address:'Địa chỉ thử nghiệm',submissionId:id,reporterName:'FORGED'}))f.set(k,v);f.set('photoMetadata',JSON.stringify(Array.from({length:count},()=>({capturedAt:camera?new Date().toISOString():null,latitude:10.7769,longitude:106.7009}))));for(let i=0;i<count;i++)f.append('images',new Blob([png],{type:'image/png'}),'photo.png');return fetch(base+'/api/incidents',{method:'POST',headers:{Authorization:`Bearer ${token}`},body:f});};
 const read=async(res)=>{assert.equal(res.status,200,await res.clone().text());return res.json();};
 try{
 for(const [count,camera]of [[0,false],[1,true],[3,false]]){const key=randomUUID();const {Incident:item}=await read(await submit(count,key,camera));assert.equal((await read(await submit(count,key,camera))).Incident.Id,item.Id);const report=(await feed()).find(x=>x.id===item.Id);assert.ok(report);assert.equal(report.reporterName,'Same test name');assert.equal(report.imageUrls.length,count);assert.equal(report.photos.length,count);assert.equal(report.latitude,10.7769);assert.equal(report.address,'Địa chỉ thử nghiệm');assert.equal(report.status,'new');if(count){assert.equal(report.photos[0].Latitude,10.7769);assert.equal(report.photos[0].TimeSource,camera?'client_camera':null);assert.equal((await fetch(base+report.imageUrls[0])).status,200);assert.equal((await fetch(base+report.imageUrls[0]+'tampered')).status,403);assert.equal((await fetch(base+new URL(base+report.imageUrls[0]).pathname)).status,403);}assert.ok((await feed()).some(x=>x.id===item.Id));assert.equal((await fetch(base+`/api/incidents/${item.Id}`,{headers:{Authorization:`Bearer ${other.Token}`}})).status,404);assert.equal((await json('/api/user/report-history',other.Token)).length,0);assert.equal((await json('/api/incidents',other.Token)).length,0);assert.equal((await json(`/api/incidents/${item.Id}`,police.Token)).Id,item.Id);}
 const key=randomUUID();const both=await Promise.all([submit(1,key),submit(1,key)]);const [a,b]=await Promise.all(both.map(read));assert.equal(a.Incident.Id,b.Incident.Id);
 const deadline=Date.now()+5000;while(events<4&&Date.now()<deadline)await new Promise(r=>setTimeout(r,50));assert.ok(events>=4);await hub.stop();await hub.start();assert.ok((await feed()).length>=4);assert.equal((await submit(4,randomUUID())).status,400);assert.equal((await submit(0,randomUUID(),false,'invalid')).status,401);
 console.log('Passed no-photo/camera/3-photo, metadata/GPS, retries, SignalR/reconnect, access and Police reads.');
 }finally{await hub.stop();}
});

