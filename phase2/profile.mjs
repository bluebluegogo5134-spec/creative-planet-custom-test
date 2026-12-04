export const PROFILE_KEY = 'phase2.personalProfile';
export const DEFAULT_QUOTE = '慢一点，也没关系\n但不要离自己的星球太远';
const DEFAULT_PROFILE = Object.freeze({nick:'', quote:''});
const HOME_ART = new URL('../assets/home-hero-warm-B-JWFyV4.webp', import.meta.url).href;
const SIGNATURE = new URL('./assets/author-inscription.webp', import.meta.url).href;
const SIGNATURE_TEXT = '给所爱之事，留一点时间。止住风尘 赠';
const quoteID = (value) => value.replace(/[\s，。,.！!]/gu, '');
const truncate = (s,n) => Array.from(s).slice(0,n).join('');
const trim = (s,n) => truncate(typeof s === 'string' ? s.trim() : '', n);
export function normalizeProfile(value) {
  const quote = trim(value?.quote, 36);
  return {nick: trim(value?.nick, 24), quote: quoteID(quote) === quoteID(DEFAULT_QUOTE) ? '' : quote};
}
export function quotePlacement(value) {
  const {quote} = normalizeProfile({quote:value});
  if (!quote) return 'original';
  let count = 0;
  let rows = 0;
  for (const line of quote.split('\n')) {
    const width = Array.from(line).reduce((total,c) => total + (/^[\x20-\x7e]$/.test(c) ? .55 : 1), 0);
    count += width;
    rows += Math.max(1,Math.ceil(width / 7));
  }
  return count > 18 || rows > 3 ? 'under' : 'hero';
}

export function createProfile({React, db}) {
  const {createElement:h, Fragment, useId, useEffect, useState, useSyncExternalStore} = React;
  let serial = 0;
  let snapshot = Object.freeze({ready:false, error:false, ...DEFAULT_PROFILE});
  let pendingLoad;
  const listeners = new Set();
  const publish = (next) => {
    snapshot = Object.freeze(next);
    listeners.forEach((listener) => listener());
  };
  const read = () => snapshot;
  const subscribe = (cb) => {listeners.add(cb); return () => listeners.delete(cb);};
  function invalidateProfile() {
    const token = ++serial;
    pendingLoad = db.appState.get(PROFILE_KEY).then(
      (row) => { if(token === serial) publish({ready:true,error:false,...normalizeProfile(row?.value)}); },
      () => { if(token === serial) publish({ready:true,error:true,nick:snapshot.nick,quote:snapshot.quote}); }
    ).finally(() => { if(token === serial) pendingLoad = undefined; });
    return pendingLoad;
  }
  function useProfile() {
    const saved = useSyncExternalStore(subscribe, read, read);
    useEffect(() => { if (!snapshot.ready && !pendingLoad) void invalidateProfile(); }, []);
    return saved;
  }
  async function writeProfile(profile) {
    const next = normalizeProfile(profile);
    await db.appState.put({key:PROFILE_KEY,value:next});
    ++serial;
    pendingLoad = undefined;
    publish({ready:true,error:false,...next});
    return next;
  }
  function Quote({profile, fallback}) {
    const mode = quotePlacement(profile.quote);
    if (mode === 'original') return fallback ?? null;
    if (mode === 'under') return null;
    return h('h1',{className:'p2-profile-ink p2-profile-hero-ink'},profile.quote);
  }
  function ProfileHeroCopy({fallback}) {
    return h(Quote,{profile:useProfile(),fallback});
  }
  function Under({profile}) {
    const hasLong = quotePlacement(profile.quote) === 'under';
    if (!profile.nick && !hasLong) return null;
    return h('div',{className:'p2-profile-under'},
      profile.nick && h('p',{className:'p2-profile-greeting'},
        h('span',{className:'p2-profile-star','aria-hidden':true},'✦'),
        h('span',null,profile.nick,'，欢迎回来。')),
      hasLong && h('p',{className:'p2-profile-ink p2-profile-long'},profile.quote));
  }
  function ProfileAfterHero() { return h(Under,{profile:useProfile()}); }
  function ProfileSignature() {
    return h('footer',{className:'p2-profile-signature'},
      h('span',{className:'p2-profile-signature-mark','aria-hidden':true},'✧'),
      h('img',{src:SIGNATURE,width:960,height:242,alt:SIGNATURE_TEXT,loading:'lazy',decoding:'async'}));
  }
  function Sample({profile}) {
    return h(Fragment,null,
      h('header',{className:'home-hero warm-home-hero p2-profile-preview-hero',style:{backgroundImage:`url("${HOME_ART}")`}},
        h('div',{className:'hero-copy'},
          h('span',null,'创作星球'),
          h(Quote,{profile,fallback:h('h1',{className:'home-art-title','aria-label':DEFAULT_QUOTE},h('span',null,DEFAULT_QUOTE))}))),
      h(Under,{profile}));
  }
  function ProfileSettings() {
    const saved = useProfile();
    const [draft,setDraft] = useState(null);
    const [preview,setPreview] = useState(false);
    const [saving,setSaving] = useState(false);
    const [notice,setNotice] = useState('');
    const nickId = useId();
    const quoteId = useId();
    const baseline = {nick:saved.nick,quote:saved.quote};
    const value = draft ?? baseline;
    const cleaned = normalizeProfile(value);
    const dirty = cleaned.nick !== saved.nick || cleaned.quote !== saved.quote;
    const onEdit = (edit) => { setDraft({...value,...edit}); setNotice(''); };
    async function submit(event) {
      event.preventDefault();
      if (!dirty || saving || saved.error) return;
      setSaving(true);
      try {
        const latest = await writeProfile(value);
        setDraft(latest);
        setNotice('已保存。首页会显示这次改动。');
      } catch { setNotice('没能保存到这个设备，请重试。'); }
      finally { setSaving(false); }
    }
    if (!saved.ready) return h('p',{role:'status'},'正在读取设置…');
    if (saved.error) return h('div',{className:'p2-profile-fields'},
      h('p',{role:'alert'},'暂时无法读取本地设置。'),
      h('button',{type:'button',onClick:invalidateProfile},'重新读取'));
    if (preview) return h('section',{className:'p2-profile-preview','aria-label':'未保存的首页预览'},
      h('div',{className:'p2-profile-actions'},
        h('button',{type:'button',className:'p2-profile-button',onClick:()=>setPreview(false)},'返回编辑'),
        h('p',{className:'p2-profile-hint'},'首页预览 · 不会保存改动')),
      h(Sample,{profile:cleaned}));
    return h('section',{className:'p2-profile-settings','aria-label':'我的星球设置'},
      h('form',{className:'p2-profile-fields',onSubmit:submit},
        h('label',{htmlFor:nickId},'昵称（可选）'),
        h('input',{id:nickId,type:'text',autoComplete:'nickname',maxLength:24,value:value.nick,disabled:saving,onChange:(e)=>onEdit({nick:e.target.value})}),
        h('label',{htmlFor:quoteId},'首页题字'),
        h('textarea',{id:quoteId,rows:3,maxLength:36,value:value.quote,placeholder:'留空即显示原题字',disabled:saving,onChange:(e)=>onEdit({quote:e.target.value})}),
        h('div',{className:'p2-profile-sample'},
          h('span',null,'改写题字后的字样'),
          h('p',{className:'p2-profile-ink'},'留一点时间给自己。')),
        h('p',{className:'p2-profile-hint'},'留空即用原手绘。长题字和欢迎语会放在插画下。'),
        h('div',{className:'p2-profile-actions'},
          h('button',{type:'submit',className:'p2-profile-button p2-profile-primary',disabled:saving||!dirty},saving?'正在保存…':'保存设置'),
          h('button',{type:'button',className:'p2-profile-button',disabled:saving,onClick:()=>setPreview(true)},'预览首页'),
          h('button',{type:'button',className:'p2-profile-button',disabled:saving||!value.quote,onClick:()=>onEdit({quote:''})},'换回原题字')),
        h('p',{className:'p2-profile-hint p2-profile-status',role:'status'},notice||(dirty?'有改动尚未保存。':'没有未保存的改动。'))),
      h('aside',{className:'p2-profile-inline-preview','aria-label':'效果预览'},
        h('p',{className:'p2-profile-hint'},'效果预览'),
        h(Sample,{profile:cleaned})));
  }
  return {ProfileSettings,ProfileHeroCopy,ProfileAfterHero,ProfileSignature,invalidateProfile};
}
