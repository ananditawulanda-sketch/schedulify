const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

const state = { processes: [{id:1,at:0,bt:7},{id:2,at:2,bt:4},{id:3,at:4,bt:1},{id:4,at:5,bt:4}], nextId:5, lastResult:null };
const palette = ['#9279ec','#39b8bd','#e6a15e','#738bd8','#d879a7','#75b88a'];

function showPage(page){
  $$('.page').forEach(p=>p.classList.toggle('active',p.id===`page-${page}`));
  $$('.nav-link').forEach(b=>b.classList.toggle('active',b.dataset.page===page));
  $('#breadcrumbPage').textContent = ({overview:'Ringkasan',simulator:'Simulator SJF',guide:'Panduan'})[page];
  $('#sidebar').classList.remove('open');
  window.scrollTo({top:0,behavior:'smooth'});
}
$$('[data-page]').forEach(b=>b.addEventListener('click',()=>showPage(b.dataset.page)));
$$('[data-goto]').forEach(b=>b.addEventListener('click',()=>showPage(b.dataset.goto)));
$('#mobileMenu').addEventListener('click',()=>$('#sidebar').classList.toggle('open'));

const savedTheme = localStorage.getItem('schedulify-theme') || 'dark';
setTheme(savedTheme);
function setTheme(theme){
  document.body.dataset.theme=theme;
  localStorage.setItem('schedulify-theme',theme);
  $('#themeIcon').textContent=theme==='dark'?'☼':'☾';
  $('#themeText').textContent=theme==='dark'?'Mode terang':'Mode gelap';
}
$('#themeToggle').addEventListener('click',()=>setTheme(document.body.dataset.theme==='dark'?'light':'dark'));

function renderInputs(){
  $('#processCount').value=state.processes.length;
  $('#processRows').innerHTML=state.processes.map((p,i)=>`
    <tr>
      <td><span class="process-name">P${p.id.toString().padStart(2,'0')}</span></td>
      <td><input class="number-input" type="number" min="0" step="1" value="${p.at}" data-id="${p.id}" data-field="at" aria-label="Arrival Time P${p.id}"></td>
      <td><input class="number-input" type="number" min="1" step="1" value="${p.bt}" data-id="${p.id}" data-field="bt" aria-label="Burst Time P${p.id}"></td>
      <td><button class="remove-row" data-remove="${p.id}" title="Hapus proses" ${state.processes.length===1?'disabled':''}>×</button></td>
    </tr>`).join('');
  $$('#processRows input').forEach(input=>input.addEventListener('change',()=>{
    const p=state.processes.find(x=>x.id===Number(input.dataset.id));
    p[input.dataset.field]=Number(input.value);
    if(input.value===''||!Number.isFinite(p[input.dataset.field])) input.value=input.dataset.field==='at'?0:1;
  }));
  $$('#processRows [data-remove]').forEach(btn=>btn.addEventListener('click',()=>{
    state.processes=state.processes.filter(p=>p.id!==Number(btn.dataset.remove));renderInputs();
  }));
}
function addProcess(){
  if(state.processes.length>=20){showError('Maksimal 20 proses dalam satu simulasi.');return;}
  state.processes.push({id:state.nextId++,at:0,bt:1});renderInputs();
}
$('#addProcess').addEventListener('click',addProcess);
$('#processCount').addEventListener('change',()=>{
  let n=Math.max(1,Math.min(20,Number($('#processCount').value)||1));
  while(state.processes.length<n) state.processes.push({id:state.nextId++,at:0,bt:1});
  while(state.processes.length>n) state.processes.pop();
  renderInputs();
});
$('#resetData').addEventListener('click',()=>{
  state.processes=[{id:1,at:0,bt:1}];state.nextId=2;renderInputs();$('#resultsArea').classList.remove('show');showError('');
});
$('#loadExample').addEventListener('click',()=>{
  state.processes=[{id:1,at:0,bt:7},{id:2,at:2,bt:4},{id:3,at:4,bt:1},{id:4,at:5,bt:4}];state.nextId=5;renderInputs();showError('Contoh data berhasil dimuat. Klik Jalankan simulasi.');
});
$$('input[name="algorithm"]').forEach(r=>r.addEventListener('change',()=>{
  $('#nonPreemptiveCard').classList.toggle('selected',$('#nonPreemptiveCard input').checked);
  $('#preemptiveCard').classList.toggle('selected',$('#preemptiveCard input').checked);
}));
function showError(message){$('#validationMessage').textContent=message;}

function simulateNonPreemptive(processes){
  let time=0, done=new Set(), segments=[], rows={};
  while(done.size<processes.length){
    const ready=processes.filter(p=>!done.has(p.id)&&p.at<=time).sort((a,b)=>a.bt-b.bt||a.at-b.at||a.id-b.id);
    if(!ready.length){
      const next=Math.min(...processes.filter(p=>!done.has(p.id)).map(p=>p.at));
      if(next>time){segments.push({id:'IDLE',start:time,end:next});time=next;}
      continue;
    }
    const p=ready[0], start=time, end=time+p.bt;
    rows[p.id]={st:start,ct:end,rt:start-p.at};segments.push({id:p.id,start,end});time=end;done.add(p.id);
  }
  return finishResult(processes,segments,rows);
}
function simulatePreemptive(processes){
  let time=0, completed=new Set(), remaining=Object.fromEntries(processes.map(p=>[p.id,p.bt]));
  let segments=[],rows={};
  while(completed.size<processes.length){
    const ready=processes.filter(p=>!completed.has(p.id)&&p.at<=time&&remaining[p.id]>0)
      .sort((a,b)=>remaining[a.id]-remaining[b.id]||a.at-b.at||a.id-b.id);
    if(!ready.length){
      const next=Math.min(...processes.filter(p=>!completed.has(p.id)).map(p=>p.at));
      if(next>time){appendSegment(segments,'IDLE',time,next);time=next;}
      continue;
    }
    const p=ready[0];
    if(!rows[p.id]) rows[p.id]={st:time,rt:time-p.at};
    appendSegment(segments,p.id,time,time+1);
    remaining[p.id]--;time++;
    if(remaining[p.id]===0){completed.add(p.id);rows[p.id].ct=time;}
  }
  return finishResult(processes,segments,rows);
}
function appendSegment(segments,id,start,end){
  const last=segments[segments.length-1];
  if(last&&last.id===id&&last.end===start)last.end=end;
  else segments.push({id,start,end});
}
function finishResult(processes,segments,rows){
  const data=processes.map(p=>{
    const r=rows[p.id],tat=r.ct-p.at,wt=tat-p.bt;
    return {...p,st:r.st,ct:r.ct,tat,wt,rt:r.rt};
  });
  const avg=key=>data.reduce((sum,p)=>sum+p[key],0)/data.length;
  return {segments,data,avgWT:avg('wt'),avgTAT:avg('tat'),avgRT:avg('rt')};
}
function fmt(n){return Number(n.toFixed(2)).toString();}
function renderResults(result,algorithm){
  $('#avgWT').textContent=fmt(result.avgWT);
  $('#avgTAT').textContent=fmt(result.avgTAT);
  $('#avgRT').textContent=fmt(result.avgRT);
  $('#tableCount').textContent=`${result.data.length} PROSES`;
  $('#resultRows').innerHTML=result.data.map(p=>`<tr><td>P${p.id}</td><td>${p.at}</td><td>${p.bt}</td><td>${fmt(p.st)}</td><td>${fmt(p.ct)}</td><td>${fmt(p.tat)}</td><td>${fmt(p.wt)}</td><td>${fmt(p.rt)}</td></tr>`).join('');
  const total=result.segments[result.segments.length-1]?.end||0;
  $('#ganttChart').innerHTML=result.segments.map(s=>{
    const duration=s.end-s.start;
    return `<div class="gantt-block ${s.id==='IDLE'?'idle':''}" style="--duration:${duration}" title="${s.id==='IDLE'?'CPU Idle':`P${s.id}`} : ${s.start}–${s.end}"><b>${s.id==='IDLE'?'IDLE':`P${s.id}`}</b><small>${fmt(s.start)}–${fmt(s.end)}</small></div>`;
  }).join('');
  $('#ganttTicks').innerHTML=`<span>0</span><span>${fmt(total)} ms</span>`;
  renderBars('#waitingChart',result.data,'wt');
  renderBars('#turnaroundChart',result.data,'tat');
  const longest=[...result.data].sort((a,b)=>b.wt-a.wt)[0];
  $('#insightTitle').textContent=algorithm==='non'?'SJF Non-Preemptive selesai dijalankan':'SJF Preemptive (SRTF) selesai dijalankan';
  $('#insightText').textContent=`Simulasi memproses ${result.data.length} proses. Rata-rata Waiting Time adalah ${fmt(result.avgWT)} satuan waktu, Average Turnaround Time ${fmt(result.avgTAT)}, dan Average Response Time ${fmt(result.avgRT)}. Proses dengan waktu tunggu terbesar adalah P${longest.id} (${fmt(longest.wt)} satuan waktu).`;
  $('#resultsArea').classList.add('show');
}
function renderBars(selector,data,key){
  const max=Math.max(1,...data.map(p=>p[key]));
  $(selector).innerHTML=data.map(p=>`<div class="bar-row"><span class="bar-label">P${p.id}</span><div class="bar-track"><div class="bar-fill" style="width:${p[key]/max*100}%"></div></div><span class="bar-value">${fmt(p[key])}</span></div>`).join('');
}
$('#runSimulation').addEventListener('click',()=>{
  showError('');
  const processes=state.processes.map(p=>({...p}));
  if(!processes.length){showError('Tambahkan minimal satu proses.');return;}
  if(processes.some(p=>!Number.isInteger(p.at)||p.at<0||!Number.isInteger(p.bt)||p.bt<=0)){
    showError('Pastikan AT berupa bilangan bulat ≥ 0 dan BT berupa bilangan bulat > 0.');return;
  }
  const algorithm=$('input[name="algorithm"]:checked').value;
  const result=algorithm==='non'?simulateNonPreemptive(processes):simulatePreemptive(processes);
  state.lastResult=result;renderResults(result,algorithm);
  $('#resultsArea').scrollIntoView({behavior:'smooth',block:'start'});
});
$('#printResults').addEventListener('click',()=>window.print());

const date=new Date();
$('#todayLabel').textContent=date.toLocaleDateString('id-ID',{weekday:'short',day:'numeric',month:'short',year:'numeric'});
renderInputs();
