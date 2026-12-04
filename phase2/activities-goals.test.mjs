import test from 'node:test';
import assert from 'node:assert/strict';
import {BASE_CORE_GOAL,resolveCoreTarget,summarizeCoreWeek,validateNewCoreTarget,isCatalogEntry,editCatalogRow,moveCatalogRow,removeCatalogRow,setCatalogCountPolicy,createActivitiesGoals} from './activities-goals.mjs';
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

test('saved activity can turn time counting off then on without changing its label or ID',()=>{
  const id='builtin:写作';
  const before=rows[1];
  const off=setCatalogCountPolicy(rows,id,false);
  assert.deepEqual(off[1],{...before,countsAsGoal:false,countPolicyExplicit:true});
  assert.equal(rows[1].countsAsGoal,true);
  assert.equal(off[0],gym);
  const on=setCatalogCountPolicy(off,id,true);
  assert.deepEqual(on[1],{...before,countPolicyExplicit:true});
  const draftOff=editCatalogRow(on,{...on[1],countsAsGoal:false});
  assert.equal(draftOff[1].countsAsGoal,false);
  assert.equal(draftOff[1].countPolicyExplicit,true);
  const legacyDraft=editCatalogRow(rows,{...before,countsAsGoal:false});
  assert.equal(legacyDraft[1].countPolicyExplicit,true);
  const removed=removeCatalogRow(off,id);
  assert.deepEqual(setCatalogCountPolicy(removed,id,true),removed);
});

test('saved row checkbox dispatches both values to the activity store', async()=>{
  const state={activities:rows,busy:false,error:null};
  state.saveActivities=async next=>{state.activities=next;};
  const store=Object.assign(selector=>selector(state),{getState:()=>state});
  const slots=[];
  let cursor=0;
  const React={
    createElement:(type,props,...children)=>({type,props:props??{},children}),
    useState:(initial)=>{
      const i=cursor++;
      if (!(i in slots)) slots[i]=initial;
      return [slots[i],value=>{slots[i]=typeof value==='function'?value(slots[i]):value;}];
    },
  };
  const {ActivityCatalogSettings}=createActivitiesGoals({React,store});
  const walk=function*(node){
    if(!node||typeof node!=='object')return;
    if(Array.isArray(node)){for(const child of node)yield*walk(child);return;}
    yield node;
    for(const child of node.children??[])yield*walk(child);
  };
  const ui=()=>{
    cursor=0;
    const nodes=[...walk(ActivityCatalogSettings())];
    return nodes.find(el=>el.props['aria-label']==='计入创作时长 · 写作').props;
  };
  assert.equal(ui().checked,true);
  ui().onChange({currentTarget:{checked:false}});
  await Promise.resolve();
  assert.equal(state.activities[1].countsAsGoal,false);
  assert.equal(ui().checked,false);
  ui().onChange({currentTarget:{checked:true}});
  await Promise.resolve();
  assert.equal(state.activities[1].countsAsGoal,true);
  assert.equal(ui().checked,true);
});

test('plan prose follows the viewed week, displays enabled targets only, and has no fictional weekday split', async () => {
  const {weeklyPlanCopy, resolveCoreTarget}=await import('./activities-goals.mjs');
  const goals=[{effectiveWeek:'2026-12-07',nodes:5,minutes:630,days:4,nodesEnabled:true,minutesEnabled:true,daysEnabled:true}];
  assert.equal(weeklyPlanCopy(resolveCoreTarget(goals,'2026-11-30')).title,'每周 4 次连接 · 留出 14 小时');
  const current=resolveCoreTarget(goals,'2026-12-07');
  assert.equal(weeklyPlanCopy(current).title,'每周 5 次连接 · 留出 10.5 小时 · 创作 4 天');
  assert.match(weeklyPlanCopy(current).description,/计划外创作也会如实计入实际节点/);
  assert.equal(weeklyPlanCopy({...current,nodesEnabled:false,minutesEnabled:false}).title,'创作 4 天');
  assert.doesNotMatch(weeklyPlanCopy({...current,nodesEnabled:false}).description,/计入实际节点/);
  assert.equal(weeklyPlanCopy({...current,nodesEnabled:false,minutesEnabled:false,daysEnabled:false}).title,'按自己的节奏安排');
});
