import test from 'node:test';
import assert from 'node:assert/strict';
import {historicalActivityRow,validBackup} from '../backup.mjs';
const legacy={app:'creative-planet',schemaVersion:2,projects:[],sessions:[{id:'s1',type:'写作',durationMinutes:45}],weekPlans:[],weekReviews:[],appState:[]};
test('old and new backups are accepted, bad primary keys are rejected',()=>{
  assert.equal(validBackup(legacy),true);
  assert.equal(validBackup({...legacy,appState:[{key:'phase2.personalProfile',value:{nick:'星球旅人'}}]}),true);
  assert.equal(validBackup({...legacy,sessions:[{}, {id:'s1'}]}),false);
  assert.equal(validBackup({...legacy,sessions:[{id:'s1'},{id:'s1'}]}),false);
});
test('legacy history retains original activity even if new type has same name',()=>{
  const row=historicalActivityRow(legacy.sessions[0],[{id:'builtin:写作',name:'写作',icon:'feather'}]);
  assert.equal(row.activityId,'builtin:写作');assert.equal(row.type,'写作');assert.equal(row.durationMinutes,45);
  assert.equal(historicalActivityRow(row,[{id:'new',name:'写作',icon:'star'}]).activitySnapshot.icon,'feather');
});
