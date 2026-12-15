import {D} from "./prompts.js";

const norm=s=>String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim();
D.forEach(p=>{p.e=p.a.map(l=>{const[n,al,pc]=l.split("|");return{n,p:parseFloat(pc),al:[norm(n),...al.split(",").map(norm)]}})});
const lev=(a,b)=>{const d=[];for(let i=0;i<=a.length;i++)d[i]=[i];for(let j=1;j<=b.length;j++)d[0][j]=j;for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++){d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1)}return d[a.length][b.length]};
function match(p,input){const n=norm(input);if(!n)return null;let b=null,bl=0;for(const e of p.e)for(const a of e.al)if((" "+n+" ").includes(" "+a+" ")&&a.length>bl){b=e;bl=a.length}if(b)return b;let bd=9;for(const e of p.e)for(const a of e.al){if(a.length<5)continue;const d=lev(n,a),lim=a.length>8?2:1;if(d<=lim&&d<bd){bd=d;b=e}}return b}
const pts=pc=>Math.max(3,Math.round(100*(1-Math.sqrt(pc/60))));
const jackpot=p=>[...p.e].sort((a,b)=>a.p-b.p||a.n.localeCompare(b.n))[0];
const PTS=[25,18,15,12,10,8,6,4,2,1],K=40;
function rng(seed){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
// A question is live once verified (v) and on/after its start date (s). Old days therefore keep their original question sets.
const live=(p,d)=>p.v&&(!p.s||p.s<=d);
function pick(seed,c,d){const r=rng(seed),sh=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};const tr=sh(D.flatMap((p,i)=>live(p,d)&&p.c===c?[i]:[])).slice(0,2),ge=sh(D.flatMap((p,i)=>live(p,d)&&p.c==null?[i]:[])).slice(0,5);return sh([...tr,...ge])}
const rotFor=d=>[...new Set(D.filter(p=>live(p,d)&&p.c!=null).map(p=>p.c))].filter(c=>D.filter(p=>live(p,d)&&p.c===c).length>=2).sort((a,b)=>a-b);
const dayNum=d=>Math.floor(Date.parse(d+"T00:00:00Z")/864e5);
const seedOf=s=>[...s].reduce((h,c)=>h*31+c.charCodeAt(0)|0,7);
const ukDate=()=>new Date().toLocaleDateString("en-CA",{timeZone:"Europe/London"});
const J=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
const clean=(s,n)=>String(s||"").replace(/[<>&"'`]/g,"").trim().slice(0,n);
const dev=d=>typeof d==="string"&&d.length>=8&&d.length<=64;
const dailyIds=date=>{const R=rotFor(date),c=R[dayNum(date)%R.length];return{c,ids:pick(seedOf(date),c,date)}};
const locked=()=>J({error:"daily_locked",locked:true},409);

// ---------- v3: driver identity ----------
const RENAME_DAYS=7;
const RESERVED=new Set(["driver","drivers","admin","administrator","undercut","undercutgame","moderator","mod","support","system","official","staff","owner","null","undefined","anonymous","anon","guest","player","unknown","unnamed","unregistered","test","you","me","fia","fom","formula1","f1","safetycar","root","api","www"]);
const BAD_SUB=["fuck","shit","cunt","nigg","fagg","whore","bitch","motherf","hitler","kkk","bollock","rapist","paedo"];
const BAD_WORD=new Set(["dick","cock","sex","arse","piss","cum","anal","porn","penis","vagina","nazi","rape","nonce","tits","wank","wanker","twat","pussy","slut","spic","coon","paki","kike","pedo","retard","tranny","chink","fag","dyke"]);
const leet=s=>s.replace(/0/g,"o").replace(/1/g,"i").replace(/3/g,"e").replace(/4/g,"a").replace(/5/g,"s").replace(/7/g,"t").replace(/8/g,"b");
const profane=s=>{const l=leet(String(s).toLowerCase()),sq=l.replace(/[^a-z]/g,"").replace(/scunthorpe/g,"");
 if(BAD_SUB.some(b=>sq.includes(b)))return true;
 return l.split(/[^a-z0-9]+/).filter(Boolean).some(t=>BAD_WORD.has(t.replace(/[0-9]+$/,"")))};
const NAME_MSG={too_short:"Driver names need at least 3 characters.",too_long:"Driver names can be at most 14 characters.",invalid_chars:"Use letters, numbers and underscores only. No spaces.",no_letter:"Include at least one letter.",reserved:"That name is reserved. Choose another.",inappropriate:"That name isn’t allowed. Choose another."};
function validateName(raw){
 const bad=c=>({ok:false,code:c,message:NAME_MSG[c]});
 if(typeof raw!=="string")return bad("invalid_chars");
 const v=raw.trim();
 if(v.length<3)return bad("too_short");
 if(v.length>14)return bad("too_long");
 if(!/^[A-Za-z0-9_]+$/.test(v))return bad("invalid_chars");
 if(!/[A-Za-z]/.test(v))return bad("no_letter");
 const norm=v.toLowerCase();
 if(RESERVED.has(norm)||/^driver[_0-9]*$/.test(norm))return bad("reserved");
 if(profane(v))return bad("inappropriate");
 return{ok:true,display:v,norm};
}
function validateTeam(raw){
 const t=String(raw==null?"":raw).trim().toUpperCase().replace(/\s+/g," ");
 if(!t)return{ok:true,team:""};
 if(t.length>12)return{ok:false,message:"Team codes can be at most 12 characters."};
 if(!/^[A-Z0-9_\- ]+$/.test(t))return{ok:false,message:"Team codes can use letters, numbers, spaces, hyphens and underscores."};
 if(profane(t)||RESERVED.has(t.toLowerCase()))return{ok:false,message:"That team code isn’t allowed. Choose another."};
 return{ok:true,team:t};
}
// Turn a legacy free-text name into the closest valid username suggestion.
const suggest=n=>String(n||"").trim().replace(/[\s\-.]+/g,"_").replace(/[^A-Za-z0-9_]/g,"").replace(/_+/g,"_").replace(/^_|_$/g,"").slice(0,14);
const getUser=async(env,device)=>dev(device)?await env.DB.prepare("SELECT norm,display,changed_at FROM usernames WHERE device=?1").bind(device).first():null;
const noReg=()=>J({error:"registration_required",registration_required:true,message:"Choose a driver name to play."},403);
const takenNow=async(env,norm)=>!!(await env.DB.prepare("SELECT 1 FROM usernames WHERE norm=?1").bind(norm).first());
const sqlTime=s=>Date.parse(String(s).replace(" ","T")+"Z");

// ---- v6: streaks and recovery codes ----
function streaks(dates,today){
 const s=[...new Set(dates)].sort();if(!s.length)return{current:0,best:0};
 let best=1,run=1;for(let i=1;i<s.length;i++){run=dayNum(s[i])-dayNum(s[i-1])===1?run+1:1;if(run>best)best=run}
 const gap=dayNum(today)-dayNum(s[s.length-1]);let cur=0;
 if(gap<=1){cur=1;for(let i=s.length-1;i>0;i--){if(dayNum(s[i])-dayNum(s[i-1])===1)cur++;else break}}
 return{current:cur,best};
}
const RC_ALPHA="23456789ABCDEFGHJKMNPQRSTUVWXYZ";
function rcNew(){let out="";while(out.length<10){const a=new Uint8Array(16);crypto.getRandomValues(a);for(const x of a){if(x<248&&out.length<10)out+=RC_ALPHA[x%31]}}return out}
const rcNorm=v=>String(v||"").toUpperCase().replace(/[^A-Z0-9]/g,"");
const rcValid=c=>c.length===10&&[...c].every(ch=>RC_ALPHA.includes(ch));
const sha=async t=>[...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t)))].map(x=>x.toString(16).padStart(2,"0")).join("");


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
 const out=hideJackpotForDate(review,date,today);
 const un=await env.DB.prepare("SELECT display FROM usernames WHERE device=?1").bind(device).first();
 out.driver=un?un.display:null;
 return out;
}

export default{async fetch(req,env){const u=new URL(req.url),path=u.pathname;
 // Keep one canonical origin so the same phone/browser identity is used on both hostnames.
 if(u.hostname==="www.undercutgame.co.uk")return Response.redirect("https://undercutgame.co.uk"+u.pathname+u.search,301);
 if(!path.startsWith("/api/"))return env.ASSETS.fetch(req);
 try{
  const date=ukDate();
  if(path==="/api/today"){
   const practice=u.searchParams.has("practice"),device=u.searchParams.get("device");
   if(!await getUser(env,device))return noReg();
   const R=rotFor(date),c=practice?R[Math.floor(Math.random()*R.length)]:R[dayNum(date)%R.length];
   const ids=practice?pick(Math.floor(Math.random()*1e9),c,date):pick(seedOf(date),c,date);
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
  if(path==="/api/me"){
   const device=u.searchParams.get("device");if(!dev(device))return J({error:"bad_request"},400);
   const me=await getUser(env,device),pl=await env.DB.prepare("SELECT name,team FROM players WHERE device=?1").bind(device).first();
   if(!me){
    let legacy=null;
    if(pl&&pl.name&&String(pl.name).trim()){
     const sug=suggest(pl.name),v=sug?validateName(sug):{ok:false,code:"invalid_chars"};
     let available=false,reason=null;
     if(!v.ok)reason=v.code;else if(await takenNow(env,v.norm))reason="taken";else available=true;
     legacy={name:String(pl.name).slice(0,40),suggestion:available?v.display:(v.ok?v.display:sug),available,reason};
    }
    return J({registered:false,legacy});
   }
   const y=date.slice(0,4)+"-01-01";
   const pts=(await env.DB.prepare("SELECT COALESCE(SUM(pts),0) s FROM daily WHERE device=?1 AND date>=?2").bind(device,y).first()).s||0;
   const races=(await env.DB.prepare("SELECT COUNT(*) n FROM race_results WHERE device=?1").bind(device).first()).n||0;
   let position=null;
   if(pts>0)position=1+(await env.DB.prepare("SELECT COUNT(*) n FROM (SELECT device FROM daily WHERE date>=?1 GROUP BY device HAVING SUM(pts)>?2)").bind(y,pts).first()).n;
   const next=me.changed_at?sqlTime(me.changed_at)+RENAME_DAYS*864e5:0;
   const rd=((await env.DB.prepare("SELECT DISTINCT date FROM race_results WHERE device=?1 ORDER BY date DESC LIMIT 800").bind(device).all()).results||[]).map(r=>r.date),sk=streaks(rd,date);
   return J({registered:true,username:me.display,team:(pl&&pl.team)||"",stats:{season:y.slice(0,4),points:pts,position,races,streak:sk.current,bestStreak:sk.best,playedToday:rd[0]===date},canRename:Date.now()>=next,renameAvailableAt:next>Date.now()?new Date(next).toISOString():null,renameDays:RENAME_DAYS});
  }
  if(path==="/api/board"){
   const me=u.searchParams.get("device"),y=date.slice(0,4)+"-01-01";
   const ps=(await env.DB.prepare("SELECT p.device,COALESCE(u.display,p.name) AS name,p.team FROM players p LEFT JOIN usernames u ON u.device=p.device").all()).results||[];
   const ds=(await env.DB.prepare("SELECT device,date,pts FROM daily WHERE date>=?1").bind(y).all()).results||[];
   const days={};ds.forEach(r=>{(days[r.device]=days[r.device]||{})[r.date]=r.pts});
   return J({rows:ps.filter(p=>days[p.device]).map((p,i)=>({id:p.device===me?"me":"p"+i,doc:{name:(String(p.name||"").trim()&&!/^driver$/i.test(String(p.name).trim()))?p.name:"Unregistered",team:p.team,days:days[p.device]}}))});
  }
  if(req.method!=="POST")return J({error:"not found"},404);
  let b;try{b=await req.json()}catch(e){return J({error:"bad_request"},400)}
  if(!b||typeof b!=="object")return J({error:"bad_request"},400);
  if(path==="/api/recovery/create"){
   if(!(dev(b.device)&&await getUser(env,b.device)))return noReg();
   const code=rcNew();
   await env.DB.prepare("INSERT INTO recovery(device,code_hash) VALUES(?1,?2) ON CONFLICT(device) DO UPDATE SET code_hash=?2,created_at=datetime('now')").bind(b.device,await sha("rc:"+code)).run();
   return J({ok:true,code:code.slice(0,5)+"-"+code.slice(5)});
  }
  if(path==="/api/recovery/restore"){
   const hour=new Date().toISOString().slice(0,13),key=await sha("rcip:"+(req.headers.get("CF-Connecting-IP")||"noip"));
   await env.DB.prepare("DELETE FROM recovery_tries WHERE hour<?1").bind(new Date(Date.now()-48*36e5).toISOString().slice(0,13)).run();
   await env.DB.prepare("INSERT INTO recovery_tries(k,hour,n) VALUES(?1,?2,1) ON CONFLICT(k,hour) DO UPDATE SET n=n+1").bind(key,hour).run();
   const tries=(await env.DB.prepare("SELECT n FROM recovery_tries WHERE k=?1 AND hour=?2").bind(key,hour).first()).n;
   if(tries>12)return J({error:"too_many_attempts",message:"Too many attempts. Please try again in an hour."},429);
   const code=rcNorm(b.code);
   if(!rcValid(code))return J({error:"invalid_code",message:"That doesn’t look like a recovery code. It has 10 letters and numbers, like ABCDE-23456."},400);
   const row=await env.DB.prepare("SELECT device FROM recovery WHERE code_hash=?1").bind(await sha("rc:"+code)).first();
   if(!row)return J({error:"invalid_code",message:"That recovery code wasn’t recognised."},400);
   const un=await getUser(env,row.device);
   return J({ok:true,device:row.device,username:un?un.display:null});
  }
  if(["/api/check","/api/skip","/api/submit"].includes(path)&&!(dev(b.device)&&await getUser(env,b.device)))return noReg();
  if(path==="/api/register"){
   if(!dev(b.device))return J({error:"bad_request"},400);
   const v=validateName(b.name);if(!v.ok)return J({error:v.code,message:v.message},400);
   const mine=await getUser(env,b.device);
   if(mine)return mine.norm===v.norm?J({ok:true,username:mine.display,already:true}):J({error:"already_registered",message:"This device already has a driver name."},409);
   try{
    await env.DB.batch([
     env.DB.prepare("INSERT INTO usernames(norm,device,display) VALUES(?1,?2,?3)").bind(v.norm,b.device,v.display),
     env.DB.prepare("INSERT OR IGNORE INTO players(device,name,team) VALUES(?1,?2,'')").bind(b.device,v.display),
     env.DB.prepare("UPDATE players SET name=?2 WHERE device=?1").bind(b.device,v.display)
    ]);
   }catch(e){
    const now=await getUser(env,b.device);
    if(now&&now.norm===v.norm)return J({ok:true,username:now.display,already:true});
    if(now)return J({error:"already_registered",message:"This device already has a driver name."},409);
    if(await takenNow(env,v.norm))return J({error:"name_taken",message:"That driver name is already taken. Try another."},409);
    throw e;
   }
   return J({ok:true,username:v.display});
  }
  if(path==="/api/username"){
   const me=await getUser(env,b.device);if(!me)return noReg();
   const v=validateName(b.name);if(!v.ok)return J({error:v.code,message:v.message},400);
   if(v.norm===me.norm){
    await env.DB.batch([env.DB.prepare("UPDATE usernames SET display=?2 WHERE device=?1").bind(b.device,v.display),env.DB.prepare("UPDATE players SET name=?2 WHERE device=?1").bind(b.device,v.display)]);
    return J({ok:true,username:v.display});
   }
   if(me.changed_at){const t=sqlTime(me.changed_at)+RENAME_DAYS*864e5;if(Date.now()<t)return J({error:"cooldown",message:"You can change your driver name again on "+new Date(t).toISOString().slice(0,10)+".",availableAt:new Date(t).toISOString()},429)}
   try{
    await env.DB.batch([
     env.DB.prepare("UPDATE usernames SET norm=?1,display=?2,changed_at=datetime('now') WHERE device=?3 AND norm=?4 AND (changed_at IS NULL OR changed_at<=datetime('now','-"+RENAME_DAYS+" days'))").bind(v.norm,v.display,b.device,me.norm),
     env.DB.prepare("UPDATE players SET name=?2 WHERE device=?1 AND EXISTS(SELECT 1 FROM usernames WHERE device=?1 AND norm=?3)").bind(b.device,v.display,v.norm)
    ]);
   }catch(e){
    if(await takenNow(env,v.norm))return J({error:"name_taken",message:"That driver name is already taken. Try another."},409);
    throw e;
   }
   const after=await getUser(env,b.device);
   if(!after||after.norm!==v.norm)return J({error:"cooldown",message:"Your driver name couldn’t be changed right now. Try again later."},409);
   return J({ok:true,username:after.display});
  }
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
   const me=await getUser(env,b.device);if(!me)return noReg();
   const t=validateTeam(b.team);if(!t.ok)return J({error:"invalid_team",message:t.message},400);
   await env.DB.batch([env.DB.prepare("INSERT OR IGNORE INTO players(device,name,team) VALUES(?1,?2,'')").bind(b.device,me.display),env.DB.prepare("UPDATE players SET team=?2 WHERE device=?1").bind(b.device,t.team)]);
   return J({ok:true,team:t.team});
  }
  if(path==="/api/submit"){
   if(!dev(b.device)||b.date!==date)return J({},400);
   const already=await env.DB.prepare("SELECT 1 FROM race_results WHERE device=?1 AND date=?2").bind(b.device,date).first();
   if(already)return J({ok:true,already:true,review:await getReview(env,b.device,date,date)});
   const {ids}=dailyIds(date),attempts=(await env.DB.prepare("SELECT pid,name,score,pct,answered FROM daily_attempts WHERE device=?1 AND date=?2").bind(b.device,date).all()).results||[];
   if(ids.some(id=>!attempts.some(a=>a.pid===id)))return J({error:"incomplete",completed:attempts.length},400);
   const byPid=Object.fromEntries(attempts.map(a=>[a.pid,a])),total=ids.reduce((n,id)=>n+(byPid[id].score||0),0);
   const pos=Math.max(1,Math.min(10,Math.round(+b.pos||10))),fl=!!b.fl,champ=(PTS[pos-1]||0)+(fl?1:0);
   const saved={total,pos,fl,champ_pts:champ};
   const review=await buildReview(env,b.device,date,date,saved,ids.map(id=>byPid[id]));
   await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO daily(device,date,pts) VALUES(?1,?2,?3)").bind(b.device,date,champ),
    env.DB.prepare("INSERT OR IGNORE INTO race_results(device,date,total,pos,fl,champ_pts,result_json,completed_at) VALUES(?1,?2,?3,?4,?5,?6,?7,datetime('now'))").bind(b.device,date,total,pos,fl?1:0,champ,JSON.stringify(review))
   ]);
   const finalReview=await getReview(env,b.device,date,date);
   return J({ok:true,total,championshipPts:champ,review:finalReview});
  }
  return J({error:"not found"},404);
 }catch(e){return J({error:"server",message:"An unexpected server error occurred."},500)}
}};
