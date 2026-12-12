{
const SHID_NOTE='共有シート（スロハ和束_打ち合わせログ）を読めませんでした。';
const PAL=['#a77bff','#ff5c9a','#00a8c6','#e0a100','#8a8aa0'];
let regs=[],tasks=[],prog=[],shared=[],ord={},tday={},wipSh={},shErr='',editing='',sure=false,cur='今日',ready=false;
let API='',KEY='',folder='';
const tabs=['今日','進行中','単発','構想','買い物','全'];
const TABNAME={'今日':'今日やること','進行中':'進行中','単発':'タスク一覧','構想':'ネタ帳','買い物':'買い物リスト'};
const NAVNAME={'今日':'ホーム','進行中':'進行中','単発':'タスク一覧','構想':'ネタ帳','買い物':'買い物リスト','全':'すべて'};
const ICON={
 '今日':'<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
 '進行中':'<circle cx="12" cy="12" r="8.5"/><path d="M10 8.5l5 3.5-5 3.5z"/>',
 '単発':'<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.2"/><circle cx="4.5" cy="12" r="1.2"/><circle cx="4.5" cy="18" r="1.2"/>',
 '構想':'<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
 '買い物':'<path d="M3 4h2.5l2.2 10.5h10.6L20.5 7H6.6"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
 '全':'<path d="M3 13l3-8h12l3 8v6H3z"/><path d="M3 13h5l1.5 2.5h5L16 13h5"/>'};
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const today=new Date();today.setHours(0,0,0,0);
const TODAY=ymd(today);
const stamp=()=>{const d=new Date();return `${ymd(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`};
const doneMs=s=>{const m=String(s||'').match(/(\d{4})\D(\d{1,2})\D(\d{1,2})(?:\D+(\d{1,2}):(\d{2}))?/);return m?new Date(+m[1],m[2]-1,+m[3],+(m[4]||0),+(m[5]||0)).getTime():0};
const recent=t=>Date.now()-doneMs(t.doneAt)<864e5;
let allf='';
const mon=new Date(today);mon.setDate(today.getDate()-((today.getDay()+6)%7));const WEEK=ymd(mon);
const fmt=d=>`${d.getMonth()+1}/${d.getDate()}（${'日月火水木金土'[d.getDay()]}）`;
const parse=s=>{const m=String(s).match(/(\d{4})\D(\d{1,2})\D(\d{1,2})/);return m?new Date(+m[1],m[2]-1,+m[3]):null};
const color=name=>{const r=regs.find(x=>x.name===name);if(r)return r.color;if(name==='スロハ和束')return '#ff5c9a';let h=0;for(const c of String(name))h=(h*31+c.charCodeAt(0))>>>0;return name?PAL[h%PAL.length]:'#8a8aa0'};
const safeColor=c=>/^#[0-9a-f]{3,8}$/i.test(c)?c:'#8a8aa0';
const truthy=v=>v===true||/^(true|1|はい|○|yes)$/i.test(String(v||'').trim());
$('#date').textContent=fmt(today)+` ・ ${mon.getMonth()+1}/${mon.getDate()}週`;

function setSync(t,err){const s=$('#sync');s.textContent=t;s.classList.toggle('err',!!err)}
function banner(t){const b=$('#banner');b.hidden=!t;b.textContent=t||''}

/* ---------- settings: URL and key live only on this device ---------- */
function ls(k,v){try{if(v===undefined)return localStorage.getItem(k)||'';localStorage.setItem(k,v)}catch(e){return ''}}
(function readSetup(){
 const m=location.hash.match(/^#setup=([^|]+)\|(.+)$/);
 if(m){ls('api',decodeURIComponent(m[1]));ls('key',decodeURIComponent(m[2]));history.replaceState(null,'',location.pathname)}
 API=ls('api')||'https://script.google.com/macros/s/AKfycbxxbO8Q21vygD8Dlu4qzQCOrzei3mvRICrSbqE5aeKlTBDFkrjaJB5_Wlbjt9CmDsO9/exec';KEY=ls('key');
})();
function showSetup(msg){
 $('#setup').hidden=false;$('#setupMsg').textContent=msg||'';
 $('#setApi').value=API;$('#setKey').value=KEY;
}
$('#setupForm').addEventListener('submit',e=>{
 e.preventDefault();API=$('#setApi').value.trim();KEY=$('#setKey').value.trim();
 if(!/^https:\/\/script\.google\.com\//.test(API)||!KEY){$('#setupMsg').textContent='URLと合言葉を確かめてください。';return}
 ls('api',API);ls('key',KEY);$('#setup').hidden=true;load();
});
$('#gear').addEventListener('click',()=>showSetup(''));

/* ---------- cache (this device only, for a fast first paint) ---------- */
function saveCache(){try{localStorage.setItem('tc',JSON.stringify({regs,tasks,prog,ord,tday,wipSh,shared}))}catch(e){}}
function loadCache(){try{const c=JSON.parse(localStorage.getItem('tc')||'null');if(c){regs=c.regs||[];tasks=c.tasks||[];prog=c.prog||[];ord=c.ord||{};tday=pruneDay(c.tday||{});wipSh=c.wipSh||{};shared=c.shared||[];return true}}catch(e){}return false}

/* ---------- today's picks: kept in the 並び順 tab as "today:<id>" = yyyymmdd (.5 = 今日の分できた) ---------- */
const DAYNUM=+TODAY.replace(/-/g,'');
function pruneDay(o){const r={};for(const k in o)if(o[k]&&o[k].d===TODAY)r[k]=o[k];return r}
function readDay(k,v){const n=parseFloat(v)||0;if(Math.floor(n)===DAYNUM)tday[k]={d:TODAY,c:n%1>0}}
const dayVal=x=>x&&x.d===TODAY?String(DAYNUM+(x.c?.5:0)):'0';

/* ---------- read ---------- */
let loadedAt=0;
async function load(){
 if(!API||!KEY){showSetup('最初に、GASのURLと合言葉を入れてください。');setSync('未設定',true);return}
 setSync('読み込み中…');
 try{
  const res=await fetch(API+'?key='+encodeURIComponent(KEY),{cache:'no-store'});
  const d=await res.json();
  if(!d.ok){if(d.error==='key'){showSetup('合言葉が違うようです。');setSync('未設定',true)}else{setSync('読み込めませんでした',true)}return}
  regs=(d.regs||[]).filter(r=>r[0]).map(r=>({name:r[0],color:safeColor(r[1]),unit:r[2]||'本',count:Math.max(1,parseInt(r[3])||1),steps:String(r[4]||'').split(/[,、，]/).map(s=>s.trim()).filter(Boolean),dl:r[5]||''}));
  tasks=(d.tasks||[]).map(r=>({id:r[0],kind:r[1]||'単発',t:r[2]||'',p:r[3]||'',due:r[4]||'',seiya:truthy(r[5]),from:r[6]||'',done:truthy(r[7]),made:r[8]||'',doneAt:r[9]||''})).filter(t=>t.t&&t.id);
  prog=(d.prog||[]).map(r=>({week:r[0],p:r[1],n:parseInt(r[2])||0,v:parseInt(r[3])||0,title:r[4]||''})).filter(x=>x.week);
  ord={};tday={};wipSh={};(d.ord||[]).forEach(r=>{if(!r[0])return;const k=String(r[0]);if(k.startsWith('wip:')){if(parseFloat(r[1])>0)wipSh[k.slice(4)]=1}else if(k.startsWith('today:'))readDay(k.slice(6),r[1]);else ord[k]=parseFloat(r[1])||0});
  if(d.shared){shared=parseShared(d.shared);shErr=''}else shErr=SHID_NOTE;
  ready=true;loadedAt=Date.now();banner('');setSync('同期済み');saveCache();render();
 }catch(e){setSync('読み込めませんでした',true);banner('つながりませんでした。電波を確かめて、もう一度開いてください。')}
}
function parseShared(v){
 const out=[];
 v.forEach((r,i)=>{
  const kind=String(r[1]||'').trim(),st=String(r[7]||'').trim(),who=String(r[5]||''),t=String(r[2]||'').trim();
  if(!t||st==='ボツ')return;
  const fin=st==='完了';
  const me=/ぼん/.test(who),sy=/聖也|せいや|セイヤ/.test(who);
  let k='';
  if(kind==='やること'){if(sy&&!me)return;k='単発'}
  else if(kind==='アイデア'||kind==='考え中')k='構想';
  else return;
  out.push({src:'sh',row:i+2,id:'s'+(i+2),check:t,kind:k,orig:kind,t,p:'スロハ和束',due:k==='単発'?String(r[6]||''):'',seiya:!who.trim()||sy,from:'共有シート',done:fin,doneAt:'',prev:fin?'未着手':(st||'未着手')});
 });
 return out;
}

/* ---------- write: changes are batched and sent in order ---------- */
let ops=[],timer=0,busy=false;
function push(op){ops.push(op);setSync('保存中…');clearTimeout(timer);timer=setTimeout(flush,400);saveCache()}
async function flush(){
 if(busy||!ops.length)return;
 busy=true;const batch=ops;ops=[];
 try{
  const res=await fetch(API,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({key:KEY,ops:batch})});
  const d=await res.json();if(!d.ok)throw new Error(d.error||'ng');
  setSync(ops.length?'保存中…':'保存済み');banner('');
 }catch(e){
  ops=batch.concat(ops);setSync('保存できませんでした',true);
  banner('保存できていない変更があります。電波が戻ったら、何か操作すると送り直します。');
 }finally{busy=false;if(ops.length&&!$('#sync').classList.contains('err'))flush()}
}
const taskRow=t=>[t.id,t.kind,t.t,t.p,t.due,t.seiya?'TRUE':'',t.from,t.done?'TRUE':'',t.made,t.doneAt];
const saveTask=t=>push({op:'task',row:taskRow(t)});
const saveProg=x=>push({op:'prog',row:[x.week,x.p,String(x.n),String(x.v),x.title]});
const saveOrder=()=>push({op:'order',rows:Object.entries(ord).map(([k,v])=>[k,String(v)]).concat(Object.entries(tday).map(([k,x])=>['today:'+k,dayVal(x)])).concat(Object.entries(wipSh).map(([k,v])=>['wip:'+k,v?'1':'0']))});
function setWip(t,on){wipSh[t.check]=on?1:0;saveOrder()}
function setDay(id,x){tday[id]=x||{d:'',c:false};saveOrder()}
function saveShared(t,set){push({op:'shared',row:t.row,check:t.check,set});if('text' in set){if(wipSh[t.check]&&set.text!==t.check){wipSh[set.text]=1;wipSh[t.check]=0;saveOrder()}t.check=set.text}}
function progOf(p,n){let x=prog.find(y=>y.week===WEEK&&y.p===p&&y.n===n);if(!x){x={week:WEEK,p,n,v:0,title:''};prog.push(x)}return x}

/* ---------- weekly deadlines (Japan time) ---------- */
const DL_DEFAULT={'藤田鉄工所':'月18:00','マウンテンバイク':'木17:00','週刊スローハウス':'土24:00'};
function dlSpec(r){
 const m=String(r.dl||DL_DEFAULT[r.name]||'').match(/([日月火水木金土])\D*(\d{1,2})(?::|時)?(\d{2})?/);
 return m?{dow:'日月火水木金土'.indexOf(m[1]),h:+m[2],mi:+(m[3]||0)}:null;
}
function nextDeadline(sp,now){
 const J=9*36e5,j=new Date(now+J);
 let t=Date.UTC(j.getUTCFullYear(),j.getUTCMonth(),j.getUTCDate())-J;
 t+=(((sp.dow-j.getUTCDay())+7)%7)*864e5+sp.h*36e5+sp.mi*6e4;
 while(t<=now)t+=7*864e5;
 while(t-7*864e5>now)t-=7*864e5;
 return t;
}
function dlText(r){
 const sp=dlSpec(r);if(!sp)return null;
 const now=Date.now(),left=nextDeadline(sp,now)-now;
 const d=Math.floor(left/864e5),h=Math.floor(left%864e5/36e5),mi=Math.max(1,Math.ceil(left%36e5/6e4));
 const rest=left<36e5?`あと${mi}分`:d?`あと${d}日${h}時間`:`あと${h}時間`;
 return {txt:`締切 ${'日月火水木金土'[sp.dow]}${sp.h}:${pad(sp.mi)}・${rest}`,soon:left<864e5};
}
function tickDeadlines(){
 document.querySelectorAll('.dl[data-p]').forEach(el=>{
  const r=regs.find(x=>x.name===el.dataset.p);const t=r&&dlText(r);
  if(t){el.textContent=t.txt;el.classList.toggle('soon',t.soon)}
 });
}
setInterval(tickDeadlines,6e4);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)tickDeadlines()});

/* ---------- render ---------- */
function board(){
 let done=0,all=0;
 $('#board').innerHTML=regs.map(r=>{
  const xs=Array.from({length:r.count},(_,i)=>prog.find(y=>y.week===WEEK&&y.p===r.name&&y.n===i+1)||{v:0,title:''});
  const L=r.steps.length||1,fin=xs.filter(x=>x.v>=L).length;done+=fin;all+=r.count;
  const pct=xs.reduce((a,x)=>a+Math.min(x.v,L),0)/(r.count*L)*100;
  return `<article class="pc" style="--c:${r.color}">
   <div class="pc-top"><div class="pc-name"><h2>${esc(r.name)}</h2>${(t=>t?`<span class="dl${t.soon?' soon':''}" data-p="${esc(r.name)}">${esc(t.txt)}</span>`:'')(dlText(r))}</div><div class="big">${fin}<small>/${r.count}${esc(r.unit)}</small></div></div>
   <div class="bar"><i style="width:${pct}%"></i></div>
   <div class="items">${xs.map((x,i)=>`<div class="it"><div class="ttl"><b>${i+1}${esc(r.unit)}目</b><input data-p="${esc(r.name)}" data-n="${i+1}" value="${esc(x.title)}" placeholder="タイトルを入れる" aria-label="${i+1}${esc(r.unit)}目のタイトル"></div><div class="steps">${
     r.steps.map((s,si)=>`<button class="st${si<x.v?' on':''}" data-p="${esc(r.name)}" data-n="${i+1}" data-s="${si}">${esc(s)}${si<x.v?' ✓':''}</button>`).join('')
   }</div></div>`).join('')}</div></article>`;
 }).join('')||(ready?'<div class="empty">定期案件がまだありません</div>':'');
 $('#weekSum').textContent=`今週の定期 ${done}/${all} 完了`;
}
const K=t=>t.src==='sh'&&t.kind==='単発'&&wipSh[t.check]?'進行中':t.kind;
const alive=t=>!(t.kind==='却下'||t.kind==='削除'||t.gone)&&!(t.done&&!recent(t));
const marked=t=>!!(tday[t.id]&&tday[t.id].d===TODAY);
const dueToday=t=>{const d=t.due&&parse(t.due);return !!(d&&d<=today)};
function isToday(t){if(t.kind==='今日')return true;if(t.kind!=='単発'&&K(t)!=='進行中')return false;return marked(t)||dueToday(t)}
const dayDone=t=>!!(marked(t)&&tday[t.id].c);
function visible(k){
 return tasks.concat(shared).filter(t=>{
  if(!alive(t))return false;
  if(k==='今日')return isToday(t);
  if(k==='単発')return t.kind==='単発'||t.kind==='今日'||t.kind==='進行中';
  return K(t)===k;
 });
}
const inbox=()=>tasks.filter(t=>t.kind==='受け箱'&&!t.done);
function doneRows(){
 return tasks.concat(shared).filter(t=>t.done&&!t.gone&&t.kind!=='削除'&&t.kind!=='却下').sort((a,b)=>doneMs(b.doneAt)-doneMs(a.doneAt)).slice(0,150);
}
function doneHtml(rows){
 return rows.length?rows.map(t=>{
  const id=esc(t.id),when=t.doneAt?String(t.doneAt).replace(/^\d{4}-0?(\d+)-0?(\d+)/,'$1/$2'):'';
  return `<div class="row dn" data-id="${id}"><button class="ck" data-a="ck" data-id="${id}" aria-label="未完了に戻す">✓</button><div class="tt">${esc(t.t)}<div class="meta">${t.p?`<span class="pill" style="--c:${color(t.p)}">${esc(t.p)}</span>`:''}${when?`<span class="due">${esc(when)} 完了</span>`:''}</div></div></div>`}).join(''):'<div class="empty">完了したタスクはまだありません</div>';
}
function tabCount(k){if(k==='全')return inbox().length;const v=visible(k).filter(t=>!t.done);return k==='今日'?v.filter(t=>!dayDone(t)).length:v.length}
function metaOf(t){
 let due='';const d=t.due&&parse(t.due);
 if(d){const diff=Math.round((d-today)/864e5);due=`<span class="due${diff<=3?' soon':''}">${fmt(d)}まで・${diff>0?`あと${diff}日`:diff===0?'今日まで':'期限切れ'}</span>`}
 const tag=(cur!=='進行中'&&K(t)==='進行中')?'<span class="pill tagc">進行中</span>':'';
 return `<div class="meta">${t.p?`<span class="pill" style="--c:${color(t.p)}">${esc(t.p)}</span>`:''}${tag}${t.seiya?'<span class="pill" style="--c:var(--sy)">せいやさんと</span>':''}${t.from?`<span class="due">${esc(t.from)}から</span>`:''}${due}</div>`;
}
function rowHtml(t){
 const id=esc(t.id),meta=metaOf(t);
 if(t.kind==='受け箱')return `<div class="row" data-id="${id}"><div class="tt">${esc(t.t)}${meta}</div><div class="ib"><button class="ok" data-a="ok" data-id="${id}">入れる</button><button data-a="buy" data-id="${id}">買い物へ</button><button data-a="no" data-id="${id}">いらない</button></div></div>`;
 if(t.id===editing)return editor(t);
 const hd=t.done?'':'<span class="hd" aria-label="並び替え">⠿</span>';
 if(cur==='今日'){
  if(t.done)return `<div class="row dn" data-id="${id}"><button class="ck" data-a="ck" data-id="${id}" aria-label="未完了に戻す">✓</button><div class="tt">${esc(t.t)}${meta}</div></div>`;
  const c=dayDone(t),out=(marked(t)||t.kind==='今日')?`<button data-a="tdoff" data-id="${id}">外す</button>`:'';
  return `<div class="row${c?' dd':''}" data-id="${id}">${hd}<button class="ck${c?' on':''}" data-a="tck" data-id="${id}" aria-label="${c?'今日の分できたを外す':'今日の分できた'}">${c?'✓':''}</button><div class="tt">${esc(t.t)}${meta}</div><div class="ib"><button class="fin" data-a="ck" data-id="${id}">完了</button>${out}</div></div>`;
 }
 const btn=[];
 if(!t.done&&cur!=='構想'&&cur!=='買い物'){
  if(isToday(t))btn.push(marked(t)||t.kind==='今日'?`<button class="on" data-a="tdoff" data-id="${id}">今日 ✓</button>`:'');
  else btn.push(`<button data-a="td" data-id="${id}">今日やる</button>`);
  if(K(t)==='進行中')btn.push(cur==='進行中'?`<button data-a="back1" data-id="${id}">一覧に戻す</button>`:'');
  else if(t.kind!=='構想')btn.push(`<button data-a="wip" data-id="${id}">進行中へ</button>`);
 }
 if(!t.done)btn.push(`<button class="pen" data-a="ed" data-id="${id}" aria-label="編集">✎</button>`);
 return `<div class="row${t.done?' dn':''}" data-id="${id}">${hd}<button class="ck" data-a="ck" data-id="${id}" aria-label="完了">${t.done?'✓':''}</button><div class="tt">${esc(t.t)}${meta}</div><div class="ib">${btn.join('')}</div></div>`;
}
function chips(rows){
 const g={};rows.filter(t=>!t.done).forEach(t=>{const k=t.p||'__none';g[k]=(g[k]||0)+1});
 const P=projList(),keys=Object.keys(g).sort((x,y)=>{const ix=P.indexOf(x),iy=P.indexOf(y);return (x==='__none')-(y==='__none')||(ix<0?999:ix)-(iy<0?999:iy)});
 const all=rows.filter(t=>!t.done).length;
 return `<div class="chips"><button class="chip${folder?'':' on'}" data-a="folder" data-f="">すべて<span>${all}</span></button>${keys.map(k=>`<button class="chip${folder===k?' on':''}" style="--c:${k==='__none'?'#8a8aa0':color(k)}" data-a="folder" data-f="${esc(k)}"><i></i>${esc(k==='__none'?'案件なし':k)}<span>${g[k]}</span></button>`).join('')}</div>`;
}
function list(){
 $('#board').hidden=cur!=='今日';
 $('#tabs').innerHTML='<div class="navin">'+tabs.map(k=>{const c=tabCount(k);
  return `<button class="tab" role="tab" aria-selected="${k===cur}" data-k="${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg><b>${NAVNAME[k]}</b>${c?`<span>${c}</span>`:''}</button>`}).join('')+'</div>';
 if(cur==='全'){
  const ib=inbox(),dn=doneRows();
  if(allf!=='inbox'&&allf!=='done')allf=ib.length?'inbox':'done';
  const fc=`<div class="chips"><button class="chip${allf==='inbox'?' on':''}" data-a="allf" data-f="inbox">振り分け前<span>${ib.length}</span></button><button class="chip${allf==='done'?' on':''}" data-a="allf" data-f="done">完了済み<span>${dn.length}</span></button></div>`;
  $('#list').innerHTML=`<h2 class="lh">すべて</h2>`+fc+(allf==='inbox'?(ib.length?ib.map(rowHtml).join(''):`<div class="empty">${ready?'振り分け前のタスクはありません':'読み込み中…'}</div>`):doneHtml(dn));
  return;
 }
 const O=t=>t.id in ord?ord[t.id]:1e9;
 const filt=(cur==='単発'||cur==='構想');
 const all=visible(cur);
 if(filt&&folder&&!all.some(t=>!t.done&&(t.p||'__none')===folder))folder='';
 const rows=all.filter(t=>!filt||!folder||(t.p||'__none')===folder).sort((a,b)=>(a.done-b.done)||(cur==='今日'?dayDone(a)-dayDone(b):0)||(O(a)-O(b))||String(a.due||'9').localeCompare(String(b.due||'9')));
 const empty={'買い物':'買うものはまだありません。＋で足せます。','今日':'今日やることはまだありません。進行中かタスク一覧で「今日やる」を押すとここに出ます。','進行中':'進行中のタスクはまだありません。タスク一覧で「進行中へ」を押すとここに出ます。'}[cur]||'ここは空っぽです';
 let html=rows.length?rows.map(rowHtml).join(''):`<div class="empty">${ready?empty:'読み込み中…'}</div>`;
 if(filt)html=chips(all)+html;
 html=`<h2 class="lh">${TABNAME[cur]}</h2>`+html;
 $('#list').innerHTML=html;
 if(shErr&&filt)$('#list').insertAdjacentHTML('afterbegin',`<div class="banner">${esc(shErr)}</div>`);
}
function projList(){return [...new Set([...regs.map(r=>r.name),'スロハ和束',...tasks.map(t=>t.p).filter(Boolean)])]}
function editor(t){
 const sh=t.src==='sh',kinds=sh?['単発','構想']:['単発','進行中','構想','買い物'],kk=t.kind==='今日'?'単発':t.kind;
 const d=t.due&&parse(t.due),dv=d?ymd(d):'';
 return `<div class="row" data-id="${esc(t.id)}"><form class="ed" id="edForm">
  <input id="edText" value="${esc(t.t)}" aria-label="内容">
  <div class="two">
   <select id="edKind" aria-label="種類">${kinds.map(k=>`<option value="${k}"${k===kk?' selected':''}>${TABNAME[k]}</option>`).join('')}</select>
   ${sh?'':`<select id="edProj" aria-label="案件"><option value="">案件なし</option>${projList().map(n=>`<option${n===t.p?' selected':''}>${esc(n)}</option>`).join('')}</select>`}
   <input id="edDue" type="date" value="${dv}" aria-label="期限">
  </div>
  ${sh?'<div class="due">共有シートの項目です。変えるとせいやさんにも反映されます。</div>':`<label><input type="checkbox" id="edSy"${t.seiya?' checked':''}>せいやさんと</label>`}
  <div class="btns"><button class="save" type="submit">保存</button><button type="button" data-a="cancel">やめる</button><button type="button" class="del${sure?' sure':''}" data-a="del" data-id="${esc(t.id)}">${sure?'本当に削除する':'削除'}</button></div>
 </form></div>`;
}
let sortable=null;
function makeSortable(){
 if(!window.Sortable||sortable)return;
 sortable=Sortable.create($('#list'),{handle:'.hd',animation:150,draggable:'.row',onEnd:()=>{
  const ids=[...$('#list').querySelectorAll('.row[data-id]')].map(r=>r.dataset.id);
  let max=Math.max(0,...Object.values(ord));
  const nums=ids.map(id=>id in ord?ord[id]:(max+=1)).sort((a,b)=>a-b);
  ids.forEach((id,i)=>ord[id]=nums[i]);
  if(guard())saveOrder();
 }});
}
function projOptions(){
 const keep=$('#addProj').value;
 $('#addProj').innerHTML='<option value="">案件なし</option>'+projList().map(n=>`<option>${esc(n)}</option>`).join('');
 $('#addProj').value=keep;
}
function render(){board();list();projOptions();makeSortable()}

/* ---------- events ---------- */
function guard(){if(!ready){banner('まだ読み込みが終わっていないので、保存できません。');return false}return true}
$('#board').addEventListener('click',e=>{
 const b=e.target.closest('.st');if(!b||!guard())return;
 const x=progOf(b.dataset.p,+b.dataset.n),s=+b.dataset.s;
 x.v=x.v===s+1?s:s+1;board();saveProg(x);
});
$('#board').addEventListener('change',e=>{
 const i=e.target.closest('.ttl input');if(!i||!guard())return;
 const x=progOf(i.dataset.p,+i.dataset.n);x.title=i.value.trim();saveProg(x);
});
$('#tabs').addEventListener('click',e=>{const b=e.target.closest('.tab');if(b){const same=cur===b.dataset.k;cur=b.dataset.k;folder='';editing='';sure=false;if(cur==='全'&&!same)allf='';list();window.scrollTo({top:0})}});
const findAny=id=>tasks.find(x=>x.id===id)||shared.find(x=>x.id===id);
$('#list').addEventListener('submit',e=>{
 e.preventDefault();const t=findAny(editing);if(!t||!guard())return;
 const v=$('#edText').value.trim();if(!v)return;
 const kind=$('#edKind').value,due=$('#edDue').value;
 editing='';sure=false;
 if(t.src==='sh'){
  const set={text:v,due:due?due.replace(/-/g,'/'):''};
  if(kind!==t.kind){set.kind=kind==='単発'?'やること':(t.orig==='考え中'?'考え中':'アイデア');t.orig=set.kind}
  t.t=v;t.kind=kind;t.due=due;list();saveShared(t,set);return;
 }
 const wasToday=t.kind==='今日';
 t.t=v;t.kind=kind;t.due=due;t.p=$('#edProj').value;t.seiya=$('#edSy').checked;
 if(wasToday&&kind!=='構想'&&kind!=='買い物')setDay(t.id,{d:TODAY,c:false});
 list();saveTask(t);
});
$('#list').addEventListener('click',e=>{
 const b=e.target.closest('button[data-a]');if(!b)return;
 const a=b.dataset.a;
 if(a==='folder'){folder=folder===b.dataset.f?'':b.dataset.f;editing='';sure=false;list();return}
 if(a==='allf'){allf=b.dataset.f;list();return}
 if(a==='back'){folder='';editing='';sure=false;list();return}
 if(a==='cancel'){editing='';sure=false;list();return}
 if(a==='ed'){editing=b.dataset.id;sure=false;list();const i=$('#edText');if(i)i.focus();return}
 if(!guard())return;
 const t=findAny(b.dataset.id);if(!t)return;
 if(a==='del'){
  if(!sure){sure=true;list();return}
  editing='';sure=false;
  if(t.src==='sh'){t.gone=true;list();saveShared(t,{state:'ボツ'})}else{t.kind='削除';list();saveTask(t)}
  return;
 }
 if(a==='td'){setDay(t.id,{d:TODAY,c:false});list();return}
 if(a==='tck'){const x=marked(t)?tday[t.id]:{d:TODAY,c:false};setDay(t.id,{d:TODAY,c:!x.c});list();return}
 if(a==='tdoff'){
  if(t.kind==='今日'&&t.src!=='sh'){t.kind='単発';setDay(t.id,null);list();saveTask(t);return}
  setDay(t.id,null);list();return;
 }
 if(t.src==='sh'&&(a==='wip'||a==='back1')){setWip(t,a==='wip');list();return}
 if(t.src==='sh'){
  if(a==='ck'){t.done=!t.done;t.doneAt=t.done?stamp():'';list();saveShared(t,{state:t.done?'完了':t.prev})}
  return;
 }
 if(a==='ck'){t.done=!t.done;t.doneAt=t.done?stamp():''}
 if(a==='wip')t.kind='進行中';
 if(a==='back1')t.kind='単発';
 if(a==='ok')t.kind='単発';
 if(a==='buy')t.kind='買い物';
 if(a==='no')t.kind='却下';
 list();saveTask(t);
});
$('#addForm').addEventListener('submit',e=>{
 e.preventDefault();const v=$('#addText').value.trim();if(!v||!guard())return;
 const k=$('#addKind').value;
 const t={id:'t'+Date.now().toString(36),kind:k==='今日'?'単発':k,t:v,p:$('#addProj').value,due:$('#addDue').value,seiya:false,from:'アプリ',done:false,made:TODAY,doneAt:''};
 tasks.push(t);$('#addText').value='';$('#addDue').value='';cur=k==='今日'?'今日':k;folder='';closeAdd();list();saveTask(t);
 if(k==='今日')setDay(t.id,{d:TODAY,c:false});
});
function openAdd(){
 $('#addSheet').hidden=false;$('#fab').hidden=true;
 $('#addKind').value=cur==='全'?'単発':cur;
 if(folder)$('#addProj').value=folder==='__none'?'':folder;
 $('#addText').focus();
}
function closeAdd(){$('#addSheet').hidden=true;$('#fab').hidden=false}
$('#fab').addEventListener('click',openAdd);
$('#addClose').addEventListener('click',closeAdd);
/* come back to the app after a while: re-read, unless changes are still waiting to be sent */
document.addEventListener('visibilitychange',()=>{
 if(document.visibilityState==='visible'&&ready&&!ops.length&&!busy&&!editing&&Date.now()-loadedAt>60000)load();
 if(document.visibilityState==='hidden')flush();
});
$('#reload').addEventListener('click',()=>{if(!ops.length)load()});

/* ---------- new version check: the home-screen app can keep an old copy ---------- */
const VER='nav6';
async function checkVer(){
 try{const h=await (await fetch('./?u='+Date.now(),{cache:'no-store'})).text();const m=h.match(/app\.js\?v=([\w-]+)/);
  if(m&&m[1]!==VER&&!$('#updBar')){$('#banner').insertAdjacentHTML('beforebegin','<div class="banner" id="updBar">新しい版があります。 <button id="upd" class="back">更新する</button></div>');$('#upd').onclick=()=>location.replace('./?v='+m[1])}}catch(e){}
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')checkVer()});
checkVer();

/* ---------- boot ---------- */
if(loadCache()){render();setSync('前回の内容を表示中…')}else render();
load();
}
