import assert from 'node:assert/strict';
import { test } from 'node:test';
import { policeDistance, rankPoliceReports, usablePolicePosition } from '../src/pages/dashboards/police/policeDistance.ts';
test('distance sorting uses real coordinates, leaves unknown locations last and preserves ties',()=>{
 const origin=[106.7,10.77];const reports=[{id:'far',p:[106.8,10.8]},{id:'missing',p:null},{id:'near',p:[106.701,10.77]},{id:'same',p:[106.701,10.77]}];
 const ranked=rankPoliceReports(reports,origin,x=>x.p);assert.deepEqual(ranked.map(x=>x.item.id),['near','same','far','missing']);assert.ok(ranked[0].distance>100&&ranked[0].distance<120);assert.deepEqual(reports.map(x=>x.id),['far','missing','near','same']);
 assert.deepEqual(rankPoliceReports(reports,null,x=>x.p).map(x=>x.item.id),reports.map(x=>x.id));assert.equal(policeDistance(origin,[NaN,10]),null);assert.equal(policeDistance(origin,[0,0]),null);assert.equal(policeDistance(origin,origin),0);
});
test('missing, stale and inaccurate Police positions cannot be used as an origin',()=>{const now=Date.now();const position={coordinates:[106.7,10.77],timestamp:now,accuracy:20};assert.equal(usablePolicePosition(position,now),true);assert.equal(usablePolicePosition(null,now),false);assert.equal(usablePolicePosition({...position,timestamp:now-120001},now),false);assert.equal(usablePolicePosition({...position,accuracy:501},now),false);assert.equal(usablePolicePosition({...position,coordinates:[181,10]},now),false);});
