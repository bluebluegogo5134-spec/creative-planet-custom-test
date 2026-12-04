import test from 'node:test';
import assert from 'node:assert/strict';
import {BASE_CORE_GOAL,resolveCoreTarget,summarizeCoreWeek,validateNewCoreTarget,isCatalogEntry,editCatalogRow,moveCatalogRow,removeCatalogRow} from './activities-goals.mjs';
const addDays = (date,n) => new Date(Date.parse(date)+n*864e5).toISOString().slice(0,10);
const isCreativeSession = s => (s.countsAsGoal ?? s.type!=='健身') && s.durationMinutes>0;
const summarize = (sessions,week,goals) => summarizeCoreWeek(sessions,week,goals,{addDays,isCreativeSession});
const baseWeek='2026-11-30', nextWeek='2026-12-07';
const goal = {hours:'1',nodes:'2',days:'3',minutesEnabled:true,nodesEnabled:false,daysEnabled:true};
const gym={id:'builtin:健身',name:'健身',active:true,icon:'gym',countsAsGoal:false};
const rows=[gym,{id:'builtin:写作',name:'写作',active:true,icon:'feather',countsAsGoal:true},{id:'research',name:'调研',active:true,icon:'research',countsAsGoal:true}];

test('old backups still have 4 nodes/14 hours with days disabled, including custom old histories',()=>{
  assert.deepEqual(resolveCoreTarget([],baseWeek),BASE_CORE_GOAL);
  const history=[{effectiveWeek:baseWeek,nodes:1,minutes:30}];
  assert.deepEqual(resolveCoreTarget(history,baseWeek),{...BASE_CORE_GOAL,...history[0]});
  assert.deepEqual(resolveCoreTarget(history,'2026-11-23'),BASE_CORE_GOAL);
});

test('future target does not overwrite current or earlier effective week; same-week locked review rejected',()=>{
  const history=[{effectiveWeek:baseWeek,nodes:1,minutes:30}];
  const future=validateNewCoreTarget(goal,nextWeek,baseWeek,true);
  assert.equal(resolveCoreTarget([...history,future],baseWeek).minutes,30);
  assert.equal(resolveCoreTarget([...history,future],nextWeek).minutes,60);
  assert.equal(resolveCoreTarget([...history,future],nextWeek).daysEnabled,true);
  assert.throws(()=>validateNewCoreTarget(goal,baseWeek,baseWeek,true),/已保存/);
  assert.throws(()=>validateNewCoreTarget({...goal,nodes:0},nextWeek,baseWeek,true),/节点/);
  assert.throws(()=>validateNewCoreTarget({...goal,hours:1.7},nextWeek,baseWeek,true),/半小时/);
});

test('three independently toggled metrics, active days distinct from nodes, gym excluded, and week bounds',()=>{
  const records=[
   {dateKey:'2026-12-07',type:'剪辑',durationMinutes:10},
   {dateKey:'2026-12-07',type:'剪辑',durationMinutes:25},
   {dateKey:'2026-12-08',type:'写作',durationMinutes:15,countAsGoal:true},
   {dateKey:'2026-12-09',type:'写作',durationMinutes:15},
   {dateKey:'2026-12-10',type:'阅读',durationMinutes:80,countsAsGoal:false},
   {dateKey:'2026-12-11',type:'健身',durationMinutes:60},
   {dateKey:'2026-12-14',type:'剪辑',durationMinutes:150},
  ];
  const f = validateNewCoreTarget(goal,nextWeek,baseWeek,true);
  assert.deepEqual(summarize(records,nextWeek,[f]),{nodeCount:1,creativeMinutes:65,gymCount:1,passed:true,nodeDateKeys:['2026-12-07'],creativeDays:3});
  assert.equal(summarize(records,nextWeek,[{...f,nodesEnabled:true}]).passed,false);
  assert.equal(summarize(records,nextWeek,[{...f,days:4}]).passed,false);
  assert.equal(summarize(records,nextWeek,[{...f,minutes:66}]).passed,false);
  assert.equal(summarize(records,nextWeek,[{...f,minutesEnabled:false,daysEnabled:false,nodesEnabled:false}]).passed,false);
});

test('delete preserves archived ID/icon/label; recreating same name gets new ID',()=>{
  const removed=removeCatalogRow(rows,'builtin:写作');
  assert.deepEqual(removed[1],{...rows[1],active:false,deleted:true});
  assert.equal(removed.filter(isCatalogEntry).length,1);
  assert.equal(removeCatalogRow(removed,gym.id)[0],gym);
  const created=editCatalogRow(removed,{id:'custom:writing',name:' 写作 ',icon:'book',countsAsGoal:false});
  assert.equal(created.at(-1).name,'写作');
  assert.equal(created.at(-1).active,true);
  assert.equal(created[1].icon,'feather');
  assert.throws(()=>editCatalogRow(created,{id:'another',name:'写作'}),/同名/);
  assert.throws(()=>editCatalogRow(created,{id:'another',name:'不分类'}),/系统/);
  assert.equal(moveCatalogRow(created,'custom:writing',-1)[1],created[1]);
  assert.equal(moveCatalogRow(created,'custom:writing',-1)[2],created.at(-1));
});
