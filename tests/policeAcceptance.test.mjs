import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {HubConnectionBuilder,HttpTransportType,LogLevel} from '@microsoft/signalr';
const base=process.env.POLICE_ACCEPT_API_URL;
test('citizen reports shared with two Police; atomic acceptance synchronized with support', {skip:!base,timeout:60000},async()=>{
 assert.ok(['localhost','127.0.0.1'].includes(new URL(base).hostname));assert.equal((await (await fetch(base+'/api/health')).json()).databaseProvider,'inmemory');
 const request=(path,token,body,method=body?'POST':'GET')=>fetch(base+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const read=async response=>{assert.equal(response.status,200,await response.clone().text());return response.json();};
 const account=async(name,role)=>{let a=await read(await request('/api/auth/register',null,{DisplayName:name,Email:randomUUID()+'@example.invalid',Password:'Acceptance-test-2026!'}));return role==='user'?a:read(await request('/api/auth/select-role',a.Token,{Role:role}));};
 const user=await account('Citizen','user'),a=await account('Police A','police'),b=await account('Police B','police'),support=await account('Support','support');
 const hub=token=>new HubConnectionBuilder().withUrl(base+'/hubs/incidents',{accessTokenFactory:()=>token,transport:HttpTransportType.LongPolling}).configureLogging(LogLevel.Error).withAutomaticReconnect().build();
 const supportHub=hub(support.Token),policeHub=hub(b.Token),citizenHub=hub(user.Token);let supportEvents=0,policeEvents=0,privateEvents=0;
 supportHub.on('SupportReportsChanged',()=>{supportEvents++;});policeHub.on('IncidentUpdated',()=>{policeEvents++;});citizenHub.on('SupportReportsChanged',()=>{privateEvents++;});
 await Promise.all([supportHub.start(),policeHub.start(),citizenHub.start()]);
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
 const create=async count=>{const f=new FormData();for(const [k,v]of Object.entries({title:'Acceptance API test',category:'Hỗ trợ',detail:'Temporary integration submission',latitude:'10.7769',longitude:'106.7009',address:'Địa chỉ kiểm thử',submissionId:randomUUID()}))f.set(k,v);for(let i=0;i<count;i++)f.append('images',new Blob([png],{type:'image/png'}),'test.png');return (await read(await fetch(base+'/api/incidents',{method:'POST',headers:{Authorization:`Bearer ${user.Token}`},body:f}))).Incident;};
 try{
 for(const count of [0,1,3]){
  const report=await create(count);
  for(const police of [a,b]){const list=await read(await request('/api/police/cases',police.Token));const item=list.find(x=>x.Id===report.Id);assert.ok(item);assert.equal(item.ImageUrls.length,count);assert.equal(item.Address,'Địa chỉ kiểm thử');assert.equal(item.ReporterName,'Citizen');assert.equal(item.PoliceAcceptance,null);}
  const path=`/api/police/cases/${report.Id}/accept`;
  for(const token of [null,user.Token,support.Token])assert.equal((await request(path,token,{})).status,token?403:401);
  const beforeEvents=supportEvents;
  const responses=await Promise.all([request(path,a.Token,{PoliceId:b.User.Id,Name:'FORGED'}),request(path,b.Token,{PoliceId:a.User.Id,Name:'FORGED'})]);
  assert.deepEqual(responses.map(x=>x.status).sort(),[200,409]);const index=responses.findIndex(x=>x.status===200),winner=[a,b][index],loser=[a,b][1-index];const saved=await read(responses[index]);const acceptance=saved.PoliceAcceptance;
  assert.equal(acceptance.PoliceId,winner.User.Id);assert.equal(acceptance.Name,winner.User.DisplayName);assert.ok(acceptance.AcceptedAt);assert.equal(saved.Status,'Da tiep nhan');
  assert.equal((await read(await request(path,winner.Token,{}))).PoliceAcceptance.AcceptedAt,acceptance.AcceptedAt);
  assert.equal((await request(path,loser.Token,{})).status,409);
  const supportItem=(await read(await request('/api/support/incidents',support.Token))).find(x=>x.id===report.Id);assert.deepEqual(supportItem.policeAcceptance,acceptance);
  for(const police of [a,b])assert.deepEqual((await read(await request('/api/police/cases',police.Token))).find(x=>x.Id===report.Id).PoliceAcceptance,acceptance);
  const deadline=Date.now()+5000;while(supportEvents<=beforeEvents&&Date.now()<deadline)await new Promise(r=>setTimeout(r,25));assert.ok(supportEvents>beforeEvents);
 }
 assert.ok(policeEvents>=3);assert.equal(privateEvents,0);
 await supportHub.stop();await supportHub.start();assert.equal((await read(await request('/api/support/incidents',support.Token))).filter(x=>x.policeAcceptance).length>=3,true);
 console.log('PASS: 0/1/3 images, shared readback, forged identity ignored, one 200/one 409, retry stable, authorized realtime/reconnect.');
 } finally {await Promise.all([supportHub.stop(),policeHub.stop(),citizenHub.stop()]);}
});
