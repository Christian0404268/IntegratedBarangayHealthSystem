/* ========= Simple IBHIS app.js =========
   - Hardcoded login: admin / admin123
   - IndexedDB persistence
   - CRUD for Clients, Appointments, Services, Inventory, Users
   - Print per section (prints only the table area)
   - Export/Import JSON
*/

const DB_NAME='ibhis_ibhis_v1';
const DB_VERSION=1;
const STORES={clients:'clients',appts:'appts',services:'services',inventory:'inventory',users:'users',meta:'meta'};

// ---------- IndexedDB helpers ----------
function openDB(){
  return new Promise((res,rej)=>{
    const req=indexedDB.open(DB_NAME,DB_VERSION);
    req.onupgradeneeded = e => {
      const db = e.target.result;
      for(const s of Object.values(STORES)){
        if(!db.objectStoreNames.contains(s)){
          if(s==='meta') db.createObjectStore(s);
          else db.createObjectStore(s,{keyPath:'id',autoIncrement:true});
        }
      }
    };
    req.onsuccess = ()=>res(req.result);
    req.onerror = ()=>rej(req.error);
  });
}
async function storeOp(store,op,...args){
  const db = await openDB();
  return new Promise((res,rej)=>{
    const tx = db.transaction(store, op==='getAll'?'readonly':'readwrite');
    const st = tx.objectStore(store);
    let req;
    if(op==='add') req = st.add(args[0]);
    if(op==='put') req = st.put(args[0]);
    if(op==='get') req = st.get(args[0]);
    if(op==='getAll') req = st.getAll();
    if(op==='del') req = st.delete(args[0]);
    if(op==='clear') req = st.clear();
    req.onsuccess = ()=>res(req.result);
    req.onerror = ()=>rej(req.error);
  });
}

// ---------- Simple utilities ----------
const $ = q => document.querySelector(q);
const $$ = q => Array.from(document.querySelectorAll(q));
function el(tag,cls){ const e=document.createElement(tag); if(cls) e.className=cls; return e; }
function tDateToday(){ return new Date().toISOString().slice(0,10); }
function toast(msg){ alert(msg); }

// ---------- Simple login (hardcoded) ----------
const loginView = $('#loginView');
const appView = $('#app');
$('#loginForm').addEventListener('submit', async e=>{
  e.preventDefault();
  const u = $('#loginUser').value.trim();
  const p = $('#loginPass').value.trim();
  if(u==='admin' && p==='admin123'){
    afterLogin();
  } else {
    toast('Invalid credentials (use admin / admin123).');
  }
});
$('#loginDemo').addEventListener('click', ()=>{ $('#loginUser').value='admin'; $('#loginPass').value='admin123'; });

// logout
$('#btnLogout').addEventListener('click', ()=> { localStorage.removeItem('ibhis_session'); showLogin(); });

// Removed logo upload feature
/*
$('#btnUploadLogo').addEventListener('click', ()=> $('#logoInput').click());
$('#logoInput').addEventListener('change', async e=>{
  const f = e.target.files?.[0]; if(!f) return;
  const data = await fileToDataURL(f);
  $('#logoImg').src = data; $('#loginLogo').src = data;
  // store in meta (use object store via put into meta store)
  await storeOp(STORES.meta,'put',{key:'logo',value:data});
});
*/
// import/export
$('#btnExport').addEventListener('click', async ()=>{
  const payload = {
    clients: await storeOp(STORES.clients,'getAll'),
    appts: await storeOp(STORES.appts,'getAll'),
    services: await storeOp(STORES.services,'getAll'),
    inventory: await storeOp(STORES.inventory,'getAll'),
    users: await storeOp(STORES.users,'getAll'),
    meta: (await storeOp(STORES.meta,'getAll')) || []
  };
  const blob = new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
  const url = URL.createObjectURL(blob); const a = el('a'); a.href=url; a.download='ibhis-export.json'; a.click(); URL.revokeObjectURL(url);
});
$('#importFile').addEventListener('change', async e=>{
  const f = e.target.files?.[0]; if(!f) return;
  try{
    const text = await f.text();
    const data = JSON.parse(text);
    for(const s of ['clients','appts','services','inventory','users']){
      await storeOp(STORES[s],'clear');
      for(const r of (data[s]||[])){ delete r.id; await storeOp(STORES[s],'add',r); }
    }
    // meta not required
    toast('Import complete.');
    await refreshAll();
  }catch(err){ toast('Invalid file.'); }
});

// helper to convert file to dataURL
function fileToDataURL(file){ return new Promise((res,rej)=>{ const fr=new FileReader(); fr.onload=()=>res(fr.result); fr.onerror=rej; fr.readAsDataURL(file); }); }

// ---------- Tab navigation ----------
$$('.side-btn').forEach(b=>{
  b.addEventListener('click', ()=>{
    $$('.side-btn').forEach(x=>x.classList.remove('active'));
    b.classList.add('active');
    const tab = b.dataset.tab;
    $$('.tab-content').forEach(s=>s.classList.remove('active'));
    $('#'+tab).classList.add('active');
    window.scrollTo({top:0,behavior:'smooth'});
    if(tab==='dashboard') updateDashboard();
  });
});

// ---------- PRINT function (with auto heading + logo) ----------
function printSection(wrapperId, title){
  const wrap = document.getElementById(wrapperId);
  if(!wrap) return;

  // If no title passed, grab the <h2> from the same section
  if(!title){
    const section = wrap.closest("section");
    title = section ? section.querySelector("h2")?.innerText || "Report" : "Report";
  }

  const w = window.open('', '_blank', 'width=900,height=700');
  const css = Array.from(document.styleSheets).map(s=>{
    try{ return s.href?`<link rel="stylesheet" href="${s.href}">` : ''; }catch(e){ return ''; }
  }).join('\n');

  const logo = $('#logoImg')?.src || '';
  const today = new Date().toLocaleDateString();

  w.document.write(`<!doctype html>
  <html>
  <head>
    <meta charset="utf-8">
    <title>Print — ${title}</title>
    ${css}
    <style>
      body{padding:24px;font-family:Arial,Helvetica,sans-serif;color:#000}
      h1,h2{text-align:center;margin:4px 0;}
      .report-logo{display:block;margin:0 auto 10px auto;max-height:80px;}
      hr{margin:15px 0;}
      .no-print{display:none}
    </style>
  </head>
  <body>`);

  if(logo) w.document.write(`<img src="${logo}" class="report-logo">`);
  w.document.write(`<h1>Integrated Barangay Health Information System</h1>`);
  w.document.write(`<h2>${title} Report</h2>`);
  w.document.write(`<h3 style="text-align:center;margin:4px 0;">Barangay Sabang</h3>`);
  w.document.write(`<p style="text-align:center"><i>Printed on ${today}</i></p><hr>`);
  w.document.write(wrap.innerHTML);

  w.document.write('</body></html>');
  w.document.close();
  w.focus();
  setTimeout(()=>{ w.print(); w.close(); }, 500);
}

// ---------- Clients CRUD ----------
const clientCols=['type','control','lname','fname','bdate','sex','address','contact','philhealth','guardian','notes'];
let clientEditing = null;
function clientsHead(){
  const head = $('#clientsHead'); head.innerHTML=''; const tr=document.createElement('tr');
  ['Type','Control','Last','First','Birthdate','Sex','Address','Contact','PhilHealth','Guardian','Notes','Actions'].forEach(h=>{ const th=document.createElement('th'); th.textContent=h; tr.appendChild(th); });
  head.appendChild(tr);
}
function clientsReadForm(){
  const form = document.getElementById('clientForm');
  const data = {};
  clientCols.forEach(k=>{ data[k] = form[k]?.value || ''; });
  return data;
}
function clientsFillForm(d){
  const form = document.getElementById('clientForm');
  clientCols.forEach(k=>{ if(form[k]) form[k].value = d[k]||''; });
}
document.getElementById('clientSave').addEventListener('click', async e=>{
  e.preventDefault();
  const obj = clientsReadForm();
  if(!obj.lname || !obj.fname){ return toast('First and last name required'); }
  if(clientEditing){ obj.id = clientEditing; await storeOp(STORES.clients,'put',obj); clientEditing=null; }
  else await storeOp(STORES.clients,'add',obj);
  clientsFillForm({});
  await loadClients();
  await buildClientDatalist();
});
document.getElementById('clientReset').addEventListener('click', ()=>{ clientEditing=null; clientsFillForm({}); });

async function loadClients(){
  const rows = await storeOp(STORES.clients,'getAll') || [];
  const q = $('#clientSearch').value?.toLowerCase?.()||'';
  const sortBy = $('#clientSortBy').value;
  const dir = $('#clientSortDir').value || 'asc';
  let filtered = rows.filter(r => !q || Object.values(r).some(v=>String(v||'').toLowerCase().includes(q)));
  if(sortBy) filtered.sort((a,b)=> (String(a[sortBy]||'').localeCompare(String(b[sortBy]||'')))*(dir==='asc'?1:-1));
  const tbody = $('#clientsBody'); tbody.innerHTML='';
  for(const r of filtered){
    const tr = document.createElement('tr');
    clientCols.forEach(c=>{ const td=document.createElement('td'); td.textContent = r[c]||''; tr.appendChild(td); });
    const td = document.createElement('td');
    const be = el('button','btn'); be.textContent='Edit'; be.addEventListener('click', ()=>{ clientEditing=r.id; clientsFillForm(r); window.scrollTo({top:0,behavior:'smooth'}); });
    const bd = el('button','btn danger'); bd.textContent='Delete'; bd.addEventListener('click', async ()=>{ if(confirm('Delete client?')){ await storeOp(STORES.clients,'del',r.id); await loadClients(); await buildClientDatalist(); }});
    td.appendChild(be); td.appendChild(bd); tr.appendChild(td);
    tbody.appendChild(tr);
  }
  $('#dashTotalClients').textContent = rows.length;
}

// create datalist for appt client selection
async function buildClientDatalist(){
  const rows = await storeOp(STORES.clients,'getAll') || [];
  const dl = $('#clientList'); dl.innerHTML='';
  rows.forEach(r=>{ const o=document.createElement('option'); o.value = `${r.lname}, ${r.fname} [${r.type}]`; dl.appendChild(o); });
}

// ---------- Appointments CRUD ----------
const apptCols=['clientRef','date','service','status','notes'];
let apptEditing = null;
function apptsHead(){ const head=$('#apptsHead'); head.innerHTML=''; head.appendChild(document.createElement('tr')); const tr=head.querySelector('tr'); ['Client','Date','Service','Status','Notes','Actions'].forEach(h=>{ const th=document.createElement('th'); th.textContent=h; tr.appendChild(th); }); }
function apptsReadForm(){ const f=document.getElementById('apptForm'); const o={}; apptCols.forEach(k=>o[k]=f[k]?.value||''); return o; }
function apptsFillForm(d){ const f=document.getElementById('apptForm'); apptCols.forEach(k=>{ if(f[k]) f[k].value = d[k]||''; }); }
document.getElementById('apptSave').addEventListener('click', async e=>{
  e.preventDefault();
  const obj = apptsReadForm();
  if(!obj.date) return toast('Date required');
  if(apptEditing){ obj.id = apptEditing; await storeOp(STORES.appts,'put',obj); apptEditing=null;}
  else await storeOp(STORES.appts,'add',obj);
  apptsFillForm({});
  await loadAppts();
});
document.getElementById('apptReset').addEventListener('click', ()=>{ apptEditing=null; apptsFillForm({}); });
async function loadAppts(){
  const rows = await storeOp(STORES.appts,'getAll') || [];
  const q = $('#apptSearch').value?.toLowerCase?.()||'';
  const sortBy = $('#apptSortBy').value;
  const dir = $('#apptSortDir').value || 'asc';
  let filtered = rows.filter(r => !q || Object.values(r).some(v=>String(v||'').toLowerCase().includes(q)));
  if(sortBy) filtered.sort((a,b)=> (String(a[sortBy]||'').localeCompare(String(b[sortBy]||'')))*(dir==='asc'?1:-1));
  const tbody = $('#apptsBody'); tbody.innerHTML='';
  for(const r of filtered){
    const tr=document.createElement('tr');
    ['clientRef','date','service','status','notes'].forEach(c=>{ const td=document.createElement('td'); td.textContent=r[c]||''; tr.appendChild(td); });
    const td = document.createElement('td');
    const be = el('button','btn'); be.textContent='Edit'; be.addEventListener('click', ()=>{ apptEditing=r.id; apptsFillForm(r); window.scrollTo({top:0,behavior:'smooth'}); });
    const bd = el('button','btn danger'); bd.textContent='Delete'; bd.addEventListener('click', async ()=>{ if(confirm('Delete appointment?')){ await storeOp(STORES.appts,'del',r.id); loadAppts(); }});
    td.appendChild(be); td.appendChild(bd); tr.appendChild(td);
    tbody.appendChild(tr);
  }
  // dashboard: appointments today
  const today = tDateToday();
  const todayCount = rows.filter(x=>x.date===today).length;
  $('#dashApptToday').textContent = todayCount;
}

// ---------- Services CRUD ----------
const svcCols=['name','category','target','frequency','desc'];
let svcEditing=null;
function svcsHead(){ const head=$('#servicesHead'); head.innerHTML=''; const tr=document.createElement('tr'); ['Name','Category','Target','Frequency','Description','Actions'].forEach(h=>{ const th=document.createElement('th'); th.textContent=h; tr.appendChild(th); }); head.appendChild(tr); }
function svcsReadForm(){ const f=document.getElementById('svcForm'); const o={}; svcCols.forEach(k=>o[k]=f[k]?.value||''); return o; }
function svcsFillForm(d){ const f=document.getElementById('svcForm'); svcCols.forEach(k=>{ if(f[k]) f[k].value=d[k]||''; }); }
document.getElementById('svcSave').addEventListener('click', async e=>{ e.preventDefault(); const obj=svcsReadForm(); if(!obj.name) return toast('Name required'); if(svcEditing){ obj.id = svcEditing; await storeOp(STORES.services,'put',obj); svcEditing=null; } else await storeOp(STORES.services,'add',obj); svcsFillForm({}); loadServices(); });
document.getElementById('svcReset').addEventListener('click', ()=>{ svcEditing=null; svcsFillForm({}); });
async function loadServices(){
  const rows = await storeOp(STORES.services,'getAll') || [];
  const q = $('#svcSearch').value?.toLowerCase?.()||'';
  const sortBy = $('#svcSortBy').value; const dir = $('#svcSortDir').value||'asc';
  let filtered = rows.filter(r => !q || Object.values(r).some(v=>String(v||'').toLowerCase().includes(q)));
  if(sortBy) filtered.sort((a,b)=> (String(a[sortBy]||'').localeCompare(String(b[sortBy]||'')))*(dir==='asc'?1:-1));
  const tbody = $('#servicesBody'); tbody.innerHTML='';
  for(const r of filtered){
    const tr=document.createElement('tr');
    ['name','category','target','frequency','desc'].forEach(c=>{ const td=document.createElement('td'); td.textContent=r[c]||''; tr.appendChild(td); });
    const td=el('td'); const be=el('button','btn'); be.textContent='Edit'; be.addEventListener('click', ()=>{ svcEditing=r.id; svcsFillForm(r); window.scrollTo({top:0,behavior:'smooth'});});
    const bd=el('button','btn danger'); bd.textContent='Delete'; bd.addEventListener('click', async ()=>{ if(confirm('Delete service?')){ await storeOp(STORES.services,'del',r.id); loadServices(); }});
    td.appendChild(be); td.appendChild(bd); tr.appendChild(td); tbody.appendChild(tr);
  }
}

// ---------- Inventory CRUD ----------
const invCols=['name','category','stock','unit','reorder','expiry'];
let invEditing=null;
function invsHead(){ const head=$('#invHead'); head.innerHTML=''; const tr=document.createElement('tr'); ['Name','Category','Stock','Unit','Reorder','Expiry','Actions'].forEach(h=>{ const th=document.createElement('th'); th.textContent=h; tr.appendChild(th); }); head.appendChild(tr); }
function invsReadForm(){ const f=document.getElementById('invForm'); const o={}; invCols.forEach(k=>o[k]=f[k]?.value||''); return o; }
function invsFillForm(d){ const f=document.getElementById('invForm'); invCols.forEach(k=>{ if(f[k]) f[k].value=d[k]||''; }); }
document.getElementById('invSave').addEventListener('click', async e=>{ e.preventDefault(); const obj=invsReadForm(); if(!obj.name) return toast('Name required'); if(invEditing){ obj.id = invEditing; await storeOp(STORES.inventory,'put',obj); invEditing=null; } else await storeOp(STORES.inventory,'add',obj); invsFillForm({}); loadInventory(); });
document.getElementById('invReset').addEventListener('click', ()=>{ invEditing=null; invsFillForm({}); });
async function loadInventory(){
  const rows = await storeOp(STORES.inventory,'getAll') || [];
  const q = $('#invSearch').value?.toLowerCase?.()||'';
  const sortBy = $('#invSortBy').value; const dir = $('#invSortDir').value||'asc';
  let filtered = rows.filter(r => !q || Object.values(r).some(v=>String(v||'').toLowerCase().includes(q)));
  if(sortBy) filtered.sort((a,b)=> (String(a[sortBy]||'').localeCompare(String(b[sortBy]||'')))*(dir==='asc'?1:-1));
  const tbody = $('#invBody'); tbody.innerHTML='';
  for(const r of filtered){
    const tr=document.createElement('tr');
    const low = (parseFloat(r.stock||0) <= parseFloat(r.reorder||0));
    if(low) tr.classList.add('low-outline');
    ['name','category','stock','unit','reorder','expiry'].forEach(c=>{ const td=document.createElement('td'); td.textContent=r[c]||''; tr.appendChild(td); });
    const td=el('td'); const be=el('button','btn'); be.textContent='Edit'; be.addEventListener('click', ()=>{ invEditing=r.id; invsFillForm(r); window.scrollTo({top:0,behavior:'smooth'});});
    const bd=el('button','btn danger'); bd.textContent='Delete'; bd.addEventListener('click', async ()=>{ if(confirm('Delete item?')){ await storeOp(STORES.inventory,'del',r.id); loadInventory(); }});
    td.appendChild(be); td.appendChild(bd); tr.appendChild(td); tbody.appendChild(tr);
  }
  $('#dashLowStock').textContent = rows.filter(r=>parseFloat(r.stock||0) <= parseFloat(r.reorder||0)).length;
}

// ---------- Users CRUD (stored locally; used only for demo) ----------
const userCols=['name','role','username','password'];
let userEditing=null;
function usersHead(){ const head=$('#usersHead'); head.innerHTML=''; const tr=document.createElement('tr'); ['Name','Role','Username','Password','Actions'].forEach(h=>{ const th=document.createElement('th'); th.textContent=h; tr.appendChild(th); }); head.appendChild(tr); }
function usersReadForm(){ const f=document.getElementById('userForm'); const o={}; userCols.forEach(k=>o[k]=f[k]?.value||''); return o; }
function usersFillForm(d){ const f=document.getElementById('userForm'); userCols.forEach(k=>{ if(f[k]) f[k].value = d[k]||''; }); }
document.getElementById('userSave').addEventListener('click', async e=>{ e.preventDefault(); const obj = usersReadForm(); if(!obj.username||!obj.password) return toast('Username & password required'); if(userEditing){ obj.id = userEditing; await storeOp(STORES.users,'put',obj); userEditing=null; } else await storeOp(STORES.users,'add',obj); usersFillForm({}); loadUsers(); });
document.getElementById('userReset').addEventListener('click', ()=>{ userEditing=null; usersFillForm({}); });
async function loadUsers(){
  const rows = await storeOp(STORES.users,'getAll') || [];
  const q = $('#userSearch').value?.toLowerCase?.()||'';
  const sortBy = $('#userSortBy').value; const dir = $('#userSortDir').value||'asc';
  let filtered = rows.filter(r => !q || Object.values(r).some(v=>String(v||'').toLowerCase().includes(q)));
  if(sortBy) filtered.sort((a,b)=> (String(a[sortBy]||'').localeCompare(String(b[sortBy]||'')))*(dir==='asc'?1:-1));
  const tbody = $('#usersBody'); tbody.innerHTML='';
  for(const r of filtered){
    const tr=document.createElement('tr');
    ['name','role','username','password'].forEach(c=>{ const td=document.createElement('td'); td.textContent=r[c]||''; tr.appendChild(td); });
    const td=el('td'); const be=el('button','btn'); be.textContent='Edit'; be.addEventListener('click', ()=>{ userEditing=r.id; usersFillForm(r); window.scrollTo({top:0,behavior:'smooth'});});
    const bd=el('button','btn danger'); bd.textContent='Delete'; bd.addEventListener('click', async ()=>{ if(confirm('Delete user?')){ await storeOp(STORES.users,'del',r.id); loadUsers(); }});
    td.appendChild(be); td.appendChild(bd); tr.appendChild(td); tbody.appendChild(tr);
  }
}

// ---------- Reports ----------
$('#rptCountClients').addEventListener('click', async ()=>{
  const rows = await storeOp(STORES.clients,'getAll') || [];
  const seniors = rows.filter(r=>r.type==='Senior Citizen').length;
  const pwds = rows.filter(r=>r.type==='PWD').length;
  $('#reportsArea').textContent = `Counts\nSenior Citizens: ${seniors}\nPWDs: ${pwds}\nTotal: ${rows.length}`;
});
$('#rptLowStock').addEventListener('click', async ()=>{
  const rows = await storeOp(STORES.inventory,'getAll') || [];
  const low = rows.filter(r=>parseFloat(r.stock||0) <= parseFloat(r.reorder||0));
  $('#reportsArea').textContent = low.length ? low.map(i=>`• ${i.name} — ${i.stock} ${i.unit} (Reorder ${i.reorder})`).join('\n') : 'No low stock items.';
});
$('#rptApptToday').addEventListener('click', async ()=>{
  const rows = await storeOp(STORES.appts,'getAll') || [];
  const today = tDateToday();
  const t = rows.filter(r=>r.date===today);
  $('#reportsArea').textContent = `Appointments Today (${today})\n` + (t.length ? t.map(x=>`• ${x.clientRef} — ${x.service} — ${x.status}`).join('\n') : 'None');
});

// ---------- Dashboard ----------
async function updateDashboard(){
  const clients = await storeOp(STORES.clients,'getAll') || [];
  const appts = await storeOp(STORES.appts,'getAll') || [];
  const inv = await storeOp(STORES.inventory,'getAll') || [];
  $('#dashTotalClients').textContent = clients.length;
  $('#dashApptToday').textContent = appts.filter(a=>a.date===tDateToday()).length;
  $('#dashLowStock').textContent = inv.filter(i=>parseFloat(i.stock||0) <= parseFloat(i.reorder||0)).length;
}

// ---------- Refresh all views ----------
async function refreshAll(){
  clientsHead(); await loadClients();
  apptsHead(); await loadAppts();
  svcsHead(); await loadServices();
  invsHead(); await loadInventory();
  usersHead(); await loadUsers();
  await buildClientDatalist();
  await updateDashboard();
}

// ---------- After login show app ----------
async function afterLogin(){
  loginView.classList.add('hidden');
  appView.classList.remove('hidden');
  // load meta (logo)
  try{
    const metaAll = await storeOp(STORES.meta,'getAll');
    // meta stored as array of {key,value} if used; attempt to find logo
    if(Array.isArray(metaAll)){
      const m = metaAll.find(x=>x && x.key==='logo');
      if(m && m.value){ $('#logoImg').src=m.value; $('#logoImg').classList.remove('hidden'); $('#loginLogo').src=m.value; $('#loginLogo').classList.remove('hidden'); }
    }
  }catch(e){}
  await refreshAll();
}

// ---------- Show login ----------
function showLogin(){
  appView.classList.add('hidden'); loginView.classList.remove('hidden');
}

// ---------- Init: ensure default data ----------
(async function init(){
  // ensure a default admin user in users store (for demo)
  const users = await storeOp(STORES.users,'getAll') || [];
  if(users.length===0){
    await storeOp(STORES.users,'add',{name:'Administrator',role:'Admin',username:'admin',password:'admin123'});
  }
  // initial heads
  clientsHead(); apptsHead(); svcsHead(); invsHead(); usersHead();
  // fill sort selects (simple defaults)
  ['clientSortBy','apptSortBy','svcSortBy','invSortBy','userSortBy'].forEach(id=>{
    const sel = $('#'+id);
    if(!sel) return;
    sel.innerHTML = '<option value="">(none)</option>';
    // generic columns
    ['lname','fname','date','name','stock','username'].forEach(c=> sel.appendChild((()=>{ const o=document.createElement('option'); o.value=c; o.textContent=c; return o; })()));
  });
  // show login by default
  showLogin();
  // ---------- Bind search input events for live filtering ----------
$('#clientSearch').addEventListener('input', loadClients);
$('#apptSearch').addEventListener('input', loadAppts);
$('#svcSearch').addEventListener('input', loadServices);
$('#invSearch').addEventListener('input', loadInventory);
$('#userSearch').addEventListener('input', loadUsers);

// ---------- Bind apply sort buttons to trigger filtering ----------
$('#clientApplySort').addEventListener('click', loadClients);
$('#apptApplySort').addEventListener('click', loadAppts);
$('#svcApplySort').addEventListener('click', loadServices);
$('#invApplySort').addEventListener('click', loadInventory);
$('#userApplySort').addEventListener('click', loadUsers);
})();