var TG=window.Telegram&&Telegram.WebApp;if(TG){TG.ready();TG.expand()}
var INIT=TG?TG.initData:"",UID=(TG&&TG.initDataUnsafe&&TG.initDataUnsafe.user)?TG.initDataUnsafe.user.id:"";
function api(p,b){return fetch("/api/"+p,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(Object.assign({initData:INIT},b||{}))}).then(function(r){return r.json()})}
var CFG={bot:"VortexUSDTBot",min:1,max:20,fee:0.10,needRefs:0,needTasks:2,joinBonus:0.05,taskBonus:0.03,daily:0.02,
 fx:{USD:1,EUR:0.92,GBP:0.79},codes:{VORTEX1:0.10,WELCOME:0.05},
 tasks:[
 {id:1,k:"tg",t:"Join Official Channel",d:"Join our official channel, then verify.",r:0.05,url:"https://t.me/TGKYROUPDATESS"},
 {id:2,k:"tg",t:"Join Chat Group",d:"Join the community chat, then verify.",r:0.05,url:"https://t.me/TGCRYPTOUPDATEZZ"},
 {id:6,k:"tg",t:"Join Payout Channel",d:"Join the payout proof channel, then verify.",r:0.05,url:"https://t.me/TGCRYPTOUPDATEZ"},
 {id:3,k:"web",t:"Register an Account",d:"Open the website, register and upload a screenshot.",r:0.10,url:"https://example.com"},
 {id:4,k:"web",t:"Download App and Play",d:"Download the app, register with Google and play.",r:0.15,url:"https://example.com"}],
 proofs:[["9.20","BEP20","0xaddf…55833"],["11.20","BEP20","0x3dbd…6ad11"],["10.50","TRC20","TQ7k…x9Pa"],["12.00","TON","UQAt…50_6s"]],
 lb:[["Alex",42],["Maria",37],["John",31],["Sade",25],["Tunde",19]]};
var S={bal:0,life:0,done:[],review:[],inv:0,refE:0,pend:0,hist:[],act:[],net:"TRC20",addr:"",pin:"",used:[],last:"",streak:0},cur="USD",tf="all",hf="all";
try{var z=localStorage.getItem("vx");if(z)S=Object.assign(S,JSON.parse(z))}catch(e){}
var $=function(i){return document.getElementById(i)};
var _sv;function push(){api("save",{state:S}).catch(function(){})}
function save(){try{localStorage.setItem("vx",JSON.stringify(S))}catch(e){}clearTimeout(_sv);_sv=setTimeout(push,800)}
function f(n){return(+n).toFixed(2)}
function toast(m){var t=$("toast");t.textContent=m;t.style.display="block";clearTimeout(t._t);t._t=setTimeout(function(){t.style.display="none"},2400)}
function add(a,w){S.bal+=a;S.life+=a;S.act.unshift([w,a,new Date().toLocaleDateString()]);S.act=S.act.slice(0,15);save();render()}
function go(p){document.querySelectorAll(".pg").forEach(function(e){e.classList.toggle("on",e.id=="p-"+p)});document.querySelectorAll("nav [data-p]").forEach(function(b){b.classList.toggle("on",b.dataset.p==p)});scrollTo(0,0)}
function chips(el,list,val,fn){$(el).innerHTML=list.map(function(x){return '<div class="chip'+(x[0]==val?' on':'')+'" data-v="'+x[0]+'">'+x[1]+'</div>'}).join("");$(el).querySelectorAll(".chip").forEach(function(c){c.onclick=function(){fn(c.dataset.v)}})}
function ck(ok,t){return '<div class="chk'+(ok?' y':'')+'"><svg class="ico"><use href="#'+(ok?'i-ok':'i-lock')+'"/></svg>'+t+'</div>'}
function render(){
 var r=CFG.fx[cur],sy={USD:"$",EUR:"€",GBP:"£"}[cur];
 $("cur").innerHTML=["USD","EUR","GBP"].map(function(c){return '<button class="'+(c==cur?'on':'')+'" onclick="cur=\''+c+'\';render()">'+c+'</button>'}).join("");
 $("bal").innerHTML=f(S.bal*r)+'<small>'+(cur=="USD"?"USDT":cur)+'</small>';
 $("life").textContent="≈ "+sy+f(S.bal*r)+" · Lifetime "+f(S.life)+" USDT";
 $("chk").innerHTML=ck(!!S.pin,S.pin?"PIN is set":"Set PIN to withdraw")+ck(S.inv>=CFG.needRefs,"Referrals: "+S.inv+"/"+CFG.needRefs)+ck(S.done.length>=CFG.needTasks,"Tasks: "+S.done.length+"/"+CFG.needTasks);
 $("wbal").textContent="$"+f(S.bal);$("s-e").textContent="$"+f(S.life);$("s-t").textContent=S.done.length;$("s-f").textContent=S.inv;$("s-d").textContent=S.streak+"d";
 $("tcount").textContent=S.done.length+" completed · "+(CFG.tasks.length-S.done.length)+" available";
 $("f-i").textContent=S.inv;$("f-e").textContent="$"+f(S.refE);$("f-p").textContent=S.pend;
 $("r1").textContent="+$"+f(CFG.joinBonus);$("r2").textContent="+$"+f(CFG.taskBonus);
 $("lnk").value="https://t.me/"+CFG.bot+"?start=ref_"+UID;$("net").value=S.net;$("addr").value=S.addr;
 $("pt").textContent=S.pin?"PIN set":"PIN required";
 $("lim").textContent="Min "+f(CFG.min)+" · Max "+f(CFG.max)+" USDT · Fee "+f(CFG.fee)+" USDT";
 $("act").innerHTML=S.act.length?S.act.map(function(a){return '<div class="li"><div><b>'+a[0]+'</b><div class="mu">'+a[2]+'</div></div><span class="tag num">+$'+f(a[1])+'</span></div>'}).join(""):'<div class="mu">No activity yet. Start a task.</div>';
 chips("hf",[["all","All payouts"],["pending","Pending"],["paid","Paid"]],hf,function(v){hf=v;render()});
 var H=S.hist.filter(function(h){return hf=="all"||h[3]==hf});
 $("hist").innerHTML=H.length?H.map(function(h){return '<div class="li"><div><b style="color:var(--tx)">'+f(h[0])+' USDT · '+h[1]+'</b><div>'+h[2]+'</div></div><span class="tag" style="background:#3a2d0a;color:var(--g)">Pending</span></div>'}).join(""):"No withdrawals in this status. Available balance: "+f(S.bal)+" USDT";
 chips("tf",[["all","All "+CFG.tasks.length],["tg","Telegram "+CFG.tasks.filter(function(x){return x.k=="tg"}).length],["web","Website "+CFG.tasks.filter(function(x){return x.k=="web"}).length]],tf,function(v){tf=v;render()});
 var T=$("tasks");T.innerHTML="";
 CFG.tasks.filter(function(k){return tf=="all"||k.k==tf}).forEach(function(k){
  var d=S.done.indexOf(k.id)>-1,rv=S.review.indexOf(k.id)>-1,c=document.createElement("div");c.className="card";
  var lab=d?"Completed":rv?"Under review":k.k=="tg"?"Verify & Claim":"Upload proof";
  c.innerHTML='<div class="row"><div class="ib"><svg class="ico"><use href="#'+(k.k=="tg"?'i-tg':'i-web')+'"/></svg></div><div style="flex:1"><div class="mu" style="color:var(--g)">'+(k.k=="tg"?"Telegram":"Website · Screenshot")+'</div><b>'+k.t+'</b></div><span class="tag num">+'+f(k.r)+'</span></div><div class="mu" style="margin:8px 0 12px">'+k.d+'</div><div class="grid"><button class="btn o s" '+(d?"disabled":"")+'>'+(k.k=="tg"?"Open channel":"Open website")+'</button><button class="btn s" '+(d||rv?"disabled":"")+'>'+lab+'</button></div>';
  var b=c.querySelectorAll("button");b[0].onclick=function(){window.open(k.url,"_blank");k._at=Date.now()};b[1].onclick=function(){task(k)};T.appendChild(c)})}
function task(k){
 if(!k._at){toast("Open the task first");return}
 if(Date.now()-k._at<6000){toast("Complete the task, then verify");return}
 if(k.k=="web"){var i=document.createElement("input");i.type="file";i.accept="image/*";i.onchange=function(){if(i.files.length){S.review.push(k.id);save();render();toast("Proof sent for review")}};i.click();return}
 api("verify",{tid:k.id}).then(function(d){if(!d.ok){toast("Join the channel first");return}S.done.push(k.id);add(k.r,k.t);toast("+$"+f(k.r)+" USDT")}).catch(function(){toast("Server offline")})}
function daily(){var d=new Date().toDateString();if(S.last==d){toast("Already claimed today");return}
 S.streak=(S.last==new Date(Date.now()-864e5).toDateString())?S.streak+1:1;S.last=d;add(CFG.daily,"Daily check-in");toast("+$"+f(CFG.daily))}
function redeem(){var c=$("gc").value.trim().toUpperCase();api("redeem",{code:c}).then(function(d){if(!d.ok){toast(d.err||"Invalid code");return}add(d.amt,"Gift code "+c);$("gc").value="";toast("Redeemed")}).catch(function(){toast("Server offline")})}
function copyLink(){var i=$("lnk");i.select();try{navigator.clipboard.writeText(i.value)}catch(e){document.execCommand("copy")}toast("Link copied")}
function share(){location.href="https://t.me/share/url?url="+encodeURIComponent($("lnk").value)+"&text="+encodeURIComponent("Earn USDT with Vortex USDT")}
function saveW(){S.net=$("net").value;S.addr=$("addr").value.trim();save();toast("Address saved")}
function okAddr(n,a){return n=="TRC20"?/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(a):n=="TON"?/^(UQ|EQ)[\w-]{46}$/.test(a):/^0x[a-fA-F0-9]{40}$/.test(a)}
function setPin(){var p=$("pin").value;if(!/^\d{4}$/.test(p)){toast("PIN must be 4 digits");return}S.pin=p;$("pin").value="";save();render();toast("PIN set")}
function openSheet(w){var h="";
 if(w=="wd")h='<h3>Withdraw USDT</h3><div class="mu">Balance '+f(S.bal)+' · Min '+f(CFG.min)+' · Fee '+f(CFG.fee)+'</div><input id="wa" type="number" step="0.01" placeholder="Amount"><input id="wp" type="password" inputmode="numeric" maxlength="4" placeholder="PIN"><button class="btn" onclick="withdraw()">Confirm withdrawal</button>';
 if(w=="lb")h='<h3>Leaderboard</h3>'+CFG.lb.map(function(x,i){return '<div class="li"><b>'+(i+1)+'. '+x[0]+'</b><span class="tag num">'+x[1]+' invites</span></div>'}).join("");
 if(w=="proof")h='<h3>Payout proofs</h3>'+CFG.proofs.map(function(x){return '<div class="card" style="padding:12px"><b>New successful payout</b><div class="mu">Amount: '+x[0]+' USDT · '+x[1]+'<br>Receiver: '+x[2]+'</div></div>'}).join("")+'<a href="https://t.me/TGCRYPTOUPDATEZ" target="_blank"><button class="btn gd">View payout channel</button></a>';
 $("shc").innerHTML=h+'<button class="btn o" style="margin-top:10px" onclick="closeSheet()">Close</button>';$("sh").classList.add("on")}
function closeSheet(){$("sh").classList.remove("on")}
function withdraw(){var a=+$("wa").value,p=$("wp").value;
 if(!S.pin){toast("Set your PIN first");return}if(p!=S.pin){toast("Wrong PIN");return}
 if(!okAddr(S.net,S.addr)){toast("Save a valid "+S.net+" address first");return}
 if(S.inv<CFG.needRefs||S.done.length<CFG.needTasks){toast("Complete the withdrawal requirements");return}
 if(a<CFG.min||a>CFG.max){toast("Allowed: "+f(CFG.min)+" to "+f(CFG.max)+" USDT");return}if(a>S.bal){toast("Insufficient balance");return}
 api("withdraw",{amount:a,net:S.net,addr:S.addr}).then(function(d){if(!d.ok){toast(d.err||"Failed");return}S.bal-=a;S.hist.unshift([a-CFG.fee,S.net,new Date().toLocaleDateString(),"pending"]);save();render();closeSheet();toast("Withdrawal submitted")}).catch(function(){toast("Server offline")})}
render();
fetch("/api/config").then(function(r){return r.json()}).then(function(c){Object.assign(CFG,c);render()}).catch(function(){});
api("me").then(function(d){if(d.banned){document.body.innerHTML="<p style='padding:40px'>Account banned</p>";return}if(d.state){S=Object.assign(S,d.state);S.hist=d.wd||[];render()}}).catch(function(){});
