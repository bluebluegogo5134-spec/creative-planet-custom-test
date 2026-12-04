/** Habit goals live in test's existing Dexie appState and are included in V2 backups. */
export const HABITS_KEY = 'phase2.habits'
export const GYM_HABIT_ID = 'habit:gym'
export const HABIT_ICONS = Object.freeze({
  gym:'健身小王子',walk:'散步',run:'跑步',stretch:'拉伸',meditate:'冥想',sleep:'睡眠',
  read:'阅读',write:'写作',water:'喝水',cook:'做饭',screen:'睡前放下手机',
  journal:'记日记',music:'练乐器',plant:'照料植物',general:'自定习惯'
})
const groups = [
  ['身体活动',['gym','walk','run','stretch']],
  ['安静与休息',['meditate','sleep','screen']],
  ['创作与学习',['read','write','journal','music']],
  ['日常生活',['water','cook','plant','general']]
]
const firstWeek = '0000-01-01'
const defaultGym = Object.freeze({id: GYM_HABIT_ID, name:'健身', icon:'gym', count:2, active:true})
const defaultVersion = () => ({fromWeek:firstWeek, enabled:true, items:[{...defaultGym}]})
const datePattern = /^\d{4}-\d{2}-\d{2}$/
const idFor = (prefix) => {
  if (typeof globalThis.crypto?.randomUUID === 'function') return prefix + globalThis.crypto.randomUUID()
  const values = globalThis.crypto?.getRandomValues(new Uint32Array(4))
  return prefix + (values ? Array.from(values, x => x.toString(36)).join('-') : Date.now().toString(36) + Math.random().toString(36).slice(2))
}
const iconIsKnown = value => typeof value === 'string' && Object.hasOwn(HABIT_ICONS, value)
const validCount = num => Number.isInteger(num) && num >= 1 && num <= 99
const asItems = (value) => {
  if (!Array.isArray(value)) return [{...defaultGym}]
  const seen = new Set()
  return value.flatMap(item => {
    if (!item || typeof item.id !== 'string' || !item.id || seen.has(item.id) ||
        typeof item.name !== 'string' || !item.name.trim() || !validCount(item.count)) return []
    seen.add(item.id)
    return [{id:item.id, name:item.name.trim().slice(0,24), icon:iconIsKnown(item.icon) ? item.icon : 'general', count:item.count, active:item.active !== false}]
  })
}

export function normalizeHabits(value) {
  if (!value || value.version !== 1) {
    return {version:1, enabled:true, items:[{...defaultGym}], versions:[defaultVersion()], checkins:[]}
  }
  const versions = new Map([[firstWeek, defaultVersion()]])
  for (const row of Array.isArray(value.versions) ? value.versions : []) {
    if (row && datePattern.test(row.fromWeek) && Array.isArray(row.items)) {
      versions.set(row.fromWeek, {fromWeek:row.fromWeek, enabled:row.enabled !== false, items:asItems(row.items)})
    }
  }
  const seen = new Set()
  const checkins = (Array.isArray(value.checkins) ? value.checkins : []).flatMap(c => {
    if (!c || typeof c.id !== 'string' || seen.has(c.id) || typeof c.habitId !== 'string' ||
        typeof c.name !== 'string' || !Number.isFinite(c.at) || !datePattern.test(c.dateKey)) return []
    seen.add(c.id)
    return [{id:c.id, habitId:c.habitId, name:c.name.slice(0,24), icon:iconIsKnown(c.icon) ? c.icon : 'general', at:c.at, dateKey:c.dateKey}]
  })
  return {
    version:1, enabled:value.enabled !== false, items:asItems(value.items),
    versions:[...versions.values()].sort((a,b)=>a.fromWeek.localeCompare(b.fromWeek)), checkins,
    ...(typeof value.legacyPlanHabitId==='string' && value.legacyPlanHabitId!==GYM_HABIT_ID ? {legacyPlanHabitId:value.legacyPlanHabitId} : {})
  }
}

export function habitTargetsForWeek(config, weekStart) {
  return config.versions.filter(v => v.fromWeek <= weekStart).at(-1) ?? defaultVersion()
}

/** Live views use today's labels/icons, but the selected week's target numbers stay intact. */
export function habitViewForWeek(config, weekStart, currentWeek) {
  const version = habitTargetsForWeek(config, weekStart)
  if (weekStart !== currentWeek) return version
  const savedById = new Map(version.items.map(item=>[item.id,item]))
  return {
    fromWeek:weekStart,
    enabled:config.enabled,
    items:config.items.map(item=>({...item,count:savedById.get(item.id)?.count ?? item.count})),
  }
}

/** Existing quantitative targets don't change retroactively; edits retain the same stable ID. */
export function configureHabits(config, draft, {weekStart,nextWeek}) {
  if (!Array.isArray(draft.items)) throw new Error('习惯列表不完整。')
  if (draft.items.some(h => !h.name?.trim() || !validCount(h.count))) throw new Error('请填写习惯名称及每周次数（1–99）。')
  const items = asItems(draft.items)
  if (items.length !== draft.items.length) throw new Error('有重复的习惯，请重新打开设置。')
  const enabled = draft.enabled !== false
  if (enabled === config.enabled && JSON.stringify(items) === JSON.stringify(config.items)) return config
  const versionNow = habitTargetsForWeek(config, weekStart)
  const latestById = new Map(items.map(item=>[item.id,item]))
  const savedIds = new Set(versionNow.items.map(item=>item.id))
  const current = versionNow.items.map(item=>{
    const edited = latestById.get(item.id)
    return edited ? {...item,name:edited.name,icon:edited.icon} : item
  })
  // New habits are available now; cosmetic edits refresh the current week only.
  // Past versions and per-record snapshots retain the meanings that existed when saved.
  current.push(...items.filter(item=>!savedIds.has(item.id)))
  const versions = config.versions.filter(v=>v.fromWeek < weekStart)
  versions.push({fromWeek:weekStart, enabled:versionNow.enabled, items:current},
    {fromWeek:nextWeek, enabled, items})
  const before = config.items.filter(item=>item.active)
  const after = items.filter(item=>item.active)
  const priorSubstitute = before.length===1 && before[0].id!==GYM_HABIT_ID ? before[0].id : undefined
  const newSubstitute = after.length===1 && after[0].id!==GYM_HABIT_ID ? after[0].id : undefined
  const savedSubstitute = [config.legacyPlanHabitId,priorSubstitute,newSubstitute]
    .find(id=>id && after.some(item=>item.id===id))
  const result = {...config,enabled,items,versions}
  if(savedSubstitute)result.legacyPlanHabitId=savedSubstitute
  else delete result.legacyPlanHabitId
  return result
}

export function addHabitCheckIn(config, habitId, dayKey, now, id = idFor('checkin:')) {
  const habit = config.items.find(x=>x.id===habitId && x.active)
  if (!config.enabled || !habit) throw new Error('这个习惯已停用，请刷新后再试。')
  if (usesNativeGym(habit)) throw new Error('健身请使用原有健身打卡。')
  const checkin = {id,habitId,name:habit.name,icon:habit.icon,at:now,dateKey:dayKey}
  return {...config, checkins:[...config.checkins, checkin]}
}

export const usesNativeGym = item => item?.id === GYM_HABIT_ID && item.name === defaultGym.name

/** Old plans already express fitness via the native day category. An explicit new choice wins. */
export function habitIdsOfPlan(item) {
  if (Array.isArray(item?.habitIds)) return [...new Set(item.habitIds.filter(id=>typeof id==='string'))]
  return item?.type==='健身' ? [GYM_HABIT_ID] : []
}

export function countHabit(config, habitId, start, end, sessions = []) {
  const custom = config.checkins.reduce((n,row) => n + (row.habitId === habitId && row.dateKey >= start && row.dateKey <= end ? 1 : 0), 0)
  if (habitId !== GYM_HABIT_ID) return custom
  return custom + sessions.reduce((n,row) => n + (row.dateKey >= start && row.dateKey <= end &&
    (row.activityId === 'builtin:健身' || !row.activityId && row.type === '健身') ? 1 : 0), 0)
}

/** A single source for the orbit slot and its supplementary list prevents duplicate habit rows. */
export function selectHabitReview(config,{start,end,currentWeek,currentWeekEnd=currentWeek,range,sessions=[]}) {
  const version=habitViewForWeek(config,start,currentWeek)
  let items
  if (!range) {
    items=version.enabled ? version.items.filter(x=>x.active) : []
  } else {
    const labels=new Map([...config.checkins].filter(x=>x.dateKey>=start&&x.dateKey<=end)
      .sort((a,b)=>a.at-b.at).map(x=>[x.habitId,{id:x.habitId,name:x.name,icon:x.icon}]))
    if (!labels.has(GYM_HABIT_ID) && countHabit(config,GYM_HABIT_ID,start,end,sessions)>0) {
      labels.set(GYM_HABIT_ID,habitTargetsForWeek(config,end).items.find(x=>x.id===GYM_HABIT_ID)??defaultGym)
    }
    if (start<=currentWeekEnd&&end>=currentWeek) {
      // For the active period honor current visibility and visuals, while keeping selected-date totals.
      items=config.enabled ? config.items.filter(x=>x.active) : []
    } else {
      items=[...labels.values()]
    }
  }
  const primary=items.find(x=>x.id===GYM_HABIT_ID)??items[0]
  return {items,primary}
}

/** Only one enabled habit gets an individual connection label; lists behave as a group. */
export function activeHabitItems(config) {
  return config?.enabled ? config.items.filter(habit=>habit.active) : []
}

export function habitConnectionLabel(config, items=activeHabitItems(config)) {
  if (items.length !== 1) return '习惯打卡'
  const name=items[0].name
  return name.endsWith('打卡') ? name : name+'打卡'
}

/** Native sessions and local habit check-ins are disjoint stores and share one sorted UI list. */
export function recentConnectionRows({config,sessions=[],limit=12}) {
  const native=sessions.map(record=>({
    kind:'session',key:'session:'+record.id,record,
    at:Number.isFinite(record.endedAt)?record.endedAt:Number.isFinite(record.createdAt)?record.createdAt:0
  }))
  const habits=(config?.checkins??[]).map(record=>({
    kind:'habit',key:'habit:'+record.id,record,at:record.at
  }))
  return [...native,...habits].sort((a,b)=>b.at-a.at).slice(0,limit)
}

/** Dexie transaction prevents two tabs/check-in clicks from silently overwriting each other. */
export function makeHabitsRepository(db) {
  const get = async () => normalizeHabits((await db.appState.get(HABITS_KEY))?.value)
  const change = modify => db.transaction('rw', db.appState, async () => {
    const previous = await get(), next = modify(previous)
    if (next !== previous) await db.appState.put({key:HABITS_KEY, value:next})
    return next
  })
  return {get,change}
}

export function createHabits({React,db,getWeekStart,toDateKey,addDays}) {
  const {createElement:h,useState,useEffect,useRef} = React
  const repo = makeHabitsRepository(db)
  let snapshot, readError = '', pending, generation = 0
  const watchers = new Set()
  const notify = () => {for (const watcher of watchers) watcher({config:snapshot,error:readError})}
  function load(force=false) {
    if (pending && !force) return pending
    const mine = ++generation
    pending = repo.get().then(value => {
      if (mine === generation) {snapshot=value; readError=''; notify()}
    }, () => {
      if (mine === generation) {readError='没能读取习惯，请刷新后再试。'; notify()}
    }).finally(() => {if (mine === generation) pending=undefined})
    return pending
  }
  async function write(modify) {
    const mine = ++generation
    pending=undefined
    const value = await repo.change(modify)
    if (mine === generation) {snapshot=value;readError='';notify()}
    return value
  }
  const refresh = () => {void load(true)}
  function useHabits() {
    const [state,setState] = useState(() => ({config:snapshot,error:readError}))
    useEffect(() => {
      watchers.add(setState)
      void load()
      if (watchers.size===1) globalThis.addEventListener?.('focus',refresh)
      return () => {watchers.delete(setState);if (!watchers.size) globalThis.removeEventListener?.('focus',refresh)}
    },[])
    return state
  }
  const habitAsset = icon => new URL('./assets/habits/habit-'+(iconIsKnown(icon)?icon:'general')+'.webp', import.meta.url).href
  const picture = (icon, extra='') => h('img',{src:habitAsset(icon),alt:'',className:'cp-habit-picture '+extra,width:36,height:36,loading:'lazy',decoding:'async'})
  const hint = text => h('p',{className:'cp-habit-hint'},text)
  const button = (text,props={}) => h('button',{type:'button',className:'cp-habit-button',...props},text)
  function iconPicker(habit, setIcon) {
    return h('details',{className:'cp-habit-icons'},h('summary',null,picture(habit.icon), '更换图标 · '+HABIT_ICONS[habit.icon]),
      groups.map(([name,icons])=>h('div',{key:name,className:'cp-habit-icon-group'},h('p',null,name),
        h('div',null,icons.map(icon => h('button',{key:icon,type:'button','aria-pressed':habit.icon===icon,onClick:event=>{
          setIcon(icon); event.currentTarget.closest('details')?.removeAttribute('open')
        }},picture(icon),HABIT_ICONS[icon]))))))
  }
  function HabitSettings() {
    const {config,error} = useHabits()
    const [draft,setDraft] = useState(null)
    const [status,setStatus] = useState('')
    const [busy,setBusy] = useState(false)
    const lastRow = useRef(null)
    const [focusId,setFocusId] = useState('')
    useEffect(()=>{if (focusId && lastRow.current) lastRow.current.querySelector('input')?.focus()},[focusId])
    const current = config && (draft ?? {items:config.items, enabled:config.enabled})
    const update = patch => {setStatus('');setDraft(d=>({...d??current,...patch}))}
    const updateItem = (id,patch) => {setStatus('');setDraft(d=>{const src=d??current;return {...src,items:src.items.map(x=>x.id===id?{...x,...patch}:x)}})}
    async function submit(event) {
      event.preventDefault()
      if (busy || !current) return
      setBusy(true);setStatus('')
      try {
        const now = getWeekStart(Date.now())
        await write(data => configureHabits(data, current, {weekStart:now,nextWeek:addDays(now,7)}))
        setDraft(null)
        setStatus('习惯已保存。可在计划里安排，或在「建立连接」打卡。')
      } catch (failure) {setStatus(failure.message||'没能保存习惯，请重试。')}
      finally {setBusy(false)}
    }
    return h('section',{className:'cp-habit-section', 'aria-label':'辅助习惯目标'},
      h('h2',null,'辅助习惯目标'),
      error ? hint(error) : !current ? hint('正在读取习惯…') :
      h('form',{onSubmit:submit},
        h('label',{className:'cp-habit-toggle'},h('input',{type:'checkbox',checked:current.enabled,onChange:e=>update({enabled:e.target.checked})}),'启用辅助习惯'),
        hint('每项单独打卡，不计入核心创作时长。已有习惯的目标次数下周生效，历史周目标不变。'),
        current.items.map((habit,i)=>h('article',{key:habit.id,ref:focusId===habit.id?lastRow:null,className:'cp-habit-settings-row'},
          h('div',{className:'cp-habit-fields'},
            h('label',null,'习惯名称',h('input',{type:'text',required:true,maxLength:24,placeholder:'例如：散步',value:habit.name,onChange:e=>updateItem(habit.id,{name:e.target.value}),'aria-label':'习惯名称 '+(i+1)})),
            h('label',null,'每周次数',h('input',{type:'number',required:true,min:1,max:99,value:habit.count,onChange:e=>updateItem(habit.id,{count:e.target.value===''?'':Number(e.target.value)}),'aria-label':'每周次数 '+(i+1)}))),
          iconPicker(habit,icon=>updateItem(habit.id,{icon})),
          button(habit.active?'停用':'恢复',{onClick:()=>updateItem(habit.id,{active:!habit.active}),'aria-label':(habit.active?'停用 ':'恢复 ')+(habit.name||('习惯 '+(i+1)))}))),
        h('div',{className:'cp-habit-actions'},
          button('添加习惯',{onClick:()=>{
            const id=idFor('habit:')
            update({items:[...current.items,{id,name:'',icon:'general',count:1,active:true}]});setFocusId(id)
          }}),
          h('button',{type:'submit',className:'cp-habit-button cp-habit-primary',disabled:busy||!draft},busy?'保存中…':'保存习惯目标'),
          draft ? button('取消修改',{disabled:busy,onClick:()=>{setDraft(null);setStatus('');setFocusId('')}}) : null),
        h('p',{role:'status',className:'cp-habit-hint'},status || (draft?'有改动尚未保存。':''))))
  }
  function HabitConnectionLabel() {
    const {config}=useHabits()
    return habitConnectionLabel(config)
  }
  function HabitCheckIns({sessions=[],plannedIds=[],onGymCheckIn,onOpenGym,onManageHabits,showGym=true}) {
    const {config,error} = useHabits()
    const [expanded,setExpanded] = useState(false)
    const [status,setStatus] = useState('')
    const [busy,setBusy] = useState(false)
    const [ownUndo,setOwnUndo] = useState('')
    if (error) return hint(error)
    if (!config) return hint('正在读取习惯…')
    const today = toDateKey(Date.now())
    const items = activeHabitItems(config).filter(x=>showGym||x.id!==GYM_HABIT_ID)
    const heading = habitConnectionLabel(config,items)
    const pendingUndo = ownUndo && config.checkins.some(row=>row.id===ownUndo)
    const activeGym = !!(onGymCheckIn || onOpenGym)
    async function record(habit) {
      if (busy) return
      setBusy(true)
      try {
        if (usesNativeGym(habit)) {
          if (onGymCheckIn) {await onGymCheckIn();setStatus('已记录「'+habit.name+'」1 次。')}
          else if(onOpenGym) onOpenGym()
        } else {
          const now = Date.now(), id = idFor('checkin:')
          await write(data=>addHabitCheckIn(data,habit.id,toDateKey(now),now,id))
          setOwnUndo(id);setStatus('已记录「'+habit.name+'」1 次。')
        }
      } catch (failure) {setStatus(failure.message||'打卡失败，请重试。')}
      finally {setBusy(false)}
    }
    return h('section',{className:'cp-habit-section', 'aria-label':heading},
      h('h2',null,heading),
      !items.length ? hint('没有可打卡的习惯。可在「我的目标」启用或添加。') :
      h('div',{className:'cp-habit-grid'},(expanded?items:items.slice(0,4)).map(item=>{
        const count=countHabit(config,item.id,today,today,sessions)
        const label=usesNativeGym(item)&&onOpenGym&&!onGymCheckIn?'去健身打卡':count?'再记一次':'打卡'
        return h('article',{key:item.id,className:'cp-habit-card'},
          h('strong',null,picture(item.icon),item.name),
          h('small',null,(plannedIds.includes(item.id)?'今天有计划 · ':'')+(count?'今天已记 '+count+' 次':'今天未打卡')),
          !usesNativeGym(item) || activeGym ? button(label,{onClick:()=>record(item),'aria-label':label+'：'+item.name,disabled:busy,className:'cp-habit-button '+(count?'':'cp-habit-primary')}) : hint('用原有健身入口打卡。'))
      })),
      h('div',{className:'cp-habit-actions'},
        items.length>4 ? button(expanded?'收起其他习惯':'查看全部习惯（'+items.length+' 项）',{onClick:()=>setExpanded(x=>!x),'aria-expanded':expanded}) : null,
        pendingUndo ? button('撤销上次打卡',{disabled:busy,onClick:async()=>{
          setBusy(true)
          try {await write(data=>({...data,checkins:data.checkins.filter(x=>x.id!==ownUndo)}));setOwnUndo('');setStatus('已撤销上次打卡。')}
          catch {setStatus('没能撤销，请重试。')}
          finally {setBusy(false)}
        }}) : null,
        onManageHabits ? button('管理习惯',{onClick:onManageHabits}) : null),
      h('p',{role:'status',className:'cp-habit-hint'},status))
  }

  function HabitRecentRecords({sessions=[],renderSession,limit=12}) {
    const {config,error}=useHabits()
    const [status,setStatus]=useState('')
    const [pendingID,setPendingID]=useState('')
    const rows=recentConnectionRows({config,sessions,limit})
    async function remove(id) {
      if (pendingID || !globalThis.confirm?.('确定删除这条记录吗？此操作不能撤销。')) return
      setPendingID(id)
      setStatus('')
      try {
        await write(data=>({...data,checkins:data.checkins.filter(row=>row.id!==id)}))
        setStatus('已删除这条习惯记录。')
      } catch {setStatus('没能删除记录，请重试。')}
      finally {setPendingID('')}
    }
    if (!rows.length) return h('p',{className:'empty-copy'},error||'还没有记录，先从今天的一小步开始。')
    return h(React.Fragment,null,rows.map(({kind,key,record})=>{
      if (kind==='session') return h(React.Fragment,{key},renderSession?.(record))
      return h('div',{className:'record-row cp-habit-record-row',key},
        h('div',{className:'session-line'},
          h('span',{className:'session-type-art','aria-hidden':true},picture(record.icon)),
          h('span',{className:'session-date'},record.dateKey.slice(5)),
          h('div',null,h('b',null,record.name),h('small',null,'习惯打卡')),
          h('strong',null,'已打卡')),
        h('div',{className:'record-actions'},
          h('button',{type:'button',className:'delete-button',disabled:!!pendingID,
            'aria-label':'删除'+record.name+'打卡',onClick:()=>void remove(record.id)},'删除')))
    }),h('p',{className:'cp-habit-hint',role:'status'},status))
  }
  function HabitPlanEditor({value=[],onChange}) {
    const {config,error} = useHabits()
    if (error) return hint(error)
    if (!config) return null
    const items = config.enabled ? config.items.filter(x=>x.active) : []
    return h('section',{className:'cp-habit-plan', 'aria-label':'这一天想做的习惯'},
      h('h3',null,'这一天想做的习惯 ',h('small',null,'已选 '+items.filter(x=>value.includes(x.id)).length+' 项')),
      hint('可同时安排多个。安排不等于打卡。'),
      items.length ? h('div',{className:'cp-habit-grid'},items.map(item=>h('button',{
        key:item.id,type:'button',className:'cp-habit-button cp-habit-plan-choice','aria-pressed':value.includes(item.id),
        onClick:()=>onChange(value.includes(item.id)?value.filter(id=>id!==item.id):[...value,item.id])
      },picture(item.icon),item.name))) : hint('可在「我的目标」启用或添加习惯。'))
  }
  function HabitPlanIcons({ids=[]}) {
    const {config} = useHabits()
    if (!config?.enabled) return null
    const items=config.items.filter(x=>x.active&&ids.includes(x.id))
    if (!items.length) return null
    return h('span',{className:'cp-habit-day-icons','aria-label':'计划习惯：'+items.map(x=>x.name).join('、')},
      items.slice(0,2).map(x=>h('span',{key:x.id,title:x.name},picture(x.icon))),
      items.length>2?h('small',null,'+'+(items.length-2)):null)
  }
  function HomeHabitMetrics({weekStart,sessions,Metric,gymIcon}) {
    const {config} = useHabits()
    if (!config) return null
    const data = config
    const version = habitViewForWeek(data,weekStart,getWeekStart(Date.now()))
    const end = addDays(weekStart,6)
    if (!version.enabled) return null
    return version.items.filter(item=>item.active).map(item=>{
      const count=countHabit(data,item.id,weekStart,end,sessions)
      const nativeGym=item.id===GYM_HABIT_ID&&item.icon==='gym'&&gymIcon
      return h(Metric,{key:item.id,icon:nativeGym?gymIcon:picture(item.icon),
        label:item.name,value:count+'次',progress:count/item.count,tone:'green'})
    })
  }
  function reviewSelection(config, {weekStart,periodStart,periodEnd,sessions=[]}) {
    const currentWeek=getWeekStart(Date.now())
    const start=periodStart??weekStart??currentWeek, end=periodEnd??addDays(start,6)
    const range=!!(periodStart&&periodEnd&&periodEnd!==addDays(start,6))
    return {start,end,range,...selectHabitReview(config,{start,end,range,currentWeek,currentWeekEnd:addDays(currentWeek,6),sessions})}
  }
  function HabitReviewOrbit({weekStart,periodStart,periodEnd,sessions=[],Metric,gymImage}) {
    const {config}=useHabits()
    if (!config || !Metric) return null
    const {start,end,range,primary}=reviewSelection(config,{weekStart,periodStart,periodEnd,sessions})
    if (!primary) return null
    const total=countHabit(config,primary.id,start,end,sessions)
    return h(Metric,{
      className:'orbit-three',label:primary.name,
      value:total+(range?' 次':' / '+primary.count+' 次'),
      imageUrl:primary.id===GYM_HABIT_ID&&primary.icon==='gym'&&gymImage ? gymImage : habitAsset(primary.icon)
    })
  }
  function HabitProgress({weekStart,periodStart,periodEnd,sessions=[],includeGym=true,excludePrimary=false}) {
    const {config} = useHabits()
    if (!config) return null
    const {start,end,range,primary,items}=reviewSelection(config,{weekStart,periodStart,periodEnd,sessions})
    const shown=items.filter(item=>(includeGym||item.id!==GYM_HABIT_ID)&&(!excludePrimary||item.id!==primary?.id))
    if (!shown.length) return null
    return h('section',{className:'cp-habit-section cp-habit-progress', 'aria-label':'习惯进度'},
      h('h2',null,range?'期间习惯记录':'本周习惯'),
      h('ul',null,shown.map(item=>{
        const count=countHabit(config,item.id,start,end,sessions)
        return h('li',{key:item.id},h('span',null,picture(item.icon),item.name),h('strong',null,count+(range?' 次':' / '+item.count+' 次')))
      })))
  }
  return {HabitSettings,HabitConnectionLabel,HabitCheckIns,HabitRecentRecords,HabitPlanEditor,HabitPlanIcons,HabitProgress,HabitReviewOrbit,HomeHabitMetrics,useHabits}
}
