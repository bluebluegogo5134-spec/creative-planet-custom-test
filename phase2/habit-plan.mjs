import {GYM_HABIT_ID,habitIdsOfPlan,normalizeHabits} from './habits.mjs'

export function activePlanHabits(config) {
  const data=config??normalizeHabits()
  return data.enabled ? data.items.filter(item=>item.active) : []
}

// Resolve old gym plan slots without rewriting saved plans or backfilling unrelated days.
export function resolveDayHabits(day,config) {
  const active=activePlanHabits(config)
  const ids=habitIdsOfPlan(day)
  const chosen=ids.flatMap(id=>active.filter(item=>item.id===id))
  if (chosen.length || day?.type!=='健身' || !ids.includes(GYM_HABIT_ID)) return chosen
  const saved = active.find(item=>item.id===config?.legacyPlanHabitId)
  if (saved) return [saved]
  if (active.length!==1) return chosen
  // Existing plans may predate habit IDs, or explicitly contain the now-disabled gym ID.
  // A single active replacement can inherit that slot. Never guess between multiple habits.
  return active.some(item=>item.id===GYM_HABIT_ID) ? chosen : active
}

export function planVisual(day,config) {
  const selected=resolveDayHabits(day,config)
  const base=day?.type==='健身'?'自由':day?.type??'自由'
  const habitsOnly=base==='自由'&&selected.length>0
  return {base,habitsOnly,selected,label:habitsOnly?selected[0].name:base}
}

export function toggleDayHabit(day,currentIds,id) {
  const ids=currentIds.includes(id)?currentIds.filter(x=>x!==id):[...currentIds,id]
  const type=day?.type==='自由'&&ids.length?'健身':day?.type==='健身'&&!ids.length?'自由':day.type
  return {ids,type}
}
