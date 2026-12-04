export function createSettingsShell({React, profile, habits, configuration}) {
  const {createElement:h,useState}=React;
  return function SettingsPage({back}) {
    const [tab,setTab]=useState('');
    const sections=[
      ['planet','我的星球','昵称与首页题字'],
      ['goals','我的目标','每周创作目标与习惯'],
      ['activities','创作类型','活动名称、图标与统计方式'],
    ];
    const heading=sections.find(([id])=>id===tab)?.[1]||'设置';
    return h('section',{className:'content-stack phase2-settings','aria-label':'个人设置'},
      h('header',{className:'card phase2-settings-head'},
        h('button',{type:'button',className:'text-button',onClick:()=>tab?setTab(''):back()},tab?'返回设置':'返回首页'),
        h('p',{className:'eyebrow'},'星球手记'),
        h('h1',null,heading),
        !tab&&h('p',{className:'phase2-settings-notice'},'test 版 · 数据独立，不影响正式版')),
      !tab?h('div',{className:'phase2-settings-menu'},sections.map(([id,title,detail])=>
        h('button',{key:id,type:'button',className:'card',onClick:()=>setTab(id)},
          h('b',null,title),h('span',null,detail)))):null,
      tab==='planet'?h(profile.ProfileSettings):null,
      tab==='goals'?h(React.Fragment,null,h(configuration.CoreGoalsSettings),h(habits.HabitSettings)):null,
      tab==='activities'?h(configuration.ActivityCatalogSettings):null);
  }
}
