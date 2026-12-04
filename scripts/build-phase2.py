"""Rebuild the test-only adapter without changing the original published bundle."""
from pathlib import Path
from hashlib import sha256
import re,sys
root=Path(__file__).resolve().parent.parent
assets=root/'assets'
modules=root/'phase2'
base='index-voyage-4b33e7b2b.js'
logbase='voyage-logbook-c0e50ce10.js'
files=['shell','profile','habits','activities-goals']
revision=sha256(b''.join((modules/(f+s)).read_bytes() for f in files for s in ['.mjs','.css'])+(modules/'backup.mjs').read_bytes()+(modules/'habit-plan.mjs').read_bytes()+(modules/'plan-activity.mjs').read_bytes()+b''.join(p.read_bytes() for p in sorted((modules/'assets').glob('*-watercolor.webp')))).hexdigest()[:12]
def one(s,a,b):
    a=a.replace('~',chr(96));b=b.replace('~',chr(96))
    if s.count(a)!=1: raise ValueError(f'Expected unique baseline anchor: {a[:180]!r}, found {s.count(a)}')
    return s.replace(a,b)
def ix(s,n):
    matches=list(re.finditer(r'\bfunction '+n+r'\(',s))
    if not matches: raise ValueError(n)
    return matches[-1].start()
def extend(s,n,nextn,call):
    i,j=ix(s,n),ix(s,nextn)
    return s[:i]+call(s[i:j])+s[j:]
def replace_function(s,n,b):
    a=ix(s,n);i=s.index('}function ',a)
    return s[:a]+b+s[i+1:]
def J(n,p='{}'): return f'(0,R.jsx)({n},{p})'
def hashed(text):return sha256(text.encode()).hexdigest()[:12]

log=(assets/logbase).read_text()
log=one(log,'SessionLine, DataSafetyCard }','SessionLine, DataSafetyCard, HabitProgress, HabitReviewOrbit }')
log=one(log,'const weeklyTarget = goalsForWeek(goals, weekStart);','const weeklyTarget = review?.coreGoalSnapshot ?? goalsForWeek(goals, weekStart);\n        const hasCore = weeklyTarget.minutesEnabled || weeklyTarget.nodesEnabled || weeklyTarget.daysEnabled;')
log=one(log,'summarizeWeek(sessions, weekStart, goals)','summarizeWeek(sessions, weekStart, review?.coreGoalSnapshot ? [...goals.filter(entry=>entry.effectiveWeek!==weekStart),{...review.coreGoalSnapshot,effectiveWeek:weekStart}] : goals)')
log=one(log,"isWeekly ? (weeklySummary.passed ? '本周已达标' : '本周仍在生长')","isWeekly ? (!hasCore ? '本周未启用创作目标' : weeklySummary.passed ? '本周已达标' : '本周仍在生长')")
a=log.index('                                isWeekly && createElement("p", null,')
b=log.index('                            createElement("strong"',a)
log=log[:a]+'''                                isWeekly && hasCore && createElement("p", {className:"phase2-goal-lines"},
                                    weeklyTarget.nodesEnabled && createElement("span",null,"节点 "+weeklySummary.nodeCount+"/"+weeklyTarget.nodes),
                                    weeklyTarget.minutesEnabled && createElement("span",null,"时长 "+formatMinutes(weeklySummary.creativeMinutes)+" / "+formatMinutes(weeklyTarget.minutes)),
                                    weeklyTarget.daysEnabled && createElement("span",null,"创作天数 "+weeklySummary.creativeDays+"/"+weeklyTarget.days))),
'''+log[b:]
log=one(log,'value: isWeekly ? ~${periodSummary.nodeCount} / ${weeklyTarget.nodes}~','value: isWeekly && weeklyTarget.nodesEnabled ? ~${periodSummary.nodeCount} / ${weeklyTarget.nodes}~')
log=one(log,'createElement(ReviewOrbitMetric, { className: "orbit-three", image: "gym.webp", label: "\\u5065\\u8EAB\\u8BB0\\u5F55", value: `${periodSummary.gymCount} 次` })','createElement(HabitReviewOrbit, { weekStart,sessions,periodStart:period.start,periodEnd:period.end,Metric:ReviewOrbitMetric,gymImage:reviewAsset("gym.webp") })')
log=one(log,'aria-label": `${copy.name}四项统计`','aria-label": `${copy.name}航行统计`')
log=one(log,'value: ~${streak} 周~ })))),','value: ~${streak} 周~ })),\n                        createElement(HabitProgress,{weekStart,sessions,periodStart:period.start,periodEnd:period.end,includeGym:true,excludePrimary:true}))),')
logfile='voyage-logbook-phase2-'+hashed(log)+'.js'
s=(assets/base).read_text()
s=one(s,logbase,logfile)
# Goal calculations, typed persistent state, backward-compatible backup.
s=one(s,'function A(e,t){return[...e].filter(e=>e.effectiveWeek<=t).sort((e,t)=>t.effectiveWeek.localeCompare(e.effectiveWeek))[0]??{effectiveWeek:~0000-01-01~,nodes:4,minutes:840}}','function A(goals,week){return phase2CoreTarget(goals,week)}')
s=replace_function(s,'fe','function fe(sessions,week,goals=[]){return phase2Summary(sessions,week,goals,{isCreativeSession:j,addDays:x})}')
s=one(s,'if(typeof e!=~object~||!e)return!1;let t=e;return t.app===~creative-planet~&&t.schemaVersion===2&&Array.isArray(t.projects)&&Array.isArray(t.sessions)&&Array.isArray(t.weekPlans)&&Array.isArray(t.weekReviews)&&Array.isArray(t.appState)','return phase2ValidBackup(e)')
s=one(s,'function D(e,t){return t.find(t=>t.name===e)}','function D(e,t){return t.find(row=>row.name===e&&row.active&&!row.deleted)??t.find(row=>row.name===e)}')
s=one(s,'type:n?.name??e.type','type:e.type')
s=one(s,'if(!e.some(e=>e.active))throw Error(~至少保留一种可用类型~);let n=e.map(e=>e.name.trim())','let n=e.filter(e=>!e.deleted).map(e=>e.name.trim())')
s=one(s,'await P.sessions.bulkPut(i.map(e=>({...e,activityId:e.activityId??r.find(t=>t.name===e.type)?.id,countsAsGoal:e.countsAsGoal??e.type!==~健身~})))','await P.sessions.bulkPut(i.filter(row=>!row.activitySnapshot).map(row=>phase2History(row,r)))')
s=one(s,'let i=D(n,e?le(r,t().activities):t().activities);','let i=D(n,phase2RecordActivities(r,t().activities));')
s=one(s,'activitySnapshot:r?.activityTypes!==void 0||n===~不分类~?{icon:i?.icon}:void 0','activitySnapshot:{icon:i?.icon}')
s=one(s,'if(!Number.isInteger(e.nodes)||e.nodes<1','if(await P.weekReviews.get(e.effectiveWeek))throw Error(~此周已保存航行日志，请从下一周开始生效~);if(!Number.isInteger(e.nodes)||e.nodes<1')
s=one(s,'nextWeekGoal:t.trim(),createdAt:i?.createdAt??n,updatedAt:n','nextWeekGoal:t.trim(),createdAt:i?.createdAt??n,updatedAt:n,coreGoalSnapshot:i?.coreGoalSnapshot??A(L.getState().goals,r)')
s=one(s,'e===~home~&&'+J('Tt','{goTo:c}'),'e===~settings~&&'+J('Phase2Settings','{back:()=>c(~home~)}')+',e===~home~&&'+J('Tt','{goTo:c}'))

s=one(s,J('~div~','{className:~preview-notice~,children:~自定义功能预览 · 独立测试数据，不影响正式版~}')+',','')

s=one(s,'src:vt[e],alt:~~','src:e===~home~?phase2Art(~nav-home-watercolor.webp~):e===~review~?phase2Art(~nav-log-watercolor.webp~):vt[e],alt:~~')
s=one(s,'className:~nav-art-icon nav-${e}-icon~','className:~nav-art-icon nav-${e}-icon ${e===~home~||e===~review~?~phase2-nav-icon~:~~}~')
s=one(s,'function H({className:e,image:t,label:n,value:r})','function H({className:e,image:t,label:n,value:r,imageUrl})')
s=one(s,'src:mt(t),alt:~~,"aria-hidden":~true~','src:imageUrl??mt(t),alt:~~,"aria-hidden":~true~')

def home(s):
    s=one(s,'(0,R.jsxs)(~h1~,{className:~home-art-title~',J('Phase2Profile.ProfileHeroCopy','{fallback:(0,R.jsxs)(~h1~,{className:~home-art-title~').removesuffix(')'))
    s=one(s,'children:~太远~})]})]})]})}),(0,R.jsxs)(~section~','children:~太远~})]})]})})]})}),'+J('Phase2Profile.ProfileAfterHero')+',(0,R.jsxs)(~section~')
    s=one(s,'className:~card progress-card~','className:~card progress-card phase2-creative-goals~')
    s=one(s,'children:u.passed?~这一周，星球已经亮起来了~:~守住 ${l.nodes} 次创作连接~','children:u.passed?~这一周，星球已经亮起来了~:l.nodesEnabled?(l.nodes===4?~守住四次创作连接~:~守住 ${l.nodes} 次创作连接~):~给热爱的事留时间~')
    s=one(s,'(0,R.jsx)(~span~,{className:~status-seal ${u.passed?~passed~:~~}~,children:u.passed?~达标~:~进行中~})',J('Phase2HomeControls','{goTo:e,showSeal:l.nodesEnabled||l.minutesEnabled||l.daysEnabled,passed:u.passed}'))
    s=one(s,'children:[(0,R.jsx)(Et,{icon:(0,R.jsx)(B,{type:~自由~})','children:[l.nodesEnabled&&(0,R.jsx)(Et,{icon:(0,R.jsx)(B,{type:~自由~})')
    s=one(s,'progress:u.nodeCount/l.nodes}),(0,R.jsx)(Et,{icon:','progress:u.nodeCount/l.nodes}),l.minutesEnabled&&(0,R.jsx)(Et,{icon:')
    s=one(s,'progress:u.creativeMinutes/l.minutes}),(0,R.jsx)(Et,{icon:(0,R.jsx)(B,{type:~健身~}),label:~健身~,value:~${u.gymCount}次~,progress:u.gymCount/2,tone:~green~})]}),u.nodeCount>l.nodes','progress:u.creativeMinutes/l.minutes}),'+J('Phase2Habits.HomeHabitMetrics','{weekStart:c,sessions:r,Metric:Et,gymIcon:'+J('B','{type:~健身~}')+'}')+',l.daysEnabled&&'+J('Et','{icon:'+J('~span~','{className:~phase2-metric-days-icon~,children:~✧~}')+',label:~创作天数~,value:~${u.creativeDays}/${l.days}~,progress:u.creativeDays/l.days}')+']}),l.nodesEnabled&&u.nodeCount>l.nodes')
    s=one(s,J('~span~','{children:xt(e.type,~week-feather-icon~)}')+','+J('~small~','{children:p.has(t)?~完成~:e.type}'),J('Phase2HomeDayPlan','{item:e,complete:p.has(t)}'))

    return one(s,'children:~还没有创作记录。~})]})]})]})','children:~还没有创作记录。~})]}),'+J('Phase2Profile.ProfileSignature')+']})]})')
s=extend(s,'Tt','Et',home)

def record(s):
    s=one(s,'N=le(pe,t)','N=phase2RecordActivities(pe,t), phase2HabitConfig=Phase2Habits.useHabits().config')
    s=one(s,J('B','{type:~健身~,className:~connection-gym-icon~}'),J('Phase2HabitTabIcon'))
    s=one(s,'children:~健身打卡~','children:'+J('Phase2Habits.HabitConnectionLabel'))
    s=one(s,'children:~连接身体~','children:~完成今天的小事~')
    s=one(s,'}):(0,R.jsxs)(~article~,{className:~card gym-checkin-card~','}):(0,R.jsxs)(R.Fragment,{children:['+J('Phase2Habits.HabitCheckIns','{sessions:i,plannedIds:phase2SelectedIds(ct(L.getState().weekPlan,phase2WeekToday())[phase2DayToday()],phase2HabitConfig),onGymCheckIn:async()=>{await me();const error=L.getState().error;if(error)throw Error(error)}}')+','+J('Phase2NativeGym','{children:(0,R.jsxs)(~article~,{className:~card gym-checkin-card~').removesuffix(')'))
    a=s.index('i.length?i.slice(0,12).map(e=>')
    b=s.index(':(0,R.jsx)(`p`,{className:`empty-copy`,children:`还没有记录，先从今天的一小步开始。`})',a)
    row=s[a+len('i.length?i.slice(0,12).map(e=>'):b]
    if not row.endswith(')'): raise ValueError('Native recent row anchor changed')
    end=b+len(':(0,R.jsx)(`p`,{className:`empty-copy`,children:`还没有记录，先从今天的一小步开始。`})')
    s=s[:a]+J('Phase2Habits.HabitRecentRecords','{sessions:i,renderSession:e=>'+row[:-1]+',limit:12}')+s[end:]
    return one(s,'children:~✦ 完成健身，点亮今天~})]}),E&&','children:~✦ 完成健身，点亮今天~})]})})]}),E&&')
s=extend(s,'kt','At',record)
s=one(s,'activities:le(e.find(e=>e.id===s),r)','activities:phase2RecordActivities(e.find(e=>e.id===s),r)')
s=one(s,'activities:le(S,i),historical:','activities:phase2RecordActivities(S,i),historical:')

def plan(s):
    a=s.index('function p(e,t){')
    b=s.index('async function m()',a)
    s=s[:a]+'''const {config:habitConfig}=Phase2Habits.useHabits();
    const selectedHabitIds=phase2SelectedIds(f,habitConfig);
    function p(type,periods,habitIds=selectedHabitIds,activity=f.planActivity){
      const planActivity=type==="创作"?planActivitySnapshot(activity):undefined;
      if(type==="自由"&&habitIds.length)type="健身";
      const original=l[a], normalized=z.filter(slot=>(type!=="自由"||habitIds.length>0)&&periods.includes(slot));
      c(old=>{const draft={...old}, existing=old[a]??original;
        if(type===original.type&&normalized.join()===original.periods.join()&&habitIds.join()===phase2SelectedIds(original,habitConfig).join()&&planActivity?.id===original.planActivity?.id)delete draft[a];
        else draft[a]={...existing,type,periods:normalized,habitIds,planActivity,activityId:void 0,start:"",end:"",countsAsPlannedNode:type==="创作"};
        return draft;});
    }'''+s[b:]
    start=s.index('(0,R.jsxs)(`article`,{className:`card weekly-goal-card`')
    end=s.index('(0,R.jsxs)(`article`,{className:`card weekly-planner`',start)
    s=s[:start]+J('Phase2PlanTarget','{weekStart:e}')+','+s[end:]
    s=one(s,J('~span~','{children:t(e.type,~calendar-feather-icon~)}')+','+J('~small~','{children:e.type}'),J('Phase2PlanDayArt','{item:e,config:habitConfig,icon:t}'))
    a=s.index('(0,R.jsxs)(`fieldset`,{children:[(0,R.jsx)(`legend`,{children:`这一天是什么日子？`})')
    b=s.index('f.type!==`自由`&&',a)
    s=s[:a]+J('Phase2DayChoices','{key:f.dayIndex,item:f,types:at,icon:t,config:habitConfig,change:p}')+','+s[b:]
    s=one(s,'f.type!==~自由~&&','(f.type!==~自由~&&f.type!==~健身~||selectedHabitIds.length>0)&&')
    s=one(s,','+J('ft','{week:e}'),'')
    return s
s=extend(s,'dt','ft',plan)
s=one(s,'DataSafetyCard:Ot','DataSafetyCard:Ot,HabitProgress:Phase2Habits.HabitProgress,HabitReviewOrbit:Phase2Habits.HabitReviewOrbit')
s=one(s,'项目、周计划、创作连接、健身记录和每周复盘，全部保存在当前设备中，不会自动上传。','项目、计划、创作记录、打卡、航行日志和个人设置全部保存在当前设备，不会自动上传。')

imports='''
import {createSettingsShell} from "../phase2/shell.mjs?v=REV";
import {createProfile} from "../phase2/profile.mjs?v=REV";
import {createHabits} from "../phase2/habits.mjs?v=REV";
import {activePlanHabits,resolveDayHabits,planVisual,toggleDayHabit} from "../phase2/habit-plan.mjs?v=REV";
import {createActivitiesGoals,editCatalogRow,resolveCoreTarget as phase2CoreTarget,summarizeCoreWeek as phase2Summary} from "../phase2/activities-goals.mjs?v=REV";
import {activePlanActivities,planActivitySnapshot,viewPlanActivity} from "../phase2/plan-activity.mjs?v=REV";
import {validBackup as phase2ValidBackup,historicalActivityRow as phase2History} from "../phase2/backup.mjs?v=REV";
'''.replace('REV',revision)
glue='''
const phase2Art=file=>new URL("../phase2/assets/"+file+"?v=REV",import.meta.url).href;
const phase2WeekToday=()=>C(Date.now());
const phase2DayToday=()=>((new Date().getDay()+6)%7);
function phase2RecordActivities(project,catalog) {
  const shared=ce(catalog).filter(row=>!row.deleted);
  const sharedByName=new Map(shared.map(row=>[row.name,row]));
  const own=(project?.activityTypes??[]).filter(row=>row.active&&!row.deleted).map(row=>{
    const policy=sharedByName.get(row.name);
    return policy?.countPolicyExplicit ? {...row,countsAsGoal:policy.countsAsGoal} : row;
  });
  const ownNames=new Set(own.map(row=>row.name));
  return [...own,...shared.filter(row=>!ownNames.has(row.name))];
}
const Phase2Profile=createProfile({React:_,store:L,db:P});
const Phase2Habits=createHabits({React:_,store:L,db:P,getWeekStart:C,toDateKey:b,addDays:x});
const Phase2Configuration=createActivitiesGoals({React:_,store:L,db:P,getWeekStart:C,addDays:x,activityIcon:et});
const Phase2Settings=createSettingsShell({React:_,profile:Phase2Profile,habits:Phase2Habits,configuration:Phase2Configuration});
function Phase2HomeControls({goTo,showSeal,passed}){
  const h=_.createElement;
  return h("div",{className:"phase2-home-controls"},
    showSeal&&h("span",{className:"status-seal"+(passed?" passed":"")},passed?"达标":"进行中"),
    h("button",{type:"button",className:"text-button phase2-home-settings",onClick:()=>goTo("settings")},
      h("img",{className:"phase2-settings-icon",src:phase2Art("settings-planet-watercolor.webp"),alt:""}),"我的星球"));
}
function Phase2PlanTarget({weekStart}){
  const goals=L(state=>state.goals),target=A(goals,weekStart);
  const labels=[target.nodesEnabled&&target.nodes+" 个节点",target.minutesEnabled&&target.minutes/60+" 小时",target.daysEnabled&&target.days+" 天"].filter(Boolean);
  return _.createElement("p",{className:"card phase2-week-target","aria-label":"本周目标"},labels.length?labels.join(" · "):"未启用本周目标");
}
const phase2SelectedIds=(day,config)=>resolveDayHabits(day,config).map(habit=>habit.id);
function Phase2HabitArt({habit,className,icon}){
  return habit.id==="habit:gym"&&habit.icon==="gym" ? icon("健身",className)
    : _.createElement("img",{className,src:phase2Art("habits/habit-"+habit.icon+".webp"),alt:""});
}
function phase2PlanIcon({base,activity,icon,className}){
  const h=_.createElement;
  if(base==="自由")return h("img",{className:"phase2-free-plan-art "+className,src:phase2Art("plan-free-watercolor.webp"),alt:""});
  if(base==="创作"&&activity?.icon&&activity.icon!=="feather")return h(et,{name:activity.icon,className:"phase2-plan-type-art "+className});
  return icon(base,className);
}
function Phase2PlanDayArt({item,config,icon,home=false,complete=false}){
  const h=_.createElement,{base,habitsOnly,selected,label}=planVisual(item,config);
  const activity=viewPlanActivity(item,L(s=>s.activities));
  const slots=habitsOnly?2:1, shown=selected.slice(0,slots);
  const showBase=!habitsOnly;
  return h(_.Fragment,null,
    h("span",{className:"phase2-day-art"+(selected.length?" with-habits":""),title:selected.map(x=>x.name).join("、")},
      showBase&&phase2PlanIcon({base,activity,icon,className:home?"week-feather-icon":"calendar-feather-icon"}),
      ...shown.map(habit=>h(Phase2HabitArt,{key:habit.id,habit,icon,className:"phase2-day-habit-art"})),
      selected.length>shown.length&&h("i",{className:"phase2-day-more"},"+"+(selected.length-shown.length))),
    h("small",null,complete?"完成":activity?.name??label));
}
function Phase2HomeDayPlan({item,complete}){
  const {config}=Phase2Habits.useHabits();
  return _.createElement(Phase2PlanDayArt,{item,complete,config,icon:xt,home:true});
}
function Phase2DayChoices({item,types,icon,config,change}){
  const h=_.createElement,{base,habitsOnly,selected}=planVisual(item,config);
  const catalog=L(s=>s.activities), busy=L(s=>s.busy);
  const [creating,setCreating]=_.useState(false),[draft,setDraft]=_.useState(""),[error,setError]=_.useState("");
  const activities=activePlanActivities(catalog), activity=viewPlanActivity(item,catalog);
  const active=activePlanHabits(config),ids=selected.map(habit=>habit.id);
  const choose=activity=>change("创作",item.periods,ids,activity??null);
  async function add(){
    setError("");
    try{
      const row={id:"activity-"+crypto.randomUUID(),name:draft.trim(),icon:"feather",countsAsGoal:true,active:true};
      const state=L.getState();
      await state.saveActivities(editCatalogRow(state.activities,row));
      if(L.getState().error)throw Error(L.getState().error);
      choose(row);setDraft("");setCreating(false);
    }catch(e){setError(e.message)}
  }
  const pick=habit=>{
    const next=toggleDayHabit(item,ids,habit.id);
    change(next.type,item.periods,next.ids);
  };
  const chip=(key,name,isSelected,art,onClick)=>h("button",{
    key,type:"button","aria-pressed":isSelected,className:isSelected?"selected":"",onClick
  },h("span",null,art),name);
  return h("fieldset",null,h("legend",null,"这一天怎么安排？"),
    h("div",{className:"plan-choice-grid phase2-main-plan-choices"},
      ...types.filter(choice=>choice.type!=="健身").map(choice=>
        chip(choice.type,choice.type==="创作"?(activity?.name??"创作"):choice.label,!habitsOnly&&base===choice.type,
          phase2PlanIcon({base:choice.type,activity,icon,className:"choice-feather-icon"}),
          ()=>change(choice.type,item.periods,ids))),
      ...active.map(habit=>chip(habit.id,habit.name,ids.includes(habit.id),
        h(Phase2HabitArt,{habit,icon,className:"phase2-choice-habit-art"}),()=>pick(habit)))),
    base==="创作"&&h("div",{className:"phase2-plan-activity"},
      h("div",{className:"phase2-plan-activity-line"},
        h("select",{"aria-label":"计划创作类型",value:activity?.id??"",onChange:e=>choose(activities.find(a=>a.id===e.target.value))},
          h("option",{value:""},"创作 · 不分类"),
          activity&&!activities.some(a=>a.id===activity.id)&&h("option",{value:activity.id},activity.name+"（原计划）"),
          ...activities.map(a=>h("option",{key:a.id,value:a.id},a.name))),
        h("button",{type:"button",className:"text-button",onClick:()=>{setCreating(!creating);setError("")}},creating?"取消":"＋ 新增类型")),
      creating&&h("div",{className:"phase2-plan-activity-line"},
        h("input",{"aria-label":"新创作类型",placeholder:"例如：整理素材",value:draft,maxLength:16,onChange:e=>setDraft(e.target.value)}),
        h("button",{type:"button",className:"text-button",disabled:busy||!draft.trim(),onClick:()=>void add()},"添加")),
      error&&h("p",{role:"alert",className:"phase2-plan-activity-error"},error)));
}
function Phase2HabitTabIcon(){
  const {config}=Phase2Habits.useHabits();
  const first=config?.enabled?config.items.find(row=>row.active):null;
  if(first?.id==="habit:gym"&&first?.icon==="gym")
    return _.createElement(B,{type:"健身",className:"connection-gym-icon"});
  return _.createElement("img",{className:"connection-gym-icon",src:phase2Art(first?"habits/habit-"+first.icon+".webp":"settings-planet-watercolor.webp"),alt:""});
}
function Phase2NativeGym({children}){
  const {config}=Phase2Habits.useHabits();
  if(!config?.enabled||!config.items.some(row=>row.id==="habit:gym"&&row.active&&row.name==="健身"))return null;
  return _.createElement("details",{className:"phase2-native-gym"},_.createElement("summary",null,"记录健身详情（选填）"),children)}
'''.replace('REV',revision)
mount='(0,v.createRoot)(document.getElementById(~root~)).render((0,R.jsx)(_.StrictMode,{children:(0,R.jsx)(wt,{})}));'
testmode='--test-api' in sys.argv
s=imports+one(s,mount,glue+('export {P as db,L as store,Ie as createBackup,Le as restoreBackup,fe as summarizeWeek,ct as normalizePlan};' if testmode else mount))
(assets/logfile).write_text(log)
if testmode:
    (assets/'phase2-test-api.mjs').write_text(s)
else:
    entry='index-phase2-'+hashed(s)+'.js'
    (assets/entry).write_text(s)
    index=root/'index.html'
    html=re.sub(r'index-(?:voyage-4b33e7b2b|phase2-[a-f0-9]+)\.js',entry,index.read_text(),count=1)
    html=re.sub(r'^[ \t]*<link rel="stylesheet" href="\./phase2/[^\n]+\n','',html,flags=re.M)
    css='\n'.join(f'  <link rel="stylesheet" href="./phase2/{f}.css?v={revision}">' for f in files)
    index.write_text(one(html,'</head>',css+'\n</head>'))
    print(entry,logfile,revision)
