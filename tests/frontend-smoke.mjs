// Executes public/index.html's script against a stub DOM and the real Worker + SQLite.  Usage: node tests/frontend-smoke.mjs
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import worker from "../src/worker.js";

const db=new DatabaseSync(":memory:");db.exec(readFileSync(new URL("../schema.sql",import.meta.url),"utf8"));
const mk=(sql,args=[])=>({bind:(...a)=>mk(sql,a),first:async()=>db.prepare(sql).get(...args)??null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})});
const env={ASSETS:{fetch:async()=>new Response("asset")},DB:{prepare:s=>mk(s),batch:async l=>{db.exec("BEGIN");try{const o=[];for(const s of l)o.push(await s.run());db.exec("COMMIT");return o}catch(e){db.exec("ROLLBACK");throw e}}}};
const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
const script=html.match(/<script>([\s\S]*)<\/script>/)[1];
let pass=0,fail=0;const t=(n,ok,x="")=>{ok?pass++:fail++;console.log((ok?"PASS ":"FAIL ")+n+(ok?"":"  <-- "+String(x).slice(0,300)))};
const tick=()=>new Promise(r=>setTimeout(r,60));

function browser(store={}){
 const els={},get=id=>els[id]||(els[id]={id,innerHTML:"",value:"",hidden:false,disabled:false,textContent:"",style:{setProperty(){},},classList:{add(){},remove(){},contains(){return false}},focus(){},insertAdjacentText(){},setAttribute(){},dataset:{}});
 const ls={getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=String(v)},removeItem:k=>{delete store[k]},key:i=>Object.keys(store)[i],get length(){return Object.keys(store).length}};
 const ctx={document:{getElementById:get,querySelectorAll:()=>[],documentElement:{style:{setProperty(){}}}},localStorage:ls,crypto:{randomUUID:()=>"uuid-"+Math.random().toString(36).slice(2)+"-new"},navigator:{clipboard:{writeText:async()=>{}}},performance,setTimeout,setInterval,clearInterval,Date,Math,JSON,Promise,console,Intl,
  fetch:async(u,o={})=>{const url=String(u).startsWith("http")?u:"https://undercutgame.co.uk"+u;const r=await worker.fetch(new Request(url,{method:o.method||"GET",body:o.body}),env);return r}};
 ctx.window=ctx;vm.createContext(ctx);vm.runInContext(script,ctx);
 return{get:id=>get(id),app:()=>get("app").innerHTML,run:c=>vm.runInContext(c,ctx),store};
}

// 1. brand-new player
let b=browser();await tick();
t("new player sees WELCOME TO UNDERCUT registration screen",/WELCOME TO UNDER/.test(b.app())&&/Choose your driver name/.test(b.app())&&/Confirm driver name/.test(b.app()),b.app());
t("registration screen has no email/password fields",!/password|e-?mail/i.test(b.app()));
b.get("un").value="ab";await b.get("uc").onclick();t("too-short name shows validation message",/at least 3 characters/.test(b.get("um").innerHTML),b.get("um").innerHTML);
b.get("un").value="Driver";await b.get("uc").onclick();t('"Driver" blocked client-side',/reserved/.test(b.get("um").innerHTML),b.get("um").innerHTML);
b.get("un").value="Apex 44";await b.get("uc").onclick();t("spaces blocked client-side",/No spaces/.test(b.get("um").innerHTML),b.get("um").innerHTML);
b.get("un").value="Apex_44";await b.get("uc").onclick();await tick();
t("valid name registers and lands on the home screen",/Driver profile · Apex_44/.test(b.app())&&/Play today/.test(b.app()),b.app());
t("device id is stored under undercut:dev",!!b.store["undercut:dev"]);
b.get("pr").onclick();await tick();await tick();t("registered player can start practice",/PROMPT 1\/7/.test(b.app()),b.app());
b.run("go(true)");await tick();await tick();t("registered player can start the official race",/PROMPT 1\/7/.test(b.app()),b.app());

// 2. second browser: same name rejected by the server
let b2=browser();await tick();
b2.get("un").value="apex_44";await b2.get("uc").onclick();await tick();
t("duplicate name (different case) rejected with a clear message",/already taken/.test(b2.get("um").innerHTML)&&/WELCOME TO UNDER/.test(b2.app()),b2.get("um").innerHTML);
t("duplicate attempt did not get past registration",!/Play today/.test(b2.app()));
b2.run("go(false)");await tick();await tick();t("unregistered browser cannot start practice by calling go()",/WELCOME TO UNDER/.test(b2.app()),b2.app());
b2.run("go(true)");await tick();await tick();t("unregistered browser cannot start the official race by calling go()",/WELCOME TO UNDER/.test(b2.app()),b2.app());

// 3. existing (legacy) player with a generic name and history
db.prepare("INSERT INTO players(device,name,team) VALUES(?,?,?)").run("legacy-device-001","Driver","");
db.prepare("INSERT INTO daily(device,date,pts) VALUES(?,?,?)").run("legacy-device-001","2026-12-01",18);
let b3=browser({"undercut:dev":"legacy-device-001"});await tick();
t("legacy 'Driver' player is shown WELCOME BACK and must pick a name",/WELCOME BACK TO UNDER/.test(b3.app())&&/points and race history are safe/.test(b3.app())&&/can’t be used as it is/.test(b3.app()),b3.app());
t("legacy player keeps the SAME device id (none regenerated)",b3.store["undercut:dev"]==="legacy-device-001");
b3.get("un").value="Legacy_Lad";await b3.get("uc").onclick();await tick();
t("legacy player registers and reaches home",/Driver profile · Legacy_Lad/.test(b3.app()),b3.app());
t("legacy points and device row preserved",db.prepare("SELECT pts FROM daily WHERE device='legacy-device-001'").get().pts===18&&db.prepare("SELECT name FROM players WHERE device='legacy-device-001'").get().name==="Legacy_Lad");

// 4. profile screen
b3.get("prf").onclick();await tick();await tick();
t("profile screen shows name, points, position and races",/DRIVER <span>PROFILE/.test(b3.app())&&/Legacy_Lad/.test(b3.app())&&/Championship points/.test(b3.app())&&/<em>18<\/em>/.test(b3.app())&&/Official races completed/.test(b3.app()),b3.app());
b3.get("nn").value="Legacy_Two";await b3.get("rn").onclick();await tick();await tick();
t("rename from profile succeeds and updates the screen",/Legacy_Two/.test(b3.app()),b3.app());
b3.get("nn").value="Legacy_Three";await b3.get("rn").onclick();await tick();await tick();
t("immediate second rename shows the cooldown message",/change your name again on/.test(b3.app())||/again on/.test(b3.get("nm").innerHTML),b3.get("nm").innerHTML);
console.log(`\n${pass} passed, ${fail} failed`);process.exit(fail?1:0);
