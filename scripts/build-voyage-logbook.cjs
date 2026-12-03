const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const [formal, test]=process.argv.slice(2).map(p=>path.resolve(p));
const ts = require(process.env.VOYAGE_TYPESCRIPT || 'typescript'), acorn=require(formal+'/node_modules/acorn');
const entry='index-D-DRSgVZ.js';
const assets=test+'/assets/';
const app=fs.readFileSync(formal+'/src/App.tsx','utf8');
function one(text,from,to) { const at=text.indexOf(from); if(at<0||at!==text.lastIndexOf(from)) throw Error('Unexpected patch target '+from); return text.slice(0,at)+to+text.slice(at+from.length); }
let source=app.slice(app.indexOf('const REVIEW_PERIOD_COPY'),app.indexOf('function CumulativeReview'));
source=one(source,'const previousWeekReview = useAppStore((state) => state.previousWeekReview)', 'const goals = useAppStore((state) => state.goals)');
source=one(source,'const weekStart = getWeekStart(Date.now())','const weekStart = getWeekStart(Date.now())\n const [previousWeekReview,setPreviousWeekReview] = useState(null)\n useEffect(() => { let active=true; getWeekReview(addDays(weekStart,-7)).then(value=>{if(active)setPreviousWeekReview(value??null)},()=>{if(active)setPreviousWeekReview(null)}); return ()=>{active=false} },[weekStart,review])\n const weeklyTarget = goalsForWeek(goals,weekStart)');
source=one(source,'summarizeWeek(sessions, weekStart)','summarizeWeek(sessions, weekStart, goals)');
source=one(source,"allInPeriod.filter((session) => session.type !== '健身')",'allInPeriod.filter(isCreativeSession)\n const otherInPeriod = allInPeriod.filter(session => !isCreativeSession(session) && session.durationMinutes > 0)');
source=one(source,"?.name ?? '未归属项目'","?.name ?? session.projectName ?? '未归属项目'");
source=one(source,'passingWeekStreak(sessions, weekStart)','passingWeekStreak(sessions, weekStart, goals)');
source=one(source,'firstMissedCreativeSlot(weekPlan, weeklySummary.nodeDateKeys)','firstMissedCreativeSlot(currentPlan(weekPlan, weekStart), weeklySummary.nodeDateKeys)');
source=one(source,'本周目标：4 个创作节点 ＋ 14 小时','本周目标：{weeklyTarget.nodes} 个创作节点 ＋ {formatMinutes(weeklyTarget.minutes)}');
source=one(source,'${periodSummary.nodeCount} / 4','${periodSummary.nodeCount} / ${weeklyTarget.nodes}');
source=one(source,'<ReviewTimeBreakdown items={byType} />','<ReviewTimeBreakdown items={byType} sessions={creativeInPeriod} />\n {otherInPeriod.length > 0 && <ReviewTimeBreakdown items={groupMinutes(otherInPeriod,(session)=>session.type)} sessions={otherInPeriod} other />}');
source=one(source,'countPassingWeeks(sessions)','countPassingWeeks(sessions, goals)');
source=one(source,'longestPassingWeekStreak(sessions)','longestPassingWeekStreak(sessions, goals)');
const artwork={};const widths=JSON.parse(fs.readFileSync(formal+'/src/assets/review-logbook/hero-ink-widths.json','utf8'));
for(const name of ['trajectory','time','pilot','reflection','next']){
 const bytes=fs.readFileSync(formal+'/src/assets/review-logbook/hero-ink-'+name+'.webp');
 artwork[name]='data:image/webp;base64,'+bytes.toString('base64');
}
let declarations='const logInkWidths='+JSON.stringify(widths)+';\n';
for(const [name,url] of Object.entries(artwork))declarations+='const logInk'+name[0].toUpperCase()+name.slice(1)+'='+JSON.stringify(url)+';\n';
let tsx=declarations+`
export function createVoyageLogbook(bridge) {
 const {createElement, Fragment, useState, useEffect} = bridge.React;
 const { useAppStore, getWeekReview, addDays, goalsForWeek, isCreativeSession, currentPlan, toDateKey, automaticReviewKind, getReviewPeriod, getWeekStart, summarizeWeek, summarizePeriod, sessionsInPeriod, groupMinutes, passingWeekStreak, mostProductiveSlot, firstMissedCreativeSlot, reviewAsset, ReviewOrbitMetric, formatMinutes, ReviewTimeBreakdown, ReviewProjectBreakdown, SessionLine, CumulativeReview, countPassingWeeks, longestPassingWeekStreak, DataSafetyCard } = bridge;
 const previousReviewPeriod = (period) => getReviewPeriod(period.kind, addDays(period.start,-1));
 `+source+' return ReviewPage;\n}';
const compiled=ts.transpileModule(tsx,{reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.React,jsxFactory:'createElement',jsxFragmentFactory:'Fragment'}});
if(compiled.diagnostics?.length)throw Error(JSON.stringify(compiled.diagnostics));
let css=['review-logbook.css','custom-copy-layout.css'].map(f=>fs.readFileSync(formal+'/src/'+f,'utf8')).join('\n');
let js=fs.readFileSync(assets+entry,'utf8');
const ast=acorn.parse(js,{sourceType:'module',ecmaVersion:'latest'});
const review=ast.body.find(n=>n.type==='FunctionDeclaration'&&n.id.name==='Ft');
if(!review||!js.slice(review.start,review.end).includes('review-hero-v2'))throw Error('Wrong legacy review component');
for(const name of ['Bt','Vt','Gt','It','Ot','Ht','Ut','Wt','Lt','H','A','j','ct','fe','he','me','ge','pe','N','C','b','x','St']){
 if(!ast.body.some(n=>n.type==='FunctionDeclaration'&&n.id.name===name))throw Error('Missing expected legacy binding '+name);
}
const moduleName='voyage-logbook-'+hash(compiled.outputText)+'.js', styles='voyage-logbook-'+hash(css)+'.css';
const wrapper=`let voyageLog;function Ft(){voyageLog??=createVoyageLogbook({React:_,useAppStore:L,getWeekReview:e=>P.weekReviews.get(e),addDays:x,goalsForWeek:A,isCreativeSession:j,currentPlan:ct,toDateKey:b,automaticReviewKind:N,getReviewPeriod:pe,getWeekStart:C,summarizeWeek:fe,summarizePeriod:he,sessionsInPeriod:me,groupMinutes:Lt,passingWeekStreak:ge,mostProductiveSlot:Ut,firstMissedCreativeSlot:Wt,reviewAsset:mt,ReviewOrbitMetric:H,formatMinutes:St,ReviewTimeBreakdown:Bt,ReviewProjectBreakdown:Vt,SessionLine:Gt,CumulativeReview:It,countPassingWeeks:Ht,longestPassingWeekStreak:_e,DataSafetyCard:Ot});return(0,R.jsx)(voyageLog,{})}`;
js='import {createVoyageLogbook} from "./'+moduleName+'";\n'+js.slice(0,review.start)+wrapper+js.slice(review.end);
js=one(js,'id:`review`,label:`复盘`','id:`review`,label:`航行日志`');
acorn.parse(js,{sourceType:'module',ecmaVersion:'latest'});
const newEntry='index-voyage-'+hash(js)+'.js';
fs.writeFileSync(assets+moduleName,compiled.outputText);
fs.writeFileSync(assets+styles,css);
fs.writeFileSync(assets+newEntry,js);
const index=test+'/index.html'; let html=fs.readFileSync(index,'utf8');
html=one(html,entry,newEntry);
html=one(html,'</head>','<link rel="stylesheet" href="./assets/'+styles+'">\n</head>');
fs.writeFileSync(index,html);
console.log({newEntry,moduleName,styles});
function hash(s){return crypto.createHash('sha256').update(s).digest('hex').slice(0,9);}
