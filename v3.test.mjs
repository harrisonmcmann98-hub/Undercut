// Runs the real Worker against an in-memory SQLite database (Node 22+).  Usage: node tests/v3.test.mjs
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import worker from "../src/worker.js";
import {D} from "../src/prompts.js";

const db=new DatabaseSync(":memory:");
db.exec(readFileSync(new URL("../schema.sql",import.meta.url),"utf8"));
const mk=(sql,args=[])=>({bind:(...a)=>mk(sql,a),first:async()=>db.prepare(sql).get(...args)??null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})});
const env={ASSETS:{fetch:async()=>new Response("asset")},DB:{prepare:s=>mk(s),batch:async list=>{db.exec("BEGIN");try{const o=[];for(const s of list)o.push(await s.run());db.exec("COMMIT");return o}catch(e){db.exec("ROLLBACK");throw e}}}};
const call=async(method,path,body)=>{const r=await worker.fetch(new Request("https://undercutgame.co.uk"+path,{method,body:body?JSON.stringify(body):undefined}),env);return{status:r.status,j:await r.json()}};
const GET=p=>call("GET",p),POST=(p,b)=>call("POST",p,b);
const one=(s,...a)=>db.prepare(s).get(...a),all=(s,...a)=>db.prepare(s).all(...a);
let pass=0,fail=0;const t=(name,ok,extra="")=>{ok?pass++:fail++;console.log((ok?"PASS ":"FAIL ")+name+(ok?"":"  <-- "+JSON.stringify(extra)))};
const id=n=>"device-"+n;
const reg=(n,name)=>POST("/api/register",{device:id(n),name});

// ---- A. a new player cannot reach any gameplay route ----
let r=await GET("/api/me?device="+id("newbie"));
t("new device: /api/me says unregistered",r.status===200&&r.j.registered===false&&r.j.legacy===null,r);
r=await GET("/api/today?device="+id("newbie"));t("official /api/today refused with 403",r.status===403&&r.j.error==="registration_required",r);
r=await GET("/api/today?practice=1&device="+id("newbie"));t("practice /api/today refused with 403",r.status===403&&r.j.error==="registration_required",r);
r=await GET("/api/today?practice=1");t("practice /api/today with NO device refused",r.status===403,r);
for(const p of["check","skip","submit","profile","username"]){r=await POST("/api/"+p,{device:id("newbie"),pid:0,text:"x",date:"2000-01-01",team:"X",name:"Abcd"});t(`POST /api/${p} refused for unregistered device`,r.status===403,r)}

// ---- B. username validation (server side) ----
const badNames={"ab":"too_short","a b c":"invalid_chars","Driver":"reserved","DRIVER":"reserved","driver_7":"reserved","Admin":"reserved","fuck123":"inappropriate","d1ck":"inappropriate","f_u_c_k":"inappropriate","12345":"no_letter","____":"no_letter","abcdefghijklmno":"too_long","héllo":"invalid_chars","Max V":"invalid_chars","  ":"too_short"};
for(const[n,code]of Object.entries(badNames)){r=await reg("v"+Math.random().toString(36).slice(2,8),n);t(`reject "${n}" -> ${code}`,r.status===400&&r.j.error===code,r)}
for(const n of["Scunthorpe","Hancock","Essex_Boy","Maxx_Vv","Apex_44","abc","Abcdefghijklmn","a_b"]){r=await reg("ok"+n,n);t(`accept "${n}"`,r.status===200&&r.j.ok===true,r)}
t("no player row created by rejected registrations",one("SELECT COUNT(*) n FROM players WHERE device LIKE 'device-v%'").n===0);
r=await POST("/api/register",{device:"short",name:"Valid_Name"});t("reject malformed device id",r.status===400,r);

// ---- C. uniqueness, case-insensitive, atomic ----
r=await reg("u1","Hamilton44");t("first claim of Hamilton44 succeeds",r.status===200&&r.j.ok,r);
r=await reg("u2","Hamilton44");t("exact duplicate rejected",r.status===409&&r.j.error==="name_taken",r);
r=await reg("u3","hamilton44");t("different capitalisation rejected",r.status===409&&r.j.error==="name_taken",r);
r=await reg("u4","HAMILTON44");t("upper-case duplicate rejected",r.status===409&&r.j.error==="name_taken",r);
r=await reg("u5","Hamilton_44");t("Hamilton_44 accepted (different name)",r.status===200&&r.j.ok,r);
t("rejected claims left no players/usernames rows (batch rolled back)",one("SELECT COUNT(*) n FROM players WHERE device IN (?,?,?)",id("u2"),id("u3"),id("u4")).n===0&&one("SELECT COUNT(*) n FROM usernames WHERE device IN (?,?,?)",id("u2"),id("u3"),id("u4")).n===0);
const race=await Promise.all(["r1","r2","r3","r4","r5","r6"].map(n=>reg(n,"RaceMe_1")));
t("6 simultaneous claims of one name: exactly one wins",race.filter(x=>x.j.ok).length===1&&race.filter(x=>x.j.error==="name_taken").length===5,race.map(x=>x.j));
t("database holds exactly one RaceMe_1",one("SELECT COUNT(*) n FROM usernames WHERE norm='raceme_1'").n===1);
r=await reg("u1","Different_1");t("already-registered device cannot register a second name",r.status===409&&r.j.error==="already_registered",r);
r=await reg("u1","hamilton44");t("same device re-sending its own name is idempotent",r.status===200&&r.j.ok,r);
r=await reg("u9","TaKen_Case");await reg("u8","taken_case").then(x=>t("case variants of a new name also rejected",x.status===409,x));

// ---- D. legacy players: identity, points and history preserved ----
const today=(await GET("/api/me?device="+id("u1"))).j&&new Date().toLocaleDateString("en-CA",{timeZone:"Europe/London"});
const seed=(dev,name,team,pts)=>{db.prepare("INSERT INTO players(device,name,team) VALUES(?,?,?)").run(dev,name,team);db.prepare("INSERT INTO daily(device,date,pts) VALUES(?,?,?)").run(dev,today.slice(0,8)+"01",pts);db.prepare("INSERT INTO race_results(device,date,total,pos,fl,champ_pts,result_json) VALUES(?,?,?,?,?,?,?)").run(dev,today.slice(0,8)+"01",400,4,0,pts,'{"questions":[]}')};
seed("legacy-generic","Driver","",12);seed("legacy-spaces","Max V","RBR",25);seed("legacy-taken","Hamilton44","",8);seed("legacy-dupA","Alice","",15);seed("legacy-dupB","alice","",10);seed("legacy-empty","","",6);seed("legacy-badword","Fuck_Off","",4);
const before=JSON.stringify([all("SELECT * FROM daily ORDER BY device"),all("SELECT device,date,total,pos,fl,champ_pts,result_json FROM race_results ORDER BY device"),all("SELECT device,team FROM players WHERE device LIKE 'legacy-%' ORDER BY device")]);
const me=async d=>(await GET("/api/me?device="+d)).j;
let m=await me("legacy-generic");t('legacy "Driver": prompted, suggestion not available (reserved)',m.registered===false&&m.legacy&&m.legacy.available===false&&m.legacy.reason==="reserved",m);
m=await me("legacy-spaces");t('legacy "Max V": suggests Max_V',m.legacy.suggestion==="Max_V"&&m.legacy.available===true,m);
m=await me("legacy-taken");t("legacy name already claimed by someone else: flagged taken",m.legacy.available===false&&m.legacy.reason==="taken",m);
m=await me("legacy-badword");t("legacy offensive name: flagged, not auto-accepted",m.legacy.available===false&&m.legacy.reason==="inappropriate",m);
m=await me("legacy-empty");t("legacy empty name: treated as new player",m.registered===false&&m.legacy===null,m);
r=await GET("/api/today?device=legacy-generic");t("unregistered legacy device cannot load questions",r.status===403,r);
r=await POST("/api/register",{device:"legacy-generic",name:"Driver"});t('legacy cannot register "Driver"',r.status===400,r);
r=await POST("/api/register",{device:"legacy-dupA",name:"Alice"});t("first duplicate (Alice) claims the name",r.j.ok===true,r);
r=await POST("/api/register",{device:"legacy-dupB",name:"alice"});t("second duplicate (alice) is rejected",r.status===409&&r.j.error==="name_taken",r);
m=await me("legacy-dupB");t("second duplicate is told it is taken",m.legacy.reason==="taken",m);
r=await POST("/api/register",{device:"legacy-dupB",name:"Alice_B"});t("second duplicate can choose another name",r.j.ok===true,r);
r=await POST("/api/register",{device:"legacy-spaces",name:"Max_V"});t("legacy Max V registers as Max_V",r.j.ok===true,r);
const after=JSON.stringify([all("SELECT * FROM daily ORDER BY device"),all("SELECT device,date,total,pos,fl,champ_pts,result_json FROM race_results ORDER BY device"),all("SELECT device,team FROM players WHERE device LIKE 'legacy-%' ORDER BY device")]);
t("daily, race_results and team data identical after legacy registrations",before===after);
t("legacy rows keep their ORIGINAL device ids and no players were deleted/merged",["legacy-generic","legacy-spaces","legacy-taken","legacy-dupA","legacy-dupB","legacy-empty","legacy-badword"].every(d=>one("SELECT COUNT(*) n FROM players WHERE device=?",d).n===1));
t("players.name updated to the registered username",one("SELECT name FROM players WHERE device='legacy-spaces'").name==="Max_V"&&one("SELECT name FROM players WHERE device='legacy-dupB'").name==="Alice_B");
m=await me("legacy-spaces");t("registered legacy player keeps points, races and team",m.registered&&m.team==="RBR"&&m.stats.points===25&&m.stats.races===1,m);

// ---- E. renames and cooldown ----
const dayDb=()=>one("SELECT changed_at FROM usernames WHERE device=?",id("u5")).changed_at;
r=await POST("/api/username",{device:id("u5"),name:"Hamilton44"});t("rename to someone else's name rejected",r.status===409&&r.j.error==="name_taken",r);
r=await POST("/api/username",{device:id("u5"),name:"hamilton_44"});t("capitalisation-only change allowed and does not start cooldown",r.j.ok&&r.j.username==="hamilton_44"&&dayDb()===null,r);
r=await POST("/api/username",{device:id("u5"),name:"Driver"});t("rename to Driver rejected",r.status===400,r);
r=await POST("/api/username",{device:id("u5"),name:"Pit_Wall"});t("first real rename succeeds",r.j.ok&&r.j.username==="Pit_Wall",r);
r=await POST("/api/username",{device:id("u5"),name:"Box_Box"});t("second rename inside 7 days blocked (cooldown)",r.status===429&&r.j.error==="cooldown",r);
t("blocked rename changed nothing",one("SELECT display FROM usernames WHERE device=?",id("u5")).display==="Pit_Wall"&&one("SELECT name FROM players WHERE device=?",id("u5")).name==="Pit_Wall");
m=await me(id("u5"));t("/api/me reports canRename=false and the unlock date",m.canRename===false&&!!m.renameAvailableAt,m);
db.prepare("UPDATE usernames SET changed_at=datetime('now','-6 days') WHERE device=?").run(id("u5"));
r=await POST("/api/username",{device:id("u5"),name:"Box_Box"});t("still blocked at 6 days",r.status===429,r);
db.prepare("UPDATE usernames SET changed_at=datetime('now','-8 days') WHERE device=?").run(id("u5"));
r=await POST("/api/username",{device:id("u5"),name:"Box_Box"});t("allowed after 8 days",r.j.ok&&r.j.username==="Box_Box",r);
r=await reg("u6","Pit_Wall");t("released name can be claimed by someone else",r.j.ok===true,r);

// ---- F. full official race, lock, debrief, practice ----
const dev1=id("racer");r=await reg("racer","Racer_One");t("racer registers",r.j.ok,r);
r=await GET("/api/today?device="+dev1);const td=r.j;t("official today loads for registered device",r.status===200&&td.ids.length===7&&td.completed===false,r);
const answerFor=pid=>D[pid].a[0].split("|")[0];
for(const pid of td.ids){r=await POST("/api/check",{device:dev1,date:td.date,pid,text:answerFor(pid)});if(!(r.status===200&&r.j.ok))t("check "+pid,false,r)}
t("all 7 official answers accepted",one("SELECT COUNT(*) n FROM daily_attempts WHERE device=? AND answered=1",dev1).n===7);
const board0=(await GET("/api/board?device="+dev1)).j.rows.length;
r=await POST("/api/submit",{device:dev1,date:td.date,pos:3,fl:true,name:"Hacker",team:"EVIL"});t("race submits and locks",r.status===200&&r.j.ok&&r.j.championshipPts===16,r);
t("client-supplied name/team ignored on submit",one("SELECT name,team FROM players WHERE device=?",dev1).name==="Racer_One"&&one("SELECT team FROM players WHERE device=?",dev1).team==="");
r=await POST("/api/submit",{device:dev1,date:td.date,pos:1,fl:false});t("second submit does not overwrite the locked result",r.j.already===true&&one("SELECT pos,champ_pts FROM race_results WHERE device=?",dev1).pos===3);
r=await POST("/api/check",{device:dev1,date:td.date,pid:td.ids[0],text:"x"});t("daily lock still enforced (409)",r.status===409&&r.j.locked===true,r);
r=await GET("/api/review?device="+dev1+"&date="+td.date);t("debrief works, shows driver name, hides jackpot until tomorrow",r.status===200&&r.j.driver==="Racer_One"&&r.j.questions.length===7&&r.j.questions.every(q=>q.jackpot.hidden===true||q.jackpot.found),r.j&&r.j.driver);
r=await GET("/api/today?device="+dev1);t("today reports completed=true after the race",r.j.completed===true,r.j);
const plays0=one("SELECT COUNT(*) n FROM plays").n,daily0=one("SELECT COUNT(*) n FROM daily").n,counts0=one("SELECT COALESCE(SUM(n),0) n FROM counts").n;
r=await GET("/api/today?practice=1&device="+dev1);t("practice loads for registered device",r.status===200&&r.j.ids.length===7,r);
r=await POST("/api/check",{device:dev1,date:null,pid:r.j.ids[0],text:answerFor(r.j.ids[0])});t("practice answer accepted",r.status===200&&r.j.ok,r);
t("practice wrote nothing to plays, daily or counts",plays0===one("SELECT COUNT(*) n FROM plays").n&&daily0===one("SELECT COUNT(*) n FROM daily").n&&counts0===one("SELECT COALESCE(SUM(n),0) n FROM counts").n);
m=await me(dev1);t("profile stats: 16 pts, P2 (behind legacy Max_V on 25), 1 race",m.stats.points===16&&m.stats.races===1&&m.stats.position===2&&m.username==="Racer_One",m);

// ---- G. team codes + leaderboard names ----
r=await POST("/api/profile",{device:dev1,team:"Red  Bull"});t("team code saved (normalised)",r.j.ok&&r.j.team==="RED BULL",r);
r=await POST("/api/profile",{device:dev1,team:"fuck_off"});t("offensive team code rejected",r.status===400,r);
r=await POST("/api/profile",{device:dev1,team:"WAY TOO LONG TEAM"});t("over-long team code rejected",r.status===400,r);
r=await POST("/api/profile",{device:dev1,name:"Sneaky",team:"OK"});t("/api/profile ignores a name field",one("SELECT name FROM players WHERE device=?",dev1).name==="Racer_One");
await POST("/api/username",{device:dev1,name:"Racer_Two"});
const board=(await GET("/api/board?device="+dev1)).j.rows;
const mine=board.filter(x=>x.id==="me");
t("leaderboard shows the new name once (no duplicate rows)",mine.length===1&&mine[0].doc.name==="Racer_Two"&&board.filter(x=>x.doc.name==="Racer_One").length===0,mine);
t('leaderboard never shows the generic "Driver"',!board.some(x=>/^driver$/i.test(x.doc.name)),board.map(x=>x.doc.name));
t("unregistered legacy generic name shows as Unregistered",board.some(x=>x.doc.name==="Unregistered"),board.map(x=>x.doc.name));
r=await GET("/api/review?device="+dev1+"&date="+td.date);t("debrief shows the updated name",r.j.driver==="Racer_Two",r.j.driver);
t("race history untouched by renames",one("SELECT COUNT(*) n FROM race_results WHERE device=?",dev1).n===1&&one("SELECT champ_pts FROM race_results WHERE device=?",dev1).champ_pts===16);
t("daily points for racer unchanged by rename",one("SELECT pts FROM daily WHERE device=?",dev1).pts===16);

// ---- H. robustness ----
r=await call("POST","/api/register","not json");t("malformed JSON body rejected with 400",r.status===400||r.status===500,r);
const raw=await worker.fetch(new Request("https://undercutgame.co.uk/api/register",{method:"POST",body:"{bad"}),env);t("malformed JSON -> 400",raw.status===400);
const s=JSON.stringify((await GET("/api/me?device="+dev1)).j);t("API responses do not leak device ids or SQL",!s.includes("device-")&&!/SELECT|sqlite|usernames/i.test(s),s);
console.log(`\n${pass} passed, ${fail} failed`);process.exit(fail?1:0);
