import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  HABIT_ICONS, HABITS_KEY, GYM_HABIT_ID, normalizeHabits, configureHabits,
  habitTargetsForWeek, addHabitCheckIn, countHabit, habitIdsOfPlan, makeHabitsRepository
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
