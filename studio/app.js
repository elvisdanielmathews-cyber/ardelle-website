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

const S={settings:{...DEF},invoices:{},clients:{},catalog:{}};
let sb=null,mode='loading',cur=null,filter='all',q='',ready=false,me='',myRole='staff',admin=false,team={};
const nm=id=>id===me?'you':(team[id]?.name||team[id]?.email||'a teammate');
async function who(){}
const TABLES=['invoices','clients','catalog'];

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
 if(col==='settings'){if(row.id==='main'&&!dirty.has('settings/main'))S.settings={...DEF,...row.data};return}
 if(dirty.has(col+'/'+row.id))return;
 if(cur&&col==='invoices'&&row.id===cur.id)return;
 S[col][row.id]={...row.data,id:row.id,createdBy:row.created_by??row.data.createdBy,updatedBy:row.updated_by??row.data.updatedBy};
}
async function loadAll(){
 const res=await Promise.all([...TABLES,'settings'].map(t=>sb.from(t).select('*')));
 const bad=res.find(r=>r.error);if(bad)throw bad.error;
 [...TABLES,'settings'].forEach((t,i)=>{if(t!=='settings')S[t]={};for(const row of res[i].data)applyRow(t,row)});
 const tm=await sb.from('team_members').select('*');team={};for(const m of tm.data||[])team[m.user_id]=m;
}
function live(){
 const ch=sb.channel('studio');
 for(const t of [...TABLES,'settings'])ch.on('postgres_changes',{event:'*',schema:'public',table:t},p=>{
  if(p.eventType==='DELETE'){const id=p.old?.id;if(id&&!(cur&&cur.id===id)){delete S[t][id]}}else applyRow(t,p.new);
  if(ready)soft(t)});
 ch.on('postgres_changes',{event:'*',schema:'public',table:'team_members'},p=>{if(p.new?.user_id)team[p.new.user_id]=p.new;if(ready&&route().v==='team')render()});
 ch.subscribe();
}

/* ---------- sign-in ---------- */
function signInHTML(msg=''){
 return `<div style="max-width:440px;margin:8vh auto 0" class="card"><div style="text-align:center;margin-bottom:18px"><img src="logo.png" alt="Ardelle" style="width:240px;max-width:100%"></div>
 <h2 style="text-align:center">Studio sign-in</h2><p style="text-align:center;color:var(--mute);margin:8px 0 18px">For the Ardelle team. Enter your work email and we'll send you a sign-in link.</p>
 <form id="signin" class="form" style="gap:12px"><label>Email<input type="email" id="em" required autocomplete="email" placeholder="you@example.com"></label>
 <button class="btn pri" type="submit">Email me a sign-in link</button></form><p id="simsg" role="status" style="margin:14px 0 0;font-size:14px;color:var(--mute)">${esc(msg)}</p><p style="text-align:center;margin:18px 0 0;font-size:14px"><a href="../">← Back to the Ardelle website</a></p></div>`;
}
function showSignIn(msg){document.body.classList.add('out');view.innerHTML=signInHTML(msg);
 $('#signin').addEventListener('submit',async e=>{e.preventDefault();const email=$('#em').value.trim();const b=e.target.querySelector('button');b.disabled=true;
  const {error}=await sb.auth.signInWithOtp({email,options:{shouldCreateUser:false,emailRedirectTo:location.origin+location.pathname}});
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
function route(){const h=location.hash.slice(1);if(h.startsWith('inv-'))return {v:'invoice',id:h.slice(4)};return {v:['clients','prices','business','team'].includes(h)?h:'invoices'}}
function render(){
 if(mode==='loading')return;ready=true;
 const r=route();
 for(const a of document.querySelectorAll('[data-nav]')){if(a.dataset.nav===(r.v==='invoice'?'invoices':r.v))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')}
 if(r.v!=='invoice')cur=null;
 const n=notice?`<div class="notice">${esc(notice)}</div>`:'';
 if(r.v==='invoice'){const inv=S.invoices[r.id];if(!inv){view.innerHTML=n+`<div class="card empty"><h3>Invoice not found</h3><p>It may have been deleted.</p><a class="btn" href="#invoices">Back to invoices</a></div>`;return}
  cur=inv;view.innerHTML=n+editorHTML(inv);fitPreview();refresh();window.scrollTo(0,0);return}
 if((r.v==='business'||r.v==='team')&&!admin){view.innerHTML=n+`<div class="card empty"><h3>Owner only</h3><p>Business details, numbering and terms are managed by the owner.</p><a class="btn" href="#invoices">Back to invoices</a></div>`;return}
 view.innerHTML=n+({invoices:listHTML,clients:clientsHTML,prices:pricesHTML,business:businessHTML,team:teamHTML})[r.v]();
 if(r.v==='team'&&!render.inv){render.inv=1;loadInvites()}
 if(r.v==='prices'&&!admin)for(const e of view.querySelectorAll('[data-cat]'))e.disabled=true;
 if(r.v==='invoices')drawRows();
}
function soft(col){const r=route();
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
 <div class="actions"><button class="btn" type="button" data-act="dup">Duplicate</button><button class="btn" type="button" data-act="void" id="voidbtn">${inv.void?'Restore invoice':'Void invoice'}</button>${admin?'<button class="btn warn" type="button" data-act="del" id="delbtn">Delete</button>':''}</div>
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
 return `<div class="head"><div class="sp"><h1>Team</h1><p>Invite people by email. They sign in with a link sent to that address. Owners manage prices, business details and the team, and can delete. Team members create and edit invoices, clients and payments.</p></div></div>
 <div class="form" style="max-width:900px">
 <section><h3>Invite someone</h3><form id="invform" class="g3" style="align-items:end"><label>Email<input type="email" id="ivem" required placeholder="name@example.com"></label><label>Name<input type="text" id="ivnm" placeholder="Their name"></label><label>Access<select id="ivrole"><option value="staff">Team</option><option value="owner">Owner</option></select></label><button class="btn pri" type="submit">${PLUS}Send invite</button></form>
 <p style="margin:0;font-size:13px;color:var(--mute)">Then send them this site's address. They type their email on the sign-in page and get a link.</p></section>
 <section><h3>Waiting to sign in</h3><div id="invlist">${invites.length?invites.map(i=>`<div style="display:flex;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line)"><span style="flex:1">${esc(i.name||'')} <span style="color:var(--mute)">${esc(i.email)}</span></span><span class="pill Draft">${i.role==='owner'?'Owner':'Team'}</span><button class="btn sm ghost" type="button" data-uninvite="${esc(i.email)}">Cancel</button></div>`).join(''):'<p style="margin:0;color:var(--mute);font-size:14px">No pending invites.</p>'}</div></section>
 <section><h3>Members</h3><div class="scroll"><table class="stack"><thead><tr><th>Name</th><th>Email</th><th>Access</th><th>Status</th></tr></thead><tbody>${ms.map(m=>{const self=m.user_id===me;return `<tr><td><input data-tm="${esc(m.user_id)}" data-k="name" value="${esc(m.name)}" aria-label="Name"></td><td>${esc(m.email)}${self?' <small style="color:var(--mute)">(you)</small>':''}</td>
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
