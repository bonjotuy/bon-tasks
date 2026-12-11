{
const SHID_NOTE='共有シート（スロハ和束_打ち合わせログ）を読めませんでした。';
const PAL=['#a77bff','#ff5c9a','#00a8c6','#e0a100','#8a8aa0'];
let regs=[],tasks=[],prog=[],shared=[],ord={},shErr='',editing='',sure=false,cur='今日',ready=false;
let API='',KEY='',folder='';
const tabs=['今日','単発','構想','受け箱'];
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const today=new Date();today.setHours(0,0,0,0);
const TODAY=ymd(today);
const stamp=()=>{const d=new Date();return `${ymd(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`};
const doneMs=s=>{const m=String(s||'').match(/(\d{4})\D(\d{1,2})\D(\d{1,2})(?:\D+(\d{1,2}):(\d{2}))?/);return m?new Date(+m[1],m[2]-1,+m[3],+(m[4]||0),+(m[5]||0)).getTime():0};
const recent=t=>Date.now()-doneMs(t.doneAt)<864e5;
let showDone=false;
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
function saveCache(){try{localStorage.setItem('tc',JSON.stringify({regs,tasks,prog,ord,shared}))}catch(e){}}
function loadCache(){try{const c=JSON.parse(localStorage.getItem('tc')||'null');if(c){regs=c.regs||[];tasks=c.tasks||[];prog=c.prog||[];ord=c.ord||{};shared=c.shared||[];return true}}catch(e){}return false}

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
  ord={};(d.ord||[]).forEach(r=>{if(r[0])ord[r[0]]=parseFloat(r[1])||0});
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
const saveOrder=()=>push({op:'order',rows:Object.entries(ord).map(([k,v])=>[k,String(v)])});
function saveShared(t,set){push({op:'shared',row:t.row,check:t.check,set});if('text' in set)t.check=set.text}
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
function visible(k){
 return tasks.concat(shared).filter(t=>{
  if(t.kind==='却下'||t.kind==='削除'||t.gone)return false;
  if(t.done&&!recent(t))return false;
  if(k==='今日'){if(t.kind==='今日')return true;const d=t.due&&parse(t.due);return t.kind==='単発'&&d&&d<=today}
  return t.kind===k;
 });
}
function doneList(){
 $('#tabs').hidden=true;
 const rows=tasks.concat(shared).filter(t=>t.done&&!t.gone&&t.kind!=='削除'&&t.kind!=='却下').sort((a,b)=>doneMs(b.doneAt)-doneMs(a.doneAt)).slice(0,150);
 $('#list').innerHTML=`<div class="fhead"><button class="back" data-a="undone">← 戻る</button><b>完了したタスク</b></div>`+(rows.length?rows.map(t=>{
  const id=esc(t.id),when=t.doneAt?String(t.doneAt).replace(/^\d{4}-0?(\d+)-0?(\d+)/,'$1/$2'):'';
  return `<div class="row dn" data-id="${id}"><button class="ck" data-a="ck" data-id="${id}" aria-label="未完了に戻す">✓</button><div class="tt">${esc(t.t)}<div class="meta">${t.p?`<span class="pill" style="--c:${color(t.p)}">${esc(t.p)}</span>`:''}${when?`<span class="due">${esc(when)} 完了</span>`:''}</div></div></div>`}).join(''):'<div class="empty">完了したタスクはまだありません</div>');
}
function list(){
 if(showDone){doneList();return}
 $('#tabs').hidden=false;
 $('#tabs').innerHTML=tabs.map(k=>{const c=visible(k).filter(t=>!t.done).length;
  return `<button class="tab" role="tab" aria-selected="${k===cur}" data-k="${k}">${k==='今日'?'今日やること':k}${c?`<span>${c}</span>`:''}</button>`}).join('');
 const O=t=>t.id in ord?ord[t.id]:1e9;
 if((cur==='単発'||cur==='構想')&&!folder){folders();return}
 const inFolder=(cur==='単発'||cur==='構想');
 const rows=visible(cur).filter(t=>!inFolder||(t.p||'__none')===folder).sort((a,b)=>(a.done-b.done)||(O(a)-O(b))||String(a.due||'9').localeCompare(String(b.due||'9')));
 $('#list').innerHTML=rows.length?rows.map(t=>{
  let due='';const d=t.due&&parse(t.due);
  if(d){const diff=Math.round((d-today)/864e5);due=`<span class="due${diff<=3?' soon':''}">${fmt(d)}まで・${diff>0?`あと${diff}日`:diff===0?'今日まで':'期限切れ'}</span>`}
  const meta=`<div class="meta">${t.p?`<span class="pill" style="--c:${color(t.p)}">${esc(t.p)}</span>`:''}${t.seiya?'<span class="pill" style="--c:var(--sy)">せいやさんと</span>':''}${t.from?`<span class="due">${esc(t.from)}から</span>`:''}${due}</div>`;
  const id=esc(t.id);
  if(t.kind==='受け箱')return `<div class="row" data-id="${id}"><div class="tt">${esc(t.t)}${meta}</div><div class="ib"><button class="ok" data-a="ok" data-id="${id}">入れる</button><button data-a="no" data-id="${id}">いらない</button></div></div>`;
  if(t.id===editing)return editor(t);
  return `<div class="row${t.done?' dn':''}" data-id="${id}">${t.done?'':'<span class="hd" aria-label="並び替え">⠿</span>'}<button class="ck" data-a="ck" data-id="${id}" aria-label="完了">${t.done?'✓':''}</button><div class="tt">${esc(t.t)}${meta}</div><div class="ib">${t.kind!=='今日'&&!t.done&&t.src!=='sh'?`<button data-a="td" data-id="${id}">今日やる</button>`:''}${t.done?'':`<button class="pen" data-a="ed" data-id="${id}">✎ 編集</button>`}</div></div>`;
 }).join(''):`<div class="empty">${ready?'ここは空っぽです':'読み込み中…'}</div>`;
 if(inFolder)$('#list').insertAdjacentHTML('afterbegin',`<div class="fhead"><button class="back" data-a="back">← 一覧</button><b>${esc(folder==='__none'?'案件なし':folder)}</b></div>`);
 if(shErr&&(cur==='単発'||cur==='構想'))$('#list').insertAdjacentHTML('afterbegin',`<div class="banner">${esc(shErr)}</div>`);
}
function folders(){
 const g={};
 visible(cur).filter(t=>!t.done).forEach(t=>{const k=t.p||'__none';(g[k]=g[k]||[]).push(t)});
 const keys=Object.keys(g).sort((x,y)=>{const ix=projList().indexOf(x),iy=projList().indexOf(y);return (ix<0?999:ix)-(iy<0?999:iy)||(x==='__none')-(y==='__none')});
 $('#list').innerHTML=keys.length?`<div class="folders">${keys.map(k=>{
  const n=g[k].length,soon=g[k].map(t=>t.due&&parse(t.due)).filter(Boolean).sort((a,b)=>a-b)[0];
  const diff=soon?Math.round((soon-today)/864e5):null;
  return `<button class="fd" style="--c:${k==='__none'?'#8a8aa0':color(k)}" data-a="folder" data-f="${esc(k)}"><i></i><b>${esc(k==='__none'?'案件なし':k)}</b><span>${n}件</span>${soon?`<span class="${diff<=3?'soon':''}">近い期限 ${fmt(soon)}</span>`:''}</button>`}).join('')}</div>`:`<div class="empty">${ready?'ここは空っぽです':'読み込み中…'}</div>`;
 if(shErr)$('#list').insertAdjacentHTML('afterbegin',`<div class="banner">${esc(shErr)}</div>`);
}
function projList(){return [...new Set([...regs.map(r=>r.name),'スロハ和束',...tasks.map(t=>t.p).filter(Boolean)])]}
function editor(t){
 const sh=t.src==='sh',kinds=sh?['単発','構想']:['今日','単発','構想'];
 const d=t.due&&parse(t.due),dv=d?ymd(d):'';
 return `<div class="row" data-id="${esc(t.id)}"><form class="ed" id="edForm">
  <input id="edText" value="${esc(t.t)}" aria-label="内容">
  <div class="two">
   <select id="edKind" aria-label="種類">${kinds.map(k=>`<option${k===t.kind?' selected':''}>${k}</option>`).join('')}</select>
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
$('#tabs').addEventListener('click',e=>{const b=e.target.closest('.tab');if(b){cur=b.dataset.k;folder='';editing='';sure=false;list()}});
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
 t.t=v;t.kind=kind;t.due=due;t.p=$('#edProj').value;t.seiya=$('#edSy').checked;
 list();saveTask(t);
});
$('#list').addEventListener('click',e=>{
 const b=e.target.closest('button[data-a]');if(!b)return;
 const a=b.dataset.a;
 if(a==='folder'){folder=b.dataset.f;list();window.scrollTo({top:$('#tabs').offsetTop-8});return}
 if(a==='undone'){showDone=false;list();return}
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
 if(t.src==='sh'){
  if(a==='ck'){t.done=!t.done;t.doneAt=t.done?stamp():'';list();saveShared(t,{state:t.done?'完了':t.prev})}
  return;
 }
 if(a==='ck'){t.done=!t.done;t.doneAt=t.done?stamp():''}
 if(a==='td')t.kind='今日';
 if(a==='ok')t.kind=t.due?'単発':'今日';
 if(a==='no')t.kind='却下';
 list();saveTask(t);
});
$('#addForm').addEventListener('submit',e=>{
 e.preventDefault();const v=$('#addText').value.trim();if(!v||!guard())return;
 const t={id:'t'+Date.now().toString(36),kind:$('#addKind').value,t:v,p:$('#addProj').value,due:$('#addDue').value,seiya:false,from:'アプリ',done:false,made:TODAY,doneAt:''};
 tasks.push(t);$('#addText').value='';$('#addDue').value='';cur=t.kind;folder=(cur==='単発'||cur==='構想')?(t.p||'__none'):'';closeAdd();list();saveTask(t);
});
function openAdd(){
 $('#addSheet').hidden=false;$('#fab').hidden=true;
 if(cur!=='受け箱')$('#addKind').value=cur;
 if(folder)$('#addProj').value=folder==='__none'?'':folder;
 $('#addText').focus();
}
function closeAdd(){$('#addSheet').hidden=true;$('#fab').hidden=false}
$('#fab').addEventListener('click',openAdd);
$('#doneBtn').addEventListener('click',()=>{showDone=!showDone;editing='';sure=false;list();if(showDone)window.scrollTo({top:$('#list').offsetTop-60})});
$('#addClose').addEventListener('click',closeAdd);
/* come back to the app after a while: re-read, unless changes are still waiting to be sent */
document.addEventListener('visibilitychange',()=>{
 if(document.visibilityState==='visible'&&ready&&!ops.length&&!busy&&!editing&&Date.now()-loadedAt>60000)load();
 if(document.visibilityState==='hidden')flush();
});
$('#reload').addEventListener('click',()=>{if(!ops.length)load()});

/* ---------- boot ---------- */
if(loadCache()){render();setSync('前回の内容を表示中…')}else render();
load();
}
