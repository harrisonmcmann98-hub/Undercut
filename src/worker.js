import {D} from "./prompts.js";

const norm=s=>String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim();
D.forEach(p=>{p.e=p.a.map(l=>{const[n,al,pc]=l.split("|");return{n,p:parseFloat(pc),al:[norm(n),...al.split(",").map(norm)]}})});
const lev=(a,b)=>{const d=[];for(let i=0;i<=a.length;i++)d[i]=[i];for(let j=1;j<=b.length;j++)d[0][j]=j;for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++){d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1)}return d[a.length][b.length]};
function match(p,input){const n=norm(input);if(!n)return null;let b=null,bl=0;for(const e of p.e)for(const a of e.al)if((" "+n+" ").includes(" "+a+" ")&&a.length>bl){b=e;bl=a.length}if(b)return b;let bd=9;for(const e of p.e)for(const a of e.al){if(a.length<5)continue;const d=lev(n,a),lim=a.length>8?2:1;if(d<=lim&&d<bd){bd=d;b=e}}return b}
const pts=pc=>Math.max(3,Math.round(100*(1-Math.sqrt(pc/60))));
const jackpot=p=>[...p.e].sort((a,b)=>a.p-b.p||a.n.localeCompare(b.n))[0];
const PTS=[25,18,15,12,10,8,6,4,2,1],K=40;
function rng(seed){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function pick(seed,c){const r=rng(seed),sh=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};const tr=sh(D.flatMap((p,i)=>p.v&&p.c===c?[i]:[])).slice(0,2),ge=sh(D.flatMap((p,i)=>p.v&&p.c==null?[i]:[])).slice(0,5);return sh([...tr,...ge])}
const ROT=[...new Set(D.filter(p=>p.v&&p.c!=null).map(p=>p.c))].filter(c=>D.filter(p=>p.v&&p.c===c).length>=2).sort((a,b)=>a-b);
const dayNum=d=>Math.floor(Date.parse(d+"T00:00:00Z")/864e5);
const seedOf=s=>[...s].reduce((h,c)=>h*31+c.charCodeAt(0)|0,7);
const ukDate=()=>new Date().toLocaleDateString("en-CA",{timeZone:"Europe/London"});
const J=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
const clean=(s,n)=>String(s||"").replace(/[<>&"'`]/g,"").trim().slice(0,n);
const dev=d=>typeof d==="string"&&d.length>=8&&d.length<=64;
const dailyIds=date=>{const c=ROT[dayNum(date)%ROT.length];return{c,ids:pick(seedOf(date),c)}};
const locked=()=>J({error:"daily_locked",locked:true},409);

function hideJackpotForDate(review,date,today){
 const out=JSON.parse(JSON.stringify(review));
 out.revealed=date<today;
 out.questions=(out.questions||[]).map(q=>{
  if(q.jackpot&&q.jackpot.found)return q;
  if(q.jackpot){q.jackpot=date<today?{hidden:false,name:q.jackpot.name,score:100}:{hidden:true,score:100};}
  return q;
 });
 return out;
}
async function buildReview(env,device,date,today,saved,attempts){
 const {ids}=dailyIds(date),byPid=Object.fromEntries(attempts.map(a=>[a.pid,a])),questions=[];
 for(const pid of ids){
  const p=D[pid],a=byPid[pid]||{name:null,score:0,answered:0},counts=(await env.DB.prepare("SELECT name,n FROM counts WHERE date=?1 AND pid=?2").bind(date,pid).all()).results||[];
  const cm=Object.fromEntries(counts.map(x=>[x.name,x.n])),total=counts.reduce((n,x)=>n+x.n,0),jack=jackpot(p);
  const alternatives=p.e.filter(e=>e.n!==a.name&&e.n!==jack.n).map(e=>{const pct=(e.p*K+(cm[e.n]||0)*100)/(K+total);return{name:e.n,score:pts(pct),pct:Math.round(pct*10)/10}}).sort((x,y)=>y.score-x.score||x.pct-y.pct).slice(0,3);
  questions.push({pid,q:p.q,answer:a.name||null,score:a.score||0,answered:!!a.answered,alternatives,jackpot:(a.name===jack.n?{hidden:false,name:jack.n,score:100,found:true}:{hidden:true,name:jack.n,score:100})});
 }
 return{date,total:saved.total,pos:saved.pos,fl:!!saved.fl,championshipPts:saved.champ_pts,ids, res:ids.map(id=>(byPid[id]||{}).score||0),questions,revealed:date<today};
}
async function getReview(env,device,date,today){
 const saved=await env.DB.prepare("SELECT result_json FROM race_results WHERE device=?1 AND date=?2").bind(device,date).first();
 if(!saved)return null;
 let review;try{review=JSON.parse(saved.result_json)}catch(e){return null}
 return hideJackpotForDate(review,date,today);
}

export default{async fetch(req,env){const u=new URL(req.url),path=u.pathname;
 // Keep one canonical origin so the same phone/browser identity is used on both hostnames.
 if(u.hostname==="www.undercutgame.co.uk")return Response.redirect("https://undercutgame.co.uk"+u.pathname+u.search,301);
 if(!path.startsWith("/api/"))return env.ASSETS.fetch(req);
 try{
  const date=ukDate();
  if(path==="/api/today"){
   const practice=u.searchParams.has("practice"),device=u.searchParams.get("device");
   const c=practice?ROT[Math.floor(Math.random()*ROT.length)]:ROT[dayNum(date)%ROT.length];
   const ids=practice?pick(Math.floor(Math.random()*1e9),c):pick(seedOf(date),c);
   let completed=false,progress=[];
   if(!practice&&dev(device)){
    completed=!!(await env.DB.prepare("SELECT 1 FROM race_results WHERE device=?1 AND date=?2").bind(device,date).first());
    if(!completed)progress=(await env.DB.prepare("SELECT pid,name,score,pct,answered FROM daily_attempts WHERE device=?1 AND date=?2").bind(device,date).all()).results||[];
   }
   return J({date,c,ids,qs:ids.map(i=>D[i].q),tk:ids.map(i=>D[i].c===c),completed,progress});
  }
  if(path==="/api/review"){
   const device=u.searchParams.get("device"),d=u.searchParams.get("date")||date;
   if(!dev(device)||!/^\d{4}-\d{2}-\d{2}$/.test(d)||d>date)return J({error:"not_found"},404);
   const review=await getReview(env,device,d,date);return review?J(review):J({error:"not_found"},404);
  }
  if(path==="/api/board"){
   const me=u.searchParams.get("device"),y=date.slice(0,4)+"-01-01";
   const ps=(await env.DB.prepare("SELECT device,name,team FROM players").all()).results||[];
   const ds=(await env.DB.prepare("SELECT device,date,pts FROM daily WHERE date>=?1").bind(y).all()).results||[];
   const days={};ds.forEach(r=>{(days[r.device]=days[r.device]||{})[r.date]=r.pts});
   return J({rows:ps.filter(p=>days[p.device]).map((p,i)=>({id:p.device===me?"me":"p"+i,doc:{name:p.name,team:p.team,days:days[p.device]}}))});
  }
  if(req.method!=="POST")return J({error:"not found"},404);
  const b=await req.json();
  if(path==="/api/check"){
   const p=D[+b.pid];if(!p)return J({ok:false},400);
   const daily=b.date===date&&dev(b.device);
   if(daily){
    const {ids}=dailyIds(date);if(!ids.includes(+b.pid))return J({error:"invalid_prompt"},400);
    if(await env.DB.prepare("SELECT 1 FROM race_results WHERE device=?1 AND date=?2").bind(b.device,date).first())return locked();
    const prior=await env.DB.prepare("SELECT name,score,pct,answered FROM daily_attempts WHERE device=?1 AND date=?2 AND pid=?3").bind(b.device,date,b.pid).first();
    if(prior&&prior.answered)return J({ok:true,name:prior.name,pct:prior.pct,score:prior.score,existing:true});
   }
   let m=match(p,String(b.text||"").slice(0,60));if(!m)return J({ok:false});
   let pct=m.p,score=daily&&jackpot(p).n===m.n?100:pts(m.p);
   if(daily){
    const existing=await env.DB.prepare("SELECT name FROM plays WHERE device=?1 AND date=?2 AND pid=?3").bind(b.device,date,b.pid).first();
    if(existing){m=p.e.find(e=>e.n===existing.name)||m;}
    else{
     const inserted=await env.DB.prepare("INSERT OR IGNORE INTO plays(device,date,pid,name) VALUES(?1,?2,?3,?4)").bind(b.device,date,b.pid,m.n).run();
     if(inserted.meta&&inserted.meta.changes)await env.DB.prepare("INSERT INTO counts(date,pid,name,n) VALUES(?1,?2,?3,1) ON CONFLICT(date,pid,name) DO UPDATE SET n=n+1").bind(date,b.pid,m.n).run();
    }
    const s=await env.DB.prepare("SELECT SUM(n) t,SUM(CASE WHEN name=?3 THEN n END) c FROM counts WHERE date=?1 AND pid=?2").bind(date,b.pid,m.n).first();
    pct=(m.p*K+(s&&s.c||0)*100)/(K+(s&&s.t||0));score=jackpot(p).n===m.n?100:pts(pct);
    await env.DB.prepare("INSERT INTO daily_attempts(device,date,pid,name,score,pct,answered) VALUES(?1,?2,?3,?4,?5,?6,1) ON CONFLICT(device,date,pid) DO UPDATE SET name=?4,score=?5,pct=?6,answered=1").bind(b.device,date,b.pid,m.n,score,Math.round(pct*10)/10).run();
   }
   return J({ok:true,name:m.n,pct:Math.round(pct*10)/10,score});
  }
  if(path==="/api/skip"){
   if(!dev(b.device)||b.date!==date)return J({},400);
   const {ids}=dailyIds(date);if(!ids.includes(+b.pid))return J({},400);
   if(await env.DB.prepare("SELECT 1 FROM race_results WHERE device=?1 AND date=?2").bind(b.device,date).first())return locked();
   await env.DB.prepare("INSERT OR IGNORE INTO daily_attempts(device,date,pid,name,score,pct,answered) VALUES(?1,?2,?3,NULL,0,0,0)").bind(b.device,date,b.pid).run();
   return J({ok:true});
  }
  if(path==="/api/profile"){
   if(!dev(b.device))return J({},400);
   await env.DB.prepare("INSERT INTO players(device,name,team) VALUES(?1,?2,?3) ON CONFLICT(device) DO UPDATE SET name=?2,team=?3").bind(b.device,clean(b.name,14)||"Driver",clean(b.team,12).toUpperCase()).run();return J({ok:true});
  }
  if(path==="/api/submit"){
   if(!dev(b.device)||b.date!==date)return J({},400);
   const already=await env.DB.prepare("SELECT 1 FROM race_results WHERE device=?1 AND date=?2").bind(b.device,date).first();
   if(already)return J({ok:true,already:true,review:await getReview(env,b.device,date,date)});
   const {ids}=dailyIds(date),attempts=(await env.DB.prepare("SELECT pid,name,score,pct,answered FROM daily_attempts WHERE device=?1 AND date=?2").bind(b.device,date).all()).results||[];
   if(ids.some(id=>!attempts.some(a=>a.pid===id)))return J({error:"incomplete",completed:attempts.length},400);
   const byPid=Object.fromEntries(attempts.map(a=>[a.pid,a])),total=ids.reduce((n,id)=>n+(byPid[id].score||0),0);
   const pos=Math.max(1,Math.min(10,Math.round(+b.pos||10))),fl=!!b.fl,champ=(PTS[pos-1]||0)+(fl?1:0),p=clean(b.name,14)||"Driver",team=clean(b.team,12).toUpperCase();
   const saved={total,pos,fl,champ_pts:champ};
   const review=await buildReview(env,b.device,date,date,saved,ids.map(id=>byPid[id]));
   await env.DB.batch([
    env.DB.prepare("INSERT INTO players(device,name,team) VALUES(?1,?2,?3) ON CONFLICT(device) DO UPDATE SET name=?2,team=?3").bind(b.device,p,team),
    env.DB.prepare("INSERT OR IGNORE INTO daily(device,date,pts) VALUES(?1,?2,?3)").bind(b.device,date,champ),
    env.DB.prepare("INSERT OR IGNORE INTO race_results(device,date,total,pos,fl,champ_pts,result_json,completed_at) VALUES(?1,?2,?3,?4,?5,?6,?7,datetime('now'))").bind(b.device,date,total,pos,fl?1:0,champ,JSON.stringify(review))
   ]);
   const finalReview=await getReview(env,b.device,date,date);
   return J({ok:true,total,championshipPts:champ,review:finalReview});
  }
  return J({error:"not found"},404);
 }catch(e){return J({error:"server",message:"An unexpected server error occurred."},500)}
}};
