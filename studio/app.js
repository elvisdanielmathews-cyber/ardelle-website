{
const $=s=>document.querySelector(s);
const view=$('#view');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const r2=n=>Math.round((+n||0)*100)/100;
const money=n=>(n<0?'-':'')+'$'+Math.abs(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const pad=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const today=()=>iso(new Date());
const parse=s=>{const [y,m,d]=String(s).split('-').map(Number);return new Date(y,m-1,d)};
const addDays=(s,n)=>{if(!s)return '';const d=parse(s);d.setDate(d.getDate()+n);return iso(d)};
const fmt=s=>s?parse(s).toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'}):'';
const short=s=>s?parse(s).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'';
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const clone=o=>JSON.parse(JSON.stringify(o));
const X='<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const PLUS='<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';

const DEF={name:'Ardelle',tagline:'Events & decor',address:'',phone:'',email:'',website:'',prefix:'ARD-',next:1001,taxRate:0,taxLabel:'Sales tax',depositPct:25,depositLabel:'Deposit',depositDays:0,balanceDays:14,
methods:'Zelle (preferred): [your Zelle email or phone]\nCash App: [your $cashtag]\nVenmo: [your @handle]',
terms:'A 25% non-refundable deposit secures your date. The remaining balance is due 14 days before your event. Rental items must be returned in the condition received; damaged or missing pieces are billed at replacement cost.',
thanks:'Thank you for celebrating with us.'};
const EVENTS=['Birthday','Baptism','Anniversary','Baby shower','Bridal shower','Wedding','Graduation','Corporate','Holiday','Other'];
const CATS=['Decor package','Decor','Rental','Service','Fee'];
const METHODS=['Zelle','Cash App','Venmo','Cash','Other'];
const SAMPLE=[
['Signature decor package','Decor package','Backdrop, balloon garland, welcome sign and cake table styling',1200,true],
['Luxe decor package','Decor package','Full venue styling with florals, draping, lighting and tablescapes',2500,true],
['Balloon garland, per 10 ft','Decor','Organic garland in your colour palette',250,true],
['Custom backdrop with signage','Decor','',350,true],
['Floral centerpiece','Decor','Fresh or silk, per table',65,true],
['Chiavari chair','Rental','Gold or clear, with cushion',8,true],
['Banquet table, 6 ft','Rental','',12,true],
['Table linen','Rental','Floor-length, per table',15,true],
['Gold charger plate','Rental','',2.5,true],
['Delivery, setup and teardown','Service','',250,false],
['Day-of coordination','Service','Up to 6 hours on site',400,false],
['Travel fee, per mile','Fee','Beyond 25 miles from the studio',1.25,false]];

let crew=[],crewDirty=false,crewT=0;
const S={settings:{...DEF},invoices:{},clients:{},catalog:{},events:{},tasks:{},costings:{}};
let sb=null,mode='loading',cur=null,filter='all',q='',ready=false,me='',myRole='staff',admin=false,team={};
const nm=id=>id===me?'you':(team[id]?.name||team[id]?.email||'a teammate');
async function who(){}
const TABLES=['invoices','clients','catalog','events','tasks','costings'];
const OPTIONAL=['events','tasks','costings'];

/* ---------- storage (Supabase) ---------- */
const timers={},chains={},dirty=new Set();
function state(t){$('#savestate').textContent=t}
function save(col,id){const k=col+'/'+id;dirty.add(k);clearTimeout(timers[k]);state('Saving…');timers[k]=setTimeout(()=>flush(col,id),450)}
function flush(col,id){const k=col+'/'+id;const data=col==='settings'?S.settings:S[col][id];
 chains[k]=(chains[k]||Promise.resolve()).then(async()=>{if(!data)return;const {error}=await sb.from(col).upsert({id,data:clone(data)});if(error)throw error})
 .then(()=>{dirty.delete(k);state('All saved')}).catch(e=>{state('Not saved');toast(/permission|policy|denied/i.test(e?.message||'')?'You don\'t have permission to change that.':'Could not save. Check your connection and try again.')})}
function remove(col,id){delete S[col][id];const k=col+'/'+id;clearTimeout(timers[k]);dirty.delete(k);
 chains[k]=(chains[k]||Promise.resolve()).then(async()=>{const {error}=await sb.from(col).delete().eq('id',id);if(error)throw error}).catch(()=>toast('Could not delete. Try again.'))}

function applyRow(col,row){
 if(col==='settings'){if(row.id==='crew'&&!crewDirty){crew=(row.data?.list||[]);return}if(row.id==='main'&&!dirty.has('settings/main'))S.settings={...DEF,...row.data};return}
 if(dirty.has(col+'/'+row.id))return;
 if(cur&&col==='invoices'&&row.id===cur.id)return;
 if(curEv&&col==='events'&&row.id===curEv.id&&view.contains(document.activeElement))return;
 if(curCost&&col==='costings'&&row.id===curCost.id)return;
 S[col][row.id]={...row.data,id:row.id,createdBy:row.created_by??row.data.createdBy,updatedBy:row.updated_by??row.data.updatedBy};
}
async function loadAll(){
 const res=await Promise.all([...TABLES,'settings'].map(t=>sb.from(t).select('*')));
 const all=[...TABLES,'settings'];const bad=res.find((r,i)=>r.error&&!OPTIONAL.includes(all[i]));if(bad)throw bad.error;
 all.forEach((t,i)=>{if(t!=='settings')S[t]={};for(const row of res[i].data||[])applyRow(t,row)});
 const tm=await sb.from('team_members').select('*');team={};for(const m of tm.data||[])team[m.user_id]=m;
}
function live(){
 const ch=sb.channel('studio');
 for(const t of [...TABLES,'settings'])ch.on('postgres_changes',{event:'*',schema:'public',table:t},p=>{
  if(p.eventType==='DELETE'){const id=p.old?.id;if(id&&!(cur&&cur.id===id)){delete S[t][id]}}else applyRow(t,p.new);
  if(ready)soft(t)});
 ch.on('postgres_changes',{event:'*',schema:'public',table:'team_members'},p=>{if(p.new?.user_id)team[p.new.user_id]=p.new;if(ready&&['team','events','event'].includes(route().v)&&!view.contains(document.activeElement))render()});
 ch.subscribe();
}

/* ---------- sign-in ---------- */
function signInHTML(msg=''){
 return `<div style="max-width:440px;margin:8vh auto 0" class="card"><div style="text-align:center;margin-bottom:18px"><img src="logo.png" alt="Ardelle" style="width:240px;max-width:100%"></div>
 <h2 style="text-align:center">Portal sign-in</h2><p style="text-align:center;color:var(--mute);margin:8px 0 18px">For the Ardelle team. Enter your work email and we'll send you a sign-in link.</p>
 <form id="signin" class="form" style="gap:12px"><label>Email<input type="email" id="em" required autocomplete="email" placeholder="you@example.com"></label>
 <button class="btn pri" type="submit">Email me a sign-in link</button></form><p id="simsg" role="status" style="margin:14px 0 0;font-size:14px;color:var(--mute)">${esc(msg)}</p><p style="text-align:center;margin:18px 0 0;font-size:14px"><a href="../">← Back to the Ardelle website</a></p></div>`;
}
function showSignIn(msg){document.body.classList.add('out');view.innerHTML=signInHTML(msg);
 $('#signin').addEventListener('submit',async e=>{e.preventDefault();const email=$('#em').value.trim();const b=e.target.querySelector('button');b.disabled=true;
  const {error}=await sb.auth.signInWithOtp({email,options:{shouldCreateUser:true,emailRedirectTo:location.origin+location.pathname}});
  b.disabled=false;$('#simsg').textContent=error?(/not allowed|signups|not found|not_invited|database error|saving new user/i.test(error.message)?'That email isn\'t on the team yet. Ask the owner to invite you.':'Could not send the link: '+error.message):'Check your email for the sign-in link. You can close this tab.'})}

async function start(){
 const cfg=window.ARDELLE_CONFIG||{};
 if(!cfg.supabaseUrl||!cfg.supabaseAnonKey){view.innerHTML=`<div class="card empty"><h3>Almost ready</h3><p>Add your Supabase project URL and anon key to config.js. The README explains where to find them.</p></div>`;return}
 sb=window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey,{auth:{persistSession:true,detectSessionInUrl:true}});
 sb.auth.onAuthStateChange((ev)=>{if(ev==='SIGNED_OUT')location.reload()});
 const {data:{session}}=await sb.auth.getSession();
 if(!session){showSignIn();return}
 me=session.user.id;
 const t=setTimeout(()=>{if(mode==='loading')view.innerHTML='<p class="empty">Still loading. Check your connection.</p>'},10000);
 try{await loadAll()}catch(e){clearTimeout(t);view.innerHTML=`<div class="card empty"><h3>Couldn't load</h3><p>${esc(e.message||'Unknown error')}</p></div>`;return}
 clearTimeout(t);
 const m=team[me];
 if(!m||!m.active){view.innerHTML=`<div class="card empty"><h3>No access yet</h3><p>You're signed in as ${esc(session.user.email)}, but you aren't on the Ardelle team. Ask the owner to add you.</p><button class="btn" type="button" id="so2">Sign out</button></div>`;$('#so2').onclick=()=>sb.auth.signOut();return}
 myRole=m.role;admin=myRole==='owner';
 $('#who').textContent=(m.name||m.email)+' · '+(admin?'Owner':'Team');
 for(const a of document.querySelectorAll('[data-owner]'))a.hidden=!admin;
 $('#signout').hidden=false;
 document.body.classList.remove('out');
 mode='db';live();render();
}
document.addEventListener('click',e=>{if(e.target.closest('#signout'))sb?.auth.signOut()});
let notice='';

/* ---------- maths ---------- */
function calc(inv){
 const items=inv.items||[];
 const line=i=>r2((+i.qty||0)*(+i.price||0));
 const sub=r2(items.reduce((a,i)=>a+line(i),0));
 const tsub=r2(items.filter(i=>i.taxable).reduce((a,i)=>a+line(i),0));
 const dv=+(inv.discount?.value)||0;
 const disc=r2(Math.min(sub,inv.discount?.type==='pct'?sub*dv/100:dv));
 const share=sub?tsub/sub:0;
 const tax=r2(Math.max(0,tsub-disc*share)*(+inv.taxRate||0)/100);
 const total=r2(sub-disc+tax);
 const deposit=r2(total*(+inv.depositPct||0)/100);
 const paid=r2((inv.payments||[]).reduce((a,p)=>a+(+p.amount||0),0));
 return {sub,disc,tax,total,deposit,paid,balance:r2(total-paid),depLeft:Math.max(0,r2(deposit-paid)),line};
}
function status(inv,c=calc(inv)){
 if(inv.void)return 'Void';
 if(c.total>0&&c.balance<=0)return 'Paid';
 if(!inv.sent&&!c.paid)return 'Draft';
 const t=today();
 if(inv.dueDate&&inv.dueDate<t&&c.balance>0)return 'Overdue';
 if(c.paid<c.deposit&&inv.depositDue&&inv.depositDue<t)return 'Overdue';
 if(c.deposit>0&&c.paid>=c.deposit)return 'Deposit paid';
 return c.paid>0?'Part paid':'Sent';
}
const taxOn=inv=>(+S.settings.taxRate||0)>0||(+inv.taxRate||0)>0;
const evType=ev=>ev?(ev.type==='Other'?((ev.other||'').trim()||'Other'):(ev.type||'')):'';
const pill=s=>`<span class="pill ${s.split(' ')[0]}">${s}</span>`;

/* ---------- routing ---------- */
function route(){const h=location.hash.slice(1);if(h.startsWith('inv-'))return {v:'invoice',id:h.slice(4)};if(h.startsWith('ev-'))return {v:'event',id:h.slice(3)};if(h.startsWith('cost-'))return {v:'cost',id:h.slice(5)};return {v:['clients','prices','business','team','events','pricing','finances','calendar'].includes(h)?h:'invoices'}}
function render(){
 if(mode==='loading')return;ready=true;
 const r=route();
 for(const a of document.querySelectorAll('[data-nav]')){if(a.dataset.nav===(r.v==='invoice'?'invoices':r.v==='event'?'events':r.v==='cost'?'pricing':r.v))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')}
 const n=notice?`<div class="notice">${esc(notice)}</div>`:'';
 if(r.v!=='invoice')cur=null;
 if(r.v!=='event')curEv=null;
 if(r.v!=='cost')curCost=null;
 if((r.v==='cost'||r.v==='pricing'||r.v==='finances')&&!admin){view.innerHTML=n+`<div class="card empty"><h3>Owner only</h3><p>Costs, finances and profit margins are visible to owners only.</p><a class="btn" href="#events">Back to the planner</a></div>`;return}
 if(r.v==='cost'){const c=S.costings[r.id];if(!c){view.innerHTML=n+`<div class="card empty"><h3>Calculation not found</h3><a class="btn" href="#pricing">Back to pricing</a></div>`;return}
  const same=curCost===c;curCost=c;const y=scrollY;view.innerHTML=n+costHTML(c);costRefresh();window.scrollTo(0,same?y:0);return}
 if(r.v==='event'){const ev=S.events[r.id];if(!ev){view.innerHTML=n+`<div class="card empty"><h3>Event not found</h3><p>It may have been deleted.</p><a class="btn" href="#events">Back to the planner</a></div>`;return}
  const same=curEv===ev;curEv=ev;const y=scrollY;view.innerHTML=n+eventHTML(ev);if(same)window.scrollTo(0,y);else window.scrollTo(0,0);return}
 if(r.v==='invoice'){const inv=S.invoices[r.id];if(!inv){view.innerHTML=n+`<div class="card empty"><h3>Invoice not found</h3><p>It may have been deleted.</p><a class="btn" href="#invoices">Back to invoices</a></div>`;return}
  cur=inv;view.innerHTML=n+editorHTML(inv);fitPreview();refresh();window.scrollTo(0,0);return}
 if((r.v==='business'||r.v==='team')&&!admin){view.innerHTML=n+`<div class="card empty"><h3>Owner only</h3><p>Business details, numbering and terms are managed by the owner.</p><a class="btn" href="#invoices">Back to invoices</a></div>`;return}
 view.innerHTML=n+({invoices:listHTML,events:plannerHTML,calendar:calHTML,pricing:pricingHTML,finances:finHTML,clients:clientsHTML,prices:pricesHTML,business:businessHTML,team:teamHTML})[r.v]();
 if(r.v==='team'&&!render.inv){render.inv=1;loadInvites()}
 if(r.v==='prices'&&!admin)for(const e of view.querySelectorAll('[data-cat]'))e.disabled=true;
 if(r.v==='invoices')drawRows();
}
function soft(col){const r=route();
 if(r.v==='events'||r.v==='calendar'){render();return}
 if(r.v==='pricing'&&['costings','catalog'].includes(col)){render();return}
 if(r.v==='finances'){if(!view.contains(document.activeElement))render();return}
 if(r.v==='cost')return;
 if(r.v==='event'){if(['events','tasks','team'].includes(col)&&!view.contains(document.activeElement))render();return}
 if(r.v==='invoices')render();
 else if(r.v==='clients'&&col!=='catalog'&&!view.contains(document.activeElement))render();
 else if(r.v==='prices'&&col==='catalog'&&!view.contains(document.activeElement))render();
 else if(r.v==='invoice'&&(col==='catalog'||col==='clients')){const dl=$('#catdl');if(dl)dl.innerHTML=catOptions();const cl=$('#cldl');if(cl)cl.innerHTML=clientOptions()}
 else if(r.v==='invoice'&&col==='settings')refresh();
}
addEventListener('hashchange',render);

/* ---------- invoices list ---------- */
function listHTML(){
 const all=Object.values(S.invoices).map(i=>({i,c:calc(i),s:status(i)}));
 const open=all.filter(x=>!['Draft','Void','Paid'].includes(x.s));
 const outstanding=r2(open.reduce((a,x)=>a+x.c.balance,0));
 const over=all.filter(x=>x.s==='Overdue');
 const m=today().slice(0,7);
 const got=r2(all.filter(x=>!x.i.void).flatMap(x=>x.i.payments||[]).filter(p=>(p.date||'').startsWith(m)).reduce((a,p)=>a+(+p.amount||0),0));
 const t=today(),t30=addDays(t,30);
 const soon=all.filter(x=>!x.i.void&&x.i.event?.date>=t&&x.i.event?.date<=t30);
 const k=`<div class="kpis">
 <div class="kpi"><small>Waiting to be paid</small><b class="gold">${money(outstanding)}</b><span>${open.length} open invoice${open.length===1?'':'s'}</span></div>
 <div class="kpi"><small>Overdue</small><b class="${over.length?'red':''}">${money(r2(over.reduce((a,x)=>a+x.c.balance,0)))}</b><span>${over.length?over.length+' need a reminder':'Nothing late'}</span></div>
 <div class="kpi"><small>Collected in ${new Date().toLocaleDateString('en-US',{month:'long'})}</small><b>${money(got)}</b><span>Payments recorded this month</span></div>
 <div class="kpi"><small>Events in the next 30 days</small><b>${soon.length}</b><span>${soon.length?esc(soon.sort((a,b)=>a.i.event.date<b.i.event.date?-1:1).slice(0,2).map(x=>(x.i.client?.name||'Client')+', '+short(x.i.event.date)).join(' · ')):'Calendar is clear'}</span></div></div>`;
 const chips=[['all','All'],['draft','Drafts'],['open','Awaiting payment'],['overdue','Overdue'],['paid','Paid']].map(([v,l])=>`<button class="chip" type="button" data-filter="${v}" aria-pressed="${filter===v}">${l}</button>`).join('');
 return `<div class="head"><div class="sp"><h1>Invoices</h1><p>Every quote and invoice for your celebrations, with deposits and payments in one place.</p></div><button class="btn pri" type="button" data-act="new">${PLUS}New invoice</button></div>${k}
 <div class="bar"><div class="chips" role="group" aria-label="Filter">${chips}</div><input type="search" id="q" placeholder="Search client, event or number" aria-label="Search invoices" value="${esc(q)}"></div>
 <div class="card" style="padding:0"><div id="rows"></div></div>`;
}
function drawRows(){
 const box=$('#rows');if(!box)return;
 let all=Object.values(S.invoices).map(i=>({i,c:calc(i),s:status(i)}));
 const f={draft:x=>x.s==='Draft',open:x=>['Sent','Part paid','Deposit paid','Overdue'].includes(x.s),overdue:x=>x.s==='Overdue',paid:x=>x.s==='Paid'}[filter];
 if(f)all=all.filter(f);
 const qq=q.trim().toLowerCase();
 if(qq)all=all.filter(x=>[x.i.number,x.i.client?.name,evType(x.i.event),x.i.event?.venue].join(' ').toLowerCase().includes(qq));
 all.sort((a,b)=>(b.i.issueDate||'').localeCompare(a.i.issueDate||'')||(b.i.createdAt||0)-(a.i.createdAt||0));
 if(!Object.keys(S.invoices).length){box.innerHTML=`<div class="empty"><h3>No invoices yet</h3><p>Start one for your next booking. Your packages and rentals come from the price list.</p><button class="btn pri" type="button" data-act="new">${PLUS}New invoice</button></div>`;return}
 if(!all.length){box.innerHTML=`<div class="empty">No invoices match this view.</div>`;return}
 box.innerHTML=`<div class="scroll"><table class="list stack"><thead><tr><th>Invoice</th><th>Client</th><th>Event</th><th>Event date</th><th class="n">Total</th><th class="n">Balance</th><th>Status</th>${admin?'<th><span class="sr">Delete</span></th>':''}</tr></thead><tbody>${all.map(x=>`<tr data-open="${esc(x.i.id)}"><td><a href="#inv-${esc(x.i.id)}">${esc(x.i.number)}</a></td><td>${esc(x.i.client?.name||'No client yet')}</td><td>${esc(evType(x.i.event))}</td><td>${short(x.i.event?.date)}</td><td class="n">${money(x.c.total)}</td><td class="n">${money(x.c.balance)}</td><td>${pill(x.s)}</td>${admin?`<td><button class="btn sm ghost warn" type="button" data-dellist="${esc(x.i.id)}" aria-label="Delete invoice ${esc(x.i.number)}">Delete</button></td>`:''}</tr>`).join('')}</tbody></table></div>`;
}
function nextNumber(){
 const s=S.settings;let max=0;
 for(const i of Object.values(S.invoices)){const m=String(i.number||'').match(/(\d+)$/);if(m)max=Math.max(max,+m[1])}
 return Math.max(+s.next||1001,max+1);
}
function newInvoice(from){
 const s=S.settings,n=nextNumber(),id=uid(),t=today();
 const base=from?clone(from):{client:{},event:{type:'Birthday',date:'',venue:'',guests:'',theme:''},items:[{id:uid(),name:'',detail:'',qty:1,price:0,taxable:true}],discount:{type:'amt',value:0},notes:''};
 const inv={...base,id,number:(s.prefix||'')+n,issueDate:t,depositDue:addDays(t,+s.depositDays||0),dueDate:base.event?.date?addDays(base.event.date,-(+s.balanceDays||0)):'',dueAuto:true,
  taxRate:+s.taxRate||0,depositPct:+s.depositPct||0,terms:s.terms,payments:[],sent:false,void:false,createdAt:Date.now()};
 if(from)inv.items=inv.items.map(i=>({...i,id:uid()}));
 inv.createdBy=me;inv.updatedBy=me;S.invoices[id]=inv;save('invoices',id);if(admin){S.settings.next=n+1;save('settings','main')}
 location.hash='inv-'+id;
}

/* ---------- editor ---------- */
function catOptions(){return Object.values(S.catalog).sort((a,b)=>(a.name||'').localeCompare(b.name||'')).map(c=>`<option value="${esc(c.name)}">${esc(c.cat||'')} · ${money(+c.price||0)}</option>`).join('')}
function clientOptions(){return Object.values(S.clients).map(c=>`<option value="${esc(c.name)}"></option>`).join('')}
function itemsHTML(inv){const c=calc(inv);
 return (inv.items||[]).map((i,x)=>`<div class="it">
 <label>Item<input type="text" list="catdl" data-i="${x}" data-k="name" value="${esc(i.name)}" placeholder="Package, rental or service"></label>
 <label>Qty<input type="number" inputmode="decimal" min="0" step="any" data-i="${x}" data-k="qty" value="${esc(i.qty)}"></label>
 <label>Price<input type="number" inputmode="decimal" min="0" step="0.01" data-i="${x}" data-k="price" value="${esc(i.price)}"></label>
 <button class="iconbtn" type="button" data-delitem="${x}" aria-label="Remove line" style="align-self:end">${X}</button>
 <div class="full"><input type="text" data-i="${x}" data-k="detail" value="${esc(i.detail)}" placeholder="Details shown under the item (optional)" aria-label="Item details">${taxOn(inv)?`<label class="chk"><input type="checkbox" data-i="${x}" data-k="taxable" ${i.taxable?'checked':''}>Taxable</label>`:''}<span class="amt" data-amt="${x}">${money(c.line(i))}</span></div></div>`).join('')}
function paysHTML(inv){return (inv.payments||[]).map((p,x)=>`<div class="pay">
 <input type="date" data-p="${x}" data-k="date" value="${esc(p.date)}" aria-label="Payment date">
 <input type="number" inputmode="decimal" step="0.01" data-p="${x}" data-k="amount" value="${esc(p.amount)}" aria-label="Amount">
 <select data-p="${x}" data-k="method" aria-label="Method">${METHODS.map(m=>`<option ${p.method===m?'selected':''}>${m}</option>`).join('')}</select>
 <button class="iconbtn" type="button" data-delpay="${x}" aria-label="Remove payment">${X}</button></div>`).join('')||`<p style="margin:0;color:var(--mute);font-size:14px">No payments recorded yet.</p>`}
function editorHTML(inv){
 const ev=inv.event||{},cl=inv.client||{};
 const f=(lbl,path,val,type='text',extra='')=>`<label>${lbl}<input type="${type}" data-f="${path}" value="${esc(val)}" ${extra}></label>`;
 return `<div class="head"><div class="sp"><a href="#invoices" style="font-size:14px">← All invoices</a><h1 style="margin-top:6px">Invoice ${esc(inv.number)}</h1><p id="stline"></p><p id="byline" style="font-size:13px;margin-top:2px"></p></div>
 <div class="actions"><button class="btn" type="button" data-act="email">Email text</button><button class="btn gold" type="button" data-act="pdf">Download PDF</button><button class="btn pri" type="button" data-act="sent" id="sentbtn"></button></div></div>
 <datalist id="catdl">${catOptions()}</datalist><datalist id="cldl">${clientOptions()}</datalist>
 <div class="ed"><div class="form">
 <section><h3>Client</h3><div class="g2">
 ${f('Name','client.name',cl.name,'text','list="cldl" autocomplete="off"')}${f('Email','client.email',cl.email,'email')}${f('Phone','client.phone',cl.phone,'tel')}
 <label>Billing address<textarea data-f="client.address" rows="2" style="min-height:44px">${esc(cl.address)}</textarea></label></div></section>
 <section><h3>Event</h3><div class="g2">
 <label>Occasion<select data-f="event.type">${EVENTS.map(e=>`<option ${ev.type===e?'selected':''}>${e}</option>`).join('')}</select></label>
 <label id="otherbox" ${ev.type==='Other'?'':'hidden'}>What's the occasion?<input type="text" data-f="event.other" value="${esc(ev.other)}" placeholder="Gender reveal, quinceañera, retirement"></label>
 ${f('Event date','event.date',ev.date,'date')}${f('Venue','event.venue',ev.venue)}${f('Guests','event.guests',ev.guests,'number','min="0" inputmode="numeric"')}</div>
 ${f('Theme or colours','event.theme',ev.theme,'text','placeholder="Blush and gold, garden party"')}</section>
 <section><h3>Items <button class="btn sm" type="button" data-act="additem">${PLUS}Add line</button></h3>
 <div class="items" id="items">${itemsHTML(inv)}</div>
 ${Object.keys(S.catalog).length?'':`<p style="margin:0;font-size:13px;color:var(--mute)">Tip: add your packages and rentals to the <a href="#prices">price list</a> and they will fill in here as you type.</p>`}</section>
 <section><h3>${taxOn(inv)?'Tax, discount and deposit':'Discount and deposit'}</h3><div class="g3">
 <label>Discount<select data-f="discount.type"><option value="amt" ${inv.discount?.type!=='pct'?'selected':''}>Amount ($)</option><option value="pct" ${inv.discount?.type==='pct'?'selected':''}>Percent (%)</option></select></label>
 ${f('Discount value','discount.value',inv.discount?.value||0,'number','min="0" step="any" inputmode="decimal"')}
 ${taxOn(inv)?f(esc(S.settings.taxLabel||'Sales tax')+' rate (%)','taxRate',inv.taxRate,'number','min="0" step="any" inputmode="decimal"'):''}
 ${f(esc(S.settings.depositLabel||'Retainer')+' (%)','depositPct',inv.depositPct,'number','min="0" max="100" step="any" inputmode="decimal"')}</div>
 <div class="g3">${f('Invoice date','issueDate',inv.issueDate,'date')}${f(esc(S.settings.depositLabel||'Retainer')+' due','depositDue',inv.depositDue,'date')}${f('Balance due','dueDate',inv.dueDate,'date')}</div>
 <div class="sum" id="sumbox"></div></section>
 <section><h3>Payments received <span class="actions"><button class="btn sm" type="button" data-act="paydep">Deposit paid</button><button class="btn sm" type="button" data-act="paybal">Paid in full</button><button class="btn sm" type="button" data-act="addpay">${PLUS}Other</button></span></h3><div id="pays" style="display:flex;flex-direction:column;gap:8px">${paysHTML(inv)}</div></section>
 <section><h3>Notes and terms</h3>
 <label>Note to client<textarea data-f="notes" placeholder="Anything special about this booking">${esc(inv.notes)}</textarea></label>
 <label>Terms<textarea data-f="terms">${esc(inv.terms)}</textarea></label></section>
 <div class="actions"><button class="btn gold" type="button" data-act="planev">Plan this event</button><button class="btn" type="button" data-act="dup">Duplicate</button><button class="btn" type="button" data-act="void" id="voidbtn">${inv.void?'Restore invoice':'Void invoice'}</button>${admin?'<button class="btn warn" type="button" data-act="del" id="delbtn">Delete</button>':''}</div>
 </div>
 <div class="side"><div class="pv" id="pv"><div class="pvin" id="pvin"></div></div><p style="margin:0;font-size:13px;color:var(--mute)">Live preview. The PDF matches this page, sized for US Letter.</p></div></div>`;
}
function paperHTML(inv){
 const s=S.settings,c=calc(inv),cl=inv.client||{},ev=inv.event||{};
 const rows=(inv.items||[]).filter(i=>i.name||+i.price).map(i=>`<tr><td>${esc(i.name)}${i.detail?`<small>${esc(i.detail)}</small>`:''}</td><td class="n">${esc(+i.qty||0)}</td><td class="n">${money(+i.price||0)}</td><td class="n">${money(c.line(i))}</td></tr>`).join('')||`<tr><td colspan="4" class="empty">Line items appear here</td></tr>`;
 const depPaid=c.deposit>0&&c.paid>=c.deposit,full=c.total>0&&c.balance<=0;
 const contact=[s.phone,s.email,s.website].filter(Boolean).map(esc).join('  ·  ');
 const evline=[evType(ev),ev.guests?esc(ev.guests)+' guests':''].filter(Boolean).join(' · ');
 return `<div class="paper">
 <div class="ph"><img src="logo.png" alt="${esc(s.name)}"><div class="ttl"><h1>INVOICE</h1><div>No. <b>${esc(inv.number)}</b><br>Issued ${fmt(inv.issueDate)}</div>${inv.void?'<div class="void">VOID</div>':''}</div></div>
 <div class="rule"></div>
 <div class="two"><div><div class="lbl">BILLED TO</div><div class="nm">${esc(cl.name||'Client name')}</div><p>${esc([cl.address,cl.email,cl.phone].filter(Boolean).join('\n'))}</p></div>
 <div><div class="lbl">THE CELEBRATION</div><div class="nm">${esc(evline||'Event')}</div><p>${esc([ev.date?fmt(ev.date):'Date to be confirmed',ev.venue,ev.theme].filter(Boolean).join('\n'))}</p></div></div>
 <table><thead><tr><th style="text-align:left">DESCRIPTION</th><th class="n" style="width:60px">QTY</th><th class="n" style="width:100px">RATE</th><th class="n" style="width:110px">AMOUNT</th></tr></thead><tbody>${rows}</tbody></table>
 <div class="tot"><dl><dt>Subtotal</dt><dd>${money(c.sub)}</dd>
 ${c.disc?`<dt>Discount${inv.discount?.type==='pct'?' ('+esc(+inv.discount.value)+'%)':''}</dt><dd>−${money(c.disc)}</dd>`:''}
 ${+inv.taxRate?`<dt>${esc(s.taxLabel||'Sales tax')} (${esc(+inv.taxRate)}%)</dt><dd>${money(c.tax)}</dd>`:''}
 <dt class="big">Total</dt><dd class="big">${money(c.total)}</dd>
 ${c.paid?`<dt>Paid to date</dt><dd>−${money(c.paid)}</dd>`:''}
 <dt class="due">Balance due</dt><dd class="due">${money(Math.max(0,c.balance))}</dd></dl></div>
 ${c.deposit>0&&+inv.depositPct<100?`<div class="sched"><div><div class="lbl">${esc((s.depositLabel||'Retainer').toUpperCase())} · ${esc(+inv.depositPct)}%</div><b>${money(c.deposit)}</b><div class="st ${depPaid?'':'no'}">${depPaid?'Received, thank you':'Due '+(fmt(inv.depositDue)||'on booking')}</div></div>
 <div><div class="lbl">REMAINING BALANCE</div><b>${money(r2(c.total-c.deposit))}</b><div class="st ${full?'':'no'}">${full?'Received, thank you':'Due '+(fmt(inv.dueDate)||'before the event')}</div></div></div>`:''}
 <div class="meta"><div><div class="lbl">HOW TO PAY</div><p>${esc(s.methods)}</p></div><div>${inv.notes?`<div class="lbl">A NOTE FOR YOU</div><p style="margin-bottom:14px">${esc(inv.notes)}</p>`:''}${inv.terms?`<div class="lbl">TERMS</div><p>${esc(inv.terms)}</p>`:''}</div></div>
 <div class="foot"><i>${esc(s.thanks)}</i>${esc(s.name)}${s.address?'  ·  '+esc(s.address.replace(/\n/g,', ')):''}${contact?'<br>'+contact:''}</div></div>`;
}
function refresh(){
 if(!cur)return;const c=calc(cur),s=status(cur);
 $('#pvin').innerHTML=paperHTML(cur);fitPreview();
 $('#sumbox').innerHTML=`<span>Subtotal</span><span>${money(c.sub)}</span>${c.disc?`<span>Discount</span><span>−${money(c.disc)}</span>`:''}${c.tax?`<span>${esc(S.settings.taxLabel||'Sales tax')}</span><span>${money(c.tax)}</span>`:''}<b>Total</b><b>${money(c.total)}</b><span>${esc(S.settings.depositLabel||'Retainer')} (${esc(+cur.depositPct||0)}%)</span><span>${money(c.deposit)}</span><span>Paid so far</span><span>${money(c.paid)}</span><span class="bal">Balance</span><span class="bal">${money(c.balance)}</span>`;
 (cur.items||[]).forEach((i,x)=>{const e=document.querySelector(`[data-amt="${x}"]`);if(e)e.textContent=money(c.line(i))});
 $('#stline').innerHTML=pill(s)+` <span style="margin-left:6px">${esc(cur.client?.name||'No client yet')}${cur.event?.date?' · '+short(cur.event.date):''}</span>`;
 if(cur.createdBy||cur.updatedBy){const c0=cur;who([c0.createdBy,c0.updatedBy]).then(()=>{if(cur!==c0)return;const e=$('#byline');if(e)e.textContent=(c0.createdBy?'Created by '+nm(c0.createdBy):'')+(c0.updatedBy&&c0.updatedBy!==c0.createdBy?(c0.createdBy?' · ':'')+'last edited by '+nm(c0.updatedBy):'')})}
 $('#sentbtn').textContent=cur.sent?'Mark as not sent':'Mark as sent';
}
function fitPreview(){const pv=$('#pv'),inn=$('#pvin');if(!pv||!inn)return;const k=pv.clientWidth/816;inn.style.transform=`scale(${k})`;pv.style.height=(inn.offsetHeight*k)+'px'}
const ro=new ResizeObserver(()=>fitPreview());ro.observe(view);
function touch(){cur.updatedAt=Date.now();if(me)cur.updatedBy=me;save('invoices',cur.id);refresh()}
function setPath(o,p,v){const k=p.split('.');let t=o;while(k.length>1){const a=k.shift();t=t[a]=t[a]||{}}t[k[0]]=v}
function upsertClient(){
 const c=cur.client||{};if(!(c.name||'').trim())return;
 let rec=cur.clientId&&S.clients[cur.clientId];
 if(!rec){rec=Object.values(S.clients).find(x=>(x.name||'').trim().toLowerCase()===c.name.trim().toLowerCase());}
 if(!rec){rec={id:uid(),createdAt:Date.now()};}
 Object.assign(rec,{name:c.name,email:c.email||'',phone:c.phone||'',address:c.address||''});
 S.clients[rec.id]=rec;cur.clientId=rec.id;save('clients',rec.id);
}

/* ---------- clients ---------- */
function clientsHTML(){
 const inv=Object.values(S.invoices).filter(i=>!i.void);
 const list=Object.values(S.clients).sort((a,b)=>(a.name||'').localeCompare(b.name||''));
 return `<div class="head"><div class="sp"><h1>Clients</h1><p>Saved automatically when you bill someone new. Edit details here and they fill in on the next invoice.</p></div><button class="btn pri" type="button" data-act="newclient">${PLUS}Add client</button></div>
 <div class="card" style="padding:0">${list.length?`<div class="scroll"><table class="stack"><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Address</th><th class="n">Billed</th><th class="n">Owing</th><th></th></tr></thead><tbody>${list.map(c=>{const mine=inv.filter(i=>i.clientId===c.id),b=r2(mine.reduce((a,i)=>a+calc(i).total,0)),o=r2(mine.filter(i=>i.sent).reduce((a,i)=>a+Math.max(0,calc(i).balance),0));
 return `<tr><td><input data-c="${esc(c.id)}" data-k="name" value="${esc(c.name)}" aria-label="Name"></td><td><input type="email" data-c="${esc(c.id)}" data-k="email" value="${esc(c.email)}" aria-label="Email"></td><td><input type="tel" data-c="${esc(c.id)}" data-k="phone" value="${esc(c.phone)}" aria-label="Phone"></td><td><input data-c="${esc(c.id)}" data-k="address" value="${esc(c.address)}" aria-label="Address"></td><td class="n">${money(b)}<br><small style="color:var(--mute)">${mine.length} invoice${mine.length===1?'':'s'}</small></td><td class="n">${money(o)}</td><td><div class="actions" style="flex-wrap:nowrap"><button class="btn sm" type="button" data-billc="${esc(c.id)}">Invoice</button>${admin?`<button class="iconbtn" type="button" data-delc="${esc(c.id)}" aria-label="Delete client">${X}</button>`:''}</div></td></tr>`}).join('')}</tbody></table></div>`:`<div class="empty"><h3>No clients yet</h3><p>They are added when you create an invoice, or add one now.</p></div>`}</div>`;
}

/* ---------- price list ---------- */
function pricesHTML(){
 const list=Object.values(S.catalog).sort((a,b)=>CATS.indexOf(a.cat)-CATS.indexOf(b.cat)||(a.createdAt||0)-(b.createdAt||0));
 return `<div class="head"><div class="sp"><h1>Price list</h1><p>Your packages, decor, rentals and fees. Type an item's name on an invoice and its price fills in.</p></div>${admin?`<button class="btn pri" type="button" data-act="newitem">${PLUS}Add item</button>`:''}</div>${admin?'':'<div class="notice">Only the owner can change prices. Ask them to add or update an item.</div>'}
 <div class="card" style="padding:0">${list.length?`<div class="scroll"><table class="stack"><thead><tr><th style="width:24%">Item</th><th style="width:15%">Category</th><th>Details</th><th style="width:120px">Price</th><th>Taxable</th><th></th></tr></thead><tbody>${list.map(c=>`<tr>
 <td><input data-cat="${esc(c.id)}" data-k="name" value="${esc(c.name)}" aria-label="Item name"></td>
 <td><select data-cat="${esc(c.id)}" data-k="cat" aria-label="Category">${CATS.map(x=>`<option ${c.cat===x?'selected':''}>${x}</option>`).join('')}</select></td>
 <td><input data-cat="${esc(c.id)}" data-k="detail" value="${esc(c.detail)}" aria-label="Details"></td>
 <td><input type="number" step="0.01" min="0" inputmode="decimal" data-cat="${esc(c.id)}" data-k="price" value="${esc(c.price)}" aria-label="Price"></td>
 <td><input type="checkbox" data-cat="${esc(c.id)}" data-k="taxable" ${c.taxable?'checked':''} aria-label="Taxable"></td>
 <td>${admin?`<button class="iconbtn" type="button" data-delcat="${esc(c.id)}" aria-label="Delete item">${X}</button>`:''}</td></tr>`).join('')}</tbody></table></div>`:
 `<div class="empty"><h3>Your price list is empty</h3><p>Add your own items, or start from a sample list of typical packages and rentals and change the prices to yours.</p>${admin?'':'<p>Ask the owner to set up the price list.</p>'}<div class="actions" style="justify-content:center" ${admin?'':'hidden'}><button class="btn gold" type="button" data-act="sample">Start with sample items</button><button class="btn" type="button" data-act="newitem">${PLUS}Add item</button></div></div>`}</div>`;
}

/* ---------- business details ---------- */
function businessHTML(){
 const s=S.settings;
 const f=(l,k,type='text',extra='')=>`<label>${l}<input type="${type}" data-s="${k}" value="${esc(s[k])}" ${extra}></label>`;
 const t=(l,k)=>`<label>${l}<textarea data-s="${k}">${esc(s[k])}</textarea></label>`;
 return `<div class="head"><div class="sp"><h1>Business details</h1><p>What prints on every invoice, and the defaults for new ones. Existing invoices keep their own rates. Leave the tax rate at 0 and tax stays off invoices.</p></div></div>
 <div class="form" style="max-width:860px">
 <section><h3>Studio</h3><div class="g2">${f('Business name','name')}${f('Phone','phone','tel')}${f('Email','email','email')}${f('Website','website')}</div>
 <label>Address<textarea data-s="address" rows="2" style="min-height:44px">${esc(s.address)}</textarea></label></section>
 <section><h3>Numbering and defaults</h3><div class="g3">${f('Invoice prefix','prefix')}${f('Next number','next','number','min="1"')}${f('Tax name','taxLabel')}${f('Tax rate (%)','taxRate','number','step="any" min="0"')}${f('Deposit name','depositLabel')}${f('Deposit (%)','depositPct','number','step="any" min="0" max="100"')}${f('Deposit due, days after invoice','depositDays','number','min="0"')}${f('Balance due, days before event','balanceDays','number','min="0"')}</div></section>
 <section><h3>Printed on the invoice</h3>${t('How to pay','methods')}${t('Default terms','terms')}${f('Closing line','thanks')}</section>
 <section><h3>Bring in existing data</h3><p style="margin:0;color:var(--mute);font-size:14px">Choose the export file from the earlier Claude version to copy its invoices, clients, price list and business details here. Records with the same ID are overwritten.</p><label>Export file (.json)<input type="file" id="impfile" accept=".json,application/json"></label></section></div>`;
}


/* ---------- team (owners) ---------- */
let invites=[];
function teamHTML(){
 const ms=Object.values(team).sort((a,b)=>(a.role===b.role?0:a.role==='owner'?-1:1)||(a.name||a.email).localeCompare(b.name||b.email));
 return `<div class="head"><div class="sp"><h1>Team</h1><p>Invite people by email and give each a designation, such as Lead decorator or Florist, which shows when you assign tasks. They sign in with a link sent to that address. Owners manage prices, business details and the team, and can delete. Team members create and edit invoices, clients and payments.</p></div></div>
 <div class="form" style="max-width:900px">
 <section><h3>Invite someone</h3><form id="invform" class="g3" style="align-items:end"><label>Email<input type="email" id="ivem" required placeholder="name@example.com"></label><label>Name<input type="text" id="ivnm" placeholder="Their name"></label><label>Access<select id="ivrole"><option value="staff">Team</option><option value="owner">Owner</option></select></label><button class="btn pri" type="submit">${PLUS}Send invite</button></form>
 <p style="margin:0;font-size:13px;color:var(--mute)">Then send them this site's address. They type their email on the sign-in page and get a link.</p></section>
 <section><h3>Crew without a login</h3><p style="margin:0;font-size:13px;color:var(--mute)">Add helpers by name so you can assign them tasks. They don't get a login or see the portal.</p>
 <div id="crewlist">${crew.map((c,i)=>`<div class="g3" style="align-items:end;grid-template-columns:1.2fr 1.2fr 1fr 44px"><label><span class="${i?'sr':''}">Name</span><input data-crew="${i}" data-k="name" value="${esc(c.name)}" placeholder="Their name" aria-label="Name"></label><label><span class="${i?'sr':''}">Designation</span><input data-crew="${i}" data-k="designation" value="${esc(c.designation)}" placeholder="e.g. Setup crew" aria-label="Designation"></label><label><span class="${i?'sr':''}">Phone (optional)</span><input type="tel" data-crew="${i}" data-k="phone" value="${esc(c.phone)}" aria-label="Phone"></label><button class="iconbtn" type="button" data-delcrew="${i}" aria-label="Remove ${esc(c.name||'crew member')}">${X}</button></div>`).join('')}</div>
 <div><button class="btn" type="button" data-act="addcrew">${PLUS}Add crew member</button></div></section>
 <section><h3>Waiting to sign in</h3><div id="invlist">${invites.length?invites.map(i=>`<div style="display:flex;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line)"><span style="flex:1">${esc(i.name||'')} <span style="color:var(--mute)">${esc(i.email)}</span></span><span class="pill Draft">${i.role==='owner'?'Owner':'Team'}</span><button class="btn sm ghost" type="button" data-uninvite="${esc(i.email)}">Cancel</button></div>`).join(''):'<p style="margin:0;color:var(--mute);font-size:14px">No pending invites.</p>'}</div></section>
 <section><h3>Members</h3><div class="scroll"><table class="stack"><thead><tr><th>Name</th><th>Designation</th><th>Email</th><th>Access</th><th>Status</th></tr></thead><tbody>${ms.map(m=>{const self=m.user_id===me;return `<tr><td><input data-tm="${esc(m.user_id)}" data-k="name" value="${esc(m.name)}" aria-label="Name"></td><td><input data-tm="${esc(m.user_id)}" data-k="designation" value="${esc(m.designation)}" placeholder="e.g. Lead decorator" aria-label="Designation"></td><td>${esc(m.email)}${self?' <small style="color:var(--mute)">(you)</small>':''}</td>
 <td><select data-tm="${esc(m.user_id)}" data-k="role" aria-label="Access" ${self?'disabled':''}><option value="staff" ${m.role==='staff'?'selected':''}>Team</option><option value="owner" ${m.role==='owner'?'selected':''}>Owner</option></select></td>
 <td>${self?'Active':`<button class="btn sm ${m.active?'warn':''}" type="button" data-tmactive="${esc(m.user_id)}">${m.active?'Remove access':'Restore access'}</button>`}</td></tr>`}).join('')}</tbody></table></div></section></div>`;
}
async function loadInvites(){const r=await sb.from('invites').select('*').order('created_at');invites=r.data||[];if(route().v==='team'){const box=$('#invlist');if(box)render()}}
view.addEventListener('submit',async e=>{if(e.target.id!=='invform')return;e.preventDefault();
 const email=$('#ivem').value.trim().toLowerCase(),name=$('#ivnm').value.trim(),role=$('#ivrole').value;
 const {error}=await sb.from('invites').upsert({email,name,role});
 if(error){toast('Could not invite: '+error.message);return}
 toast('Invited '+email);await loadInvites();const tm=await sb.from('team_members').select('*');for(const m of tm.data||[])team[m.user_id]=m;render()});
async function tmUpdate(id,patch){const {error}=await sb.from('team_members').update(patch).eq('user_id',id);if(error)toast('Could not update: '+error.message);else{Object.assign(team[id],patch)}}

/* ---------- event planner ---------- */
const EV_STATUS=['Pending','Confirmed','Completed','Cancelled'];
const TK_STATUS=['To do','In progress','Done'];
const TEMPLATE=[['Confirm design, colours and final headcount',-21],['Order balloons, florals and custom signage',-14],['Collect remaining balance',-14],['Confirm venue access and setup time',-7],['Prepare rentals and pack decor',-2],['Load van and travel to venue',0],['Setup and styling on site',0],['Photos of finished setup',0],['Teardown and return rentals',1]];
let evFilter='upcoming',curEv=null;
const members=()=>[...Object.values(team).filter(m=>m.active),...crew.filter(c=>(c.name||'').trim()).map(c=>({user_id:'crew:'+c.id,name:c.name,designation:c.designation,email:''}))].sort((a,b)=>(a.name||a.email).localeCompare(b.name||b.email));
const mlabel=m=>esc(m.name||m.email)+(m.designation?` · ${esc(m.designation)}`:'');
const who2=id=>{if(!id)return 'Unassigned';if(id===me)return 'You';if(String(id).startsWith('crew:')){const c=crew.find(x=>'crew:'+x.id===id);return esc(c?.name||'Former crew member')}return esc(team[id]?.name||team[id]?.email||'Former teammate')};
function saveCrew(){crewDirty=true;state('Saving…');clearTimeout(crewT);crewT=setTimeout(async()=>{const {error}=await sb.from('settings').upsert({id:'crew',data:{list:clone(crew)}});crewDirty=false;if(error){state('Not saved');toast('Could not save crew: '+error.message)}else state('All saved')},450)}
const tasksOf=id=>Object.values(S.tasks).filter(t=>t.eventId===id).sort((a,b)=>(a.due||'9').localeCompare(b.due||'9')||(a.createdAt||0)-(b.createdAt||0));
const tkLate=t=>t.status!=='Done'&&t.due&&t.due<today();
const evName=e=>e?(e.title||[e.client,evType(e)].filter(Boolean).join(' · ')||'Untitled event'):'Event';
function evType2(e){return e.type==='Other'?((e.other||'').trim()||'Other'):(e.type||'')}
function evBucket(e){if(e.status==='Cancelled')return 'cancelled';if(e.status==='Completed'||(e.date&&e.date<today()))return 'past';if(e.status==='Pending')return 'pending';return 'upcoming'}
function progress(id){const ts=tasksOf(id),d=ts.filter(t=>t.status==='Done').length;return {n:ts.length,d,late:ts.filter(tkLate).length}}
function daysTo(s){if(!s)return '';const n=Math.round((parse(s)-parse(today()))/864e5);return n===0?'Today':n===1?'Tomorrow':n>0?`In ${n} days`:`${-n} days ago`}

function plannerHTML(){
 const evs=Object.values(S.events),t=today(),t30=addDays(t,30);
 const open=Object.values(S.tasks).filter(x=>x.status!=='Done'&&S.events[x.eventId]&&!['Cancelled','Completed'].includes(S.events[x.eventId].status));
 const late=open.filter(tkLate),mine=open.filter(x=>x.assignee===me);
 const soon=evs.filter(e=>evBucket(e)==='upcoming'&&e.date&&e.date<=t30);
 const pend=evs.filter(e=>evBucket(e)==='pending');
 const k=`<div class="kpis">
 <div class="kpi"><small>Events in the next 30 days</small><b class="gold">${soon.length}</b><span>${soon.length?esc(soon.sort((a,b)=>a.date<b.date?-1:1).slice(0,2).map(e=>evName(e)+', '+short(e.date)).join(' · ')):'Calendar is clear'}</span></div>
 <div class="kpi"><small>Pending, not yet booked</small><b>${pend.length}</b><span>${pend.length?'Waiting on the client to confirm':'Nothing waiting'}</span></div>
 <div class="kpi"><small>Open tasks</small><b>${open.length}</b><span>${mine.length} assigned to you</span></div>
 <div class="kpi"><small>Late tasks</small><b class="${late.length?'red':''}">${late.length}</b><span>${late.length?'Past their due date':'Everything on time'}</span></div></div>`;
 const myList=mine.sort((a,b)=>(a.due||'9').localeCompare(b.due||'9')).slice(0,8);
 const my=`<section class="card" style="margin-bottom:22px"><h3 style="margin:0 0 10px">My tasks</h3>${myList.length?myList.map(x=>taskLine(x,true)).join(''):'<p style="margin:0;color:var(--mute);font-size:14px">Nothing assigned to you right now.</p>'}</section>`;
 const chips=[['upcoming','Upcoming'],['pending','Pending'],['past','Past'],['all','All']].map(([v,l])=>`<button class="chip" type="button" data-evfilter="${v}" aria-pressed="${evFilter===v}">${l}</button>`).join('');
 let list=evs.filter(e=>evFilter==='all'||evBucket(e)===evFilter||(evFilter==='past'&&evBucket(e)==='cancelled'));
 list.sort((a,b)=>evFilter==='past'?(b.date||'').localeCompare(a.date||''):(a.date||'9').localeCompare(b.date||'9'));
 const rows=list.length?`<div class="scroll"><table class="list stack"><thead><tr><th>Event</th><th>Date</th><th>Venue</th><th>Lead</th><th>Tasks</th><th>Status</th></tr></thead><tbody>${list.map(e=>{const p=progress(e.id);return `<tr data-openev="${esc(e.id)}"><td><a href="#ev-${esc(e.id)}">${esc(evName(e))}</a><br><small style="color:var(--mute)">${esc(evType2(e))}</small></td><td>${short(e.date)||'No date'}<br><small style="color:var(--mute)">${esc(daysTo(e.date))}</small></td><td>${esc(e.venue||'')}</td><td>${e.lead?who2(e.lead):''}</td><td>${p.n?`<div class="prog" aria-label="${p.d} of ${p.n} done"><i style="width:${Math.round(p.d/p.n*100)}%"></i></div><small style="color:var(--mute)">${p.d} of ${p.n} done${p.late?` · <span style="color:var(--red)">${p.late} late</span>`:''}</small>`:'<small style="color:var(--mute)">No tasks yet</small>'}</td><td>${pill(e.status||'Pending')}</td></tr>`}).join('')}</tbody></table></div>`
 :`<div class="empty">${evs.length?'No events in this view.':`<h3>No events yet</h3><p>Add an event when you get a booking, or open an invoice and choose Plan this event.</p><button class="btn pri" type="button" data-act="newevent">${PLUS}New event</button>`}</div>`;
 return `<div class="head"><div class="sp"><h1>Event planner</h1><p>Every booking, who is responsible for each task, and what is still to do.</p></div><button class="btn pri" type="button" data-act="newevent">${PLUS}New event</button></div>${k}${my}
 <div class="bar"><div class="chips" role="group" aria-label="Show">${chips}</div></div><div class="card" style="padding:0">${rows}</div>`;
}
function taskLine(x,withEvent){const e=S.events[x.eventId];const done=x.status==='Done';
 return `<div class="tline${done?' done':''}"><button class="tick" type="button" data-tick="${esc(x.id)}" aria-pressed="${done}" aria-label="${done?'Mark not done':'Mark done'}: ${esc(x.title)}">${done?'✓':''}</button><div style="flex:1;min-width:0"><b>${esc(x.title||'Untitled task')}</b>${withEvent&&e?` <a href="#ev-${esc(e.id)}" style="font-size:13px">${esc(evName(e))}</a>`:''}<br><small style="color:${tkLate(x)?'var(--red)':'var(--mute)'}">${x.due?'Due '+short(x.due):'No due date'}${tkLate(x)?' · late':''}${x.status==='In progress'?' · in progress':''}${done&&x.doneBy?' · done by '+who2(x.doneBy).replace('You','you'):''}</small></div></div>`}

function eventHTML(e){
 const ms=members();
 const f=(l,k,type='text',extra='')=>`<label>${l}<input type="${type}" data-ev="${k}" value="${esc(e[k])}" ${extra}></label>`;
 const invs=Object.values(S.invoices).filter(i=>!i.void).sort((a,b)=>(b.issueDate||'').localeCompare(a.issueDate||''));
 const li=e.invoiceId&&S.invoices[e.invoiceId];
 const ts=tasksOf(e.id),p=progress(e.id);
 return `<div class="head"><div class="sp"><a href="#events" style="font-size:14px">← Event planner</a><h1>${esc(evName(e))}</h1><p>${e.date?fmt(e.date)+' · '+esc(daysTo(e.date)):'No date yet'}${e.createdBy?' · Added by '+who2(e.createdBy).replace('You','you'):''}</p></div>${pill(e.status||'Pending')}</div>
 <div class="evgrid"><div class="form">
 <section><h3>Event</h3>
 <div class="g2">${f('Event name','title','text','placeholder="e.g. Sha\'s 30th birthday"')}<label>Status<select data-ev="status">${EV_STATUS.map(s=>`<option ${(e.status||'Pending')===s?'selected':''}>${s}</option>`).join('')}</select></label>
 <label>Occasion<select data-ev="type">${EVENTS.map(s=>`<option ${e.type===s?'selected':''}>${s}</option>`).join('')}</select></label><label id="evother" ${e.type==='Other'?'':'hidden'}>Describe the occasion<input data-ev="other" value="${esc(e.other)}"></label>
 ${f('Date','date','date')}${f('Start time','time','time')}${f('Setup starts','setup','time')}${f('Guests','guests','number','min="0"')}</div>
 ${f('Venue and address','venue')}
 <div class="g2">${f('Client','client','text','list="evcl"')}${f('Client phone','phone','tel')}</div><datalist id="evcl">${clientOptions()}</datalist>
 <div class="g2"><label>Lead on the day<select data-ev="lead"><option value="">Not set</option>${ms.map(m=>`<option value="${esc(m.user_id)}" ${e.lead===m.user_id?'selected':''}>${mlabel(m)}</option>`).join('')}</select></label>
 <label>Invoice<select data-ev="invoiceId"><option value="">Not linked</option>${invs.map(i=>`<option value="${esc(i.id)}" ${e.invoiceId===i.id?'selected':''}>${esc(i.number)} · ${esc(i.client?.name||'')}</option>`).join('')}</select></label></div>
 ${li?`<p style="margin:0;font-size:14px"><a href="#inv-${esc(li.id)}">Open ${esc(li.number)}</a> · ${pill(status(li))} · Balance ${money(calc(li).balance)}</p>`:''}
 <label>Notes, theme and colours<textarea data-ev="notes" rows="4">${esc(e.notes)}</textarea></label></section>
 ${admin?`<div class="actions"><button class="btn warn" type="button" data-act="delevent">Delete event</button></div>`:''}
 </div>
 <div class="form"><section><div style="display:flex;align-items:center;gap:10px"><h3 style="margin:0;flex:1">Tasks</h3><small style="color:var(--mute)">${p.d} of ${p.n} done</small></div>
 ${p.n?`<div class="prog" style="margin:2px 0 4px"><i style="width:${Math.round(p.d/p.n*100)}%"></i></div>`:''}
 <div id="tasks">${ts.map(t=>taskRow(t,ms)).join('')||'<p style="margin:0;color:var(--mute);font-size:14px">No tasks yet. Add one, or start from the standard checklist and adjust it.</p>'}</div>
 <div class="actions"><button class="btn" type="button" data-act="addtask">${PLUS}Add task</button>${ts.length?'':'<button class="btn gold" type="button" data-act="template">Use standard checklist</button>'}</div></section></div></div>`;
}
function taskRow(t,ms=members()){const done=t.status==='Done';
 return `<div class="trow${done?' done':''}" data-trow="${esc(t.id)}"><button class="tick" type="button" data-tick="${esc(t.id)}" aria-pressed="${done}" aria-label="${done?'Mark not done':'Mark done'}">${done?'✓':''}</button>
 <div class="tbody"><input data-tk="${esc(t.id)}" data-k="title" value="${esc(t.title)}" aria-label="Task" placeholder="What needs doing">
 <div class="tmeta"><select data-tk="${esc(t.id)}" data-k="assignee" aria-label="Responsible"><option value="">Unassigned</option>${ms.map(m=>`<option value="${esc(m.user_id)}" ${t.assignee===m.user_id?'selected':''}>${mlabel(m)}</option>`).join('')}${t.assignee&&!ms.find(m=>m.user_id===t.assignee)?`<option value="${esc(t.assignee)}" selected>${who2(t.assignee)}</option>`:''}</select>
 <input type="date" data-tk="${esc(t.id)}" data-k="due" value="${esc(t.due)}" aria-label="Due date" ${tkLate(t)?'class="late"':''}>
 <select data-tk="${esc(t.id)}" data-k="status" aria-label="Status">${TK_STATUS.map(s=>`<option ${(t.status||'To do')===s?'selected':''}>${s}</option>`).join('')}</select></div>
 ${t.updatedBy?`<small style="color:var(--mute)">${done&&t.doneBy?'Done by '+who2(t.doneBy).replace('You','you')+(t.doneAt?', '+new Date(t.doneAt).toLocaleDateString('en-US',{month:'short',day:'numeric'}):''):'Last update by '+who2(t.updatedBy).replace('You','you')}</small>`:''}</div>
 <button class="iconbtn" type="button" data-deltask="${esc(t.id)}" aria-label="Delete task">${X}</button></div>`}

function newEvent(from={}){const id=uid();const s={id,title:'',type:'Birthday',other:'',date:'',time:'',setup:'',guests:'',venue:'',client:'',phone:'',lead:'',invoiceId:'',notes:'',status:'Pending',createdAt:Date.now(),createdBy:me,...from};
 S.events[id]=s;save('events',id);location.hash='ev-'+id}
function planFromInvoice(inv){const ex=Object.values(S.events).find(e=>e.invoiceId===inv.id);if(ex){location.hash='ev-'+ex.id;return}
 newEvent({title:[inv.client?.name,evType(inv.event)].filter(Boolean).join(' · '),type:inv.event?.type||'Birthday',other:inv.event?.other||'',date:inv.event?.date||'',venue:inv.event?.venue||'',guests:inv.event?.guests||'',client:inv.client?.name||'',phone:inv.client?.phone||'',invoiceId:inv.id,status:(inv.payments||[]).length?'Confirmed':'Pending'})}
function addTask(evId,title='',due=''){const id=uid()+Math.random().toString(36).slice(2,4);S.tasks[id]={id,eventId:evId,title,due,assignee:'',status:'To do',createdAt:Date.now()};save('tasks',id);return id}
function setTask(id,patch){const t=S.tasks[id];if(!t)return;Object.assign(t,patch);
 if('status' in patch){if(patch.status==='Done'){t.doneBy=me;t.doneAt=Date.now()}else{t.doneBy='';t.doneAt=0}}
 t.updatedBy=me;save('tasks',id)}
function redrawTasks(){if(!curEv)return;const box=$('#tasks');if(!box)return render();const f=document.activeElement,sel=f&&box.contains(f)&&f.dataset.tk?`[data-tk="${f.dataset.tk}"][data-k="${f.dataset.k}"]`:null;render();if(sel)document.querySelector(sel)?.focus()}

view.addEventListener('input',e=>{const el=e.target;
 if(el.dataset.ev&&curEv){const k=el.dataset.ev;curEv[k]=k==='guests'?(el.value===''?'':+el.value):el.value;curEv.updatedBy=me;save('events',curEv.id);
  if(k==='type'){const o=$('#evother');if(o)o.hidden=el.value!=='Other'}
  if(k==='client'){const c=Object.values(S.clients).find(x=>(x.name||'').toLowerCase()===el.value.trim().toLowerCase());if(c&&c.phone&&!curEv.phone){curEv.phone=c.phone;const p=document.querySelector('[data-ev="phone"]');if(p)p.value=c.phone}}
  if(['status','lead','invoiceId','date'].includes(k)&&el.tagName==='SELECT')render();return}
 if(el.dataset.tk){const id=el.dataset.tk,k=el.dataset.k;if(k==='title'){setTask(id,{title:el.value});return}setTask(id,{[k]:el.value});if(k!=='due')redrawTasks();return}
});
view.addEventListener('click',e=>{const b=e.target.closest('button,tr[data-openev]');if(!b)return;
 if(b.matches('tr[data-openev]')){if(!e.target.closest('a'))location.hash='ev-'+b.dataset.openev;return}
 if(b.dataset.evfilter){evFilter=b.dataset.evfilter;render();return}
 if(b.dataset.tick){const t=S.tasks[b.dataset.tick];if(t){setTask(t.id,{status:t.status==='Done'?'To do':'Done'});route().v==='event'?redrawTasks():render()}return}
 if(b.dataset.deltask){remove('tasks',b.dataset.deltask);redrawTasks();return}
 const a=b.dataset.act;
 if(a==='newevent')return newEvent();
 if(a==='planev'&&cur)return planFromInvoice(cur);
 if(a==='addtask'&&curEv){const id=addTask(curEv.id);render();document.querySelector(`[data-tk="${id}"][data-k="title"]`)?.focus();return}
 if(a==='template'&&curEv){for(const [title,off] of TEMPLATE)addTask(curEv.id,title,curEv.date?addDays(curEv.date,off):'');render();toast('Standard checklist added. Assign each task to someone.');return}
 if(a==='delevent'&&curEv){if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='Tap again to delete the event and its tasks';setTimeout(()=>{if(b.isConnected){b.dataset.armed='';b.textContent='Delete event'}},4000);return}
  const id=curEv.id;for(const t of tasksOf(id))remove('tasks',t.id);curEv=null;remove('events',id);toast('Event deleted');location.hash='events';return}
});

/* ---------- pricing calculator (owners) ---------- */
let curCost=null;
const num=v=>+v||0;
const pct=n=>(isFinite(n)?(Math.round(n*10)/10).toLocaleString('en-US'):'0')+'%';
function costCalc(c){
 const mat=r2((c.materials||[]).reduce((a,x)=>a+num(x.qty)*num(x.unit),0));
 const lab=r2((c.labor||[]).reduce((a,x)=>a+num(x.people||1)*num(x.hours)*num(x.rate),0));
 const tr=r2(num(c.miles)*num(c.mileRate)+num(c.tolls));
 const pw=r2((c.power||[]).reduce((a,x)=>a+num(x.amount),0));
 const misc=r2((c.misc||[]).reduce((a,x)=>a+num(x.amount),0));
 const cost=r2(mat+lab+tr+pw+misc);
 let price=c.mode==='amt'?cost+num(c.markupAmt):c.mode==='price'?num(c.price):cost*(1+num(c.markupPct)/100);
 if(c.round&&c.mode!=='price'&&price>0)price=Math.ceil(price/5)*5;
 price=r2(price);const profit=r2(price-cost);
 return {mat,lab,tr,pw,misc,cost,price,profit,margin:price?profit/price*100:0,markup:cost?profit/cost*100:0};
}
function pricingHTML(){
 const list=Object.values(S.costings).filter(c=>!c.kind).sort((a,b)=>(a.name||'').localeCompare(b.name||''));
 return `<div class="head"><div class="sp"><h1>Pricing calculator</h1><p>Work out what an item really costs you, including labour, transport, electricity and extras, then set your price and see your profit. Only owners can see this page.</p></div><button class="btn pri" type="button" data-act="newcost">${PLUS}New calculation</button></div>
 <div class="card" style="padding:0">${list.length?`<div class="scroll"><table class="list stack"><thead><tr><th>Item</th><th class="n">Your cost</th><th class="n">Price</th><th class="n">Profit</th><th class="n">Margin</th><th>Price list</th></tr></thead><tbody>${list.map(c=>{const k=costCalc(c);const cat=c.catalogId&&S.catalog[c.catalogId];
 return `<tr data-opencost="${esc(c.id)}"><td><a href="#cost-${esc(c.id)}">${esc(c.name||'Untitled item')}</a><br><small style="color:var(--mute)">${esc(c.cat||'')}</small></td><td class="n">${money(k.cost)}</td><td class="n">${money(k.price)}</td><td class="n" style="color:${k.profit<0?'var(--red)':'var(--green)'}">${money(k.profit)}</td><td class="n">${pct(k.margin)}</td><td>${cat?(r2(+cat.price)===k.price?'<small style="color:var(--green)">Up to date</small>':`<small style="color:var(--gold)">Listed at ${money(+cat.price||0)}</small>`):'<small style="color:var(--mute)">Not added</small>'}</td></tr>`}).join('')}</tbody></table></div>`
 :`<div class="empty"><h3>No calculations yet</h3><p>Start with something you make often, like a backdrop or balloon garland.</p><button class="btn pri" type="button" data-act="newcost">${PLUS}New calculation</button></div>`}</div>`;
}
const LINE={materials:[['name','Material','text'],['qty','Qty','number'],['unit','Cost each','number']],labor:[['name','Person or role','text'],['people','People','number'],['hours','Hours each','number'],['rate','Pay per hour','number']],power:[['name','What','text'],['amount','Cost','number']],misc:[['name','What','text'],['amount','Cost','number']]};
function linesHTML(c,sec){const rows=c[sec]||[];const cols=LINE[sec];
 const tot=x=>sec==='materials'?num(x.qty)*num(x.unit):sec==='labor'?num(x.people||1)*num(x.hours)*num(x.rate):num(x.amount);
 return `<div class="clines c-${sec}">${rows.map((x,i)=>`<div class="cl">${cols.map(([k,l,t])=>`<label><span class="${i?'sr':''}">${l}</span><input type="${t}" ${t==='number'?'step="any" min="0" inputmode="decimal"':''} data-cs="${sec}" data-ci="${i}" data-k="${k}" value="${esc(x[k])}" ${k==='name'&&sec==='labor'?'list="cteam"':''} aria-label="${l}"></label>`).join('')}<b class="ct" data-ct="${sec}-${i}">${money(r2(tot(x)))}</b><button class="iconbtn" type="button" data-cdel="${sec}" data-ci="${i}" aria-label="Remove line">${X}</button></div>`).join('')}
 <button class="btn sm" type="button" data-cadd="${sec}">${PLUS}Add ${sec==='materials'?'material':sec==='labor'?'person':'cost'}</button></div>`}
function costHTML(c){
 const sec=(t,key,inner,sub)=>`<section><div style="display:flex;align-items:baseline;gap:10px"><h3 style="margin:0;flex:1">${t}</h3><b data-sub="${key}">${money(0)}</b></div>${sub?`<p class="hint">${sub}</p>`:''}${inner}</section>`;
 return `<div class="head"><div class="sp"><a href="#pricing" style="font-size:14px">← Pricing calculator</a><h1>${esc(c.name||'New calculation')}</h1></div></div>
 <datalist id="cteam">${members().map(m=>`<option value="${esc(m.name||m.email)}${m.designation?' ('+esc(m.designation)+')':''}">`).join('')}</datalist>
 <div class="evgrid"><div class="form">
 <section><div class="g2"><label>Item<input data-cf="name" value="${esc(c.name)}" placeholder="e.g. Custom backdrop with signage"></label><label>Category<select data-cf="cat">${CATS.map(x=>`<option ${c.cat===x?'selected':''}>${x}</option>`).join('')}</select></label></div></section>
 ${sec('Materials','mat',linesHTML(c,'materials'),'Everything you buy to make it: fabric, balloons, florals, frames, print.')}
 ${sec('Labour','lab',linesHTML(c,'labor'),'Each person or role, how many hours they spend (making, setup and teardown), and what you pay them per hour.')}
 ${sec('Transportation','tr',`<div class="g3"><label>Miles, round trip<input type="number" step="any" min="0" data-cf="miles" value="${esc(c.miles)}"></label><label>Cost per mile<input type="number" step="any" min="0" data-cf="mileRate" value="${esc(c.mileRate)}"></label><label>Tolls, parking, van rental<input type="number" step="any" min="0" data-cf="tolls" value="${esc(c.tolls)}"></label></div>`,'The IRS standard business mileage rate is a fair starting point for cost per mile. Use your own if you track fuel.')}
 ${sec('Electricity and equipment','pw',linesHTML(c,'power'),'Power for lights, fog or steamers, generator fuel, wear on equipment.')}
 ${sec('Other costs','misc',linesHTML(c,'misc'),'Anything else this item adds: design time, packaging, card fees, storage.')}
 </div>
 <div class="form csticky"><section><h3>Your price</h3>
 <div class="chips" role="group" aria-label="How to price">${[['pct','Markup %'],['amt','Add an amount'],['price','Set the price']].map(([v,l])=>`<button class="chip" type="button" data-cmode="${v}" aria-pressed="${(c.mode||'pct')===v}">${l}</button>`).join('')}</div>
 <label ${c.mode&&c.mode!=='pct'?'hidden':''} data-mode="pct">Markup on cost (%)<input type="number" step="any" min="0" data-cf="markupPct" value="${esc(c.markupPct)}"></label>
 <label ${c.mode==='amt'?'':'hidden'} data-mode="amt">Amount to add ($)<input type="number" step="any" min="0" data-cf="markupAmt" value="${esc(c.markupAmt)}"></label>
 <label ${c.mode==='price'?'':'hidden'} data-mode="price">Your price ($)<input type="number" step="any" min="0" data-cf="price" value="${esc(c.price)}"></label>
 <label style="flex-direction:row;align-items:center;gap:8px" ${c.mode==='price'?'hidden':''} data-mode="round"><input type="checkbox" data-cf="round" ${c.round?'checked':''}> Round the price up to the next $5</label>
 <div id="cres"></div>
 <div class="actions"><button class="btn gold" type="button" data-act="tocatalog">${c.catalogId&&S.catalog[c.catalogId]?'Update price list':'Add to price list'}</button><button class="btn" type="button" data-act="dupcost">Duplicate</button><button class="btn warn" type="button" data-act="delcost">Delete</button></div></section></div></div>`;
}
function costRefresh(){const c=curCost;if(!c)return;const k=costCalc(c);const box=$('#cres');
 for(const [key,v] of Object.entries({mat:k.mat,lab:k.lab,tr:k.tr,pw:k.pw,misc:k.misc})){const e=document.querySelector(`[data-sub="${key}"]`);if(e)e.textContent=money(v)}
 for(const s of ['materials','labor','power','misc'])(c[s]||[]).forEach((x,i)=>{const e=document.querySelector(`[data-ct="${s}-${i}"]`);if(e)e.textContent=money(r2(s==='materials'?num(x.qty)*num(x.unit):s==='labor'?num(x.people||1)*num(x.hours)*num(x.rate):num(x.amount)))});
 if(!box)return;
 const parts=[['Materials',k.mat,'#0F3B2E'],['Labour',k.lab,'#B8934A'],['Transport',k.tr,'#6E8B7E'],['Electricity',k.pw,'#D8C29A'],['Other',k.misc,'#8A6A2E']].filter(p=>p[1]>0);
 const at=m=>k.cost?r2(Math.ceil(k.cost/(1-m)*100)/100):0;
 box.innerHTML=`<dl class="cres"><dt>Your total cost</dt><dd>${money(k.cost)}</dd><dt>You charge</dt><dd class="big">${money(k.price)}</dd><dt>Profit</dt><dd style="color:${k.profit<0?'var(--red)':'var(--green)'}">${money(k.profit)}</dd><dt>Profit margin <small>(profit ÷ price)</small></dt><dd>${pct(k.margin)}</dd><dt>Markup <small>(profit ÷ cost)</small></dt><dd>${pct(k.markup)}</dd></dl>
 ${k.cost?`<div class="cbar" aria-hidden="true">${parts.map(p=>`<i style="flex:${p[1]};background:${p[2]}"></i>`).join('')}</div><div class="clegend">${parts.map(p=>`<span><i style="background:${p[2]}"></i>${p[0]} ${pct(p[1]/k.cost*100)}</span>`).join('')}</div>
 <p class="hint" style="margin-top:10px">To keep a margin of 30% charge ${money(at(.3))}, 40% charge ${money(at(.4))}, 50% charge ${money(at(.5))}.</p>`:'<p class="hint">Add your costs on the left to see the numbers.</p>'}
 ${k.profit<0?'<p class="notice" style="margin:8px 0 0">This price is below your cost. You would lose money on it.</p>':''}`;
 const h=view.querySelector('h1');if(h)h.textContent=c.name||'New calculation';
}
function newCost(from){const id=uid();const c={id,name:'',cat:'Decor',materials:[{name:'',qty:1,unit:''}],labor:[{name:'',people:1,hours:'',rate:''}],miles:'',mileRate:0.7,tolls:'',power:[{name:'Electricity',amount:''}],misc:[],mode:'pct',markupPct:50,markupAmt:'',price:'',round:true,catalogId:'',createdAt:Date.now(),...(from?clone(from):{}),...(from?{id,name:(from.name||'')+' (copy)',catalogId:'',createdAt:Date.now()}:{})};
 S.costings[id]=c;save('costings',id);location.hash='cost-'+id}
function costTouch(){curCost.updatedAt=Date.now();save('costings',curCost.id);costRefresh()}
function costLines(s){const box=view.querySelector('.c-'+s);if(box)box.outerHTML=linesHTML(curCost,s);costRefresh()}
view.addEventListener('input',e=>{const el=e.target;if(!curCost)return;
 if(el.dataset.cf){const k=el.dataset.cf;curCost[k]=el.type==='checkbox'?el.checked:el.type==='number'?(el.value===''?'':+el.value):el.value;costTouch();return}
 if(el.dataset.cs){const r=curCost[el.dataset.cs][+el.dataset.ci];if(!r)return;r[el.dataset.k]=el.type==='number'?(el.value===''?'':+el.value):el.value;costTouch()}
});
view.addEventListener('click',e=>{const b=e.target.closest('button,tr[data-opencost]');if(!b)return;
 if(b.matches('tr[data-opencost]')){if(!e.target.closest('a'))location.hash='cost-'+b.dataset.opencost;return}
 const a=b.dataset.act;if(a==='newcost')return newCost();if(!curCost)return;
 if(b.dataset.cadd){const s=b.dataset.cadd;curCost[s]=curCost[s]||[];const last=curCost[s][curCost[s].length-1];curCost[s].push(s==='materials'?{name:'',qty:1,unit:''}:s==='labor'?{name:'',people:1,hours:'',rate:last?.rate??''}:{name:'',amount:''});costLines(s);costTouch();const ins=view.querySelectorAll(`.c-${s} [data-k="name"]`);ins[ins.length-1]?.focus();return}
 if(b.dataset.cdel){curCost[b.dataset.cdel].splice(+b.dataset.ci,1);costLines(b.dataset.cdel);costTouch();return}
 if(b.dataset.cmode){curCost.mode=b.dataset.cmode;for(const c of view.querySelectorAll('[data-cmode]'))c.setAttribute('aria-pressed',c===b);for(const l of view.querySelectorAll('[data-mode]'))l.hidden=l.dataset.mode==='round'?curCost.mode==='price':l.dataset.mode!==curCost.mode;
  if(curCost.mode==='price'&&curCost.price===''){curCost.price=costCalc({...curCost,mode:'pct'}).price;const p=view.querySelector('[data-cf="price"]');if(p)p.value=curCost.price}costTouch();return}
 if(a==='tocatalog'){const k=costCalc(curCost);let it=curCost.catalogId&&S.catalog[curCost.catalogId];
  if(!it){it=Object.values(S.catalog).find(x=>(x.name||'').trim().toLowerCase()===(curCost.name||'').trim().toLowerCase())}
  if(!it){it={id:uid(),detail:'',taxable:true,createdAt:Date.now()}}
  Object.assign(it,{name:curCost.name||'Untitled item',cat:curCost.cat||'Decor',price:k.price});S.catalog[it.id]=it;save('catalog',it.id);curCost.catalogId=it.id;costTouch();b.textContent='Update price list';toast(`${it.name} is on the price list at ${money(k.price)}`);return}
 if(a==='dupcost')return newCost(curCost);
 if(a==='delcost'){if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='Tap again to delete';setTimeout(()=>{if(b.isConnected){b.dataset.armed='';b.textContent='Delete'}},4000);return}
  const id=curCost.id;curCost=null;remove('costings',id);toast('Calculation deleted');location.hash='pricing';return}
});

/* ---------- finances (owners) ---------- */
const EXP_CATS=['Materials and decor','Rentals','Staff pay','Transportation','Electricity and utilities','Marketing','Software and subscriptions','Rent and storage','Equipment','Fees and taxes','Other'];
let finYear=String(new Date().getFullYear()),expQ='';
const expenses=()=>Object.values(S.costings).filter(x=>x.kind==='expense');
const incomes=()=>Object.values(S.costings).filter(x=>x.kind==='income');
const INC_CATS=['Event payment (cash or outside invoices)','Rental only','Consultation or design fee','Workshop or class','Other'];
const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function jobs(){
 const out=[],linked=new Set();
 for(const e of Object.values(S.events)){if(e.status==='Cancelled')continue;const inv=e.invoiceId&&S.invoices[e.invoiceId];if(inv)linked.add(inv.id);out.push({key:'ev:'+e.id,name:evName(e),date:e.date||'',inv:inv&&!inv.void?inv:null})}
 for(const i of Object.values(S.invoices)){if(i.void||linked.has(i.id))continue;out.push({key:'inv:'+i.id,name:[i.number,i.client?.name,evType(i.event)].filter(Boolean).join(' · '),date:i.event?.date||i.issueDate||'',inv:i})}
 return out.sort((a,b)=>(b.date||'').localeCompare(a.date||''));
}
function entryTable(list,cats,js){return `<div class="scroll"><table class="stack exp"><thead><tr><th style="width:150px">Date</th><th>What</th><th style="width:190px">Category</th><th style="width:220px">Event</th><th style="width:130px">Amount</th><th></th></tr></thead><tbody>${list.map(x=>`<tr><td><input type="date" data-x="${esc(x.id)}" data-k="date" value="${esc(x.date)}" aria-label="Date"></td><td><input data-x="${esc(x.id)}" data-k="desc" value="${esc(x.desc)}" placeholder="${x.kind==='income'?'e.g. Cash for table rental':'e.g. Balloons from wholesaler'}" aria-label="What"></td><td><select data-x="${esc(x.id)}" data-k="cat" aria-label="Category">${cats.map(c=>`<option ${(x.cat||'Other')===c?'selected':''}>${c}</option>`).join('')}</select></td><td><select data-x="${esc(x.id)}" data-k="job" aria-label="Event"><option value="">${x.kind==='income'?'Not tied to an event':'General overhead'}</option>${js.map(j=>`<option value="${esc(j.key)}" ${x.job===j.key?'selected':''}>${esc(j.name)}${j.date?' · '+short(j.date):''}</option>`).join('')}</select></td><td><input type="number" step="0.01" min="0" inputmode="decimal" data-x="${esc(x.id)}" data-k="amount" value="${esc(x.amount)}" aria-label="Amount"></td><td><button class="iconbtn" type="button" data-delx="${esc(x.id)}" aria-label="Delete">${X}</button></td></tr>`).join('')}</tbody></table></div>`}
function finHTML(){
 const y=finYear,inY=d=>(d||'').startsWith(y);
 const pays=Object.values(S.invoices).filter(i=>!i.void).flatMap(i=>(i.payments||[]).map(p=>({...p,inv:i})));
 const invInc=pays.filter(p=>inY(p.date)),man=incomes().filter(x=>inY(x.date)),inc=[...invInc,...man.map(x=>({...x,date:x.date||''}))],ex=expenses().filter(x=>inY(x.date));
 const income=r2(inc.reduce((a,p)=>a+num(p.amount),0)),spent=r2(ex.reduce((a,x)=>a+num(x.amount),0)),net=r2(income-spent);
 const billed=r2(Object.values(S.invoices).filter(i=>!i.void&&inY(i.event?.date||i.issueDate)).reduce((a,i)=>a+calc(i).total,0));
 const owed=r2(Object.values(S.invoices).filter(i=>!i.void&&i.sent).reduce((a,i)=>a+Math.max(0,calc(i).balance),0));
 const years=[...new Set([String(new Date().getFullYear()),...pays.map(p=>(p.date||'').slice(0,4)),...expenses().map(x=>(x.date||'').slice(0,4)),...incomes().map(x=>(x.date||'').slice(0,4))].filter(v=>/^\d{4}$/.test(v)))].sort().reverse();
 const m=MONTHS.map((l,i)=>{const k=y+'-'+pad(i+1);const a=r2(inc.filter(p=>p.date.startsWith(k)).reduce((s,p)=>s+num(p.amount),0)),b=r2(ex.filter(x=>x.date.startsWith(k)).reduce((s,x)=>s+num(x.amount),0));return {l,a,b,n:r2(a-b)}});
 const top=Math.max(1,...m.map(x=>Math.max(x.a,x.b)));
 const cats=EXP_CATS.map(c=>[c,r2(ex.filter(x=>(x.cat||'Other')===c).reduce((a,x)=>a+num(x.amount),0))]).filter(c=>c[1]>0).sort((a,b)=>b[1]-a[1]);
 const js=jobs();const jrows=js.filter(j=>inY(j.date)||invInc.some(p=>j.inv&&p.inv.id===j.inv.id)||man.some(x=>x.job===j.key||(j.inv&&x.job==='inv:'+j.inv.id))).map(j=>{const got=r2((j.inv?(j.inv.payments||[]).reduce((a,p)=>a+num(p.amount),0):0)+incomes().filter(x=>x.job===j.key||(j.inv&&x.job==='inv:'+j.inv.id)).reduce((a,x)=>a+num(x.amount),0)),tot=j.inv?calc(j.inv).total:0;
  const cost=r2(expenses().filter(x=>x.job===j.key||(j.inv&&x.job==='inv:'+j.inv.id)).reduce((a,x)=>a+num(x.amount),0));return {...j,got,tot,cost,profit:r2(got-cost)}});
 const direct=r2(ex.filter(x=>x.job).reduce((a,x)=>a+num(x.amount),0)),overhead=r2(spent-direct);
 const sign=v=>`<span style="color:${v<0?'var(--red)':'var(--green)'}">${v<0?'−':''}${money(Math.abs(v))}</span>`;
 const exList=ex.filter(x=>!expQ||[x.desc,x.cat,x.vendor].join(' ').toLowerCase().includes(expQ.toLowerCase())).sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.createdAt||0)-(a.createdAt||0));
 return `<div class="head"><div class="sp"><h1>Finances</h1><p>Money in from invoice payments, money out from the expenses you record, and what each event earned. Only owners can see this page.</p></div><label style="flex-direction:row;align-items:center;gap:8px">Year<select id="finyear">${years.map(v=>`<option ${v===y?'selected':''}>${v}</option>`).join('')}</select></label></div>
 <div class="kpis">
 <div class="kpi"><small>Income received in ${y}</small><b class="gold">${money(income)}</b><span>${invInc.length} invoice payment${invInc.length===1?'':'s'}${man.length?`, ${man.length} other`:''}</span></div>
 <div class="kpi"><small>Expenses in ${y}</small><b>${money(spent)}</b><span>${ex.length} expense${ex.length===1?'':'s'}</span></div>
 <div class="kpi"><small>${net<0?'Loss':'Profit'} in ${y}</small><b class="${net<0?'red':''}" style="${net>=0?'color:var(--green)':''}">${net<0?'−':''}${money(Math.abs(net))}</b><span>${income?'Margin '+pct(net/income*100):'No income yet'}</span></div>
 <div class="kpi"><small>Still owed to you</small><b>${money(owed)}</b><span>Booked for ${y}: ${money(billed)}</span></div></div>
 <div class="evgrid" style="margin-bottom:22px"><section class="card"><h3 style="margin:0 0 4px">Month by month</h3><div class="clegend" style="margin:0 0 10px"><span><i style="background:#0F3B2E"></i>Income</span><span><i style="background:#B8934A"></i>Expenses</span></div>
 <div class="scroll"><table class="fin"><thead><tr><th>Month</th><th style="width:40%"><span class="sr">Chart</span></th><th class="n">Income</th><th class="n">Expenses</th><th class="n">Profit</th></tr></thead><tbody>${m.map(x=>`<tr><td>${x.l}</td><td><div class="fbar"><i style="width:${x.a/top*100}%;background:#0F3B2E"></i><i style="width:${x.b/top*100}%;background:#B8934A"></i></div></td><td class="n">${x.a?money(x.a):'–'}</td><td class="n">${x.b?money(x.b):'–'}</td><td class="n">${x.a||x.b?sign(x.n):'–'}</td></tr>`).join('')}<tr class="tot"><td>Total</td><td></td><td class="n">${money(income)}</td><td class="n">${money(spent)}</td><td class="n">${sign(net)}</td></tr></tbody></table></div></section>
 <section class="card"><h3 style="margin:0 0 10px">Where the money went</h3>${cats.length?cats.map(([c,v])=>`<div class="frow"><span>${esc(c)}</span><div class="fbar"><i style="width:${v/cats[0][1]*100}%;background:#B8934A"></i></div><b>${money(v)}</b></div>`).join('')+`<p class="hint" style="margin-top:12px">Tied to an event ${money(direct)} · General overhead ${money(overhead)}</p>`:'<p class="hint">No expenses recorded for this year yet.</p>'}</section></div>
 <section class="card" style="padding:0;margin-bottom:22px"><div style="padding:18px 20px 6px"><h3 style="margin:0">Profit by event</h3><p class="hint">Money received on the event's invoice plus any other income you tagged to it, minus expenses tagged to that event. General overhead isn't split across events.</p></div>
 ${jrows.length?`<div class="scroll"><table class="list stack"><thead><tr><th>Event</th><th>Date</th><th class="n">Invoice total</th><th class="n">Received</th><th class="n">Event costs</th><th class="n">Profit</th><th class="n">Margin</th></tr></thead><tbody>${jrows.map(j=>`<tr><td>${j.key.startsWith('ev:')?`<a href="#ev-${esc(j.key.slice(3))}">${esc(j.name)}</a>`:`<a href="#inv-${esc(j.key.slice(4))}">${esc(j.name)}</a>`}</td><td>${short(j.date)}</td><td class="n">${j.inv?money(j.tot):'<small style="color:var(--mute)">No invoice</small>'}</td><td class="n">${money(j.got)}</td><td class="n">${money(j.cost)}</td><td class="n">${sign(j.profit)}</td><td class="n">${j.got?pct(j.profit/j.got*100):'–'}</td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">No events or invoices for this year yet.</p>'}</section>
 <section class="card" style="padding:0;margin-bottom:22px"><div style="padding:18px 20px 10px;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><div style="flex:1"><h3 style="margin:0">Other income</h3><p class="hint">Invoice payments are counted automatically. Add money that came in another way, such as cash jobs, rentals or fees.</p></div><button class="btn pri" type="button" data-act="newinc">${PLUS}Add income</button></div>
 ${man.length?entryTable(man.sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.createdAt||0)-(a.createdAt||0)),INC_CATS,js):`<p class="empty">No other income recorded for ${y}.</p>`}</section>
 <section class="card" style="padding:0"><div style="padding:18px 20px 10px;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><h3 style="margin:0;flex:1">Expenses</h3><input type="search" id="expq" placeholder="Search expenses" value="${esc(expQ)}" aria-label="Search expenses" style="max-width:240px"><button class="btn pri" type="button" data-act="newexp">${PLUS}Add expense</button></div>
 ${exList.length?entryTable(exList,EXP_CATS,js):`<p class="empty">${ex.length?'No expenses match.':'No expenses recorded for '+y+'. Add what you spend on materials, staff, gas, rent and so on.'}</p>`}</section>`;
}
view.addEventListener('input',e=>{const el=e.target;
 if(el.id==='expq'){expQ=el.value;const p=el.selectionStart;render();const n=$('#expq');if(n){n.focus();n.setSelectionRange(p,p)}return}
 if(el.id==='finyear'){finYear=el.value;render();return}
 if(el.dataset.x){const x=S.costings[el.dataset.x];if(!x)return;x[el.dataset.k]=el.dataset.k==='amount'?(el.value===''?'':+el.value):el.value;save('costings',x.id);if(el.tagName==='SELECT'||el.dataset.k==='date')setTimeout(()=>{if(!view.contains(document.activeElement)||document.activeElement.tagName==='SELECT')render()},0)}
});
view.addEventListener('change',e=>{if(e.target.dataset?.x&&e.target.dataset.k==='amount')render()});
view.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 if(b.dataset.act==='newinc'){const id=uid();const d=finYear===today().slice(0,4)?today():finYear+'-12-31';S.costings[id]={id,kind:'income',date:d,desc:'',cat:INC_CATS[0],job:'',amount:'',createdAt:Date.now()};save('costings',id);render();document.querySelector(`[data-x="${id}"][data-k="desc"]`)?.focus();return}
 if(b.dataset.act==='newexp'){const id=uid();const d=finYear===today().slice(0,4)?today():finYear+'-12-31';S.costings[id]={id,kind:'expense',date:d,desc:'',cat:'Materials and decor',job:'',amount:'',createdAt:Date.now()};save('costings',id);expQ='';render();document.querySelector(`[data-x="${id}"][data-k="desc"]`)?.focus();return}
 if(b.dataset.delx){if(b.dataset.armed!=='1'){b.dataset.armed='1';b.innerHTML='Delete?';b.style.width='auto';b.style.padding='0 10px';setTimeout(()=>{if(b.isConnected){b.dataset.armed='';b.innerHTML=X;b.style.width='';b.style.padding=''}},4000);return}
  remove('costings',b.dataset.delx);render();return}
});

/* ---------- calendar ---------- */
let calMonth=today().slice(0,7);
function calHTML(){
 const [y,m]=calMonth.split('-').map(Number);const first=new Date(y,m-1,1),days=new Date(y,m,0).getDate(),lead=(first.getDay()+6)%7;
 const items={};const add=(d,x)=>{if(d&&d.startsWith(calMonth))(items[d]=items[d]||[]).push(x)};
 const linked=new Set();
 for(const e of Object.values(S.events)){if(e.invoiceId)linked.add(e.invoiceId);if(e.status==='Cancelled')continue;const p=progress(e.id);add(e.date,{id:e.id,href:'#ev-'+e.id,label:evName(e),time:e.time,cls:(e.status||'Pending'),sub:p.n?`${p.d}/${p.n} tasks`:''})}
 for(const i of Object.values(S.invoices)){if(i.void||linked.has(i.id))continue;add(i.event?.date,{href:'#inv-'+i.id,label:[i.client?.name,evType(i.event)].filter(Boolean).join(' · ')||i.number,cls:'Inv',sub:'Invoice only'})}
 const t=today();let cells='';for(let k=0;k<lead;k++)cells+='<div class="cd out"></div>';
 for(let d=1;d<=days;d++){const ds=calMonth+'-'+pad(d);const it=(items[ds]||[]).sort((a,b)=>(a.time||'').localeCompare(b.time||''));
  cells+=`<div class="cd${ds===t?' today':''}${ds<t?' past':''}"><div class="ch"><span class="dn">${d}</span><button type="button" class="cadd" data-calnew="${ds}" aria-label="Add event on ${fmt(ds)}">+</button></div>${it.map(x=>`<div class="cer"><a class="ce ${esc(x.cls)}" href="${x.href}">${x.time?`<small>${esc(fmtTime(x.time))}</small> `:''}${esc(x.label)}${x.sub?`<small class="cs">${esc(x.sub)}</small>`:''}</a>${x.id&&admin?`<button type="button" class="cdel" data-caldel="${esc(x.id)}" aria-label="Delete ${esc(x.label)}">×</button>`:''}</div>`).join('')}</div>`}
 for(let k=(lead+days)%7;k&&k<7;k++)cells+='<div class="cd out"></div>';
 return `<div class="head"><div class="sp"><h1>Calendar</h1><p>Fills in automatically from the Event planner and your invoices. Tap + on a day to add an event, tap an event to open its plan${admin?', or × to delete it':''}.</p></div><button class="btn pri" type="button" data-act="newevent">${PLUS}New event</button></div>
 <div class="bar" style="align-items:center"><div class="actions"><button class="btn sm" type="button" data-cal="-1" aria-label="Previous month">‹</button><h2 style="margin:0;min-width:200px;text-align:center;font:600 26px 'Cormorant Garamond',serif">${first.toLocaleDateString('en-US',{month:'long',year:'numeric'})}</h2><button class="btn sm" type="button" data-cal="1" aria-label="Next month">›</button><button class="btn sm ghost" type="button" data-cal="0">Today</button></div>
 <div class="clegend" style="margin-left:auto"><span><i style="background:#0F3B2E"></i>Confirmed</span><span><i style="background:#B8934A"></i>Pending</span><span><i style="background:#2F6B45"></i>Completed</span><span><i style="background:var(--line)"></i>Invoice, not planned yet</span></div></div>
 <div class="cal" role="grid"><div class="cw">Mon</div><div class="cw">Tue</div><div class="cw">Wed</div><div class="cw">Thu</div><div class="cw">Fri</div><div class="cw">Sat</div><div class="cw">Sun</div>${cells}</div>`;
}
function fmtTime(s){const [h,mi]=s.split(':').map(Number);return (h%12||12)+(mi?':'+pad(mi):'')+(h<12?'am':'pm')}
view.addEventListener('click',e=>{const n=e.target.closest('[data-calnew]');if(n){newEvent({date:n.dataset.calnew});return}
 const d=e.target.closest('[data-caldel]');if(d){if(d.dataset.armed!=='1'){d.dataset.armed='1';d.textContent='Delete?';d.classList.add('arm');setTimeout(()=>{if(d.isConnected){d.dataset.armed='';d.textContent='×';d.classList.remove('arm')}},4000);return}
  const id=d.dataset.caldel,nm=evName(S.events[id]);for(const t of tasksOf(id))remove('tasks',t.id);remove('events',id);toast(nm+' deleted');render();return}
 const b=e.target.closest('[data-cal]');if(!b)return;const v=+b.dataset.cal;
 if(!v)calMonth=today().slice(0,7);else{const [y,m]=calMonth.split('-').map(Number);const d=new Date(y,m-1+v,1);calMonth=d.getFullYear()+'-'+pad(d.getMonth()+1)}render()});

view.addEventListener('input',e=>{const el=e.target;if(el.dataset.crew===undefined)return;const c=crew[+el.dataset.crew];if(c){c[el.dataset.k]=el.value;saveCrew()}});
view.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 if(b.dataset.act==='addcrew'){crew.push({id:uid(),name:'',designation:'',phone:''});saveCrew();render();const ins=document.querySelectorAll('[data-crew][data-k="name"]');ins[ins.length-1]?.focus();return}
 if(b.dataset.delcrew!==undefined){if(b.dataset.armed!=='1'){b.dataset.armed='1';b.innerHTML='Remove?';b.style.width='auto';b.style.padding='0 10px';setTimeout(()=>{if(b.isConnected){b.dataset.armed='';b.innerHTML=X;b.style.width='';b.style.padding=''}},4000);return}
  crew.splice(+b.dataset.delcrew,1);saveCrew();render()}});

/* ---------- import ---------- */
async function importData(file){
 let o;try{o=JSON.parse(await file.text())}catch{toast('That file is not a valid export.');return}
 let n=0;
 for(const col of TABLES){const rows=Object.values(o[col]||{}).map(d=>({id:String(d.id),data:d}));if(!rows.length)continue;
  const {error}=await sb.from(col).upsert(rows);if(error){toast('Import stopped: '+error.message);return}n+=rows.length;for(const r of rows)S[col][r.id]=r.data}
 if(o.settings){S.settings={...DEF,...o.settings};const {error}=await sb.from('settings').upsert({id:'main',data:S.settings});if(error){toast('Import stopped: '+error.message);return}}
 toast(`Imported ${n} records`);render();
}

/* ---------- events ---------- */
view.addEventListener('input',e=>{
 const el=e.target,v=el.type==='checkbox'?el.checked:el.value;
 if(el.dataset.tm){const id=el.dataset.tm;clearTimeout(timers['tm'+id]);timers['tm'+id]=setTimeout(()=>tmUpdate(id,{[el.dataset.k]:el.value}),500);return}
 if(el.id==='q'){q=el.value;drawRows();return}
 if(cur&&el.dataset.f){const num=['taxRate','depositPct','discount.value'].includes(el.dataset.f);setPath(cur,el.dataset.f,num?(+v||0):v);
  if(el.dataset.f==='dueDate')cur.dueAuto=false;
  if(el.dataset.f==='event.type'){const ob=$('#otherbox');if(ob){ob.hidden=v!=='Other';if(v==='Other')ob.querySelector('input').focus()}}
  if(el.dataset.f==='event.date'&&cur.dueAuto!==false&&v){cur.dueDate=addDays(v,-(+S.settings.balanceDays||0));const d=document.querySelector('[data-f="dueDate"]');if(d)d.value=cur.dueDate}
  touch();return}
 if(cur&&el.dataset.i!==undefined){const it=cur.items[+el.dataset.i];if(!it)return;const k=el.dataset.k;it[k]=k==='qty'||k==='price'?(el.value===''?'':+v):v;touch();return}
 if(cur&&el.dataset.p!==undefined){const p=cur.payments[+el.dataset.p];if(!p)return;p[el.dataset.k]=el.dataset.k==='amount'?(+v||0):v;touch();return}
 if(el.dataset.c){const c=S.clients[el.dataset.c];if(c){c[el.dataset.k]=v;save('clients',c.id)}return}
 if(el.dataset.cat){const c=S.catalog[el.dataset.cat];if(c){c[el.dataset.k]=el.dataset.k==='price'?(+v||0):v;save('catalog',c.id)}return}
 if(el.dataset.s){const k=el.dataset.s;S.settings[k]=['next','taxRate','depositPct','balanceDays','depositDays'].includes(k)?(+v||0):v;save('settings','main');return}
});
view.addEventListener('change',e=>{
 const el=e.target;
 if(el.id==='impfile'&&el.files[0]){importData(el.files[0]);return}if(!cur)return;
 if(el.dataset.i!==undefined&&el.dataset.k==='name'){const it=cur.items[+el.dataset.i];const m=Object.values(S.catalog).find(c=>c.name===el.value);
  if(it&&m){Object.assign(it,{name:m.name,detail:m.detail||'',price:+m.price||0,taxable:!!m.taxable});setTimeout(()=>{const f=document.activeElement;const box=$('#items');if(!box||!cur)return;const sel=f&&box.contains(f)?`[data-i="${f.dataset.i}"][data-k="${f.dataset.k}"]`:null;box.innerHTML=itemsHTML(cur);if(sel)box.querySelector(sel)?.focus()},0);touch()}}
 if(el.dataset.f==='client.name'){const m=Object.values(S.clients).find(c=>(c.name||'').toLowerCase()===el.value.trim().toLowerCase());
  if(m&&m.id!==cur.clientId){cur.clientId=m.id;cur.client={name:m.name,email:m.email||'',phone:m.phone||'',address:m.address||''};for(const k of ['email','phone','address']){const x=document.querySelector(`[data-f="client.${k}"]`);if(x)x.value=cur.client[k]}touch()}
  else if(!m)cur.clientId='';}
 if((el.dataset.f||'').startsWith('client.')){upsertClient();save('invoices',cur.id)}
});
let delArm=0;
view.addEventListener('click',e=>{
 const b=e.target.closest('button,tr[data-open]');if(!b)return;
 if(b.matches('tr[data-open]')){if(!e.target.closest('a'))location.hash='inv-'+b.dataset.open;return}
 const a=b.dataset.act;
 if(b.dataset.dellist){if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='Tap to confirm';setTimeout(()=>{if(b.isConnected){b.dataset.armed='';b.textContent='Delete'}},4000);return}
  const id=b.dataset.dellist,num=S.invoices[id]?.number||'Invoice';remove('invoices',id);toast(num+' deleted');render();return}
 if(b.dataset.uninvite){sb.from('invites').delete().eq('email',b.dataset.uninvite).then(loadInvites);return}
 if(b.dataset.tmactive){const m=team[b.dataset.tmactive];tmUpdate(m.user_id,{active:!m.active}).then(()=>render());return}
 if(b.dataset.filter){filter=b.dataset.filter;for(const c of document.querySelectorAll('[data-filter]'))c.setAttribute('aria-pressed',c===b);drawRows();return}
 if(a==='new')return newInvoice();
 if(b.dataset.delitem!==undefined){cur.items.splice(+b.dataset.delitem,1);$('#items').innerHTML=itemsHTML(cur);touch();return}
 if(b.dataset.delpay!==undefined){cur.payments.splice(+b.dataset.delpay,1);$('#pays').innerHTML=paysHTML(cur);touch();return}
 if(a==='additem'){cur.items.push({id:uid(),name:'',detail:'',qty:1,price:0,taxable:true});$('#items').innerHTML=itemsHTML(cur);touch();const ins=document.querySelectorAll('#items [data-k="name"]');ins[ins.length-1]?.focus();return}
 if(a==='addpay'||a==='paydep'||a==='paybal'){const c=calc(cur);const amt=a==='paydep'?(c.depLeft||c.deposit):a==='paybal'?Math.max(0,c.balance):0;
  cur.payments=cur.payments||[];cur.payments.push({id:uid(),date:today(),amount:r2(amt),method:'Zelle'});cur.sent=true;$('#pays').innerHTML=paysHTML(cur);touch();
  if(a==='addpay')document.querySelector(`[data-p="${cur.payments.length-1}"][data-k="amount"]`)?.focus();return}
 if(a==='sent'){cur.sent=!cur.sent;touch();return}
 if(a==='void'){cur.void=!cur.void;b.textContent=cur.void?'Restore invoice':'Void invoice';touch();return}
 if(a==='dup'){return newInvoice({client:cur.client,clientId:cur.clientId,event:cur.event,items:cur.items,discount:cur.discount,notes:cur.notes})}
 if(a==='del'){if(Date.now()-delArm>4000){delArm=Date.now();b.textContent='Tap again to delete';setTimeout(()=>{if(b.isConnected)b.textContent='Delete'},4000);return}
  const id=cur.id;cur=null;remove('invoices',id);toast('Invoice deleted');location.hash='invoices';return}
 if(a==='pdf')return pdf(b);
 if(a==='email')return emailText();
 if(a==='newclient'){const id=uid();S.clients[id]={id,name:'New client',email:'',phone:'',address:'',createdAt:Date.now()};save('clients',id);render();const r=document.querySelectorAll('[data-k="name"][data-c]');for(const x of r)if(x.dataset.c===id){x.focus();x.select()}return}
 if(b.dataset.delc){remove('clients',b.dataset.delc);render();return}
 if(b.dataset.billc){const c=S.clients[b.dataset.billc];return newInvoice({client:{name:c.name,email:c.email,phone:c.phone,address:c.address},clientId:c.id,event:{type:'Birthday'},items:[{name:'',detail:'',qty:1,price:0,taxable:true}],discount:{type:'amt',value:0},notes:''})}
 if(a==='newitem'){const id=uid();S.catalog[id]={id,name:'',cat:'Decor',detail:'',price:0,taxable:true,createdAt:Date.now()};save('catalog',id);render();const r=document.querySelectorAll('[data-cat][data-k="name"]');for(const x of r)if(x.dataset.cat===id)x.focus();return}
 if(a==='sample'){let t=Date.now();for(const [name,cat,detail,price,taxable] of SAMPLE){const id=uid()+(t%1000);S.catalog[id]={id,name,cat,detail,price,taxable,createdAt:t++};save('catalog',id)}render();toast('Sample items added. Change the prices to yours.');return}
 if(b.dataset.delcat){remove('catalog',b.dataset.delcat);render();return}
});
document.addEventListener('click',e=>{if(e.target.closest('[data-act="new"]')&&!view.contains(e.target))newInvoice()});

/* ---------- email + pdf ---------- */
function emailText(){
 const s=S.settings,c=calc(cur),ev=cur.event||{},first=(cur.client?.name||'').split(' ')[0]||'there';
 const lines=[`Hi ${first},`,'',`Thank you for choosing ${s.name}${evType(ev)?' for your '+evType(ev).toLowerCase():''}${ev.date?' on '+fmt(ev.date):''}. Your invoice ${cur.number} is attached.`,'',`Total: ${money(c.total)}`];
 if(c.deposit>0&&+cur.depositPct<100)lines.push(`${s.depositLabel||'Retainer'} (${+cur.depositPct}%): ${money(c.deposit)}${c.paid>=c.deposit?', received, thank you':', due '+(fmt(cur.depositDue)||'on booking')}`);
 if(c.paid)lines.push(`Paid so far: ${money(c.paid)}`);
 lines.push(`Balance due: ${money(Math.max(0,c.balance))}${cur.dueDate&&c.balance>0?' by '+fmt(cur.dueDate):''}`,'','How to pay:',s.methods,'','Warmly,',s.name);
 if(s.phone||s.email)lines.push([s.phone,s.email].filter(Boolean).join(' · '));
 $('#dlgx').value=lines.join('\n');$('#dlg').showModal();
}
$('#dlgc').onclick=()=>$('#dlg').close();
$('#dlgcopy').onclick=async()=>{try{await navigator.clipboard.writeText($('#dlgx').value);toast('Copied')}catch{$('#dlgx').select();toast('Select all and copy')}};
function load(src){return new Promise((ok,no)=>{if(document.querySelector(`script[src="${src}"]`))return ok();const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=no;document.head.appendChild(s)})}
async function pdf(btn){
 const old=btn.textContent;btn.disabled=true;btn.textContent='Preparing…';
 try{
  await Promise.all([load('vendor/html2canvas.min.js'),load('vendor/jspdf.umd.min.js')]);
  const host=$('#pdfhost');host.innerHTML=paperHTML(cur);
  await document.fonts.ready;await Promise.all([...host.querySelectorAll('img')].map(i=>i.decode().catch(()=>{})));
  const cv=await html2canvas(host.firstElementChild,{scale:2,backgroundColor:'#ffffff',useCORS:true,logging:false});
  const {jsPDF}=window.jspdf;const doc=new jsPDF({unit:'pt',format:'letter'});
  const W=612,H=792,h=cv.height*W/cv.width,img=cv.toDataURL('image/jpeg',0.92);
  for(let y=0;y<h-2;y+=H){if(y)doc.addPage();doc.addImage(img,'JPEG',0,-y,W,h)}
  host.innerHTML='';
  const name=`${cur.number} ${cur.client?.name||'invoice'}`.replace(/[^\w\- ]+/g,'').trim()+'.pdf';
  doc.save(name);toast('PDF downloaded');
 }catch(err){toast('Could not make the PDF. Try again.')}
 finally{btn.disabled=false;btn.textContent=old}
}
let tt;function toast(m){let t=$('.toast');if(!t){t=document.createElement('div');t.className='toast';t.setAttribute('role','status');document.body.appendChild(t)}t.textContent=m;clearTimeout(tt);tt=setTimeout(()=>t.remove(),2800)}
start();
}
