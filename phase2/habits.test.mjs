import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  HABIT_ICONS, HABITS_KEY, GYM_HABIT_ID, normalizeHabits, configureHabits,
  habitTargetsForWeek, habitViewForWeek, addHabitCheckIn, countHabit, selectHabitReview, usesNativeGym, habitIdsOfPlan, makeHabitsRepository, habitConnectionLabel, activeHabitItems, recentConnectionRows
} from './habits.mjs'

const require = createRequire(import.meta.url)
const runtime = (() => {
  try {
    const {indexedDB,IDBKeyRange} = require('fake-indexeddb')
    const Dexie = require('dexie').default
    return {indexedDB,IDBKeyRange,Dexie}
  } catch {return null}
})()
const walk = {id:'habit:walk',name:'散步',icon:'walk',count:4,active:true}
const reading = {id:'habit:read',name:'阅读',icon:'read',count:2,active:true}
const week = {weekStart:'2026-11-30',nextWeek:'2026-12-07'}
const gymRows = [
  {dateKey:'2026-12-01',type:'健身'}, {dateKey:'2026-12-02',activityId:'builtin:健身',type:'习惯'},
  {dateKey:'2026-12-01',activityId:'custom:old',type:'健身'}
]

test('default fitness goal keeps native fitness records without duplicate accounting', () => {
  const legacy = normalizeHabits()
  assert.equal(legacy.items[0].id,GYM_HABIT_ID)
  assert.equal(legacy.items[0].count,2)
  assert.equal(countHabit(legacy,GYM_HABIT_ID,'2026-11-30','2026-12-06',gymRows),2)
  assert.throws(()=>addHabitCheckIn(legacy,GYM_HABIT_ID,'2026-12-01',1,'duplicate'))
  assert.equal(Object.keys(HABIT_ICONS).length,15)
  assert.deepEqual(habitIdsOfPlan({type:'健身'}),[GYM_HABIT_ID])
  assert.deepEqual(habitIdsOfPlan({type:'健身',habitIds:[]}),[])
})

test('new habits available current week, changing targets does not alter past weeks', () => {
  const old = normalizeHabits()
  const state = configureHabits(old,{enabled:true,items:[...old.items,walk,reading]},week)
  assert.deepEqual(habitTargetsForWeek(state,'2026-11-23').items.map(h=>h.id),[GYM_HABIT_ID])
  assert.deepEqual(habitTargetsForWeek(state,week.weekStart).items.map(h=>h.id),[GYM_HABIT_ID,walk.id,reading.id])
  const nextState = configureHabits(state,{enabled:true,items:state.items.map(
    h=>h.id===walk.id?{...h,count:7,active:false}:h
  )},week)
  assert.equal(habitTargetsForWeek(nextState,week.weekStart).items[1].count,4)
  assert.equal(habitTargetsForWeek(nextState,week.weekStart).items[1].active,true)
  assert.equal(habitTargetsForWeek(nextState,week.nextWeek).items[1].count,7)
  assert.equal(habitTargetsForWeek(nextState,week.nextWeek).items[1].active,false)
  assert.equal(nextState.items[1].active,false)
  assert.throws(()=>addHabitCheckIn(nextState,walk.id,'2026-12-01',1,'unavailable'))
  assert.equal(habitTargetsForWeek(nextState,'2026-11-23').items.length,1)
})

test('editing an existing habit replaces the current slot without changing its target, logs, or previous weeks', () => {
  const priorWeek={weekStart:'2026-11-23',nextWeek:'2026-11-30'}
  let data=normalizeHabits()
  data=configureHabits(data,{enabled:true,items:[...data.items,walk]},priorWeek)
  data=addHabitCheckIn(data,walk.id,'2026-12-01',1,'original-log')
  const historical=structuredClone(habitTargetsForWeek(data,priorWeek.weekStart))
  const edits=[{...data.items[0],name:'身体练习',icon:'stretch',count:5},{...walk,name:'晚饭后走走',icon:'run',count:8}]
  // Existing installs may already have saved these metadata edits using the old delayed snapshot path.
  const stale={...data,items:edits}
  assert.equal(habitTargetsForWeek(stale,week.weekStart).items[0].name,'健身')
  const live=habitViewForWeek(stale,week.weekStart,week.weekStart)
  assert.deepEqual(live.items.map(({id,name,icon,count})=>({id,name,icon,count})),[
    {id:GYM_HABIT_ID,name:'身体练习',icon:'stretch',count:2},
    {id:walk.id,name:'晚饭后走走',icon:'run',count:4}
  ])
  assert.equal(countHabit(stale,GYM_HABIT_ID,week.weekStart,'2026-12-06',gymRows),2)
  assert.equal(countHabit(stale,walk.id,week.weekStart,'2026-12-06'),1)
  const saved=configureHabits(data,{enabled:true,items:edits},week)
  assert.deepEqual(habitTargetsForWeek(saved,priorWeek.weekStart),historical)
  assert.equal(habitTargetsForWeek(saved,week.weekStart).items[0].name,'身体练习')
  assert.equal(habitTargetsForWeek(saved,week.weekStart).items[0].count,2)
  assert.equal(habitTargetsForWeek(saved,week.nextWeek).items[0].count,5)
  assert.equal(saved.checkins[0].name,'散步')
  assert.deepEqual(habitViewForWeek(saved,priorWeek.weekStart,week.weekStart),historical)
})

test('renamed fitness uses its stable habit slot without recording another native fitness session', () => {
  let data=normalizeHabits()
  const native={...data.items[0],icon:'stretch'}
  assert.equal(usesNativeGym(native),true)
  data=configureHabits(data,{enabled:true,items:[{...native,name:'拉伸'},walk]},week)
  assert.equal(usesNativeGym(data.items[0]),false)
  data=addHabitCheckIn(data,GYM_HABIT_ID,'2026-12-01',33,'renamed')
  assert.equal(data.checkins[0].name,'拉伸')
  assert.equal(data.checkins[0].icon,'stretch')
  assert.equal(countHabit(normalizeHabits(data),GYM_HABIT_ID,week.weekStart,'2026-12-06',gymRows),3)
  const history=habitTargetsForWeek(data,'2026-11-23')
  assert.equal(history.items[0].name,'健身')
})

test('review orbit chooses one active primary and supplies no stale icon when habit is disabled', () => {
  const data=normalizeHabits()
  const view={start:week.weekStart,end:'2026-12-06',currentWeek:week.weekStart,currentWeekEnd:'2026-12-06',range:false,sessions:gymRows}
  const configured=configureHabits(data,{enabled:true,items:[{...data.items[0],name:'拉伸',icon:'stretch'},walk]},week)
  for (const period of [view,{...view,start:'2026-12-01',end:'2026-12-31',range:true}]) {
    const {primary,items}=selectHabitReview(configured,period)
    assert.deepEqual([primary.id,primary.name,primary.icon],[GYM_HABIT_ID,'拉伸','stretch'])
    assert.deepEqual(items.filter(x=>x.id!==primary.id).map(x=>x.name),['散步'])
    const disabled=selectHabitReview({...configured,items:[{...configured.items[0],active:false},walk]},period)
    assert.equal(disabled.primary.id,walk.id)
    assert.equal(selectHabitReview({...configured,enabled:false},period).primary,undefined)
  }
})

test('the connection tab names the single saved replacement and recent records interleave both sources once', () => {
  const config=normalizeHabits()
  assert.equal(habitConnectionLabel(config),'健身打卡')
  let saved=configureHabits(config,{enabled:true,items:[{...config.items[0],name:'散步',icon:'walk'}]},week)
  assert.equal(activeHabitItems(saved).length,1)
  assert.equal(habitConnectionLabel(saved),'散步打卡')
  assert.equal(habitConnectionLabel({...saved,items:[...saved.items,reading]}),'习惯打卡')
  assert.equal(habitConnectionLabel({...saved,enabled:false}),'习惯打卡')
  assert.equal(habitConnectionLabel({...saved,items:[{...saved.items[0],name:'晨读打卡'}]}),'晨读打卡')
  saved=addHabitCheckIn(saved,GYM_HABIT_ID,'2026-12-01',3000,'new-walk')
  const native=[
    {id:'recent-project',endedAt:3500,type:'研究'},
    {id:'old-gym',endedAt:2000,type:'健身',activityId:'builtin:健身'}
  ]
  const rows=recentConnectionRows({config:saved,sessions:native})
  assert.deepEqual(rows.map(({kind,key,record})=>[kind,key,record.name??record.type]),[
    ['session','session:recent-project','研究'],
    ['habit','habit:new-walk','散步'],
    ['session','session:old-gym','健身']
  ])
  assert.equal(recentConnectionRows({config:saved,sessions:native,limit:2}).length,2)
  assert.equal(countHabit(saved,GYM_HABIT_ID,week.weekStart,'2026-12-06',[{...native[1],dateKey:'2026-12-01'}]),2)
})

test('same-day check-ins remain independent, names immutable after rename, bad draft rejected', () => {
  let state=normalizeHabits()
  assert.throws(()=>configureHabits(state,{enabled:true,items:[{...walk,count:0}]},week))
  state=configureHabits(state,{enabled:true,items:[walk,reading]},week)
  state=addHabitCheckIn(state,walk.id,'2026-12-01',1,'a')
  state=addHabitCheckIn(state,reading.id,'2026-12-01',2,'b')
  state=configureHabits(state,{enabled:true,items:[{...walk,name:'晚饭后散步'},reading]},week)
  assert.equal(state.checkins[0].name,'散步')
  assert.equal(countHabit(state,walk.id,'2026-12-01','2026-12-01'),1)
  assert.equal(countHabit(state,reading.id,'2026-12-02','2026-12-02'),0)
  assert.equal(countHabit(state,reading.id,'2026-12-01','2026-12-01'),1)
  assert.deepEqual(normalizeHabits(JSON.parse(JSON.stringify(state))),state)
})

test('existing Dexie schema carries habits and multiple same-day plan IDs through JSON backup / restore', {
  skip: !runtime && 'install dexie and fake-indexeddb or point NODE_PATH at existing dependencies'
}, async () => {
  const {Dexie,indexedDB,IDBKeyRange}=runtime
  const db=new Dexie('habits-test-'+Date.now(),{indexedDB,IDBKeyRange})
  db.version(1).stores({
    projects:'id, status, updatedAt',sessions:'id, projectId, type, dateKey, weekStart, endedAt',
    weekPlans:'id, weekStart, dayIndex',weekReviews:'weekStart, updatedAt',appState:'key'
  })
  const repo=makeHabitsRepository(db)
  try {
    // Legacy fixture has no habit fields.
    await db.appState.put({key:'weeklyGoals',value:[{effectiveWeek:'2026-11-23',minutes:600,nodes:3}]})
    await db.sessions.put({id:'fitness',...gymRows[1],weekStart:week.weekStart})
    await db.weekReviews.put({weekStart:'2026-11-23',done:'保留过去的记录'})
    const oldPlan = {id:'monday',weekStart:week.weekStart,dayIndex:0,type:'创作'}
    await db.weekPlans.add(oldPlan)
    assert.equal((await repo.get()).items[0].name,'健身')
    await repo.change(data=>configureHabits(data,{enabled:true,items:[...data.items,walk,reading]},week))
    // Both clicks read and update within their own read/write transaction.
    await Promise.all([
      repo.change(data=>addHabitCheckIn(data,walk.id,'2026-12-01',1,'a')),
      repo.change(data=>addHabitCheckIn(data,reading.id,'2026-12-01',2,'b'))
    ])
    const modifiedPlan={...oldPlan,habitIds:[walk.id,reading.id]}
    await db.weekPlans.put(modifiedPlan)
    const records=Object.fromEntries(await Promise.all(db.tables.map(async table=>[table.name,await table.toArray()])))
    const backup=JSON.parse(JSON.stringify({app:'creative-planet',schemaVersion:2,...records}))
    await db.transaction('rw',db.tables,async()=>{
      for(const table of db.tables){ await table.clear(); await table.bulkPut(backup[table.name]) }
    })
    assert.equal((await db.appState.get(HABITS_KEY)).value.checkins.length,2)
    assert.deepEqual((await db.weekPlans.get('monday')).habitIds,[walk.id,reading.id])
    assert.equal((await db.weekReviews.get('2026-11-23')).done,'保留过去的记录')
    assert.equal((await db.appState.get('weeklyGoals')).value[0].minutes,600)
    assert.equal(countHabit(await repo.get(),GYM_HABIT_ID,'2026-11-30','2026-12-06',await db.sessions.toArray()),1)
  } finally {await db.delete()}
})
