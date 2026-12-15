import {D} from "./prompts.js";
const norm=s=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim();
D.forEach(p=>{p.e=p.a.map(l=>{const[n,al,pc]=l.split("|");return{n,p:parseFloat(pc),al:[norm(n),...al.split(",").map(norm)]}})});
const lev=(a,b)=>{const d=[];for(let i=0;i<=a.length;i++)d[i]=[i];for(let j=1;j<=b.length;j++)d[0][j]=j;for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++){d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1)}return d[a.length][b.length]};
function match(p,input){const n=norm(input);if(!n)return null;let b=null,bl=0;
 for(const e of p.e)for(const a of e.al)if((" "+n+" ").includes(" "+a+" ")&&a.length>bl){b=e;bl=a.length}
 if(b)return b;let bd=9;
 for(const e of p.e)for(const a of e.al){if(a.length<5)continue;const d=lev(n,a),lim=a.length>8?2:1;if(d<=lim&&d<bd){bd=d;b=e}}
 return b}
const pts=pc=>Math.max(3,Math.round(100*(1-Math.sqrt(pc/60))));
const PTS=[25,18,15,12,10,8,6,4,2,1],K=40;
function rng(seed){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function pick(seed,c){const r=rng(seed),sh=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
 const tr=sh(D.flatMap((p,i)=>p.v&&p.c===c?[i]:[])).slice(0,2),ge=sh(D.flatMap((p,i)=>p.v&&p.c==null?[i]:[])).slice(0,5);return sh([...tr,...ge])}
const ROT=[...new Set(D.filter(p=>p.v&&p.c!=null).map(p=>p.c))].filter(c=>D.filter(p=>p.v&&p.c===c).length>=2).sort((a,b)=>a-b),dayNum=d=>Math.floor(Date.parse(d+"T00:00:00Z")/864e5);
const seedOf=s=>[...s].reduce((h,c)=>h*31+c.charCodeAt(0)|0,7);
const ukDate=()=>new Date().toLocaleDateString("en-CA",{timeZone:"Europe/London"});
const J=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
const clean=(s,n)=>String(s||"").replace(/[<>&"'`]/g,"").trim().slice(0,n);
const dev=d=>typeof d==="string"&&d.length>=8&&d.length<=64;
const rare=(p,skip)=>[...p.e].sort((a,b)=>a.p-b.p).filter(e=>e.n!==skip).slice(0,3).map(e=>e.n);

export default{async fetch(req,env){const u=new URL(req.url),path=u.pathname;
 if(!path.startsWith("/api/"))return env.ASSETS.fetch(req);
 try{
  const date=ukDate();
  if(path==="/api/today"){const pr=u.searchParams.has("practice"),c=ROT[pr?Math.floor(Math.random()*ROT.length):dayNum(date)%ROT.length],ids=pick(pr?Math.floor(Math.random()*1e9):seedOf(date),c);return J({date,c,ids,qs:ids.map(i=>D[i].q),tk:ids.map(i=>D[i].c===c)})}
  if(path==="/api/rare"){const p=D[+u.searchParams.get("pid")];return p?J({rare:rare(p)}):J({},400)}
  if(path==="/api/board"){const me=u.searchParams.get("device"),y=date.slice(0,4)+"-01-01";
   const ps=(await env.DB.prepare("SELECT device,name,team FROM players").all()).results||[];
   const ds=(await env.DB.prepare("SELECT device,date,pts FROM daily WHERE date>=?1").bind(y).all()).results||[];
   const days={};ds.forEach(r=>{(days[r.device]=days[r.device]||{})[r.date]=r.pts});
   return J({rows:ps.filter(p=>days[p.device]).map((p,i)=>({id:p.device===me?"me":"p"+i,doc:{name:p.name,team:p.team,days:days[p.device]}}))})}
  if(req.method!=="POST")return J({error:"not found"},404);
  const b=await req.json();
  if(path==="/api/check"){const p=D[b.pid];if(!p)return J({ok:false},400);
   let m=match(p,String(b.text||"").slice(0,60));if(!m)return J({ok:false});
   if(b.date===date&&dev(b.device)){
    const row=await env.DB.prepare("SELECT name FROM plays WHERE device=?1 AND date=?2 AND pid=?3").bind(b.device,date,b.pid).first();
    if(row)m=p.e.find(e=>e.n===row.name)||m;
    else await env.DB.batch([env.DB.prepare("INSERT OR IGNORE INTO plays(device,date,pid,name) VALUES(?1,?2,?3,?4)").bind(b.device,date,b.pid,m.n),env.DB.prepare("INSERT INTO counts(date,pid,name,n) VALUES(?1,?2,?3,1) ON CONFLICT(date,pid,name) DO UPDATE SET n=n+1").bind(date,b.pid,m.n)])}
   const s=await env.DB.prepare("SELECT SUM(n) t, SUM(CASE WHEN name=?3 THEN n END) c FROM counts WHERE date=?1 AND pid=?2").bind(date,b.pid,m.n).first();
   const pct=(m.p*K+(s&&s.c||0)*100)/(K+(s&&s.t||0));
   return J({ok:true,name:m.n,pct:Math.round(pct*10)/10,score:pts(pct),rare:rare(p,m.n)})}
  if(path==="/api/profile"){if(!dev(b.device))return J({},400);
   await env.DB.prepare("INSERT INTO players(device,name,team) VALUES(?1,?2,?3) ON CONFLICT(device) DO UPDATE SET name=?2,team=?3").bind(b.device,clean(b.name,14)||"Driver",clean(b.team,12).toUpperCase()).run();return J({ok:true})}
  if(path==="/api/submit"){if(!dev(b.device)||b.date!==date)return J({},400);
   const c=await env.DB.prepare("SELECT COUNT(*) n FROM plays WHERE device=?1 AND date=?2").bind(b.device,date).first();if(!c||c.n<7)return J({error:"incomplete"},400);
   const pos=Math.round(+b.pos),pt=(PTS[pos-1]||0)+(b.fl&&pos>=1&&pos<=10?1:0);
   await env.DB.batch([env.DB.prepare("INSERT INTO players(device,name,team) VALUES(?1,?2,?3) ON CONFLICT(device) DO UPDATE SET name=?2,team=?3").bind(b.device,clean(b.name,14)||"Driver",clean(b.team,12).toUpperCase()),env.DB.prepare("INSERT OR IGNORE INTO daily(device,date,pts) VALUES(?1,?2,?3)").bind(b.device,date,pt)]);
   return J({ok:true,pts:pt})}
  return J({error:"not found"},404)
 }catch(e){return J({error:"server"},500)}}}
