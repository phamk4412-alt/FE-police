import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {HubConnectionBuilder,HttpTransportType,LogLevel} from '@microsoft/signalr';
const base=process.env.REVIEW_TEST_API_URL;
test('completed incident public moderation: permissions, evidence, privacy, durable decisions, concurrency and realtime', {skip:!base,timeout:90000},async()=>{
 assert.ok(['localhost','127.0.0.1'].includes(new URL(base).hostname)); assert.equal((await (await fetch(base+'/api/health')).json()).databaseProvider,'inmemory');
 const request=(path,token,body,method=body?'POST':'GET')=>fetch(base+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const read=async response=>{assert.equal(response.status,200,await response.clone().text());return response.json();};
 const account=async(name,role)=>{const a=await read(await request('/api/auth/register',null,{DisplayName:name,Email:randomUUID()+'@example.invalid',Password:'Review-test-2026!'}));return role==='user'?a:read(await request('/api/auth/select-role',a.Token,{Role:role}));};
 const user=await account('Private reporter','user'),police=await account('Officer private','police'),a=await account('Reviewer A','support'),b=await account('Reviewer B','support');
 const list=()=>request('/api/support/reviews',a.Token).then(read); const publicList=()=>request('/api/public/incidents',user.Token).then(read);
 const hub=token=>new HubConnectionBuilder().withUrl(base+'/hubs/incidents',{accessTokenFactory:()=>token,transport:HttpTransportType.LongPolling}).configureLogging(LogLevel.Error).build();
 const citizenHub=hub(user.Token),staffHub=hub(b.Token); let publicEvents=0,staffEvents=0,leaked=0;
 citizenHub.on('PublicIncidentsChanged',(...args)=>{assert.equal(args.length,0);publicEvents++;}); citizenHub.on('SupportReportsChanged',()=>{leaked++;});staffHub.on('SupportReportsChanged',()=>{staffEvents++;});
 await Promise.all([citizenHub.start(),staffHub.start()]);
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
 const ids=[]; const initialCount=(await list()).length;
 const find=async id=>(await list()).find(item=>item.Incident.Id===id);
 const decision=(id,item,token=a.Token,values={})=>request(`/api/support/reviews/${id}/decision`,token,{Version:item.Version,Decision:'published',PublicDescription:'Sự cố đã được xử lý, khu vực lưu thông bình thường.',PrivacyConfirmed:true,...values});
 const status=(id,value)=>request(`/api/police/cases/${id}/status`,police.Token,{Status:value},'PATCH');
 const wait=async check=>{const end=Date.now()+5000;while(!check()&&Date.now()<end)await new Promise(r=>setTimeout(r,30));assert.ok(check());};
 try {
  for(const token of [null,user.Token,police.Token]) assert.equal((await request('/api/support/reviews',token)).status,token?403:401);
  assert.equal((await request('/api/public/incidents')).status,401);
  for(const count of [0,3]) {
   const form=new FormData();for(const [key,value]of Object.entries({title:'Private internal title',detail:'Private narrative: Private reporter 0901234567',category:'Hỗ trợ',latitude:'10.7769',longitude:'106.7009',address:'Địa chỉ nội bộ',submissionId:randomUUID()}))form.set(key,value);
   for(let i=0;i<count;i++)form.append('images',new Blob([png],{type:'image/png'}),'evidence.png');
   const report=(await read(await fetch(base+'/api/incidents',{method:'POST',headers:{Authorization:`Bearer ${user.Token}`},body:form}))).Incident; const id=report.Id; ids.push(id);
   assert.equal(await find(id),undefined);assert.equal((await decision(id,{Version:'00000000-0000-0000-0000-000000000000'})).status,409);
   assert.equal((await publicList()).some(item=>item.Id===id),false);
   await read(await status(id,'Dang xac minh'));assert.equal(await find(id),undefined);
   await read(await status(id,'Da xu ly')); let item=await find(id);assert.ok(item);assert.equal(item.ReviewStatus,'pending');assert.ok(item.CompletedAt);assert.equal(item.Incident.ImageUrls.length,count);assert.equal(item.Incident.ReporterName,'Private reporter');
   if(count)assert.equal((await fetch(base+item.Incident.ImageUrls[0])).status,200);
   assert.equal((await publicList()).some(x=>x.Id===id),false);
   for(const token of [null,user.Token,police.Token])assert.equal((await decision(id,item,token)).status,token?403:401);
   assert.equal((await decision(id,item,a.Token,{PrivacyConfirmed:false})).status,400);
   assert.equal((await decision(id,item,a.Token,{PublicDescription:'Private reporter gọi 0901234567'})).status,400);
   const before=publicEvents;
   const published=await read(await decision(id,item,a.Token,{ReviewerId:b.User.Id,ReviewerName:'FORGED'}));assert.equal(published.ReviewerId,a.User.Id);assert.equal(published.ReviewerName,a.User.DisplayName);assert.equal(published.Incident.Status,'Da xu ly');assert.equal(published.History.length,1);
   await wait(()=>publicEvents>before);assert.ok(staffEvents>0);
   let visible=(await publicList()).find(x=>x.Id===id);assert.ok(visible);assert.deepEqual(Object.keys(visible).sort(),['Category','CompletedAt','Description','District','Id','Latitude','Longitude','PublishedAt'].sort());assert.equal(visible.Latitude,10.7769);assert.equal(visible.Longitude,106.7009);assert.doesNotMatch(JSON.stringify(visible),/Private|0901234567|FORGED|nội bộ|Reporter|ImageUrls|Reviewer/);
   assert.equal((await decision(id,item)).status,409);item=await find(id);assert.equal(item.ReviewStatus,'published');assert.equal(item.ReviewerId,a.User.Id);
   const withdrawn=await read(await decision(id,item,b.Token,{Decision:'rejected',Reason:'Lý do chỉ dành cho nội bộ'}));assert.equal(withdrawn.ReviewStatus,'rejected');assert.equal(withdrawn.ReviewerId,b.User.Id);assert.equal(withdrawn.History.length,2);assert.equal(withdrawn.Incident.Status,'Da xu ly');assert.equal((await publicList()).some(x=>x.Id===id),false);
   item=await find(id);assert.equal(item.Reason,'Lý do chỉ dành cho nội bộ');assert.equal(item.ReviewStatus,'rejected');
   const results=await Promise.all([decision(id,item,a.Token),decision(id,item,b.Token,{Decision:'rejected',Reason:'Concurrent'})]);assert.deepEqual(results.map(x=>x.status).sort(),[200,409]);assert.equal((await find(id)).History.length,3);
   item=await find(id);if(item.ReviewStatus!=='published')await read(await decision(id,item));
   const beforeReopen=publicEvents;await read(await status(id,'Dang xac minh'));await wait(()=>publicEvents>beforeReopen);assert.equal(await find(id),undefined);assert.equal((await publicList()).some(x=>x.Id===id),false);
   await read(await status(id,'Da xu ly'));item=await find(id);assert.equal(item.ReviewStatus,'pending');assert.equal(item.PublicDescription,null);assert.ok(item.History.length>=3);
  }
  assert.equal((await list()).length,initialCount+2);assert.equal(leaked,0);
  await citizenHub.stop();await citizenHub.start(); assert.ok(Array.isArray(await publicList()));
  console.log('PASS: 0/3-photo evidence, completed-only, separate states, 401/403, curated privacy allowlist, reviewer identity, atomic conflict, durable readback/history, revoke/reopen, realtime invalidation/reconnect.');
 } finally {await Promise.all([citizenHub.stop(),staffHub.stop()]);for(const id of ids)await request(`/api/support/incidents/${id}`,a.Token,undefined,'DELETE');}
});
