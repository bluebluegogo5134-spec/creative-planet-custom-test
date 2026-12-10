import test from 'node:test'
import assert from 'node:assert/strict'
import {GYM_HABIT_ID,normalizeHabits,configureHabits} from './habits.mjs'
import {resolveDayHabits,planVisual,toggleDayHabit,homeDayHabitStatus} from './habit-plan.mjs'
const gym={id:GYM_HABIT_ID,name:'健身',icon:'gym',count:2,active:true}
const walk={id:'walk',name:'散步',icon:'walk',count:3,active:true}
const read={id:'read',name:'阅读',icon:'read',count:4,active:true}
const config=items=>normalizeHabits({version:1,enabled:true,items})
test('renaming gym and disabling gym plus adding one replacement both render the existing day slot in place',()=>{
  const day={type:'健身'}
  assert.equal(planVisual(day,config([{...gym,name:'散步',icon:'walk'}])).label,'散步')
  for(const d of [day,{...day,habitIds:[GYM_HABIT_ID]}]){
    assert.deepEqual(resolveDayHabits(d,config([{...gym,active:false},walk])),[walk])
    assert.deepEqual(resolveDayHabits(d,config([walk])),[walk])
  }
  assert.deepEqual(resolveDayHabits({type:'创作'},config([walk])),[])
  assert.deepEqual(resolveDayHabits({...day,habitIds:[]},config([walk])),[])
})
test('multiple active habits do not auto-fill an ambiguous old slot; explicit plans keep each current icon and label once',()=>{
  assert.deepEqual(resolveDayHabits({type:'健身'},config([walk,read])),[])
  const day={type:'创作',habitIds:['walk','read','walk',GYM_HABIT_ID]}
  assert.deepEqual(resolveDayHabits(day,config([walk,read])),[walk,read])
  assert.equal(planVisual(day,config([walk,read])).base,'创作')
  assert.deepEqual(toggleDayHabit(day,['walk','read'],'walk'),{ids:['read'],type:'创作'})
  assert.deepEqual(toggleDayHabit({type:'健身'},['walk'],'walk'),{ids:[],type:'自由'})
  assert.deepEqual(toggleDayHabit({type:'自由'},[],'walk'),{ids:['walk'],type:'健身'})
})

test('adding a second habit later keeps a uniquely established replacement on legacy plan days',()=>{
  const previous=config([{...gym,active:false},walk])
  const draft={items:[...previous.items,read],enabled:true}
  const edited=configureHabits(previous,draft,{weekStart:'2026-11-30',nextWeek:'2026-12-07'})
  const saved=normalizeHabits(JSON.parse(JSON.stringify(edited)))
  assert.equal(saved.legacyPlanHabitId,'walk')
  assert.deepEqual(resolveDayHabits({type:'健身'},saved),[walk])
  assert.deepEqual(resolveDayHabits({type:'健身',habitIds:['read']},saved),[read])
  assert.deepEqual(resolveDayHabits({type:'健身',habitIds:['read','walk']},saved),[read,walk])
})

test('homepage matches completed habits by ID and date, including a check-in without a plan',()=>{
  const data={...config([gym,walk,read]),checkins:[
    {habitId:walk.id,dateKey:'2026-12-10'},
    {habitId:read.id,dateKey:'2026-12-11'}
  ]}
  const day={type:'健身',habitIds:[walk.id,read.id]}
  let status=homeDayHabitStatus(day,data,'2026-12-10')
  assert.deepEqual([...status.done],[walk.id])
  assert.equal(status.allDone,false)
  status=homeDayHabitStatus({type:'自由'},data,'2026-12-10')
  assert.deepEqual(status.selected,[walk])
  assert.equal(status.allDone,true)
  assert.equal(homeDayHabitStatus(day,{...data,checkins:[]},'2026-12-10').done.size,0)
  assert.equal(homeDayHabitStatus(day,{...data,enabled:false},'2026-12-10').done.size,0)
})

test('homepage recognizes a legacy fitness record; a creative day is not completed by a habit alone',()=>{
  const sessions=[{type:'健身',dateKey:'2026-12-10'},{type:'健身',activityId:'other',dateKey:'2026-12-11'}]
  const day={type:'创作',habitIds:[GYM_HABIT_ID]}
  const actual=homeDayHabitStatus(day,config([gym]),'2026-12-10',sessions)
  assert.deepEqual([...actual.done],[GYM_HABIT_ID])
  assert.equal(actual.allDone,false)
  assert.equal(homeDayHabitStatus(day,config([gym]),'2026-12-11',sessions).done.size,0)
})
