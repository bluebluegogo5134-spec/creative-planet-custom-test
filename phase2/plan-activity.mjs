/** Optional label and icon on a creative plan. The native plan type stays 创作. */
export function planActivitySnapshot(row) {
  if (!row || typeof row.id!=='string' || !row.id || typeof row.name!=='string' || !row.name.trim()) return undefined
  return {id:row.id,name:row.name.trim().slice(0,16),...(typeof row.icon==='string'?{icon:row.icon}:{})}
}
export function activePlanActivities(catalog) {
  return catalog.filter(row=>row.active&&!row.deleted&&!['builtin:健身','builtin:自由','builtin:学习'].includes(row.id)&&row.name!=='健身'&&row.name!=='不分类')
}
export function viewPlanActivity(item,catalog) {
  if(item?.type!=='创作')return undefined
  const saved=planActivitySnapshot(item.planActivity)
  if(!saved)return undefined
  return planActivitySnapshot(activePlanActivities(catalog).find(row=>row.id===saved.id))??saved
}
