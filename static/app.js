(()=>{'use strict';

// ---------- ícones ----------
// Todos os ícones da interface ficam aqui. Desenhos do Lucide (https://lucide.dev),
// licença ISC: Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of
// Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2022.
const ICONS={
  settings:'<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  back:'<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  next:'<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  close:'<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  plus:'<path d="M5 12h14"/><path d="M12 5v14"/>',
  check:'<path d="M20 6 9 17l-5-5"/>',
  edit:'<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
  search:'<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  image:'<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
  book:'<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
  restore:'<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  chart:'<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
  calendar:'<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
  layers:'<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  sparkles:'<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4"/><path d="M22 5h-4"/><path d="M4 17v2"/><path d="M5 18H3"/>',
  target:'<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  alert:'<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  trash:'<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/>',
  heart:'<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  folder:'<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  pause:'<rect x="14" y="4" width="4" height="16" rx="1"/><rect x="6" y="4" width="4" height="16" rx="1"/>',
  play:'<polygon points="6 3 20 12 6 21 6 3"/>',
  chevron:'<path d="m6 9 6 6 6-6"/>',
  more:'<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
};
const ic=(n,cls='')=>`<svg class="ico${cls?' '+cls:''}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[n]}</svg>`;
const emptyBox=(icon,title,text)=>`<div class="empty"><span class="em-ico">${ic(icon)}</span><b>${title}</b>${text}</div>`;
const motionOK=()=>!window.matchMedia||!matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait=ms=>new Promise(r=>setTimeout(r,ms));

// O agendamento (FSRS) roda no servidor. Aqui só a curva, para mostrar a % de lembrança.
const DAY=864e5, MIN=6e4;
const DECAY=-0.5, FACTOR=19/81;
const retr=(t,s)=>Math.pow(1+FACTOR*Math.max(0,t)/s,DECAY);

// ---------- utilidades ----------
const $=(s,el=document)=>el.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>(window.crypto&&crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2,10));
const startOfDay=(t=Date.now())=>{const d=new Date(t);d.setHours(0,0,0,0);return d.getTime()};
const endOfDay=(t=Date.now())=>startOfDay(t)+DAY-1;
const COLORS=[ // 24 cores, do azul ao cinza; além delas há o seletor livre
  '#4c5fd5','#3b82d6','#0ea5e9','#1f9cb0','#14b8a6','#2f9e6a',
  '#65a30d','#a3b018','#c9a227','#f59e0b','#e0792b','#ea580c',
  '#d64545','#dc2626','#d6457a','#ec4899','#c026d3','#8a55d6',
  '#7c3aed','#6366f1','#8b5e3c','#6b7280','#475569','#1f2430'];
function fmtIvl(ms){
  if(ms<60*MIN)return Math.max(1,Math.round(ms/MIN))+' min';
  const d=ms/DAY;
  if(d<30){const k=Math.max(1,Math.round(d));return k+(k===1?' dia':' dias');}
  if(d<365){const m=Math.round(d/30*10)/10;return String(m).replace('.',',')+(m<1.95?' mês':' meses');}
  const y=Math.round(d/365*10)/10;return String(y).replace('.',',')+(y<1.95?' ano':' anos');
}

// ---------- API ----------
// Não há servidor: as mesmas rotas /api/... são atendidas por static/local-api.js, com os dados no
// IndexedDB deste aparelho. O resto da tela continua falando "com a API" como antes.
const S={subjects:[],decks:[],cards:[],revlog:[],folders:[],settings:{newPerDay:20,retention:0.9},user:null,auth:false};
const filasP=import('./filas.js');
let F=null; // regra de "ativa" (pastas e pausa) e filas de estudo: static/filas.js
let ready=false;
const local=import('./local-api.js');
local.then(L=>L.onImagesDeleted(forgetMedia),()=>{});
const backupP=import('./backup.js');
let BK=null,backupInfo={last:null,snoozeUntil:null};
const refreshBackupInfo=async()=>{try{backupInfo=await BK.getBackupInfo();}catch(e){}};
const msgP=import('./mensagens.js');
let MSG=null; // mensagens de parabéns da tela "Sessão concluída" (sem elas, fica o título antigo)
const fxP=import('./confete.js');
let FX=null,stopFx=null; // comemoração (confete e fogos); sem o módulo, a tela segue sem animação
function celebrate(){
  if(study.celebrated)return; // uma vez por sessão: redesenhos (sequência, backup) não disparam de novo
  study.celebrated=true;
  if(!FX)return;
  try{stopFx=FX.launchCelebration();}catch(e){console.error(e);}
}
function stopCelebration(){if(stopFx){try{stopFx();}catch(e){}stopFx=null;}}
async function api(method,url,body){
  const L=await local;
  const r=await L.handle(method,url,body);
  if(r.status>=400)throw new Error(r.body&&typeof r.body.detail==='string'?r.body.detail:'Erro '+r.status);
  return r.status===204?null:r.body;
}
async function loadState(){
  const st=await api('GET','/api/state');
  S.user=st.email;S.auth=false;S.subjects=st.subjects;S.decks=st.decks;S.cards=st.cards;S.revlog=st.revlog;S.settings=st.settings;S.folders=st.folders||[];
  for(const c of S.cards)for(const u of [...c.front.imgs,...c.back.imgs])loadMedia(mediaId(u)); // já prepara as imagens
}

// ---------- imagens locais: Blob no IndexedDB -> URL do navegador (com cache) ----------
const media=new Map(),mediaLoading=new Set();
const mediaId=u=>String(u).split('/').pop();
async function loadMedia(id){
  if(media.has(id)||mediaLoading.has(id))return;
  mediaLoading.add(id);
  try{
    const b=await (await local).getImageBlob(id);
    if(b&&!media.has(id)){const url=URL.createObjectURL(b);media.set(id,url);
      document.querySelectorAll(`img[data-media="${CSS.escape(id)}"]`).forEach(e=>{e.src=url;});}
  }catch(e){console.error(e);}finally{mediaLoading.delete(id);}
}
function mediaSrc(u){const id=mediaId(u),url=media.get(id);if(!url)loadMedia(id);return url||'';}
/** Libera a memória das imagens que foram apagadas. */
function forgetMedia(ids){for(const id of ids){const u=media.get(id);if(u){URL.revokeObjectURL(u);media.delete(id);}}}
const imgTag=(u,attrs='')=>`<img data-media="${esc(mediaId(u))}" src="${esc(mediaSrc(u))}" alt="" ${attrs}>`;
window.addEventListener('unhandledrejection',e=>{e.preventDefault();if(e.reason&&e.reason.message!=='auth')toast(e.reason.message||'Algo deu errado');});

// ---------- filas de estudo ----------
function scopeCards(sc){
  if(sc.t==='d')return S.cards.filter(c=>c.deckId===sc.id);
  if(sc.t==='m'){const ids=new Set(S.decks.filter(d=>d.subjectId===sc.id).map(d=>d.id));return S.cards.filter(c=>ids.has(c.deckId));}
  return S.cards;
}
// as filas ficam em static/filas.js (testadas no Node) e ignoram matérias pausadas ou em pasta pausada
const qdata=()=>({subjects:S.subjects,decks:S.decks,folders:S.folders,revlog:S.revlog,newPerDay:S.settings.newPerDay});
function queues(cards,now=Date.now()){return F.queues(cards,qdata(),now);}
const folderOf=id=>id?S.folders.find(f=>f.id===id)||null:null;
const subjFolder=s=>s&&s.folderId?folderOf(s.folderId):null;
const pauseOf=s=>F.pauseReason(s,subjFolder(s)); // 'subject' | 'folder' | null
const pickNext=q=>q.learnNow[0]||q.rev[0]||q.news[0]||q.learnSoon[0]||null;
const total=q=>q.learnNow.length+q.learnSoon.length+q.rev.length+q.news.length;
const counts=q=>`<span class="cnt"><b class="n">${q.news.length}</b> novos</span><span class="cnt"><b class="l">${q.learnNow.length+q.learnSoon.length}</b> aprender</span><span class="cnt"><b class="r">${q.rev.length}</b> revisar</span>`;

// ---------- UI helpers ----------
function openModal(html,{wide}={}){
  const o=document.createElement('div');o.className='ovl';
  o.innerHTML=`<div class="modal${wide?' wide':''}" role="dialog">${html}</div>`;
  document.body.appendChild(o);
  const onKey=e=>{if(e.key==='Escape')o.close()};
  o.close=()=>{if(!o.isConnected)return;o.remove();document.removeEventListener('keydown',onKey);o.onClose&&o.onClose()};
  document.addEventListener('keydown',onKey);
  o.addEventListener('mousedown',e=>{if(e.target===o)o.close()});
  return o;
}
function askConfirm(msg,ok='Excluir'){return new Promise(res=>{
  const o=openModal(`<p style="margin-top:0">${msg}</p><div class="row end"><button class="btn" data-x="no">Cancelar</button><button class="btn danger" data-x="yes">${esc(ok)}</button></div>`);
  o.onClose=()=>res(false);
  o.addEventListener('click',e=>{const b=e.target.closest('[data-x]');if(!b)return;if(b.dataset.x==='yes'){o.onClose=null;res(true);o.close();}else o.close();});
})}
// aviso curto; com {action,onAction} ganha um botão (ex.: "Desfazer") e fica 8 s (pausa com o foco ou o dedo em cima)
// avisos: simples 1,8 s, com botão (ex.: "Desfazer") 8 s; `ms` muda o tempo e `closable` põe um ✕ que fecha na hora
function toast(msg,{action,onAction,ms,closable}={}){
  document.querySelectorAll('.toast.has-act').forEach(x=>x.remove()); // um aviso com ação por vez
  const t=document.createElement('div');t.className='toast'+(action?' has-act':'');
  t.setAttribute('role','status');t.setAttribute('aria-live','polite');
  const span=document.createElement('span');span.textContent=msg;t.appendChild(span);
  let timer=0;const close=()=>{clearTimeout(timer);t.remove();};
  const arm=()=>{clearTimeout(timer);timer=setTimeout(close,ms||(action?8000:1800));};
  if(action){
    const b=document.createElement('button');b.type='button';b.className='toast-act';b.textContent=action;
    b.addEventListener('click',async()=>{b.disabled=true;close();await onAction();});
    t.appendChild(b);
  }
  if(closable){
    const x=document.createElement('button');x.type='button';x.className='toast-x';x.setAttribute('aria-label','Fechar aviso');
    x.innerHTML='<span aria-hidden="true">✕</span>';x.addEventListener('click',close);t.appendChild(x);
  }
  if(action||closable){ // o tempo pausa com o ponteiro ou o foco em cima
    t.addEventListener('pointerenter',()=>clearTimeout(timer));t.addEventListener('pointerleave',arm);
    t.addEventListener('focusin',()=>clearTimeout(timer));t.addEventListener('focusout',arm);
  }
  document.body.appendChild(t);arm();return t;
}
// data local "AAAA-MM-DD" e "DD/MM"
const isoDay=(t=Date.now())=>{const d=new Date(t);return d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate());};
const ddmm=iso=>iso?iso.slice(8,10)+'/'+iso.slice(5,7):'';
const examChip=s=>s&&s.examActive?`<span class="exam-chip">${ic('target')}Prova${s.examUntil?` · até ${ddmm(s.examUntil)}`:''}</span>`:'';
// ícones prontos para a matéria (qualquer outro emoji pode ser digitado ou colado)
const EMOJIS=[['📚','Livros'],['📖','Livro aberto'],['✏️','Lápis'],['📝','Anotações'],['🎓','Formatura'],['🧠','Cérebro'],
  ['🧬','DNA'],['🔬','Microscópio'],['🧪','Tubo de ensaio'],['🩺','Estetoscópio'],['🦷','Dente'],['💊','Remédio'],
  ['🫀','Coração anatômico'],['🦴','Osso'],['⚖️','Balança'],['🏛️','Tribunal'],['📜','Pergaminho'],['🧮','Ábaco'],
  ['📐','Esquadro'],['💻','Computador'],['🌍','Planeta'],['🗺️','Mapa'],['🎨','Paleta de pintura'],['🎵','Música'],
  ['🎭','Teatro'],['📷','Câmera'],['🗣️','Idiomas'],['💡','Ideia'],['⭐','Estrela'],['🌸','Flor de cerejeira'],
  ['🎀','Laço'],['✨','Brilhos'],['💗','Coração rosa'],['🦋','Borboleta'],['🌷','Tulipa'],['🍓','Morango'],
  ['🧁','Cupcake'],['🐱','Gatinho'],['🐶','Cachorrinho'],['☕','Café']];
const EXAM_NOTE='Todos os cards desta matéria vão voltar para revisão todo dia, mesmo os que você já sabe. Use perto da prova. Ao desligar, ou depois da data da prova, os intervalos normais voltam sozinhos.';
function nameModal({title,name='',color=COLORS[0],withColor=false,exam=null,icon,onDelete,maxLen=60,folderId,paused}){return new Promise(res=>{
  let col=color,examOn=!!(exam&&exam.examMode),ico=icon||'',pauseOn=!!paused;const withIcon=icon!==undefined;
  // pasta: só aparece quando existe alguma (quem não usa pastas não vê diferença); pausa: só ao editar
  const withFolder=folderId!==undefined&&S.folders.length>0,withPause=paused!==undefined;
  const folders=S.folders.slice().sort((a,b)=>F.naturalCompare(a.name,b.name));
  const o=openModal(`<h3>${esc(title)}</h3>
    <div class="field"><label class="lb" for="nm">Nome</label><input type="text" id="nm" maxlength="${maxLen}"></div>
    ${withFolder?`<div class="field"><label class="lb" for="nm-folder">Pasta</label><select id="nm-folder"><option value="">Sem pasta</option>${folders.map(f=>`<option value="${esc(f.id)}"${f.id===folderId?' selected':''}>${esc(f.name)}${f.paused?' (pausada)':''}</option>`).join('')}</select></div>`:''}
    ${withPause?`<div class="field"><div class="lbrow"><span class="lb" id="pz-lb">Pausar matéria</span><button type="button" class="switch" role="switch" aria-checked="${pauseOn}" aria-labelledby="pz-lb" aria-describedby="pz-hint" data-pause></button></div><p class="hint" id="pz-hint" style="margin:4px 0 0">Pausada, a matéria sai das revisões e dos novos de hoje. Nenhum card muda: ao reativar, tudo continua de onde parou.</p></div>`:''}
    ${withColor?`<div class="field"><label class="lb">Cor</label><div class="swatches">${COLORS.map(c=>`<div class="sw${c===col?' on':''}" style="--c:${c}" data-c="${c}" role="button" aria-label="Cor ${c}">${ic('check')}</div>`).join('')}<label class="sw sw-custom${COLORS.includes(col)?'':' on'}" title="Escolher outra cor" style="--c:${esc(col)}">${ic('check')}<input type="color" data-custom value="${esc(col)}" aria-label="Escolher outra cor"></label></div></div>`:''}
    ${withIcon?`<div class="field"><span class="lb" id="ic-lb">Ícone</span>
      <div class="emojis" role="radiogroup" aria-labelledby="ic-lb"><button type="button" class="emo emo-none" role="radio" data-ico="" aria-checked="${!ico}" aria-label="Sem ícone (mostra a inicial do nome)">Sem ícone</button>${EMOJIS.map(([e,l])=>`<button type="button" class="emo" role="radio" data-ico="${e}" aria-checked="${e===ico}" aria-label="${l}">${e}</button>`).join('')}</div>
      <label class="lb" for="ic-in" style="margin-top:12px">Ou digite ou cole um emoji</label>
      <input type="text" id="ic-in" class="ic-in" maxlength="16" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="ex.: 🧑‍⚕️ (no iPad, use o teclado de emoji 🌐)" value="${esc(ico)}"></div>`:''}
    ${exam?`<div class="field exam"><div class="lbrow"><span class="lb" id="ex-lb">Modo prova</span><button type="button" class="switch" role="switch" aria-checked="${examOn}" aria-labelledby="ex-lb" data-exam></button></div>
      <div class="exam-on"${examOn?'':' hidden'}>
        <div class="note">${ic('alert')}<p>${EXAM_NOTE}</p></div>
        <label class="lb" for="ex-date" style="margin-top:14px">Data da prova (opcional)</label>
        <input type="date" id="ex-date" min="${isoDay()}" value="${esc(exam.examUntil||'')}">
      </div></div>`:''}
    <p class="err"></p>
    <div class="row end">${onDelete?'<button class="btn danger left" data-x="del">Excluir</button>':''}<button class="btn" data-x="no">Cancelar</button><button class="btn primary" data-x="ok">Salvar</button></div>`);
  const inp=$('#nm',o);inp.value=name;setTimeout(()=>inp.focus(),30);
  o.onClose=()=>res(null);
  const markIcon=()=>o.querySelectorAll('[data-ico]').forEach(x=>x.setAttribute('aria-checked',String(x.dataset.ico===ico)));
  const submit=async()=>{const v=inp.value.trim();if(!v){$('.err',o).textContent='Dê um nome.';return;}
    const out={name:v,color:col};
    if(withIcon){
      if(ico&&!(await local).validIcon(ico)){$('.err',o).textContent='O ícone precisa ser um emoji só.';$('#ic-in',o).focus();return;}
      out.icon=ico||null;
    }
    if(exam){
      const dt=$('#ex-date',o).value||null;
      if(examOn&&dt&&dt<isoDay()){$('.err',o).textContent='A data da prova já passou.';return;}
      out.examMode=examOn;out.examUntil=dt;
    }
    if(withFolder)out.folderId=$('#nm-folder',o).value||null;
    if(withPause)out.paused=pauseOn;
    o.onClose=null;res(out);o.close();};
  inp.addEventListener('keydown',e=>{if(e.key==='Enter')submit()});
  o.addEventListener('input',e=>{
    if(e.target.id==='ic-in'){ico=e.target.value.trim();markIcon();$('.err',o).textContent='';return;}
    const ci=e.target.closest('[data-custom]');if(!ci)return;
    col=ci.value;const lab=ci.parentElement;
    o.querySelectorAll('.sw').forEach(x=>x.classList.toggle('on',x===lab));
    lab.style.setProperty('--c',col);
  });
  o.addEventListener('click',e=>{
    const px=e.target.closest('[data-pause]');
    if(px){pauseOn=!pauseOn;px.setAttribute('aria-checked',String(pauseOn));return;}
    const sx=e.target.closest('[data-exam]');
    if(sx){examOn=!examOn;sx.setAttribute('aria-checked',String(examOn));$('.exam-on',o).hidden=!examOn;return;}
    const em=e.target.closest('[data-ico]');
    if(em){ico=em.dataset.ico;$('#ic-in',o).value=ico;markIcon();$('.err',o).textContent='';return;}
    const sw=e.target.closest('[data-c]');
    if(sw){col=sw.dataset.c;o.querySelectorAll('.sw').forEach(x=>x.classList.toggle('on',x===sw));return;}
    const b=e.target.closest('[data-x]');if(!b)return;
    if(b.dataset.x==='ok')submit();
    else if(b.dataset.x==='del'){o.onClose=null;o.close();res(null);onDelete();}
    else o.close();
  });
})}
// no máximo 1600px no lado maior; JPEG ~0.85 (PNG com transparência continua PNG)
function resizeImage(file,max=1600,q=.85){return new Promise((res,rej)=>{
  const url=URL.createObjectURL(file),img=new Image();
  img.onload=()=>{
    const k=Math.min(1,max/Math.max(img.width,img.height)),w=Math.max(1,Math.round(img.width*k)),h=Math.max(1,Math.round(img.height*k));
    const cv=document.createElement('canvas');cv.width=w;cv.height=h;
    const cx=cv.getContext('2d');
    let png=false;
    if(file.type==='image/png'){
      cx.drawImage(img,0,0,w,h);
      const px=cx.getImageData(0,0,w,h).data;
      for(let i=3;i<px.length;i+=4)if(px[i]<255){png=true;break;}
    }
    if(!png){cx.fillStyle='#fff';cx.fillRect(0,0,w,h);cx.drawImage(img,0,0,w,h);}
    URL.revokeObjectURL(url);cv.toBlob(b=>b?res(b):rej(new Error('imagem inválida')),png?'image/png':'image/jpeg',q);
  };
  img.onerror=()=>{URL.revokeObjectURL(url);rej(new Error('imagem inválida'))};
  img.src=url;
})}
async function uploadImage(file){
  const blob=await resizeImage(file);
  const {url}=await api('POST','/api/images',blob); // grava o Blob no IndexedDB
  media.set(mediaId(url),URL.createObjectURL(blob));
  return url;
}
const okImg=u=>typeof u==='string'&&/^\/media\/[0-9a-f-]{36}$/.test(u);
const sideHTML=s=>`${s.t?`<div class="txt">${esc(s.t)}</div>`:''}${(s.imgs||[]).filter(okImg).map(u=>imgTag(u,'class="cimg"')).join('')}`;

// curva do esquecimento de um card em revisão
// retenção que vale para o card: 100% se a matéria está no Modo prova (igual à API)
function effRet(c){const d=deckOf(c.deckId),s=d&&subjectOf(d.subjectId);return s&&s.examActive?1:S.settings.retention;}
function curveBlock(c){
  const now=Date.now(),W_=300,H=96,P=8,ret=effRet(c),exam=ret>=1;
  const dueD=(c.due-c.last)/DAY,t0=(now-c.last)/DAY;
  const T=Math.max(10,Math.ceil(Math.max(dueD,t0)*1.5));
  const X=t=>P+t/T*(W_-2*P),Y=r=>P+(1-r)*(H-2*P);
  let d='';for(let i=0;i<=60;i++){const t=T*i/60;d+=(i?'L':'M')+X(t).toFixed(1)+' '+Y(retr(t,c.s)).toFixed(1);}
  const r0=retr(t0,c.s);
  return `<div class="field"><label class="lb">Curva do esquecimento deste card</label><div class="curve">
    <svg viewBox="0 0 ${W_} ${H}" role="img" aria-label="Curva do esquecimento">
      ${exam?'':`<line x1="${P}" x2="${W_-P}" y1="${Y(ret)}" y2="${Y(ret)}" stroke="var(--mut)" stroke-dasharray="3 4" opacity=".6"/>`}
      <path d="${d}" fill="none" stroke="var(--acc)" stroke-width="2.5"/>
      <line x1="${X(dueD)}" x2="${X(dueD)}" y1="${P}" y2="${H-P}" stroke="var(--good)" stroke-dasharray="4 3"/>
      <circle cx="${X(Math.min(t0,T))}" cy="${Y(r0)}" r="5" fill="var(--bad)"/>
    </svg>
    <div class="hint">Chance de lembrar hoje: <b>${Math.round(r0*100)}%</b>. ${exam?'<b>Modo prova: volta amanhã.</b>':`A linha verde é a próxima revisão (a ${Math.round(ret*100)}% de retenção).`}</div></div></div>`;
}

// ---------- editor de card ----------
function openCardEditor(deckId,card){
  const isNew=!card;
  const blank=()=>({front:{t:'',imgs:[]},back:{t:'',imgs:[]}});
  const m=card?{front:{t:card.front.t||'',imgs:[...(card.front.imgs||[])]},back:{t:card.back.t||'',imgs:[...(card.back.imgs||[])]}}:blank();
  let focus='front';
  // ao editar, dá pra mover o card para outro baralho (de qualquer matéria)
  const deckPicker=isNew?'':`<div class="field" style="margin-top:14px"><label class="lb">Baralho</label><select data-deck>${S.subjects.slice().sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')).map(s=>{
    const ds=S.decks.filter(d=>d.subjectId===s.id).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
    return ds.length?`<optgroup label="${esc(s.name)}">${ds.map(d=>`<option value="${esc(d.id)}"${d.id===card.deckId?' selected':''}>${esc(d.name)}</option>`).join('')}</optgroup>`:'';
  }).join('')}</select></div>`;
  const field=(k,label,ph)=>`<div class="field"><div class="lbrow"><label class="lb" for="ta-${k}">${label}</label>
    <label class="btn small chip">${ic('image')}Adicionar imagem<input type="file" accept="image/*" multiple data-f="${k}"></label></div>
    <textarea rows="3" id="ta-${k}" data-t="${k}" placeholder="${ph}"></textarea>
    <div class="thumbs" data-th="${k}"></div></div>`;
  const o=openModal(`<div class="editor"><h3>${isNew?'Novo card':'Editar card'}</h3>
    ${field('front','Frente','O que você quer lembrar?')}
    ${field('back','Verso','A resposta')}
    <p class="hint">No computador, dá pra colar um print (Ctrl+V) direto aqui.</p>
    ${deckPicker}
    ${card&&card.state==='review'?curveBlock(card):''}
    <p class="err"></p>
    <div class="row end">${!isNew?'<button class="btn danger left" data-x="del">Excluir</button>':''}<button class="btn" data-x="cancel">Cancelar</button>${isNew?'<button class="btn" data-x="more">Salvar e novo</button>':''}<button class="btn primary" data-x="save">Salvar</button></div></div>`,{wide:true});
  const ta=k=>$(`[data-t=${k}]`,o);
  ta('front').value=m.front.t;ta('back').value=m.back.t;
  const draw=k=>{$(`[data-th=${k}]`,o).innerHTML=m[k].imgs.map((u,i)=>`<div class="th">${imgTag(u)}<button type="button" data-rm="${k}:${i}" aria-label="Remover imagem">${ic('close')}</button></div>`).join('')};
  draw('front');draw('back');
  // uploads em andamento: "Salvar" espera todos terminarem, senão o card sairia sem a imagem
  const pending=new Set();
  const addFiles=(k,files)=>{
    const p=uploadFiles(k,files).finally(()=>pending.delete(p));
    pending.add(p);return p;
  };
  const uploadFiles=async(k,files)=>{
    for(const f of files){
      if(!f.type.startsWith('image/'))continue;
      if(m[k].imgs.length>=6){$('.err',o).textContent='Máximo de 6 imagens por lado.';break;}
      try{m[k].imgs.push(await uploadImage(f));}catch(e){if(e.message==='auth')return;$('.err',o).textContent=e.message||'Não consegui enviar essa imagem.';}
    }
    draw(k);
  };
  o.addEventListener('focusin',e=>{const t=e.target.closest('[data-t]');if(t)focus=t.dataset.t});
  o.addEventListener('change',e=>{const i=e.target.closest('[data-f]');if(i){addFiles(i.dataset.f,[...i.files]);i.value='';}});
  o.addEventListener('paste',e=>{
    const files=[...(e.clipboardData?.items||[])].filter(i=>i.type.startsWith('image/')).map(i=>i.getAsFile()).filter(Boolean);
    if(files.length){e.preventDefault();addFiles(focus,files);}
  });
  let saving=false;
  const save=async()=>{
    if(saving)return false;
    saving=true;
    try{return await doSave();}finally{saving=false;}
  };
  const doSave=async()=>{
    if(pending.size){
      $('.err',o).textContent='Enviando imagens…';
      while(pending.size)await Promise.all([...pending]);
      if($('.err',o).textContent==='Enviando imagens…')$('.err',o).textContent='';
    }
    m.front.t=ta('front').value.trim();m.back.t=ta('back').value.trim();
    if(!m.front.t&&!m.front.imgs.length){$('.err',o).textContent='A frente precisa de texto ou imagem.';return false;}
    if(!m.back.t&&!m.back.imgs.length){$('.err',o).textContent='O verso precisa de texto ou imagem.';return false;}
    const side=s=>({t:s.t,imgs:[...s.imgs]});
    const sel=$('[data-deck]',o);
    const body={deckId:isNew?deckId:(sel&&sel.value)||card.deckId,front:side(m.front),back:side(m.back)};
    const moved=!isNew&&body.deckId!==card.deckId;
    try{
      if(isNew)S.cards.push(await api('POST','/api/cards',body));
      else Object.assign(card,await api('PUT','/api/cards/'+card.id,body));
    }catch(err){if(err.message!=='auth')$('.err',o).textContent=err.message;return false;}
    if(moved){S.revlog.forEach(r=>{if(r.cardId===card.id)r.deckId=body.deckId;});toast('Card movido de baralho');}
    return true;
  };
  o.addEventListener('click',async e=>{
    const rm=e.target.closest('[data-rm]');
    if(rm){const[k,i]=rm.dataset.rm.split(':');m[k].imgs.splice(+i,1);draw(k);return;}
    const b=e.target.closest('[data-x]');if(!b)return;
    const x=b.dataset.x;
    if(x==='cancel')o.close();
    else if(x==='save'){if(await save()){o.close();render();}}
    else if(x==='more'){
      if(await save()){Object.assign(m,blank());ta('front').value='';ta('back').value='';draw('front');draw('back');$('.err',o).textContent='';ta('front').focus();toast('Card salvo');render();}
    }else if(x==='del'){
      if(await removeCard(card))o.close();
    }
  });
  setTimeout(()=>ta('front').focus(),30);
}

// ---------- excluir (sempre pede confirmação) ----------
const plural=(n,um,varios)=>`${n} ${n===1?um:varios}`;
const trashDays=async()=>(await local).TRASH_DAYS;
const trashNote=async()=>`Vai para a lixeira e fica lá por ${await trashDays()} dias: dá para restaurar até lá.`;
const short=(t,n=40)=>t.length>n?t.slice(0,n-1)+'…':t;
// aviso "X foi para a lixeira · Desfazer"; Desfazer restaura na hora
function trashedToast(label,entry){
  toast(`${label} foi para a lixeira`,{action:'Desfazer',onAction:async()=>{
    try{await api('POST','/api/trash/'+encodeURIComponent(entry.id)+'/restore');}
    catch(e){await infoModal('Não deu para desfazer',e.message);return;}
    await loadState();trash.data=null;render();toast('Restaurado');
  }});
}
async function removeSubject(s){
  const ds=S.decks.filter(d=>d.subjectId===s.id),n=scopeCards({t:'m',id:s.id}).length;
  if(!await askConfirm(`Excluir a matéria “${esc(s.name)}” com ${plural(ds.length,'baralho','baralhos')} e ${plural(n,'card','cards')}? ${await trashNote()}`))return false;
  const e=await api('DELETE','/api/subjects/'+encodeURIComponent(s.id));deleteSubject(s.id);trashedToast(`Matéria “${short(s.name)}”`,e);return true;
}
async function removeDeck(d){
  const n=scopeCards({t:'d',id:d.id}).length;
  if(!await askConfirm(`Excluir o baralho “${esc(d.name)}” e ${n===1?'seu card':`seus ${n} cards`}? ${await trashNote()}`))return false;
  const sid=d.subjectId,e=await api('DELETE','/api/decks/'+encodeURIComponent(d.id));deleteDeck(d.id);trashedToast(`Baralho “${short(d.name)}”`,e);
  if(location.hash==='#/m/'+sid)render();else location.hash='#/m/'+sid;
  return true;
}
async function removeCard(card){
  if(!await askConfirm(`Excluir este card? ${await trashNote()}`))return false;
  const e=await api('DELETE','/api/cards/'+encodeURIComponent(card.id));
  S.cards=S.cards.filter(c=>c.id!==card.id);
  S.revlog=S.revlog.filter(r=>r.cardId!==card.id);
  trashedToast('Card',e);render();return true;
}

// ---------- pastas: menu, pausar/reativar, excluir ----------
/** Quanto tempo o aviso de reativação fica na tela (mais que os 8 s dos outros: tem frase e botão para ler). */
const REACTIVATE_TOAST_MS=20000;
/** Aviso de reativação, com "Revisar a matéria (ou pasta) toda hoje" (antecipa os cards em revisão) e ✕. */
function reactivatedToast(kind,id,name,n){
  const msg=`${short(name)} voltou!${n?` ${n} ${n===1?'card atrasado já está':'cards atrasados já estão'} na revisão de hoje.`:''}`;
  toast(msg,{ms:REACTIVATE_TOAST_MS,closable:true,action:kind==='folder'?'Revisar a pasta toda hoje':'Revisar a matéria toda hoje',onAction:async()=>{
    let r;try{r=await api('POST',`/api/${kind==='folder'?'folders':'subjects'}/${encodeURIComponent(id)}/pull-forward`);}
    catch(e){toast(e.message);return;}
    await loadState();render();
    toast(r.pulled?`${r.pulled} ${r.pulled===1?'card trazido':'cards trazidos'} para hoje`:'Nenhum card para trazer: o resto já estava para hoje');
  }});
}
async function setFolderPaused(f,paused){
  const exams=S.subjects.filter(s=>s.folderId===f.id&&s.examActive&&!s.paused);
  if(paused&&exams.length&&!await askConfirm(`Pausar desliga o Modo prova ${exams.length===1?`da matéria “${esc(exams[0].name)}”`:`de ${exams.length} matérias desta pasta`}.`,'Pausar'))return;
  const r=await api('PUT','/api/folders/'+encodeURIComponent(f.id),{paused});
  await loadState();render();
  if(r.reactivated)reactivatedToast('folder',f.id,f.name,r.reactivated.overdue);
  else if(paused)toast(`Pasta pausada${r.examOff?'; o Modo prova foi desligado':''}`);
}
async function removeFolder(f){
  const n=S.subjects.filter(s=>s.folderId===f.id).length;
  if(!await askConfirm(`Excluir a pasta “${esc(f.name)}”? ${n?`As ${plural(n,'matéria','matérias')} dela não são excluídas: passam para “Sem pasta”. `:''}${await trashNote()}`))return;
  const e=await api('DELETE','/api/folders/'+encodeURIComponent(f.id));
  await loadState();render();
  toast('Pasta foi para a lixeira. As matérias continuam em Sem pasta',{action:'Desfazer',onAction:async()=>{
    try{await api('POST','/api/trash/'+encodeURIComponent(e.id)+'/restore');}
    catch(err){await infoModal('Não deu para desfazer',err.message);return;}
    await loadState();trash.data=null;render();toast('Pasta restaurada');
  }});
}
function folderMenu(f){return new Promise(res=>{
  const o=openModal(`<h3 class="menu-h">${ic('folder')}<span>${esc(f.name)}</span></h3>
    <div class="menu-list" role="group" aria-label="Opções da pasta">
      <button class="btn" data-x="rename">${ic('edit')}Renomear</button>
      <button class="btn" data-x="pause">${ic(f.paused?'play':'pause')}${f.paused?'Reativar':'Pausar'}</button>
      <button class="btn danger" data-x="del">${ic('trash')}Excluir</button>
    </div>
    <div class="row end"><button class="btn" data-x="no">Cancelar</button></div>`);
  o.onClose=()=>res();
  setTimeout(()=>{const b=$('[data-x=rename]',o);if(b)b.focus();},30);
  o.addEventListener('click',async e=>{
    const b=e.target.closest('[data-x]');if(!b)return;
    const x=b.dataset.x;o.onClose=null;o.close();
    if(x==='rename'){const r=await nameModal({title:'Renomear pasta',name:f.name,maxLen:80});
      if(r){Object.assign(f,await api('PUT','/api/folders/'+encodeURIComponent(f.id),{name:r.name}));render();}}
    else if(x==='pause')await setFolderPaused(f,!f.paused);
    else if(x==='del')await removeFolder(f);
    res();
  });
})}

// ---------- tema (só neste aparelho) ----------
// "auto" segue o sistema; "light"/"dark" forçam. O index.html aplica a escolha antes de desenhar.
const THEMES=[['auto','Automático'],['light','Claro'],['dark','Escuro']];
function getTheme(){try{const t=localStorage.getItem('lembra-tema');return t==='light'||t==='dark'?t:'auto';}catch(e){return 'auto';}}
function syncThemeColor(){const m=document.querySelector('meta[name="theme-color"]');if(m)m.content=getComputedStyle(document.body).backgroundColor;}
function applyTheme(t){
  const r=document.documentElement;
  if(t==='light'||t==='dark')r.dataset.theme=t;else{delete r.dataset.theme;t='auto';}
  try{t==='auto'?localStorage.removeItem('lembra-tema'):localStorage.setItem('lembra-tema',t);}catch(e){}
  syncThemeColor();
}
if(window.matchMedia)matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change',syncThemeColor);

// ---------- backup e dados ----------
const pl=(n,um,varios)=>n+' '+(n===1?um:varios);
const fmtBR=iso=>{const d=new Date(iso);return isNaN(d)?'data desconhecida':pad2(d.getDate())+'/'+pad2(d.getMonth()+1)+'/'+d.getFullYear();};
function infoModal(title,msg){return new Promise(res=>{
  const o=openModal(`<h3>${esc(title)}</h3><p style="margin-top:0">${esc(msg)}</p><div class="row end"><button class="btn primary" data-x="ok">Ok</button></div>`);
  o.onClose=()=>res();o.addEventListener('click',e=>{if(e.target.closest('[data-x]'))o.close();});
})}
/** Gera o arquivo e entrega (folha de compartilhar no iPad/iPhone, download no resto). true = salvou. */
async function exportBackupFlow(){
  if(!BK){toast('Backup indisponível neste navegador');return false;}
  toast('Preparando o backup…');
  let made;
  try{made=await BK.makeBackupFile();}catch(e){console.error(e);await infoModal('Não consegui gerar o backup',e.message||'Tente de novo.');return false;}
  const r=await BK.deliverBackup(made.file);
  if(r==='shared'||r==='downloaded'){await BK.markBackupDone();await refreshBackupInfo();toast(r==='shared'?'Backup enviado':'Backup baixado');return true;}
  if(r==='cancelled'){toast('Backup cancelado');return false;}
  // o navegador exigiu um toque novo para compartilhar: o arquivo já está pronto
  return new Promise(res=>{
    const sm=made.summary;
    const o=openModal(`<h3>Backup pronto</h3><p style="margin-top:0">${pl(sm.subjects,'matéria','matérias')}, ${pl(sm.cards,'card','cards')}, ${pl(sm.images,'imagem','imagens')}. Toque para salvar em Arquivos ou no iCloud.</p>
      <div class="row end"><button class="btn" data-x="no">Fechar</button><button class="btn" data-x="dl">Baixar</button><button class="btn primary" data-x="share">Salvar / compartilhar</button></div>`);
    let saved=false;o.onClose=()=>res(saved);
    o.addEventListener('click',async e=>{
      const b=e.target.closest('[data-x]');if(!b)return;
      if(b.dataset.x==='no'){o.close();return;}
      const out=b.dataset.x==='dl'?(BK.downloadFile(made.file),'downloaded'):await BK.deliverBackup(made.file);
      if(out==='shared'||out==='downloaded'){saved=true;await BK.markBackupDone();await refreshBackupInfo();toast('Backup salvo');o.close();}
      else if(out==='blocked')toast('Não consegui abrir o compartilhamento. Use “Baixar”.');
    });
  });
}
/** Escolha do modo e confirmação; devolve true se importou. */
function importBackupFlow(parsed,settingsModal){return new Promise(res=>{
  const sm=parsed.summary;
  const o=openModal(`<h3>Importar backup</h3>
    <p style="margin-top:0"><b>${sm.folders?pl(sm.folders,'pasta','pastas')+', ':''}${pl(sm.subjects,'matéria','matérias')}, ${pl(sm.cards,'card','cards')}, ${pl(sm.images,'imagem','imagens')}</b><br><span class="hint">exportado em ${esc(fmtBR(sm.exportedAt))}</span></p>
    <div class="radios" role="radiogroup" aria-label="Como importar">
      <label class="radio"><input type="radio" name="bkmode" value="merge" checked><span><b>Juntar com o que já tenho</b><small>Soma os dois lados. Se o mesmo item existir nos dois, fica o mais recente.</small></span></label>
      <label class="radio"><input type="radio" name="bkmode" value="replace"><span><b>Substituir tudo</b><small>Apaga o que está neste aparelho e fica só com o backup.</small></span></label>
    </div>
    <p class="hint">Ao juntar, excluir algo num aparelho não exclui no outro.</p>
    <p class="err"></p>
    <div class="row end"><button class="btn" data-x="no">Cancelar</button><button class="btn primary" data-x="ok">Importar</button></div>`);
  o.onClose=()=>res(false);
  o.addEventListener('click',async e=>{
    const b=e.target.closest('[data-x]');if(!b)return;
    if(b.dataset.x!=='ok'){o.close();return;}
    const mode=o.querySelector('input[name=bkmode]:checked').value;
    if(mode==='replace'&&!await askConfirm(`<b>Tudo o que está neste aparelho sai daqui</b> (matérias, cards, histórico) e o backup entra no lugar. Os dados de agora vão para a lixeira e ficam lá por ${await trashDays()} dias.`,'Substituir'))return;
    b.disabled=true;b.textContent='Importando…';
    let result;
    try{
      result=await BK.applyBackup(parsed.data,mode);
    }catch(err){
      console.error(err);b.disabled=false;b.textContent='Importar';
      $('.err',o).textContent='Não consegui importar. Nada foi alterado. '+(err&&err.message?err.message:'');return;
    }
    for(const u of media.values())URL.revokeObjectURL(u);
    media.clear();
    await loadState();
    o.onClose=null;o.close();if(settingsModal)settingsModal.close();
    res(true);render();
    trash.data=null;
    if(mode==='replace'&&result&&result.trashed)toast(`Backup restaurado. Os dados que estavam aqui ficaram na lixeira por ${result.trashDays} dias.`,{action:'Ver lixeira',onAction:()=>{location.hash='#/lixeira';}});
    else toast(mode==='replace'?'Backup restaurado':'Backup juntado com seus dados');
  });
})}
async function onBackupFile(file,settingsModal){
  if(!file)return;
  if(file.size>BK.MAX_FILE_BYTES){await infoModal('Não deu para importar','Este arquivo é grande demais para ser um backup do Lembra (limite de 200 MB). Nada foi alterado.');return;}
  let parsed;
  try{parsed=BK.parseBackup(await file.text());}
  catch(e){await infoModal('Não deu para importar',e instanceof BK.BackupError?e.message+' Nada foi alterado.':'Não consegui ler o arquivo. Nada foi alterado.');return;}
  await importBackupFlow(parsed,settingsModal);
}
async function fillBackupStatus(el){
  if(!BK||!el.isConnected)return;
  await refreshBackupInfo();
  const si=await BK.storageInfo();
  if(!el.isConnected)return;
  const space=si.usage==null?'não disponível':BK.fmtMB(si.usage);
  const pers=si.persisted===true?'protegido contra limpeza automática':si.persisted===false?'o navegador pode apagar se faltar espaço':'não informado';
  el.innerHTML=`<div>Último backup: <b>${esc(BK.daysAgoText(backupInfo.last))}</b></div><div>Espaço usado: <b>${esc(space)}</b></div><div>Armazenamento: <b>${esc(pers)}</b>${si.persisted===false&&navigator.storage&&navigator.storage.persist?' <button type="button" class="linkbtn" data-x="persist">Proteger</button>':''}</div>`;
}

// ---------- configurações ----------
const MAX_NEW=100000; // na prática, sem teto (o mesmo valor que a API aceita)
function openSettings(){
  const st=S.settings;
  const o=openModal(`<h3>Configurações</h3>
    <div class="field"><label class="lb" for="npd">Cards novos por dia (em cada baralho)</label><input type="number" id="npd" min="0" max="${MAX_NEW}" step="1" inputmode="numeric" value="${st.newPerDay}">
      <p class="hint">Quantos cards novos aparecem por dia em cada baralho. Coloque o número que quiser.</p></div>
    <div class="field"><label class="lb">Retenção desejada</label>
      <select id="ret">${[0.8,0.85,0.9,0.95].map(v=>`<option value="${v}"${v===st.retention?' selected':''}>${Math.round(v*100)}%</option>`).join('')}</select>
      <p class="hint">Quanto maior, mais revisões. Perto de uma prova, use o Modo prova da matéria.</p></div>
    <div class="field"><span class="lb" id="tema-lb">Tema</span>
      <div class="seg" role="radiogroup" aria-labelledby="tema-lb">${THEMES.map(([v,l])=>`<button type="button" role="radio" data-theme-opt="${v}" aria-checked="${getTheme()===v}">${l}</button>`).join('')}</div>
      <p class="hint">Automático segue o modo claro/escuro do aparelho. A escolha vale só neste aparelho e muda na hora.</p></div>
    <div class="field backup"><span class="lb">Backup e dados</span>
      <p class="hint" style="margin-top:0">Seus dados ficam só neste aparelho, neste navegador. Faça backup de vez em quando e use o arquivo para levar tudo do iPad para o iPhone.</p>
      <div class="bk-status" id="bk-status" aria-live="polite">Carregando…</div>
      <div class="row" style="margin-top:12px"><button type="button" class="btn" data-x="export">Exportar backup</button><label class="btn">Importar backup<input type="file" id="bk-file"></label></div>
      <p class="hint">Ao juntar dois aparelhos, excluir algo num não exclui no outro.</p>
      <button type="button" class="btn soft trash-link" data-x="trash">${ic('trash')}<span id="trash-sum">Lixeira</span></button></div>
    <div class="row end"><button class="btn" data-x="no">Fechar</button><button class="btn primary" data-x="ok">Salvar</button></div>`,{wide:true});
  fillBackupStatus($('#bk-status',o));
  api('GET','/api/trash').then(r=>{const el=$('#trash-sum',o);if(el)el.textContent=trashSummary(r);}).catch(()=>{});
  $('#bk-file',o).addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';await onBackupFile(f,o);});
  o.addEventListener('click',async e=>{
    const tb=e.target.closest('[data-theme-opt]');
    if(tb){applyTheme(tb.dataset.themeOpt);o.querySelectorAll('[data-theme-opt]').forEach(x=>x.setAttribute('aria-checked',String(x===tb)));return;}
    const b=e.target.closest('[data-x]');if(!b)return;
    if(b.dataset.x==='trash'){o.close();location.hash='#/lixeira';return;}
    if(b.dataset.x==='export'){await exportBackupFlow();fillBackupStatus($('#bk-status',o));return;}
    if(b.dataset.x==='persist'){const ok=await navigator.storage.persist().catch(()=>false);toast(ok?'Dados protegidos':'O navegador não liberou agora. Instale na Tela de Início e tente de novo.');fillBackupStatus($('#bk-status',o));return;}
    if(b.dataset.x==='ok'){
      S.settings=await api('PUT','/api/settings',{newPerDay:Math.max(0,Math.min(MAX_NEW,parseInt($('#npd',o).value,10)||0)),retention:parseFloat($('#ret',o).value)||0.9});
      o.close();render();toast('Configurações salvas');
    }else o.close();
  });
}
function backupReminder(){
  if(!BK||!BK.reminderDue(backupInfo,S.cards.length))return '';
  const txt=backupInfo.last?`Seu último backup foi ${BK.daysAgoText(backupInfo.last)}.`:'Você ainda não fez backup dos seus cards.';
  return `<div class="bk-remind" role="note"><span>${txt} Que tal salvar uma cópia?</span><span class="row" style="flex:none"><button class="btn small" data-a="backup-later">Depois</button><button class="btn small primary" data-a="backup-now">Fazer backup</button></span></div>`;
}

// ---------- telas ----------
const app=$('#app');
let study={key:'',cardId:null,showing:false,done:0,pv:null,busy:false};
const subjectOf=id=>S.subjects.find(s=>s.id===id);
const deckOf=id=>S.decks.find(d=>d.id===id);

// ---------- pastas na tela inicial ----------
const OPEN_KEY='lembra-pastas-abertas';
// { id: true/false }; pasta que não está aqui conta como aberta (pasta nova começa aberta)
function openFolders(){try{const v=JSON.parse(localStorage.getItem(OPEN_KEY)||'{}');return v&&typeof v==='object'&&!Array.isArray(v)?v:{};}catch(e){return {};}}
function setFolderOpen(id,on){const m=openFolders();m[id]=!!on;try{localStorage.setItem(OPEN_KEY,JSON.stringify(m));}catch(e){}}
const isOpen=id=>openFolders()[id]!==false;
const pauseChip=s=>{const r=pauseOf(s);return r?`<span class="pause-chip">${ic('pause')}${r==='folder'?'Pasta pausada':'Pausada'}</span>`:'';};
function subjCard(s){
  const decks=S.decks.filter(d=>d.subjectId===s.id),cs=scopeCards({t:'m',id:s.id}),q=queues(cs),n=cs.length,paused=!!pauseOf(s);
  return `<div class="item subj${paused?' paused':''}" style="--c:${esc(s.color)}" data-href="#/m/${esc(s.id)}">${ic('book','subj-deco')}${s.icon?`<span class="subj-ini emo-ini" aria-hidden="true">${esc(s.icon)}</span>`:`<span class="subj-ini" aria-hidden="true">${esc((s.name.trim()[0]||'?').toUpperCase())}</span>`}${paused?pauseChip(s):examChip(s)}<div class="body"><div class="name">${esc(s.name)}</div><div class="sub">${decks.length} ${decks.length===1?'baralho':'baralhos'} · ${n} cards</div><div class="chips">${paused?'<span class="cnt">fora das revisões</span>':counts(q)}</div></div><span class="subj-go" aria-hidden="true">${ic('next')}</span></div>`;
}
function folderSection(f,subs){
  const id=f?f.id:'sem-pasta',open=isOpen(id),cs=subs.flatMap(s=>scopeCards({t:'m',id:s.id})),rev=queues(cs).rev.length;
  const name=f?f.name:'Sem pasta';
  const sub=`${plural(subs.length,'matéria','matérias')}${f&&f.paused?'':` · ${rev} para revisar`}`;
  return `<section class="fold${f&&f.paused?' paused':''}" data-fold="${esc(id)}">
    <div class="fold-head"><button type="button" class="fold-btn" data-a="fold-toggle" data-id="${esc(id)}" aria-expanded="${open}" aria-controls="fold-${esc(id)}">
      <span class="fold-ico" aria-hidden="true">${ic('folder')}</span><span class="fold-t"><span class="fold-name">${esc(name)}</span><span class="fold-sub">${sub}</span></span>${f&&f.paused?`<span class="pause-chip">${ic('pause')}Pausada</span>`:''}<span class="fold-chev" aria-hidden="true">${ic('chevron')}</span></button>
      ${f?`<button type="button" class="icon fold-menu" data-a="folder-menu" data-id="${esc(f.id)}" aria-label="Opções da pasta ${esc(name)}">${ic('more')}</button>`:''}</div>
    <div class="fold-body" id="fold-${esc(id)}"${open?'':' hidden'}>${subs.length?`<div class="grid two">${subs.map(subjCard).join('')}</div>`:`<p class="hint fold-empty">Nenhuma matéria aqui. Para mover uma, abra a matéria e toque em editar.</p>`}</div>
  </section>`;
}
function homeSubjects(list){
  if(!S.folders.length)return list.length?`<div class="grid two">${list.map(subjCard).join('')}</div>`:'';
  const folders=S.folders.slice().sort((a,b)=>F.naturalCompare(a.name,b.name));
  const out=folders.map(f=>folderSection(f,list.filter(s=>s.folderId===f.id)));
  const none=list.filter(s=>!folderOf(s.folderId));
  if(none.length)out.push(folderSection(null,none));
  return out.join('');
}
function viewHome(){
  const all=queues(S.cards),sod=startOfDay();
  const today=S.revlog.filter(r=>r.ts>=sod).length;
  const list=S.subjects.slice().sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
  return `<header class="top"><div class="brand">Lembra<i>.</i></div><button class="icon" data-a="settings" aria-label="Configurações">${ic('settings')}</button></header>
  <main class="wrap">
    ${backupReminder()}
    <section class="hero">
      <div class="stats"><div class="stat s1"><b>${all.rev.length}</b><span>para revisar</span></div><div class="stat s2"><b>${all.news.length}</b><span>novos hoje</span></div><div class="stat s3"><b>${today}</b><span>feitos hoje</span></div></div>
      ${total(all)?`<a class="btn primary big" href="#/study/all">Estudar tudo · ${total(all)}</a>`:`<button class="btn big" disabled>${S.cards.length?`${ic('check')}Tudo em dia por hoje`:'Crie seu primeiro card para começar'}</button>`}
      ${S.cards.length?`<div class="hero-links"><a class="btn soft" href="#/revisoes">${ic('calendar')}Ver agenda de revisões</a><a class="btn soft" href="#/estatisticas">${ic('chart')}Estatísticas</a></div>`:''}
    </section>
    <h2>Matérias</h2>
    ${list.length||S.folders.length?homeSubjects(list)
    :emptyBox('book','Nenhuma matéria ainda','Crie uma matéria para cada disciplina da faculdade (ex.: Anatomia, Direito Civil) e, dentro dela, os baralhos. Para agrupar matérias, use as pastas.')}
    <div class="row home-new"><button class="btn primary" data-a="new-subject">${ic('plus')}Nova matéria</button><button class="btn soft" data-a="new-folder">${ic('folder')}Nova pasta</button></div>
  </main>`;
}
/** Faixa da matéria pausada: estudar desativado, a frase e "Reativar" (a pasta, se é ela que está pausada). */
function pausedBar(s,studyLabel){
  const r=pauseOf(s),f=subjFolder(s);
  const why=r==='folder'?`<b>Matéria pausada</b><span> · a pasta “${esc(f.name)}” está pausada</span>`:'<b>Matéria pausada</b>';
  const btn=r==='folder'?`<button class="btn primary" data-a="folder-resume" data-id="${esc(f.id)}">${ic('play')}Reativar pasta</button>`
    :`<button class="btn primary" data-a="subject-resume" data-id="${esc(s.id)}">${ic('play')}Reativar</button>`;
  return `<div class="paused-bar" role="note"><p class="pb-t">${ic('pause')}<span>${why}</span></p><div class="pb-acts"><button class="btn" disabled>${esc(studyLabel)}</button>${btn}</div></div>`;
}
function viewSubject(id){
  const s=subjectOf(id);if(!s)return null;
  const decks=S.decks.filter(d=>d.subjectId===id).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
  const q=queues(scopeCards({t:'m',id}));
  return `<header class="top"><a class="icon" href="#/" aria-label="Voltar">${ic('back')}</a><h1>${s.icon?`<span class="h-emo" aria-hidden="true">${esc(s.icon)}</span>`:''}${esc(s.name)}</h1><button class="icon" data-a="edit-subject" aria-label="Editar matéria">${ic('edit')}</button><button class="icon danger" data-a="del-subject" data-id="${esc(s.id)}" aria-label="Excluir matéria">${ic('trash')}</button></header>
  <main class="wrap">
    ${s.examActive?`<div class="exam-row">${examChip(s)}<span class="hint">Os cards desta matéria voltam todo dia.</span></div>`:''}
    ${pauseOf(s)?pausedBar(s,'Estudar matéria'):`<div class="bar2"><div>${counts(q)}</div>${total(q)?`<a class="btn primary" href="#/study/m/${esc(id)}">Estudar matéria</a>`:''}</div>`}
    <h2>Baralhos</h2>
    ${decks.length?`<div class="grid">${decks.map(d=>{
      const cs=scopeCards({t:'d',id:d.id}),dq=queues(cs),seen=cs.filter(c=>c.state!=='new').length;
      const pct=cs.length?Math.round(seen/cs.length*100):0;
      return `<div class="item deck" style="--c:${esc(s.color)}" data-href="#/d/${esc(d.id)}"><div class="deck-head"><div class="name">${esc(d.name)}</div><span class="frac" aria-label="${seen} de ${cs.length} cards já estudados">${seen}/${cs.length}</span></div><div class="prog" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Progresso"><span style="width:${pct}%"></span></div><div class="row" style="gap:12px;margin-top:8px">${counts(dq)}</div></div>`}).join('')}</div>`
    :emptyBox('layers','Nenhum baralho nesta matéria','Crie baralhos para separar por assunto ou prova (ex.: Sistema nervoso).')}
    <div style="margin-top:16px"><button class="btn primary" data-a="new-deck">${ic('plus')}Novo baralho</button></div>
  </main>`;
}
// ---------- agenda de revisões ----------
const WD=['dom','seg','ter','qua','qui','sex','sáb'];
const dayIdx=t=>Math.round((startOfDay(t)-startOfDay())/DAY); // 0 = hoje, 1 = amanhã...
const pad2=n=>String(n).padStart(2,'0');
const shortDate=t=>{const w=new Date(t);return WD[w.getDay()]+' '+pad2(w.getDate())+'/'+pad2(w.getMonth()+1);};
function dueInfo(c,now=Date.now()){
  if(c.state==='new')return{label:'hoje',sub:'novo',late:false};
  if(c.state==='learning')return{label:c.due<=now?'agora':'em '+fmtIvl(c.due-now),sub:'em aprendizado',late:false};
  const d=dayIdx(c.due),sub=shortDate(c.due);
  if(d<0)return{label:'atrasado '+(-d)+(d===-1?' dia':' dias'),sub,late:true};
  if(d===0)return{label:'hoje',sub,late:false};
  if(d===1)return{label:'amanhã',sub,late:false};
  if(d<30)return{label:'em '+d+' dias',sub,late:false};
  return{label:'em '+fmtIvl(startOfDay(c.due)-startOfDay(now)),sub,late:false};
}
const memPct=(c,now=Date.now())=>Math.round(retr((now-c.last)/DAY,c.s)*100);
function stateBadge(c){
  if(c.state==='new')return '<span class="badge">novo</span>';
  const i=dueInfo(c);
  if(c.state==='learning')return `<div class="side-r"><span class="badge">aprendendo</span><div class="m">${esc(i.label)}</div></div>`;
  return `<div class="side-r"><span class="badge"${i.late?' style="color:var(--bad);background:var(--g1bg)"':''}>${esc(i.late?i.label:'volta '+i.label)}</span><div class="m">lembrança ~${memPct(c)}%</div></div>`;
}
let agenda={day:null,subject:'',limit:100};
function dayTitle(i){
  if(i===0)return 'Hoje (inclui atrasados)';
  if(i===1)return 'Amanhã';
  if(i>=14)return 'Daqui a 14 dias ou mais';
  const t=new Date(Date.now()+i*DAY).toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'});
  return t.charAt(0).toUpperCase()+t.slice(1);
}
function viewAgenda(){
  const now=Date.now(),head=`<header class="top"><a class="icon" href="#/" aria-label="Voltar">${ic('back')}</a><h1>Revisões</h1></header>`;
  let base=S.cards;
  if(agenda.subject){const ids=new Set(S.decks.filter(d=>d.subjectId===agenda.subject).map(d=>d.id));base=base.filter(c=>ids.has(c.deckId));}
  // só matérias ativas (pausadas ficam fora); novos liberados respeitam o limite diário (static/filas.js)
  const A=F.agenda(base,qdata(),now),studied=A.studied,newToday=A.newToday,waiting=A.waiting,bucket=A.bucket;
  if(!S.cards.some(c=>c.state!=='new')&&!newToday.length)return `${head}<main class="wrap"><div style="margin-top:12px">${emptyBox('calendar','Nada para estudar ainda','Crie cards e eles aparecem aqui. Depois de estudados, a agenda mostra quando cada um volta.')}</div></main>`;
  const cards=A.cards,counts=A.counts,later=A.later;
  const max=Math.max(1,...counts);
  let list=cards.slice().sort((a,b)=>bucket(a)-bucket(b)||(a.state==='new')-(b.state==='new')||a.due-b.due||a.created-b.created);
  if(agenda.day!==null)list=list.filter(c=>{const b=bucket(c);return agenda.day>=14?b>=14:b===agenda.day;});
  const decks=new Map(S.decks.map(d=>[d.id,d]));
  const bars=counts.map((n,i)=>{
    const t=new Date(now+i*DAY);
    return `<button data-a="agenda-day" data-d="${i}" class="${agenda.day===i?'on':''}${i===0?' today':''}" aria-label="${esc(dayTitle(i))}: ${n} cards"><span class="cn">${n||''}</span><span class="bar${n?'':' zero'}" style="height:${n?Math.max(6,Math.round(n/max*84)):3}px"></span><span class="dl">${i===0?'hoje':WD[t.getDay()]}<br>${t.getDate()}</span></button>`;
  }).join('');
  const subjects=S.subjects.slice().sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
  const rows=list.slice(0,agenda.limit).map(c=>{
    const d=decks.get(c.deckId),s=d?subjectOf(d.subjectId):null,i=dueInfo(c,now);
    return `<div class="crow" data-a="edit-card" data-id="${esc(c.id)}"><span class="dot" style="--c:${esc(s?s.color:'#999')}"></span><div class="t"><div class="q">${esc(c.front.t||'(imagem)')}</div><div class="m">${esc(s?s.name:'')} › ${esc(d?d.name:'')}</div></div><div class="side-r"><span class="badge"${i.late?' style="color:var(--bad);background:var(--g1bg)"':''}>${esc(i.label)}</span><div class="m">${esc(i.sub)}${c.state==='review'?' · lembrança ~'+memPct(c,now)+'%':''}</div></div></div>`;
  }).join('');
  return `${head}<main class="wrap">
    <div class="panel">
      <div class="row" style="justify-content:space-between;gap:10px">
        <div class="sum"><b>${counts[0]}</b> para hoje${newToday.length?` (<b>${newToday.length}</b> ${newToday.length===1?'novo':'novos'})`:''} · <b>${studied.length}</b> em estudo</div>
        <select id="ag-subj" style="width:auto;max-width:55%" aria-label="Filtrar por matéria"><option value="">Todas as matérias</option>${subjects.map(s=>`<option value="${esc(s.id)}"${s.id===agenda.subject?' selected':''}>${esc(s.name)}</option>`).join('')}</select>
      </div>
      <h2 style="margin:16px 0 0">Próximos 14 dias</h2>
      <div class="fc">${bars}</div>
      ${waiting>0?`<p class="hint" style="margin:6px 0 0">+${waiting} ${waiting===1?'card novo esperando':'cards novos esperando'}: o limite é ${S.settings.newPerDay} por dia em cada baralho (muda em Configurações).</p>`:''}
      ${later?`<button class="linkbtn" data-a="agenda-day" data-d="14">${agenda.day===14?ic('check'):''}Mais ${later} ${later===1?'card':'cards'} daqui a 14 dias ou mais</button>`:''}
    </div>
    <h2>${agenda.day===null?'Todos, do mais próximo ao mais distante':esc(dayTitle(agenda.day))}${agenda.day!==null?` <button class="linkbtn" data-a="agenda-day" data-d="${agenda.day}">limpar</button>`:''}</h2>
    ${list.length?`<div class="grid">${rows}</div>`:emptyBox('sparkles','Nada neste dia','Dia livre! Toque em outra barra ou em “limpar”.')}
    ${list.length>agenda.limit?`<div style="margin-top:14px;text-align:center"><button class="btn" data-a="agenda-more">Mostrar mais (${list.length-agenda.limit})</button></div>`:''}
  </main>`;
}
// ---------- lixeira (#/lixeira): lê só os metadados (rota GET /api/trash) ----------
let trash={data:null,loading:false};
const fmtBytes=b=>b<1024?'0 MB':b<1048576?'menos de 1 MB':(b/1048576<10?(b/1048576).toFixed(1):Math.round(b/1048576)).toString().replace('.',',')+' MB';
function trashSummary(r){
  if(!r.count)return 'Lixeira · vazia';
  return `Lixeira · ${plural(r.count,'item','itens')}${r.imageBytes?` · imagens ~${fmtBytes(r.imageBytes)}`:''}`;
}
async function loadTrash(){
  if(trash.loading)return;trash.loading=true;
  try{trash.data=await api('GET','/api/trash');}
  catch(e){console.error(e);trash.data={items:[],count:0,imageBytes:0,error:e.message};}
  finally{trash.loading=false;}
  if(curHash()[0]==='lixeira')render();
}
const KIND={subject:['book','Matéria'],deck:['layers','Baralho'],card:['edit','Card'],folder:['folder','Pasta']};
function agoText(ms){const n=Math.floor(ms/DAY);return n<=0?'hoje':n===1?'ontem':`há ${n} dias`;}
function leftText(ms){const n=Math.ceil(ms/DAY);return ms<=0?'some em breve':n===1?'some em 1 dia':`some em ${n} dias`;}
function viewTrash(){
  const head=`<header class="top"><a class="icon" href="#/" aria-label="Voltar">${ic('back')}</a><h1>Lixeira</h1></header>`;
  if(!trash.data){loadTrash();return `${head}<main class="wrap"><p class="hint">Carregando…</p></main>`;}
  const r=trash.data,now=Date.now();
  if(!r.items.length)return `${head}<main class="wrap"><div style="margin-top:12px">${emptyBox('trash','A lixeira está vazia',`O que você excluir fica aqui por ${r.days||30} dias e pode voltar com um toque.`)}</div></main>`;
  const rows=r.items.map(e=>{
    const [icon,label]=KIND[e.kind]||KIND.card,o=e.origin||{};
    const from=e.kind==='card'?[o.subject,o.deck].filter(Boolean).join(' › '):e.kind==='deck'?(o.subject||''):'';
    const what=e.kind==='card'?'':e.kind==='folder'?plural(e.counts.subjects||0,'matéria','matérias'):`${e.kind==='subject'?plural(e.counts.decks,'baralho','baralhos')+' · ':''}${plural(e.counts.cards,'card','cards')}`;
    const ico=e.icon?`<span class="tr-emo" aria-hidden="true">${esc(e.icon)}</span>`:ic(icon);
    return `<li class="tr-item"><span class="tr-ico" aria-hidden="true">${ico}</span><div class="t">
        <div class="q"><span class="tr-kind">${label}</span> ${esc(e.title)}</div>
        <div class="m">${from?`de ${esc(from)} · `:''}${what?esc(what)+' · ':''}excluído ${agoText(now-e.deletedAt)} · ${leftText(e.expiresAt-now)}</div></div>
      <div class="tr-acts"><button class="btn small" data-a="trash-restore" data-id="${esc(e.id)}">${ic('restore')}Restaurar</button><button class="btn small danger" data-a="trash-purge" data-id="${esc(e.id)}" aria-label="Excluir de vez: ${esc(label)} ${esc(e.title)}">Excluir de vez</button></div></li>`;
  }).join('');
  return `${head}<main class="wrap">
    <div class="panel st-bar"><span class="sum"><b>${r.count}</b> ${r.count===1?'item':'itens'}${r.imageBytes?` · imagens ~${esc(fmtBytes(r.imageBytes))}`:''} · cada um some ${r.days} dias depois de excluído</span><button class="btn small danger" data-a="trash-empty">Esvaziar lixeira</button></div>
    <ul class="tr-list" aria-label="Itens na lixeira">${rows}</ul>
  </main>`;
}
async function trashRestore(id){
  const e=trash.data&&trash.data.items.find(x=>x.id===id);
  try{await api('POST','/api/trash/'+encodeURIComponent(id)+'/restore');}
  catch(err){await infoModal('Não deu para restaurar',err.message);return;}
  await loadState();trash.data=null;render();toast(e?`${(KIND[e.kind]||KIND.card)[1]} restaurad${e.kind==='subject'||e.kind==='folder'?'a':'o'}`:'Restaurado');
}
async function trashPurge(id){
  const e=trash.data&&trash.data.items.find(x=>x.id===id);if(!e)return;
  const extra=e.kind==='card'?'':e.kind==='folder'?' (as matérias não são afetadas)':` (${e.kind==='subject'?plural(e.counts.decks,'baralho','baralhos')+' e ':''}${plural(e.counts.cards,'card','cards')})`;
  if(!await askConfirm(`Excluir de vez “${esc(e.title)}”${esc(extra)}? Isso não dá para desfazer.`,'Excluir de vez'))return;
  await api('DELETE','/api/trash/'+encodeURIComponent(id));trash.data=null;render();toast('Excluído de vez');
}
async function trashEmpty(){
  const n=trash.data?trash.data.count:0;if(!n)return;
  if(!await askConfirm(`Esvaziar a lixeira e excluir de vez ${plural(n,'item','itens')}? Isso não dá para desfazer.`,'Esvaziar'))return;
  await api('DELETE','/api/trash');trash.data=null;render();toast('Lixeira esvaziada');
}

// ---------- estatísticas (calculadas no aparelho pela rota /api/stats) ----------
let stats={subject:'',key:'',data:null,loading:null,error:null};
const statsKey=()=>[stats.subject,S.revlog.length,S.cards.length,isoDay()].join('|'); // muda ao estudar, criar/excluir card ou virar o dia
async function loadStats(){
  const key=statsKey();
  stats.loading=key;stats.error=null;
  try{
    const data=await api('GET','/api/stats'+(stats.subject?'?subjectId='+encodeURIComponent(stats.subject):''));
    if(stats.loading!==key)return; // o filtro mudou enquanto calculava
    stats.data=data;stats.key=key;
  }catch(e){console.error(e);if(stats.loading===key){stats.error=e.message||'Não consegui calcular.';stats.key=key;}}
  finally{if(stats.loading===key)stats.loading=null;}
  if(curHash()[0]==='estatisticas')render();
}
const pct=r=>r===null?'—':Math.round(r*100)+'%';
const MES=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
const isoLabel=iso=>`${+iso.slice(8,10)} de ${MES[+iso.slice(5,7)-1]}`;
const isoDate=iso=>new Date(+iso.slice(0,4),+iso.slice(5,7)-1,+iso.slice(8,10));
function viewStats(){
  const head=`<header class="top"><a class="icon" href="#/" aria-label="Voltar">${ic('back')}</a><h1>Estatísticas</h1></header>`;
  if(stats.subject&&!subjectOf(stats.subject))stats.subject='';
  if(stats.key!==statsKey()&&stats.loading!==statsKey())loadStats();
  const subjects=S.subjects.slice().sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
  const filter=`<select id="st-subj" aria-label="Filtrar por matéria"><option value="">Todas as matérias</option>${subjects.map(s=>`<option value="${esc(s.id)}"${s.id===stats.subject?' selected':''}>${esc(s.name)}</option>`).join('')}</select>`;
  const d=stats.data&&stats.data.subjectId===(stats.subject||null)?stats.data:null;
  if(!d)return `${head}<main class="wrap"><div class="panel st-bar"><span class="sum">${stats.error?esc(stats.error):'Calculando…'}</span>${filter}</div></main>`;
  if(!d.accuracy.all.reviews){
    const sub=stats.subject?'Nenhuma revisão nesta matéria ainda.':'Cada revisão fica guardada só neste aparelho e vira número aqui.';
    return `${head}<main class="wrap"><div class="panel st-bar"><span class="sum">${d.cards} ${d.cards===1?'card':'cards'}</span>${filter}</div><div style="margin-top:12px">${emptyBox('chart','Estude um card para ver suas estatísticas',sub)}</div></main>`;
  }
  const st=d.streak,t=d.today,a=d.accuracy;
  const max=Math.max(1,...d.days.map(x=>x.reviews));
  const best30=d.days.reduce((m,x)=>x.reviews>m.reviews?x:m,d.days[0]);
  const studied30=d.days.filter(x=>x.reviews).length;
  const bars=d.days.map((x,i)=>{
    const dt=isoDate(x.day),last=i===d.days.length-1,lbl=`${isoLabel(x.day)}${last?' (hoje)':''}: ${x.reviews} ${x.reviews===1?'revisão':'revisões'}${x.reviews?`, ${x.ok} ${x.ok===1?'acerto':'acertos'}`:''}`;
    const show=last||(dt.getDate()===1||i%5===4)&&i<d.days.length-3; // sem rótulo colado ao "hoje"
    return `<div class="b${last?' today':''}" role="img" aria-label="${esc(lbl)}" title="${esc(lbl)}"><span class="bar${x.reviews?'':' zero'}" style="height:${x.reviews?Math.max(6,Math.round(x.reviews/max*96)):3}px"></span><span class="dl" aria-hidden="true">${show?(last?'hoje':dt.getDate()):''}</span></div>`;
  }).join('');
  const resumo=`Nos últimos 30 dias: ${a.last30.reviews} ${a.last30.reviews===1?'revisão':'revisões'} em ${studied30} ${studied30===1?'dia':'dias'} com estudo`+
    (studied30?`, média de ${Math.round(a.last30.reviews/studied30)} por dia estudado; dia com mais: ${isoLabel(best30.day)} (${best30.reviews}).`:'.');
  const tot=d.cards||1,seg=(n,cls,l)=>n?`<span class="${cls}" style="width:${n/tot*100}%" title="${l}: ${n}"></span>`:'';
  const rows=d.subjects?d.subjects.map(s=>`<tr><th scope="row"><span class="st-name"><span class="dot" style="--c:${esc(s.color)}"></span>${s.icon?`<span class="st-emo" aria-hidden="true">${esc(s.icon)}</span>`:''}<span>${esc(s.name)}</span></span></th><td>${s.cards}</td><td>${s.reviews}</td><td>${pct(s.rate)}</td></tr>`).join(''):'';
  return `${head}<main class="wrap">
    <div class="panel st-bar"><span class="sum"><b>${a.all.reviews}</b> ${a.all.reviews===1?'revisão':'revisões'} · <b>${d.activeDays}</b> ${d.activeDays===1?'dia':'dias'} de estudo</span>${filter}</div>
    <section class="hero st-hero">
      <div class="stats">
        <div class="stat s1"><b>${t.reviews}</b><span>${t.reviews===1?'revisão hoje':'revisões hoje'}${t.reviews?` · ${t.cards} ${t.cards===1?'card':'cards'}`:''}</span></div>
        <div class="stat s2"><b>${st.current}</b><span>${st.current===1?'dia seguido':'dias seguidos'}</span></div>
        <div class="stat s3"><b>${pct(a.last30.rate)}</b><span>acertos em 30 dias</span></div>
      </div>
      <p class="hint st-note">${st.current&&!st.todayDone?'<b>Estude hoje para a sequência continuar.</b> ':''}Melhor sequência: <b>${st.best}</b> ${st.best===1?'dia':'dias'} · Acertos desde o início: <b>${pct(a.all.rate)}</b> (${a.all.ok} de ${a.all.reviews}). Acerto = Difícil, Bom ou Fácil.</p>
    </section>
    <div class="panel">
      <h2 style="margin-top:0" id="st30">Revisões nos últimos 30 dias</h2>
      <div class="fc30" role="group" aria-labelledby="st30" aria-describedby="st30-sum">${bars}</div>
      <p class="hint" id="st30-sum" style="margin:8px 0 0">${esc(resumo)}</p>
    </div>
    <div class="panel">
      <h2 style="margin-top:0">Cards por estado</h2>
      <div class="st-stack" aria-hidden="true">${seg(d.states.new,'n','Novos')}${seg(d.states.learning,'l','Aprendendo')}${seg(d.states.review,'r','Em revisão')}</div>
      <div class="st-legend"><span><i class="n"></i><b>${d.states.new}</b> novos</span><span><i class="l"></i><b>${d.states.learning}</b> aprendendo</span><span><i class="r"></i><b>${d.states.review}</b> em revisão</span><span><i class="m"></i><b>${d.states.mature}</b> ${d.states.mature===1?'maduro':'maduros'}</span></div>
      <p class="hint" style="margin:8px 0 0">Maduro = o app estima que você ainda lembra dele daqui a 21 dias ou mais.</p>
    </div>
    ${d.subjects&&d.subjects.length?`<div class="panel"><h2 style="margin-top:0" id="st-tb">Por matéria</h2>
      <div class="st-scroll"><table class="st-table" aria-labelledby="st-tb"><thead><tr><th scope="col">Matéria</th><th scope="col">Cards</th><th scope="col">Revisões</th><th scope="col">Acertos</th></tr></thead><tbody>${rows}</tbody></table></div></div>`:''}
  </main>`;
}
function cardRows(deckId,term=''){
  const t=term.trim().toLowerCase();
  const cs=S.cards.filter(c=>c.deckId===deckId&&(!t||(c.front.t+' '+c.back.t).toLowerCase().includes(t))).sort((a,b)=>b.created-a.created);
  if(!cs.length)return t?emptyBox('search','Nada encontrado','Tente outra palavra.'):emptyBox('sparkles','Nenhum card ainda','Toque em “Novo card” para criar o primeiro.');
  return `<div class="grid">${cs.map(c=>{
    const img=[...(c.front.imgs||[]),...(c.back.imgs||[])].find(okImg);
    return `<div class="crow" data-a="edit-card" data-id="${esc(c.id)}"><div class="t"><div class="q">${esc(c.front.t||'(imagem)')}</div><div class="m">${esc((c.back.t||'(imagem)').slice(0,70))}</div></div>${img?imgTag(img):''}${stateBadge(c)}<button class="del" data-a="del-card" data-id="${esc(c.id)}" aria-label="Excluir card">${ic('trash')}</button></div>`}).join('')}</div>`;
}
function viewDeck(id){
  const d=deckOf(id);if(!d)return null;
  const s=subjectOf(d.subjectId),q=queues(scopeCards({t:'d',id}));
  return `<header class="top"><a class="icon" href="#/m/${esc(d.subjectId)}" aria-label="Voltar">${ic('back')}</a><h1>${esc(d.name)}</h1><button class="icon" data-a="edit-deck" aria-label="Editar baralho">${ic('edit')}</button><button class="icon danger" data-a="del-deck" data-id="${esc(d.id)}" aria-label="Excluir baralho">${ic('trash')}</button></header>
  <main class="wrap">
    ${s&&pauseOf(s)?pausedBar(s,'Estudar'):`<div class="bar2"><div>${counts(q)}</div>${total(q)?`<a class="btn primary" href="#/study/d/${esc(id)}">Estudar</a>`:''}</div>`}
    <div class="row" style="margin-top:14px"><button class="btn primary" data-a="new-card">${ic('plus')}Novo card</button></div>
    <div class="search">${ic('search')}<input type="text" id="q" placeholder="Buscar nos cards…" aria-label="Buscar"></div>
    <div id="cards" style="margin-top:12px">${cardRows(id)}</div>
  </main>`;
}
// ---------- "Sessão concluída": parabéns, sequência de dias e backup ----------
const LAST_MSG_KEY='lembra-ultima-frase';
/** Texto com os emojis marcados como decorativos (o leitor de tela lê só as palavras). */
const emoHTML=t=>MSG?MSG.splitEmoji(t).map(p=>p.emoji?`<span aria-hidden="true">${esc(p.text)}</span>`:esc(p.text)).join(''):esc(t);
function doneHTML(sc){
  if(!study.msg&&MSG){ // sorteada uma vez por sessão, sem repetir a da vez anterior
    let last=null;try{const v=localStorage.getItem(LAST_MSG_KEY);if(v!=null&&/^\d+$/.test(v))last=+v;}catch(e){}
    study.msg=MSG.pickDoneMessage(last);
    try{localStorage.setItem(LAST_MSG_KEY,String(study.msg.index));}catch(e){}
  }
  if(study.streak===undefined)loadDoneStreak();
  const n=study.done,revisou=`<p>Você revisou <b>${n}</b> ${n===1?'card':'cards'} agora.</p>`;
  if(!study.msg)return `<span class="done-ico">${ic('sparkles')}</span><h2>Sessão concluída</h2>${revisou}`;
  return `<span class="done-ico">${ic('sparkles')}</span><h2 class="done-t">${emoHTML(study.msg.t)}</h2><p class="done-scope">${esc(MSG.scopeLine(sc.t))}</p><p class="done-s">${emoHTML(study.msg.s)}</p>${revisou}`;
}
/** Sequência de dias (rota /api/stats, sem filtro): busca uma vez; sem dado ou erro, a tela segue sem ela. */
async function loadDoneStreak(){
  const key=study.key;study.streak=null;
  try{
    const d=await api('GET','/api/stats');
    if(study.key!==key)return;
    study.streak=d&&d.streak&&Number.isInteger(d.streak.current)?d.streak.current:0;
    if(location.hash===key&&!study.cardId)render();
  }catch(e){console.error(e);if(study.key===key)study.streak=0;}
}
function doneStreak(){
  const t=MSG&&study.streak?MSG.streakText(study.streak):'';
  return t?`<p class="done-streak">${emoHTML(t)}</p>`:'';
}
function doneBackup(){
  if(!BK||!S.cards.length)return '';
  if(study.backedUp)return `<p class="done-bk ok" role="status">Backup feito ✓</p>`;
  if(backupInfo.last&&study.lastRateAt&&backupInfo.last>=study.lastRateAt)return `<p class="done-bk ok">Backup em dia ✓</p>`;
  return `<div class="done-bk"><p>Quer guardar um backup dos seus cards?</p><button type="button" class="btn soft" data-a="done-backup">Fazer backup agora</button></div>`;
}
function viewStudy(h){
  const sc=h[1]==='all'?{t:'all'}:{t:h[1],id:h[2]};
  if(sc.t==='m'&&!subjectOf(sc.id))return null;
  if(sc.t==='d'&&!deckOf(sc.id))return null;
  const back=sc.t==='all'?'#/':sc.t==='m'?'#/m/'+sc.id:'#/d/'+sc.id;
  if(study.key!==location.hash)study={key:location.hash,cardId:null,showing:false,done:0,pv:null,busy:false};
  const now=Date.now(),q=queues(scopeCards(sc),now);
  let card=study.cardId&&S.cards.find(c=>c.id===study.cardId);
  if(!card){card=pickNext(q);study.cardId=card?card.id:null;study.showing=false;study.pv=null;}
  // progresso da sessão: revisados agora / (revisados + o que ainda falta na fila)
  const left=total(q),pct=study.done+left?Math.round(study.done/(study.done+left)*100):100;
  const head=`<header class="top"><a class="icon" href="${esc(back)}" aria-label="Sair">${ic('close')}</a><div class="counts"><div><b class="n">${q.news.length}</b>novos</div><div><b class="l">${q.learnNow.length+q.learnSoon.length}</b>aprender</div><div><b class="r">${q.rev.length}</b>revisar</div></div><span style="width:44px"></span><div class="sprog" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Progresso da sessão"><span style="width:${pct}%"></span></div></header>`;
  const scopeSubj=sc.t==='m'?subjectOf(sc.id):sc.t==='d'?subjectOf(deckOf(sc.id).subjectId):null;
  if(!card&&!study.done&&scopeSubj&&pauseOf(scopeSubj))
    return `<div class="study">${head}<main class="stage"><div class="done"><span class="done-ico">${ic('pause')}</span><h2>Matéria pausada</h2><p>Reative a matéria para voltar a estudar. Nenhum card foi alterado.</p><a class="btn primary big" href="${esc(back)}">Voltar</a></div></main></div>`;
  if(!card){
    const future=F.activeCards(scopeCards(sc),qdata()).filter(c=>c.state==='review'&&c.due>endOfDay(now)).sort((a,b)=>a.due-b.due)[0];
    const next=future?`<p>Próxima revisão: ${fmtIvl(future.due-now).replace(/^1 dia$/,'amanhã').replace(/^(\d+) dias$/,'em $1 dias')}.</p>`:'';
    if(!study.done)return `<div class="study">${head}<main class="stage"><div class="done"><span class="done-ico">${ic('heart')}</span><h2>Tudo em dia!</h2><p>Não há nada para estudar neste momento.</p>${next}<a class="btn primary big" href="${esc(back)}">Voltar</a></div></main></div>`;
    queueMicrotask(celebrate); // depois de a tela de parabéns estar no lugar
    return `<div class="study">${head}<main class="stage"><div class="done">${doneHTML(sc)}${next}${doneStreak()}${doneBackup()}<a class="btn primary big" href="${esc(back)}">Voltar</a></div></main></div>`;
  }
  const pv=g=>study.pv&&study.pv[g]!=null?fmtIvl(study.pv[g]):'…';
  const flip=study.flip?' flip-in':'';study.flip=false;
  return `<div class="study">${head}<main class="stage"><div class="flash${study.showing?' showing':''}${flip}"><div class="side">${sideHTML(card.front)}</div>${study.showing?`<hr><div class="side ans">${sideHTML(card.back)}</div>`:''}</div></main>
  <footer class="dock"><div class="in">${study.showing
    ?`<div class="rates">${[[1,'Errei'],[2,'Difícil'],[3,'Bom'],[4,'Fácil']].map(([g,l])=>`<button class="rate r${g}" data-a="rate" data-g="${g}">${l}<small data-pv="${g}">${pv(g)}</small></button>`).join('')}</div>`
    :`<button class="btn primary big" data-a="show">Mostrar resposta</button>`}</div></footer></div>`;
}

function render(){
  if(!ready){app.innerHTML='';return;}
  const h=location.hash.replace(/^#\/?/,'').split('/').filter(Boolean);
  let html=null;
  if(h[0]==='study')html=viewStudy(h);
  else if(h[0]==='m')html=viewSubject(h[1]);
  else if(h[0]==='d')html=viewDeck(h[1]);
  else if(h[0]==='revisoes')html=viewAgenda();
  else if(h[0]==='estatisticas')html=viewStats();
  else if(h[0]==='lixeira')html=viewTrash();
  else html=viewHome();
  if(html===null){location.hash='#/';return;}
  app.innerHTML=html;
}
async function rate(g){
  const c=S.cards.find(x=>x.id===study.cardId);
  if(!c||!study.showing||study.busy)return;
  study.busy=true;
  try{
    const r=await api('POST','/api/cards/'+c.id+'/review',{rating:g});
    Object.assign(c,r.card);S.revlog.push(r.log);
    study.cardId=null;study.showing=false;study.pv=null;study.done++;study.lastRateAt=Date.now();
    render();window.scrollTo(0,0);
  }finally{study.busy=false;}
}
async function showAnswer(){
  if(study.showing||!study.cardId||study.busy||study.flipping)return;
  const id=study.cardId,key=study.key;
  // mostra a resposta na hora; os intervalos dos botões chegam logo depois (até lá, "…")
  const pvReq=api('GET','/api/cards/'+id+'/preview').catch(()=>null);
  // o card "vira": metade da animação aqui (some de lado), a outra metade ao desenhar o verso
  const el=$('.flash');
  if(el&&motionOK()){
    study.flipping=true;el.classList.add('flip-out');
    await wait(175);study.flipping=false;
    if(study.cardId!==id||study.key!==key||location.hash!==key)return; // saiu da tela no meio
    study.flip=true;
  }
  study.showing=true;study.pv=null;render();
  const pv=await pvReq; // sem prévia, os botões continuam funcionando
  if(pv&&study.cardId===id&&study.showing){
    study.pv=pv;
    // atualiza só os intervalos, sem redesenhar (não corta a animação)
    const btns=document.querySelectorAll('[data-pv]');
    if(btns.length)btns.forEach(b=>{const g=b.dataset.pv;if(pv[g]!=null)b.textContent=fmtIvl(pv[g]);});
    else render();
  }
}

// ---------- eventos ----------
function curHash(){return location.hash.replace(/^#\/?/,'').split('/').filter(Boolean)}
app.addEventListener('click',async e=>{
  const img=e.target.closest('.cimg');
  if(img){const o=openModal(`<img class="lbimg" src="${esc(img.src)}" alt="">`);o.firstChild.style.cssText='background:none;padding:0;width:auto;max-width:96vw;text-align:center';o.addEventListener('click',()=>o.close());return;}
  const a=e.target.closest('[data-a]');
  if(a){
    const h=curHash();
    switch(a.dataset.a){
      case 'settings':openSettings();break;
      case 'backup-now':await exportBackupFlow();render();break;
      case 'done-backup':{if(a.disabled)break;a.disabled=true;const key=study.key;
        const ok=await exportBackupFlow();
        if(ok&&study.key===key)study.backedUp=true;
        render();break;}
      case 'backup-later':await BK.snoozeBackupReminder(3);await refreshBackupInfo();render();break;
      case 'show':await showAnswer();break;
      case 'rate':rate(+a.dataset.g);break;
      case 'new-subject':{const r=await nameModal({title:'Nova matéria',withColor:true,icon:null,folderId:null,exam:{examMode:false,examUntil:null},color:COLORS[S.subjects.length%COLORS.length]});
        if(r){const {pulledForward,...sub}=await api('POST','/api/subjects',r);S.subjects.push(sub);render();if(sub.examActive)toast('Modo prova ligado');}break;}
      case 'edit-subject':{const s=subjectOf(h[1]);if(!s)break;
        const r=await nameModal({title:'Editar matéria',name:s.name,color:s.color,icon:s.icon||null,withColor:true,folderId:s.folderId||null,paused:!!s.paused,exam:{examMode:s.examActive,examUntil:s.examUntil},onDelete:()=>removeSubject(s)});
        if(r){
          // pausar (ou ir para uma pasta pausada) desliga o Modo prova: avisa antes
          const f=r.folderId!==undefined?folderOf(r.folderId):subjFolder(s);
          if(r.examMode&&!F.subjectActive({paused:r.paused??s.paused},f)&&!await askConfirm('Pausar desliga o Modo prova desta matéria.','Pausar'))break;
          const was=s.examActive,{pulledForward:n=0,examOff,reactivated,...sub}=await api('PUT','/api/subjects/'+s.id,r);Object.assign(s,sub);
          if(n)await loadState(); // os cards antecipados entram na fila e nos contadores de hoje
          render();
          if(reactivated)reactivatedToast('subject',s.id,s.name,reactivated.overdue);
          else if(examOff)toast('Matéria pausada; o Modo prova foi desligado');
          else if(sub.examActive&&!was)toast(n?`Modo prova ligado: ${n} ${n===1?'card volta':'cards voltam'} hoje`:'Modo prova ligado');
        }break;}
      case 'subject-resume':{const s=subjectOf(a.dataset.id);if(!s)break;
        const {reactivated,...sub}=await api('PUT','/api/subjects/'+s.id,{name:s.name,color:s.color,paused:false});Object.assign(s,sub);render();
        if(reactivated)reactivatedToast('subject',s.id,s.name,reactivated.overdue);break;}
      case 'new-folder':{const r=await nameModal({title:'Nova pasta',maxLen:80});
        if(r){const f=await api('POST','/api/folders',{name:r.name});S.folders.push(f);setFolderOpen(f.id,true);render();toast('Pasta criada');}break;}
      case 'fold-toggle':{const id=a.dataset.id,on=a.getAttribute('aria-expanded')!=='true';
        a.setAttribute('aria-expanded',String(on));const body=document.getElementById('fold-'+id);if(body)body.hidden=!on;setFolderOpen(id,on);break;}
      case 'folder-menu':{const f=folderOf(a.dataset.id);if(f)await folderMenu(f);break;}
      case 'folder-resume':{const f=folderOf(a.dataset.id);if(f)await setFolderPaused(f,false);break;}
      case 'new-deck':{const r=await nameModal({title:'Novo baralho'});
        if(r){S.decks.push(await api('POST','/api/decks',{subjectId:h[1],name:r.name}));render();}break;}
      case 'edit-deck':{const d=deckOf(h[1]);if(!d)break;
        const r=await nameModal({title:'Editar baralho',name:d.name,onDelete:()=>removeDeck(d)});
        if(r){Object.assign(d,await api('PUT','/api/decks/'+d.id,{name:r.name}));render();}break;}
      case 'del-subject':{const s=subjectOf(a.dataset.id);if(s)await removeSubject(s);break;}
      case 'del-deck':{const d=deckOf(a.dataset.id);if(d)await removeDeck(d);break;}
      case 'trash-restore':await trashRestore(a.dataset.id);break;
      case 'trash-purge':await trashPurge(a.dataset.id);break;
      case 'trash-empty':await trashEmpty();break;
      case 'del-card':{const c=S.cards.find(x=>x.id===a.dataset.id);if(c)await removeCard(c);break;}
      case 'new-card':openCardEditor(h[1],null);break;
      case 'edit-card':{const c=S.cards.find(x=>x.id===a.dataset.id);if(c)openCardEditor(c.deckId,c);break;}
      case 'agenda-day':{const d=+a.dataset.d;agenda.day=agenda.day===d?null:d;agenda.limit=100;render();break;}
      case 'agenda-more':agenda.limit+=100;render();break;
    }
    return;
  }
  const link=e.target.closest('[data-href]');
  if(link)location.hash=link.dataset.href;
});
app.addEventListener('change',e=>{
  if(e.target.id==='st-subj'){stats.subject=e.target.value;render();}
  if(e.target.id==='ag-subj'){agenda.subject=e.target.value;agenda.day=null;agenda.limit=100;render();}
});
app.addEventListener('input',e=>{
  if(e.target.id==='q'){const h=curHash();$('#cards').innerHTML=cardRows(h[1],e.target.value);}
});
function deleteDeck(id){
  S.cards=S.cards.filter(c=>c.deckId!==id);
  S.revlog=S.revlog.filter(r=>r.deckId!==id);
  S.decks=S.decks.filter(d=>d.id!==id);
}
function deleteSubject(id){
  S.decks.filter(d=>d.subjectId===id).forEach(d=>deleteDeck(d.id));
  S.subjects=S.subjects.filter(s=>s.id!==id);
  location.hash='#/';render();
}
document.addEventListener('keydown',e=>{
  const h=curHash();
  if(h[0]!=='study'||document.querySelector('.ovl')||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
  if(e.key===' '||e.key==='Enter'){e.preventDefault();if(!study.showing)showAnswer();else rate(3);}
  else if(study.showing&&'1234'.includes(e.key)&&e.key)rate(+e.key);
});
window.addEventListener('hashchange',()=>{stopCelebration();window.scrollTo(0,0);if(curHash()[0]==='lixeira')trash.data=null;render();});

// ---------- início ----------
(async function init(){
  syncThemeColor();
  try{F=await filasP;await loadState();}
  catch(e){console.error(e);ready=true;app.innerHTML=`<main class="wrap" style="padding-top:40px">${emptyBox('alert','Não consegui abrir seus dados','Este navegador não deixou o Lembra guardar dados (por exemplo, numa janela anônima). Abra numa janela normal do Safari ou do Chrome.')}</main>`;return;}
  try{BK=await backupP;await refreshBackupInfo();}catch(e){console.error(e);}
  try{MSG=await msgP;}catch(e){console.error(e);}
  try{FX=await fxP;}catch(e){console.error(e);}
  ready=true;render();
  // lixeira: apaga de vez o que passou de 30 dias (ao abrir e a cada hora); as URLs das imagens são revogadas pelo aviso
  const purge=()=>local.then(L=>L.purgeExpiredTrash()).then(r=>{if(r.removed){trash.data=null;if(curHash()[0]==='lixeira')render();}}).catch(e=>console.error(e));
  purge();setInterval(purge,3600e3);
})();
})();
