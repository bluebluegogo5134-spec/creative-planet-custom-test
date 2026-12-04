export const BASE_CORE_GOAL = Object.freeze({
  effectiveWeek: '0000-01-01', nodes: 4, minutes: 840, days: 3,
  minutesEnabled: true, nodesEnabled: true, daysEnabled: false,
});

export function resolveCoreTarget(goals, week) {
  let target = BASE_CORE_GOAL;
  for (const entry of goals ?? []) {
    if (typeof entry?.effectiveWeek === 'string' && entry.effectiveWeek <= week && entry.effectiveWeek >= target.effectiveWeek) target = entry;
  }
  return {
    ...BASE_CORE_GOAL, ...target,
    minutesEnabled: target.minutesEnabled !== false,
    nodesEnabled: target.nodesEnabled !== false,
    daysEnabled: target.daysEnabled === true,
    days: Number.isInteger(target.days) && target.days >= 1 && target.days <= 7 ? target.days : BASE_CORE_GOAL.days,
  };
}

// Settings describe the whole week, not separate weekday/weekend quotas.
export function weeklyPlanCopy(target) {
  const lines = [
    target.nodesEnabled && `每周 ${target.nodes} 次连接`,
    target.minutesEnabled && `留出 ${target.minutes / 60} 小时`,
    target.daysEnabled && `创作 ${target.days} 天`,
  ].filter(Boolean);
  const scheduling = '工作日和周末怎么分，由你安排。';
  const unscheduled = '临时计划外创作也会如实计入实际节点。';
  return {
    title: lines.join(' · ') || '按自己的节奏安排',
    description: `${scheduling}${target.nodesEnabled ? unscheduled : '计划外的创作也可以照常记录。'}`,
  };
}

export function summarizeCoreWeek(sessions, week, goals, { isCreativeSession, addDays }) {
  const target = resolveCoreTarget(goals, week);
  const weekEnd = addDays(week, 7);
  const minutesByDay = new Map();
  let creativeMinutes = 0, gymCount = 0;
  for (const session of sessions) {
    if (session.dateKey < week || session.dateKey >= weekEnd) continue;
    if (session.activityId === 'builtin:健身' || (!session.activityId && session.type === '健身')) gymCount++;
    if (!isCreativeSession(session)) continue;
    minutesByDay.set(session.dateKey, (minutesByDay.get(session.dateKey) ?? 0) + session.durationMinutes);
    creativeMinutes += session.durationMinutes;
  }
  const nodeDateKeys = [...minutesByDay].filter(([, mins]) => mins >= 30).map(([key]) => key).sort();
  const nodeCount = nodeDateKeys.length;
  const creativeDays = minutesByDay.size;
  const active = target.minutesEnabled || target.nodesEnabled || target.daysEnabled;
  const passed = Boolean(active && (!target.nodesEnabled || nodeCount >= target.nodes)
    && (!target.minutesEnabled || creativeMinutes >= target.minutes)
    && (!target.daysEnabled || creativeDays >= target.days));
  return { nodeCount, creativeMinutes, gymCount, passed, nodeDateKeys, creativeDays };
}

export function validateNewCoreTarget(draft, effectiveWeek, currentWeek, reviewed) {
  if (effectiveWeek < currentWeek || (effectiveWeek === currentWeek && reviewed)) throw new Error('本周复盘已保存，请从下周开始。');
  const hours = draft.hours === '' ? NaN : Number(draft.hours);
  const nodes = draft.nodes === '' ? NaN : Number(draft.nodes);
  const days = draft.days === '' ? NaN : Number(draft.days);
  if (!Number.isFinite(hours) || hours < .5 || hours > 168 || !Number.isInteger(hours * 2))
    throw new Error('每周创作时长须为 0.5 至 168 小时，以半小时为单位。');
  if (!Number.isInteger(nodes) || nodes < 1 || nodes > 7) throw new Error('每周创作节点须为 1 至 7 个。');
  if (!Number.isInteger(days) || days < 1 || days > 7) throw new Error('每周创作天数须为 1 至 7 天。');
  return { effectiveWeek, minutes: hours * 60, nodes, days,
    minutesEnabled: !!draft.minutesEnabled, nodesEnabled: !!draft.nodesEnabled, daysEnabled: !!draft.daysEnabled };
}

const ICONS = [
  ['feather','鹅毛笔'], ['book','书本'], ['star','星星'], ['planet','星球'],
  ['comet','彗星'], ['clock','时钟'], ['gym','健身'], ['mic','采访'],
  ['camera','拍摄'], ['film','剪辑'], ['research','研究'], ['brush','绘画'], ['scissors','手作'],
];
const RESERVED = new Set(['健身','不分类']);
const GYM_ID = 'builtin:健身';
export const isCatalogEntry = row => row.id !== GYM_ID && !row.deleted;

export function editCatalogRow(rows, draft) {
  const name = draft.name.trim();
  if (!name || name.length > 16 || RESERVED.has(name)) throw new Error('请填写 1 至 16 字的活动名称；「健身」和「不分类」为系统选项。');
  if (rows.some(row => !row.deleted && row.id !== draft.id && row.name.trim() === name)) throw new Error('已有同名创作类型。');
  const prior = rows.find(row => row.id === draft.id);
  const countsAsGoal = draft.countsAsGoal !== false;
  const countPolicyExplicit = !!draft.countPolicyExplicit || (!!prior && (prior.countsAsGoal !== false) !== countsAsGoal) || (!prior && !countsAsGoal);
  const row = { ...draft, name, active: true, deleted: false, countsAsGoal, countPolicyExplicit };
  return prior ? rows.map(a => a.id === row.id ? row : a) : [...rows,row];
}

// New-entry statistics read the current policy. Existing sessions retain their saved snapshot.
export function setCatalogCountPolicy(rows, id, countsAsGoal) {
  return rows.map(row => row.id === id && isCatalogEntry(row)
    ? {...row, countsAsGoal: Boolean(countsAsGoal), countPolicyExplicit:true}
    : row);
}

export function moveCatalogRow(rows, id, delta) {
  const activeIndices = rows.flatMap((row, i) => isCatalogEntry(row) ? [i] : []);
  const from = activeIndices.findIndex(i => rows[i].id === id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= activeIndices.length) return rows;
  const out = [...rows];
  const i = activeIndices[from], j = activeIndices[to];
  [out[i],out[j]] = [out[j],out[i]];
  return out;
}

export function removeCatalogRow(rows, id) {
  return rows.map(row => row.id === id && isCatalogEntry(row) ? { ...row, active:false, deleted:true } : row);
}

export function createActivitiesGoals({ React, store, db, getWeekStart, addDays, activityIcon }) {
  const { createElement: h, useState } = React;
  const btn = (text, onClick, extra = {}) => h('button', { type:'button', className:'secondary-button', onClick, ...extra }, text);
  const status = (notice, error) => (notice || error) && h('p', { className:'muted-copy', role:'status' }, error || notice);
  const pict = (name, className = '') => name && activityIcon ? h(activityIcon, {name,className}) : null;
  const card = (title, ...children) => h('article', { className:'card phase2-core-catalog' }, h('h2', null, title), ...children);
  const actions = (...children) => h('div', {className:'button-row phase2-edit-actions'}, ...children);

  function CoreGoalsSettings(){
    const goals = store(s => s.goals);
    const review = store(s => s.weekReview);
    const busy = store(s => s.busy);
    const current = getWeekStart(Date.now());
    const next = addDays(current,7);
    const [when, setWhen] = useState('next');
    const week = when === 'this' ? current : next;
    const saved = resolveCoreTarget(goals,week);
    const [edits, setEdits] = useState({});
    const [notice, setNotice] = useState('');
    const [error,setError] = useState('');
    const draft = {...saved, hours:saved.minutes / 60,...edits};
    const field = (key,value) => { setEdits(prev=>({...prev,[key]:value})); setError(''); setNotice(''); };
    async function save(){
      try {
        const latestReview = when==='this' && (review || await db?.weekReviews.get(current));
        const snapshot = validateNewCoreTarget(draft,week,current,latestReview);
        await store.getState().saveGoal(snapshot);
        const problem = store.getState().error;
        if(problem) throw new Error(problem);
        setEdits({});setError('');setNotice(`目标已保存，从 ${week} 生效。以前的周不变。`);
      } catch(e){ setError(e.message);setNotice(''); }
    }
    function metric(title, toggle, amount, unit, min, max, step, hint){
      return h('fieldset',{className:'phase2-goal-item'},
        h('legend',null,title),
        h('label',{className:'check-label'},h('input',{type:'checkbox',checked:draft[toggle],onChange:e=>field(toggle,e.target.checked)}),'启用'+title),
        h('label',null,'每周目标（'+unit+'）',h('input',{type:'number',min,max,step,disabled:!draft[toggle],value:draft[amount], onChange:e=>field(amount,e.target.value)})),
        h('p',{className:'muted-copy'},hint));
    }
    return card('核心创作目标',
      h('p',{className:'muted-copy'},'只对启用的项目判断达标。可以保持默认，或只追踪你在意的目标。'),
      metric('创作时长','minutesEnabled','hours','小时',.5,168,.5,'只统计计入创作时长的记录。'),
      metric('创作节点','nodesEnabled','nodes','个',1,7,1,'同一天累计创作至少 30 分钟，点亮一个创作节点。'),
      metric('创作天数','daysEnabled','days','天',1,7,1,'当天有计入创作时长的记录，就算一天。'),
      h('label',null,'生效周',h('select',{value:when,onChange:e=>{ setWhen(e.target.value);setEdits({});setNotice('');setError('');}},
        h('option',{value:'next'},`下周一 · ${next}`),
        h('option',{value:'this',disabled:!!review},review?'本周 · 已保存复盘':`本周 · ${current}`))),
      actions(btn('保存核心目标',()=>void save(),{className:'primary-button',disabled:busy})),
      status(notice,error));
  }

  function ActivityCatalogSettings(){
    const rows = store(s => s.activities);
    const busy = store(s => s.busy);
    const [draft, setDraft] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [notice, setNotice] = useState('');
    const [error, setError] = useState('');
    const visible = rows.filter(isCatalogEntry);
    const selection = draft && (ICONS.find(([key])=>key===draft.icon)?.[1] ?? '未选择');
    function start(row){
      setDeleting(null); setNotice(''); setError('');
      setDraft(row ? {...row, countsAsGoal:row.countsAsGoal !== false} : {id:'activity-'+crypto.randomUUID(),name:'',icon:'feather',countsAsGoal:true,active:true});
    }
    async function commit(next, text){
      setError(''); setNotice('');
      await store.getState().saveActivities(next);
      if(store.getState().error){setError(store.getState().error); return false;}
      setNotice(text); return true;
    }
    async function save(){
      if (!draft) return;
      try {
        if(await commit(editCatalogRow(store.getState().activities, draft), '创作类型已保存。')) setDraft(null);
      } catch(e){setError(e.message);}
    }
    async function toggleSaved(row, checked){
      const next = setCatalogCountPolicy(store.getState().activities, row.id, checked);
      await commit(next, checked ? `以后新增的「${row.name}」记录计入创作时长。` : `以后新增的「${row.name}」记录不计入创作时长。`);
    }
    const output = [
      h('p',{className:'muted-copy'},'这里管理通用创作类型。计时设置只影响以后新增的记录，历史统计不会改变。原来只用于某个项目的分类，仍在项目里管理。'),
      actions(btn('新增活动',()=>start(),{className:'primary-button',disabled:busy})),
      !visible.length && h('p',{className:'muted-copy'},'还没有创作类型。可以随时新增。'),
      ...visible.map((row,index)=>h('section',{key:row.id,className:'phase2-type-entry'},
        h('div',{className:'phase2-type-title'},pict(row.icon),h('strong',null,row.name),
          h('small',{className:'muted-copy'},row.countsAsGoal !== false ? '计入创作时长' : '不计入创作时长')),
        draft?.id!==row.id && h('label',{className:'check-label'},h('input',{
          type:'checkbox',checked:row.countsAsGoal !== false,disabled:busy,
          'aria-label':'计入创作时长 · '+row.name,
          onChange:e=>void toggleSaved(row,e.currentTarget.checked),
        }),'计入创作时长'),
        actions(
          btn('编辑',()=>start(row),{disabled:busy,'aria-label':'编辑 '+row.name}),
          btn('上移',()=>void commit(moveCatalogRow(store.getState().activities,row.id,-1),'顺序已保存。'),{disabled:busy||index===0,'aria-label':'上移 '+row.name}),
          btn('下移',()=>void commit(moveCatalogRow(store.getState().activities,row.id,1),'顺序已保存。'),{disabled:busy||index===visible.length-1,'aria-label':'下移 '+row.name}),
          btn('删除',()=>{setDeleting(row);setDraft(null);setNotice('');setError('');},{disabled:busy,'aria-label':'删除 '+row.name,className:'text-button remove-setting'})),
        deleting?.id===row.id && h('div',{className:'phase2-delete-notice',role:'group','aria-label':'确认删除创作类型'},
          h('p',null,`删除「${row.name}」？它将不再用于新记录，已有记录和历史统计不变。`),
          actions(btn('取消',()=>setDeleting(null)),btn('确认删除',async()=>{
            if(await commit(removeCatalogRow(store.getState().activities,row.id),`已删除「${row.name}」，旧记录仍保留。`)) setDeleting(null);
          },{disabled:busy,className:'secondary-button remove-setting'}))))),
    ];
    const editor = draft && h('div',{className:'phase2-type-entry phase2-type-editor',key:draft.id},
      h('h3',null,rows.some(a=>a.id===draft.id) ? '编辑创作类型' : '新增创作类型'),
      h('label',null,'活动名称',h('input',{autoFocus:true,maxLength:16,value:draft.name,placeholder:'例如：采访',onChange:e=>setDraft({...draft,name:e.target.value})})),
      h('details',{className:'setup-section icon-disclosure'},
        h('summary',null,'更换图标 · '+selection, pict(draft.icon)),
        h('div',{className:'activity-icon-grid'},btn('不使用图标',()=>setDraft({...draft,icon:undefined}),{'aria-pressed':!draft.icon}),
          ...ICONS.map(([key,label])=>h('button',{type:'button',key,'aria-pressed':draft.icon===key,onClick:()=>setDraft({...draft,icon:key})},pict(key),label)))),
      h('label',{className:'check-label'},h('input',{type:'checkbox',checked:draft.countsAsGoal,onChange:e=>{
        const checked=e.currentTarget.checked;
        setDraft(prev=>prev&&({...prev,countsAsGoal:checked}));
      }}),'计入创作时长'),
      actions(btn('取消',()=>{setDraft(null);setError('');}),btn('保存活动',()=>void save(),{className:'primary-button',disabled:busy})));
    return card('创作类型',...(draft?[output[0],editor,...output.slice(2)]:output),status(notice,error));
  }
  return {CoreGoalsSettings, ActivityCatalogSettings};
}
