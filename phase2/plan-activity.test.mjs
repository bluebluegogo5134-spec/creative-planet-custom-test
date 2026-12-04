import test from 'node:test'
import assert from 'node:assert/strict'
import {activePlanActivities,planActivitySnapshot,viewPlanActivity} from './plan-activity.mjs'
const act={id:'custom-paper',name:'整理素材',icon:'book',active:true}
test('custom creative plan uses same stable activity ID, with readable historical snapshot',()=>{
  const item={type:'创作',planActivity:planActivitySnapshot(act)}
  assert.deepEqual(viewPlanActivity(item,[act]),{id:act.id,name:act.name,icon:'book'})
  assert.equal(viewPlanActivity(item,[{...act,name:'整理采访'}]).name,'整理采访')
  assert.equal(viewPlanActivity(item,[{...act,name:'整理采访',deleted:true}]).name,'整理素材')
  assert.equal(viewPlanActivity({...item,type:'自由'},[act]),undefined)
  assert.equal(viewPlanActivity({type:'创作'},[act]),undefined)
  assert.deepEqual(activePlanActivities([act,{id:'builtin:健身',name:'健身',active:true},{...act,deleted:true}]),[act])
})
