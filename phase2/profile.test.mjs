import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PROFILE_KEY, DEFAULT_QUOTE, createProfile, normalizeProfile, quotePlacement } from './profile.mjs';

function harness() {
  const rows = new Map();
  const idle = ()=>{};
  const React = {
    createElement:(type,props,...children)=>({type,props:{...props,children}}),
    Fragment:Symbol('fragment'),
    useEffect:idle,
    useId:()=>'id',
    useState:(value)=>[value,idle],
    useSyncExternalStore:(_listen,read)=>read()
  };
  const db={appState:{
    get:async (key) => rows.has(key) ? {key,value:rows.get(key)} : undefined,
    put:async ({key,value})=>{ rows.set(key,value); }
  }};
  const bridge=createProfile({React,db});
  const read=()=>bridge.ProfileHeroCopy({fallback:{approvedOriginalArtwork:true}}).props.profile;
  return {bridge,rows,read};
}
test('preserve approved default artwork and place lengthy text after the Hero',()=>{
  assert.equal(quotePlacement(DEFAULT_QUOTE),'original');
  assert.equal(quotePlacement('慢一点也没关系，但不要离自己的星球太远'),'original');
  assert.equal(quotePlacement('    '),'original');
  assert.equal(quotePlacement('给所爱之事，留一点时间。'),'hero');
  assert.equal(quotePlacement('一颗小行星往前走，翻过山，向海边慢慢走去。很快就到了。'),'under');
  assert.equal(quotePlacement('两\n三\n四\n五'),'under');
});
test('sanitize imported profiles without mutating source records',()=>{
  const raw={nick:' 旅人 ',quote:'  把想做的事，留在今天。  ',ignored:true};
  assert.deepEqual(normalizeProfile(raw),{nick:'旅人',quote:'把想做的事，留在今天。'});
  assert.equal(raw.nick,' 旅人 ');
  assert.equal(Array.from(normalizeProfile({nick:'🌟'.repeat(25)}).nick).length,24);
  assert.deepEqual(normalizeProfile({nick:2,quote:{}}),{nick:'',quote:''});
});
test('reads missing profile and restored profile from existing appState, not localStorage',async()=>{
  const {bridge,rows,read}=harness();
  await bridge.invalidateProfile();
  assert.deepEqual(read(),{ready:true,error:false,nick:'',quote:''});
  rows.set(PROFILE_KEY,{nick:'旅人',quote:'留一点时间。'});
  await bridge.invalidateProfile();
  assert.deepEqual(read(),{ready:true,error:false,nick:'旅人',quote:'留一点时间。'});
  rows.delete(PROFILE_KEY);
  await bridge.invalidateProfile();
  assert.equal(read().quote,'');
});
test('signature accessible text remains the approved words',()=>{
  const {bridge}=harness();
  const {props}=bridge.ProfileSignature();
  assert.equal(props.children[1].props.alt,'给所爱之事，留一点时间。止住风尘 赠');
  assert.match(props.children[1].props.src,/author-inscription\.webp$/);
});
test('preview does not write; explicit save writes normalized profile into appState',async()=>{
  const rows = new Map();
  const slots = [];
  let pointer = 0;
  let uuid = 0;
  const React = {
    createElement:(type,props,...children)=>({type,props:{...props,children}}),
    Fragment:Symbol('fragment'),
    useEffect:()=>{},
    useId:()=>`field-${uuid++}`,
    useState:(initial)=>{
      const i=pointer++;
      if (!(i in slots)) slots[i]=initial;
      return [slots[i],(next)=>{slots[i]=next;}];
    },
    useSyncExternalStore:(_listen,read)=>read()
  };
  const db={appState:{
    get:async (key) => rows.get(key),
    put:async (row)=>{ rows.set(row.key,row); }
  }};
  const bridge=createProfile({React,db});
  await bridge.invalidateProfile();
  const render=()=>{
    pointer=0; uuid=0;
    return bridge.ProfileSettings();
  };
  const find=(node,predicate)=>{
    if (node && typeof node==='object'){
      if (predicate(node)) return node;
      for (const child of node.props?.children??[]){
        const match=find(child,predicate);
        if (match) return match;
      }
    }
  };
  const byType=(node,type)=>find(node,(v)=>v.type===type);
  const button=(node,label)=>find(node,(v)=>v.type==='button'&&v.props.children[0]===label);
  byType(render(),'input').props.onChange({target:{value:' 星球旅人 '}});
  byType(render(),'textarea').props.onChange({target:{value:' 留一点时间。 '}});
  button(render(),'预览首页').props.onClick();
  assert.ok(button(render(),'返回编辑'));
  assert.equal(rows.size,0);
  button(render(),'返回编辑').props.onClick();
  await byType(render(),'form').props.onSubmit({preventDefault(){}});
  assert.deepEqual(rows.get(PROFILE_KEY),{key:PROFILE_KEY,value:{nick:'星球旅人',quote:'留一点时间。'}});
  assert.ok(button(render(),'保存设置').props.disabled);
});
