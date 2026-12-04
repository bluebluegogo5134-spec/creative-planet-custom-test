const keys={projects:'id', sessions:'id',weekPlans:'id',weekReviews:'weekStart',appState:'key'};
export function validBackup(value) {
  if(!value||typeof value!=='object'||value.app!=='creative-planet'||value.schemaVersion!==2)return false;
  return Object.entries(keys).every(([table,key])=>{
    const rows=value[table];
    if(!Array.isArray(rows))return false;
    const ids=new Set();
    for(const row of rows){
      if(!row||typeof row!=='object'||Array.isArray(row)||!Object.hasOwn(row,key)||typeof row[key]!=='string'||!row[key]||ids.has(row[key]))return false;
      ids.add(row[key]);
    }
    return true;
  });
}
export function historicalActivityRow(session,catalog) {
  if(session.activitySnapshot)return session;
  const match=session.activityId
    ?catalog.find(type=>type.id===session.activityId)
    :catalog.find(type=>type.id==='builtin:'+session.type)||catalog.find(type=>type.name===session.type && !type.deleted);
  return {...session,activityId:session.activityId??match?.id,
    countsAsGoal:session.countsAsGoal??session.type!=='健身',
    activitySnapshot:{icon:match?.icon}};
}
