pdfjsLib.GlobalWorkerOptions.workerSrc='codigo/pdf.worker.min.js';
const $=id=>document.getElementById(id), enc=encodeURIComponent;
const esc=s=>s.replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));
const num=n=>n.toLocaleString('pt-BR'), plural=(n,a,b)=>num(n)+' '+(n===1?a:b);
const guardados=(k,v)=>{ try{ if(v===undefined) return JSON.parse(localStorage.getItem(k)||'{}'); localStorage.setItem(k,JSON.stringify(v)); }catch(e){ return {}; } };

/* ---------- estado ---------- */
const S=Object.assign({livro:'',ci:0,pi:-1,letra:17,pagina:true,noite:false,perto:0,onde:'texto',ordem:'perto',juntar:false,fora:[],escopo:'livros',fechadas:['cartas','review']},guardados('asep'));
delete S.junta;                                            // nome antigo: vinha ligado sem a pessoa escolher
const save=()=>guardados('asep',S);
let LIB=[];                                                // {id, sha, md, chapters, itens}
let B=null;                                                // livro aberto
let R=null;                                                // {b, todos, vistos:[resultado], livro:'', sel:-1} da busca atual
/* seções da biblioteca: o nome do arquivo diz em qual gaveta ele entra; o que não for das outras é livro */
const SECOES=[['livros','Livros'],['cartas','Cartas e manuscritos',/^(Cartas e Manuscritos|Letters and Manuscripts|The Ellen G\. White Letters|Manuscript Releases?\b|The Remnant Church; Its)/i],['review','Review and Herald',/Review and Herald/i]];
const secaoDe=id=>(SECOES.find(s=>s[2]&&s[2].test(id))||SECOES[0])[0];
const secoesCom=()=>SECOES.filter(s=>LIB.some(b=>secaoDe(b.id)===s[0]));
const livroDe=id=>LIB.find(b=>b.id===id);
const rotulo=c=>(c.n?(c.seq?c.n+'. ':'Cap. '+c.n+' - '):'')+c.title;
const referencia=(id,ci,pi)=>{ const c=livroDe(id).chapters[ci], p=c.paras[pi]; return id+', '+(c.n?'cap. '+c.n:c.title)+(p&&S.pagina&&p.p?', p. '+p.p:p?', § '+(pi+1):''); };
let tAviso; function aviso(t){ $('aviso').textContent=t; $('aviso').classList.add('on'); clearTimeout(tAviso); tAviso=setTimeout(()=>$('aviso').classList.remove('on'),2200); }
const erroDe=e=>!e?'o navegador não deixou guardar os dados.':e.name==='QuotaExceededError'?'o navegador ficou sem espaço para guardar os livros.':e.message;

/* ---------- biblioteca ---------- */
async function listar(){
  const antes=new Map(LIB.map(b=>[b.id,b]));
  LIB=(await ARMAZEM.todos()).map(x=>{ const a=antes.get(x.id); return a&&a.md===x.md?Object.assign(a,{sha:x.sha}):{id:x.id,sha:x.sha,md:x.md,chapters:null,itens:null}; }).sort((a,b)=>a.id.localeCompare(b.id,'pt-BR',{numeric:true}));
  S.fora=S.fora.filter(id=>livroDe(id));
}
function abrir(b){                                         // Markdown -> capítulos
  if(!b.chapters) b.chapters=mdParaLivro(b.md).chapters;
  return b;
}
function itens(b){
  if(!b.itens){ b.itens=[]; abrir(b).chapters.forEach((c,ci)=>c.paras.forEach((p,pi)=>b.itens.push({b:b.id,ci,pi,t:p.t,k:semAcento(p.t)}))); }
  return b.itens;
}
const respira=()=>new Promise(r=>setTimeout(r));
let preparo=null;
function preparar(){                                       // lê os livros aos poucos, sem travar a tela
  return preparo||(preparo=(async()=>{ let t=performance.now(); for(const b of LIB){ if(b.itens) continue; itens(b); if(performance.now()-t>40){ await respira(); t=performance.now(); } } })().finally(()=>{ preparo=null; }));
}

/* ---------- painéis ---------- */
let aba='cap';
function mostraAba(a){
  aba=a; const r=a==='res';
  $('aRes').setAttribute('aria-selected',r); $('aCap').setAttribute('aria-selected',!r);
  $('resultados').hidden=!r; $('resBarra').hidden=!r||!R; $('capitulos').hidden=$('capFind').hidden=r; if(LIB.length) pintaLivros();
}
const vista=v=>{ $('app').dataset.vista=v; document.querySelectorAll('#vistas button').forEach(b=>b.classList.toggle('on',b.dataset.v===v)); };
function pintaLivros(){
  const g=$('livros'), q=semAcento($('fLivro').value.trim()), conta=new Map(); g.innerHTML='';
  if(R) for(const r of R.todos) conta.set(r.x.b,(conta.get(r.x.b)||0)+1);
  const linha=(id,nome,n,on)=>{ const d=document.createElement('button'); d.className='livro'+(on?' on':'')+(R&&!n?' zero':''); d.innerHTML=`<span>${esc(nome)}</span>${R?`<i>${n?num(n):''}</i>`:''}`; d.onclick=()=>escolheLivro(id); g.append(d); };
  if(R&&!q) linha('',secoesCom().length>1?'Todos os resultados':'Todos os livros',R.todos.length,aba==='res'&&!R.livro);
  const l=LIB.filter(b=>!q||semAcento(b.id).includes(q)); if(R) l.sort((a,b)=>!!conta.get(b.id)-!!conta.get(a.id));
  const gavetas=secoesCom().length>1;
  for(const [s,nome] of SECOES){
    const d=l.filter(b=>secaoDe(b.id)===s); if(!d.length) continue; const aberta=!gavetas||!!q||!S.fechadas.includes(s);
    if(gavetas){
      const n=R?d.reduce((a,b)=>a+(conta.get(b.id)||0),0):d.length, c=document.createElement('button'); c.className='gaveta'; c.dataset.s=s; c.setAttribute('aria-expanded',aberta);
      c.innerHTML=`<svg><use href="#i-prox"/></svg><span>${nome}</span><i>${n?num(n):''}</i>`;
      c.onclick=()=>{ S.fechadas=S.fechadas.includes(s)?S.fechadas.filter(x=>x!==s):[...S.fechadas,s]; save(); pintaLivros(); g.querySelector(`.gaveta[data-s="${s}"]`)?.focus(); }; g.append(c);
    }
    if(aberta) for(const b of d) linha(b.id,b.id,conta.get(b.id)||0,R&&aba==='res'?R.livro===b.id:B===b);
  }
  if(!l.length) g.insertAdjacentHTML('beforeend','<p class="vazio">Nenhum livro encontrado</p>');
}
/* com busca feita, o livro filtra os resultados; sem busca, abre o livro */
function escolheLivro(id){
  if(R&&(!id||aba==='res')){ R.livro=R.livro===id?'':id; pintaLivros(); pintaResultados(); mostraAba('res'); vista('lista'); return; }
  const b=livroDe(id); if(!b) return;
  abreTexto(b,Math.max(0,abrir(b).chapters.findIndex(c=>c.n===1)),-1); mostraAba('cap'); vista('lista');
}
function pintaCapitulos(){
  const g=$('capitulos'), q=semAcento($('fCap').value.trim()); g.innerHTML=''; if(!B) return;
  B.chapters.forEach((c,i)=>{ if(q&&!semAcento(rotulo(c)).includes(q)) return; const d=document.createElement('button'); d.className='cap'+(i===S.ci?' on':''); d.innerHTML=`<i>${c.n||''}</i><span>${esc(c.title)}</span>`; d.onclick=()=>{ abreTexto(B,i,-1); vista('texto'); }; g.append(d); });
  if(!g.children.length) g.innerHTML='<p class="vazio">Nenhum capítulo encontrado</p>';
}
function comMarcas(t,ps,i=0,f=t.length){
  let h='', c=i; for(const p of ps){ if(p.i<c||p.f>f) continue; h+=esc(t.slice(c,p.i))+'<mark>'+esc(t.slice(p.i,p.f))+'</mark>'; c=p.f; } return h+esc(t.slice(c,f));
}
/* abre o capítulo inteiro, com o parágrafo escolhido em destaque e as palavras da busca marcadas */
function abreTexto(b,ci,pi){
  const mudou=B!==b||S.ci!==ci||!$('texto').children.length||$('texto').dataset.busca!==String(R?R.id:'');
  B=abrir(b); S.livro=b.id; S.ci=ci; S.pi=pi; const c=B.chapters[ci], g=$('texto');
  if(mudou){
    $('onde').textContent=''; $('onde').insertAdjacentHTML('beforeend',`<b>${esc(b.id)}</b><small>${esc(rotulo(c))}</small>`); $('onde').title=b.id+' - '+rotulo(c);
    g.innerHTML=''; g.dataset.busca=R?R.id:'';
    const achados=new Map(R&&R.onde==='texto'?buscar({...R.b,nao:[],perto:0},itens(b).filter(x=>x.ci===ci)).map(r=>[r.x.pi,r.ps]):[]);
    c.paras.forEach((p,i)=>{ const d=document.createElement('p'); if(p.h) d.className='h'; d.dataset.i=i; d.innerHTML=comMarcas(p.t,achados.get(i)||[]); d.onclick=()=>{ if(!String(getSelection())) marca(i); }; g.append(d); });
  }
  marca(pi,true); pintaCapitulos();
}
function marca(pi,rola){
  S.pi=pi; const g=$('texto'); g.querySelectorAll('p.on').forEach(p=>p.classList.remove('on'));
  const p=pi>=0&&g.querySelector(`p[data-i="${pi}"]`); if(p) p.classList.add('on');
  $('bCopiar').hidden=!p;
  if(rola){ if(p){ vista('texto'); p.scrollIntoView({block:'center'}); } else g.scrollTop=0; }
  save();
}

/* ---------- busca ---------- */
let pedido=0;
const escopo=()=>secoesCom().some(s=>s[0]===S.escopo)&&secoesCom().length>1?S.escopo:'tudo';
const escolhidos=()=>{ const e=escopo(); return LIB.filter(b=>!S.fora.includes(b.id)&&(e==='tudo'||secaoDe(b.id)===e)); };
/* "Buscar em" na barra: aparece quando há mais de uma seção */
function pintaEscopo(){
  const c=secoesCom(), s=$('escopo'); s.hidden=c.length<2; s.innerHTML=''; if(c.length<2) return;
  for(const [v,n] of c) s.add(new Option('Só '+(v==='review'?n:n.toLowerCase()),v)); s.add(new Option('Tudo','tudo')); s.value=S.escopo==='tudo'?'tudo':escopo();
}
async function fazBusca(rolar=true){
  const q=$('q').value.trim(), b=lerBusca(q), meu=++pedido; $('bLimpa').hidden=!$('q').value;
  try{ history.replaceState(null,'',q?'#busca='+enc(q):location.pathname+location.search); }catch(e){}
  if(!b.grupos.length){ R=null; mostraAba('cap'); pintaLivros(); if(B) abreTexto(B,S.ci,S.pi); vista('lista'); if(b.nao.length) aviso('Escreva também uma palavra para buscar'); return; }
  if(S.perto&&!b.perto) b.perto=S.perto;
  mostraAba('res'); vista('lista'); $('resBarra').hidden=false; $('bExportar').hidden=true; $('resInfo').textContent='Buscando…'; $('resultados').innerHTML='';
  await respira(); await preparar(); if(meu!==pedido) return;
  const r=[]; let t=performance.now();
  for(const l of escolhidos()){                            // livro a livro, para a tela não travar
    const base=S.onde==='titulos'?abrir(l).chapters.map((c,ci)=>({b:l.id,ci,pi:-1,t:rotulo(c),k:semAcento(rotulo(c))})):itens(l);
    for(const x of buscar(b,base)) r.push(x);
    if(performance.now()-t>60){ await respira(); if(meu!==pedido) return; t=performance.now(); }
  }
  let todos=r; const cp=S.onde==='texto'&&S.juntar?new Map():null;
  if(cp) todos=r.filter(x=>{ x.iguais=[]; const k=digital(x); if(!k) return true; const p=cp.get(k); if(p&&p.x.b!==x.x.b){ p.iguais.push(x); return false; } if(!p) cp.set(k,x); return true; });
  if(S.ordem==='perto') todos=todos.map((x,i)=>[x,i]).sort((a,c)=>a[0].peso-c[0].peso||a[1]-c[1]).map(x=>x[0]);
  R={id:meu,q,b,todos,total:r.length,junto:!!cp,onde:S.onde,livro:'',vistos:[],sel:-1};
  pintaLivros(); pintaResultados(); if(rolar&&matchMedia('(min-width:861px)').matches) $('resultados').focus({preventScroll:true});
}
const POR_VEZ=100;
function pintaResultados(){
  const g=$('resultados'); g.innerHTML=''; g.scrollTop=0; R.vistos=R.livro?R.todos.filter(r=>r.x.b===R.livro):R.todos; R.sel=-1;
  const n=R.vistos.length, nl=new Set(R.vistos.map(r=>r.x.b)).size, rep=R.livro?0:R.total-R.todos.length;
  $('resInfo').innerHTML=n?`<b>${plural(n,'resultado','resultados')}</b>${R.livro?'':' em '+(secoesCom().length>1?plural(nl,'título','títulos'):plural(nl,'livro','livros'))}${rep?' · '+plural(rep,'repetido junto','repetidos juntos'):''}`:'<b>Nenhum resultado</b>'; $('bExportar').hidden=!n;
  $('resBarra').hidden=false;
  if(!n){ const d=[]; if(R.livro) d.push(['Ver em todos os livros',()=>{ R.livro=''; pintaLivros(); pintaResultados(); }]); if(escopo()!=='tudo') d.push(['Buscar também em '+secoesCom().filter(s=>s[0]!==escopo()).map(s=>s[1]).join(' e '),()=>{ S.escopo='tudo'; save(); contaFiltros(); fazBusca(); }]); if(S.fora.length||S.perto||S.onde!=='texto') d.push(['Tirar os filtros',()=>{ zeraFiltros(); fazBusca(); }]); for(const [t,f] of d){ const b=document.createElement('button'); b.className='mais'; b.textContent=t; b.onclick=f; g.append(b); } return; }
  maisResultados();
}
function maisResultados(){
  const g=$('resultados'), de=g.querySelectorAll('.res').length; g.querySelector('.mais')?.remove();
  R.vistos.slice(de,de+POR_VEZ).forEach((r,k)=>{
    const d=document.createElement('article'), c=livroDe(r.x.b).chapters[r.x.ci], p=r.x.pi>=0?c.paras[r.x.pi]:null; d.className='res'; d.dataset.n=de+k; d.tabIndex=0;
    const t=r.x.t, partes=r.x.pi<0?[{i:0,f:t.length}]:recortes(r);
    d.innerHTML=`<small><b>${esc(r.x.b)}</b> · ${esc(p?rotulo(c):'Capítulo')}${p&&p.p?' · p. '+esc(p.p):''}</small><p>${partes.map((x,i,l)=>(x.i?'…':'')+comMarcas(t,r.ps,x.i,x.f)+(i===l.length-1&&x.f<t.length?'…':'')).join(' ')}</p>`;
    if(r.iguais&&r.iguais.length){
      const b=document.createElement('button'); b.className='iguais'; b.textContent='Também em '+plural(new Set(r.iguais.map(x=>x.x.b)).size,'livro','livros');
      b.onclick=e=>{ e.stopPropagation(); const u=document.createElement('div'); u.className='outros'; r.iguais.forEach(x=>{ const l=document.createElement('button'); l.textContent=referencia(x.x.b,x.x.ci,x.x.pi); l.onclick=v=>{ v.stopPropagation(); abreTexto(livroDe(x.x.b),x.x.ci,x.x.pi); }; u.append(l); }); b.replaceWith(u); };
      d.append(b);
    }
    d.onclick=()=>{ if(!String(getSelection())) vaiPara(de+k); }; d.onkeydown=e=>{ if(e.target===d&&(e.key==='Enter'||e.key===' ')){ e.preventDefault(); vaiPara(de+k); } };
    g.append(d);
  });
  const falta=R.vistos.length-de-POR_VEZ; if(falta>0){ const m=document.createElement('button'); m.className='mais'; m.textContent='Mostrar mais ('+num(falta)+')'; m.onclick=maisResultados; g.append(m); }
}
function vaiPara(n){
  const r=R.vistos[n]; if(!r) return; while(n>=$('resultados').querySelectorAll('.res').length&&$('resultados').querySelector('.mais')) maisResultados();
  R.sel=n; $('resultados').querySelectorAll('.res.on').forEach(d=>d.classList.remove('on')); const d=$('resultados').querySelector(`.res[data-n="${n}"]`); if(d){ d.classList.add('on'); d.scrollIntoView({block:'nearest'}); }
  abreTexto(livroDe(r.x.b),r.x.ci,r.x.pi); if(r.x.pi<0) vista('texto');
}
/* Anterior e Próximo: entre os resultados quando há busca; entre os parágrafos quando não há */
function anda(d){
  if(R&&aba==='res'){ if(R.vistos.length) vaiPara(Math.max(0,Math.min(R.vistos.length-1,R.sel+d))); return; }
  if(!B) return; let ci=S.ci, pi=S.pi+d;
  if(pi>=B.chapters[ci].paras.length){ if(ci>=B.chapters.length-1) return; ci++; pi=0; }
  if(pi<0){ if(!ci){ if(S.pi<0) return; pi=0; } else{ ci--; pi=B.chapters[ci].paras.length-1; } }
  abreTexto(B,ci,pi);
}

/* ---------- filtros ---------- */
const CONFLITO=['Patriarcas e Profetas','Profetas e Reis','O Desejado de Todas as Nações','Atos dos Apóstolos','O Grande Conflito'];
const DEVOCIONAIS=['A Fé Pela Qual Eu Vivo','A Maravilhosa Graça de Deus','Cristo Triunfante','E Recebereis Poder','Este Dia com Deus','Exaltai-o','Filhos e Filhas de Deus','Jesus, Meu Modelo','Maranata - O Senhor Vem!','Minha Consagração Hoje','Nos Lugares Celestiais','Nossa Alta Vocação','O Cuidado de Deus','Olhando Para O Alto','Para Conhecê-lo','Refletindo a Cristo'].map(semAcento);
const GRUPOS=[['Série Conflito',id=>CONFLITO.includes(id)],['Testemunhos para a Igreja',id=>/^Testemunhos para a Igreja/.test(id)],['Mensagens Escolhidas',id=>/^Mensagens Escolhidas/.test(id)],['Conselhos',id=>/^Conselhos/.test(id)],['Devocionais',id=>DEVOCIONAIS.includes(semAcento(id))]];
const caixas=()=>[...$('xLivros').querySelectorAll('input')];
function contaFiltros(){ const n=!!S.perto+(S.onde!=='texto')+!!S.fora.length; $('nFiltros').hidden=!n; $('nFiltros').textContent=n; pintaEscopo(); const v=secoesCom().length>1; $('q').placeholder=S.fora.length?'Buscar em '+plural(escolhidos().length,v?'título':'livro',v?'títulos':'livros'):v?'Buscar':'Buscar em todos os livros'; }
function zeraFiltros(){ S.perto=0; S.onde='texto'; S.ordem='perto'; S.juntar=false; S.fora=[]; save(); contaFiltros(); }
function pintaGrupos(){
  const g=$('grupos'), c=caixas(), nomes=c.map(x=>x.value); g.innerHTML='';
  const chip=(t,ids)=>{ const b=document.createElement('button'), on=c.every(x=>x.checked===ids.includes(x.value)); b.type='button'; b.className='chip'+(on?' on':''); b.setAttribute('aria-pressed',on); b.textContent=t; b.onclick=()=>{ c.forEach(x=>{ x.checked=ids.includes(x.value); }); pintaGrupos(); }; g.append(b); };
  chip('Todos',nomes); for(const [t,f] of GRUPOS){ const ids=nomes.filter(f); if(ids.length>1&&ids.length<nomes.length) chip(t,ids); }
  const n=document.createElement('button'); n.type='button'; n.className='chip'; n.textContent='Nenhum'; n.onclick=()=>{ c.forEach(x=>{ x.checked=false; }); pintaGrupos(); }; g.append(n);
}
/* separa o que já está escrito na barra para preencher os campos; o que não couber num campo fica em "Todas as palavras" */
function separa(q){
  const o={todas:[],frase:'',uma:[],sem:[],comeco:[],cita:''}; let s=' '+q.replace(/[“”„«»]/g,'"')+' ';
  if(/ (OU|OR|\|) /.test(s)&&(/"/.test(s)||citacoes(minusculas(s)).length)){ o.todas=[s.trim()]; return o; }
  s=s.replace(/ ~(\d{1,3})(?= )/g,(m,n)=>{ o.perto=+n; return ''; });
  s=s.replace(/ (-?)"([^"]*)"(?= )/g,(m,neg,t)=>{ if(neg){ o.sem.push('"'+t+'"'); return ''; } if(!o.frase){ o.frase=t; return ''; } return m; });
  s=s.replace(/ ([^\s"]+(?: (?:OU|OR|\|) [^\s"]+)+)(?= )/,(m,t)=>{ if(citacoes(minusculas(t)).length) return m; o.uma=t.split(/ (?:OU|OR|\|) /); return ''; });
  const c=citacoes(minusculas(s))[0]; if(c&&!/ (OU|OR|\|) /.test(s)&&s[c.i-1]!=='-'){ o.cita=s.slice(c.i,c.f).trim(); s=s.slice(0,c.i)+s.slice(c.f); }
  for(const w of s.trim().split(/\s+/)) if(w) (w[0]==='-'&&w.length>1?o.sem.push(w.slice(1)):/^[\p{L}\p{N}]{2,}\*$/u.test(w)?o.comeco.push(w.slice(0,-1)):o.todas.push(w));
  return o;
}
function abreFiltros(){
  const o=separa($('q').value); $('xTodas').value=o.todas.join(' '); $('xFrase').value=o.frase; $('xUma').value=o.uma.join(' '); $('xSem').value=o.sem.join(' '); $('xComeco').value=o.comeco.join(' '); $('xCita').value=o.cita;
  const p=o.perto||S.perto, sel=$('xPerto'); if(![...sel.options].some(x=>+x.value===p)) sel.add(new Option('Até '+plural(p,'palavra','palavras'),p)); sel.value=p;
  $('xOnde').value=S.onde; $('xOrdem').value=S.ordem; $('xJunta').checked=S.juntar;
  $('xLivros').innerHTML=''; for(const b of LIB){ const l=document.createElement('label'); l.className='gl'; l.innerHTML='<input type="checkbox"><span></span>'; l.lastChild.textContent=b.id; const c=l.firstChild; c.value=b.id; c.checked=!S.fora.includes(b.id); c.onchange=pintaGrupos; $('xLivros').append(l); }
  pintaGrupos(); abreModal('filtros'); $('xTodas').focus();
}
const partes=s=>s.match(/"[^"]*"|\S+/g)||[];
$('fForm').onsubmit=e=>{
  e.preventDefault(); const c=caixas(), v=id=>$(id).value.trim();
  if(!c.some(x=>x.checked)){ aviso('Escolha pelo menos um livro'); return; }
  $('q').value=[v('xTodas'),v('xFrase')&&'"'+v('xFrase').replace(/"/g,'')+'"',partes(v('xUma')).filter(w=>!/^(OU|OR|\|)$/.test(w)).join(' OU '),...partes(v('xComeco')).map(w=>w.replace(/\*+$/,'')+'*'),v('xCita'),...partes(v('xSem')).map(w=>'-'+w.replace(/^-/,''))].filter(Boolean).join(' ');
  S.perto=+$('xPerto').value; S.onde=$('xOnde').value; S.ordem=$('xOrdem').value; S.juntar=$('xJunta').checked; S.fora=c.filter(x=>!x.checked).map(x=>x.value); save(); contaFiltros(); fechaModais(); fazBusca();
};
$('bZera').onclick=()=>{ ['xTodas','xFrase','xUma','xSem','xComeco','xCita'].forEach(id=>{ $(id).value=''; }); $('xPerto').value='0'; $('xOnde').value='texto'; $('xOrdem').value='perto'; $('xJunta').checked=false; caixas().forEach(x=>{ x.checked=true; }); pintaGrupos(); };

/* ---------- copiar e planilha ---------- */
$('bCopiar').onclick=async()=>{
  const p=B&&B.chapters[S.ci].paras[S.pi]; if(!p) return; const sel=String(getSelection()).trim(), dentro=sel&&$('texto').contains(getSelection().anchorNode);
  const t='“'+(dentro?sel:p.t).replace(/^[“"]|[”"]$/g,'')+'” ('+referencia(B.id,S.ci,S.pi)+')';
  try{ await navigator.clipboard.writeText(t); aviso('Trecho copiado com a referência'); }catch(e){ aviso('O navegador não deixou copiar'); }
};
$('bExportar').onclick=()=>{
  const cel=v=>{ v=String(v??''); if(/^[=+\-@\t]/.test(v)) v="'"+v; return /[;"\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v; };
  const l=[['Livro','Capítulo','Página','Parágrafo','Texto',...(R.junto?['Também em']:[])]];
  for(const r of R.vistos){ const c=livroDe(r.x.b).chapters[r.x.ci], p=r.x.pi>=0?c.paras[r.x.pi]:null; l.push([r.x.b,rotulo(c),p?p.p:'',p?r.x.pi+1:'',p?p.t:'',...(R.junto?[r.iguais.map(x=>referencia(x.x.b,x.x.ci,x.x.pi)).join(' | ')]:[])]); }
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob(['\uFEFF'+l.map(x=>x.map(cel).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'})); a.download='Busca - '+(R.q.replace(/[<>:"\/\\|?*\x00-\x1f]/g,' ').replace(/\s+/g,' ').trim().slice(0,80)||'resultados')+'.csv'; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};

/* ---------- janelas ---------- */
const MODAIS={filtros:'bFiltros',cfg:'bConfig',ger:null};
function abreModal(id){ fechaModais(); $(id).style.display='block'; if(MODAIS[id]){ $(MODAIS[id]).classList.add('aberto'); $(MODAIS[id]).setAttribute('aria-expanded','true'); } }
function fechaModais(){ for(const [m,b] of Object.entries(MODAIS)){ $(m).style.display='none'; if(b){ $(b).classList.remove('aberto'); $(b).setAttribute('aria-expanded','false'); } } }
document.querySelectorAll('.fundo-modal').forEach(m=>{ m.addEventListener('mousedown',e=>{ if(e.target===m) fechaModais(); }); m.querySelector('[data-fecha]').onclick=fechaModais; });
$('bFiltros').onclick=()=>LIB.length&&abreFiltros(); $('bConfig').onclick=()=>abreModal('cfg');
const letra=()=>document.documentElement.style.setProperty('--letra',S.letra+'px');
$('letra').oninput=e=>{ S.letra=+e.target.value; letra(); save(); };
$('pagina').onchange=e=>{ S.pagina=e.target.checked; save(); };
$('noite').onchange=e=>{ S.noite=e.target.checked; document.documentElement.dataset.tema=S.noite?'noite':''; save(); };

/* ---------- gerenciar livros ---------- */
const marcados=new Set();
function pintaGer(){
  for(const id of [...marcados]) if(!livroDe(id)) marcados.delete(id);
  const g=$('gerLista'), q=semAcento($('gerBusca').value.trim()); g.innerHTML='';
  LIB.filter(b=>!q||semAcento(b.id).includes(q)).forEach(b=>{ const l=document.createElement('label'); l.className='gl'; l.innerHTML='<input type="checkbox"><span></span>'; l.lastChild.textContent=b.id; const c=l.firstChild; c.checked=marcados.has(b.id); c.onchange=()=>{ if(c.checked) marcados.add(b.id); else marcados.delete(b.id); contaGer(); }; g.append(l); });
  contaGer();
}
function contaGer(){ const n=marcados.size; $('gerInfo').textContent=n?plural(n,'livro marcado','livros marcados'):plural(LIB.length,'livro','livros'); $('bRem').disabled=!n; }
let deLa=[];
async function abreGer(){ marcados.clear(); $('gerBusca').value=''; pintaGer(); abreModal('ger'); deLa=(await ARMAZEM.doTransmissao()).filter(x=>!livroDe(x.id)); $('bTrazer').hidden=!deLa.length; $('bTrazer').textContent='Trazer '+plural(deLa.length,'livro','livros')+' do Transmissão EP'; }
$('bGer').onclick=abreGer; $('gerBusca').oninput=pintaGer; $('bAdd').onclick=()=>$('fileIn').click();
$('bTrazer').onclick=async()=>{ $('bTrazer').hidden=true; try{ for(const x of deLa) await ARMAZEM.salvar(x.id,x.md); }catch(e){ alert('Não consegui trazer todos os livros: '+erroDe(e)); } await mudouBiblioteca(); pintaGer(); };
const nomeLivro=f=>hifenSimples(f).replace(/\.(pdf|md)$/i,'').replace(/[<>:"\/\\|?*\x00-\x1f]/g,'_').replace(/^[ .]+|[ .]+$/g,'').slice(0,150)||'Livro', ehMd=n=>/\.md$/i.test(n);
async function transcrever(buf,nome,anda){
  const r=await parsePdfBook(buf,anda); if(!r.chapters.length) throw new Error('não encontrei texto neste PDF. Se ele for escaneado (imagem), precisa passar por OCR antes.');
  r.title=nome; return livroParaMd(r,nome+'.pdf');
}
function deMarkdown(txt,nome){ const r=mdParaLivro(txt); if(!r.chapters.length) throw new Error('o arquivo Markdown está vazio.'); r.title=nome; return livroParaMd(r,nome+'.md'); }
$('fileIn').onchange=async e=>{
  const files=[...e.target.files], ov=$('overlay'), erros=[]; e.target.value=''; let ultimo=null, trocar=null;
  const ids=new Map(); files.forEach(f=>{ const id=nomeLivro(f.name); if(!ids.has(id)||ehMd(f.name)) ids.set(id,f); });
  const ja=[...ids.keys()].filter(livroDe); if(ja.length) trocar=confirm((ja.length===1?'“'+ja[0]+'” já está':ja.length+' livros já estão')+' na biblioteca. Substituir pelos arquivos escolhidos?');
  let n=0; for(const [id,f] of ids){ n++;
    if(livroDe(id)&&!trocar) continue;
    try{ ov.style.display='flex'; $('ovMsg').textContent=`Lendo “${id}” (${n} de ${ids.size})…`; $('ovBar').value=0;
      const md=ehMd(f.name)?deMarkdown(await f.text(),id):await transcrever(new Uint8Array(await f.arrayBuffer()),id,v=>{ $('ovBar').value=v; });
      await ARMAZEM.salvar(id,md); const fd=guardados('asep-dispensados'); delete fd[id]; guardados('asep-dispensados',fd); ultimo=id;
    }catch(err){ erros.push(f.name+': '+erroDe(err)); }
  }
  ov.style.display='none'; if(ultimo) await mudouBiblioteca(ultimo); if($('ger').style.display==='block') pintaGer();
  if(erros.length) alert('Não consegui adicionar:\n\n'+erros.join('\n'));
};
$('bRem').onclick=async()=>{
  const l=[...marcados]; if(!l.length||!confirm('Remover deste navegador?\n\n'+l.join('\n'))) return;
  try{ for(const id of l){ await ARMAZEM.remover(id); const f=guardados('asep-dispensados'); f[id]=1; guardados('asep-dispensados',f); } }catch(e){ alert('Não consegui remover: '+erroDe(e)); }
  marcados.clear(); await mudouBiblioteca(); pintaGer();
};
async function mudouBiblioteca(abreEste){
  await listar(); preparo=null; const q=$('q').value.trim(); $('inicio')?.remove(); contaFiltros();
  if(!LIB.length){ B=null; R=null; $('texto').innerHTML=''; $('onde').textContent=''; $('capitulos').innerHTML=''; $('livros').innerHTML=''; semLivros(); return; }
  const b=livroDe(abreEste)||(B&&livroDe(B.id))||livroDe(S.livro)||LIB[0];
  if(b!==B){ const m=b.id===S.livro&&!abreEste; abrir(b); $('texto').innerHTML=''; abreTexto(b,m&&b.chapters[S.ci]?S.ci:Math.max(0,b.chapters.findIndex(c=>c.n===1)),-1); }
  if(q) await fazBusca(false); else{ R=null; mostraAba('cap'); pintaLivros(); }
  preparar();
}
function semLivros(){
  const d=document.createElement('div'); d.id='inicio';
  d.innerHTML=`<div><h1>Adicione os livros para começar</h1><ol><li>Baixe os PDFs na <a href="https://m.egwwritings.org/pt/folders/245" target="_blank" rel="noopener">página oficial dos livros de Ellen G. White</a>.</li><li>Clique em Adicionar livros e escolha um ou vários arquivos.</li></ol><button class="mini cheio"><svg><use href="#i-mais"/></svg>Adicionar livros</button><p>Os livros ficam guardados só neste navegador. Depois da primeira visita, o programa abre mesmo sem internet.</p></div>`;
  d.querySelector('button').onclick=()=>$('fileIn').click(); $('work').append(d);
}

/* ---------- PDFs e Markdowns da pasta livros do repositório: entram sozinhos para quem abre o site ---------- */
async function livrosDoSite(){
  const dono=(location.hostname.match(/^([^.]+)\.github\.io$/)||[])[1], repo=location.pathname.split('/')[1]; if(!dono||!repo) return false; let lista;
  try{
    const r=await fetch(`https://api.github.com/repos/${dono}/${repo}/contents/livros`,{signal:AbortSignal.timeout(6000)}); if(!r.ok) return false;
    const arqs=(await r.json()).filter(x=>x.type==='file'&&/\.(pdf|md)$/i.test(x.name)&&!/^(leia-me|readme)\.md$/i.test(x.name)).map(x=>({id:nomeLivro(x.name),arq:x.name,sha:x.sha}));
    lista=arqs.filter(x=>ehMd(x.arq)||!arqs.some(y=>y.id===x.id&&ehMd(y.arq)));      // com PDF e Markdown de mesmo nome, vale o Markdown
  }catch(e){ return false; }                               // sem internet: valem os que já estão guardados
  const tem=new Map(LIB.map(x=>[x.id,x.sha||''])), fora=guardados('asep-dispensados'), falhas=guardados('asep-falhas'), vazio=!LIB.length, ov=$('overlay'); let mudou=false;
  for(const [id,sha] of tem) if(sha&&!lista.some(x=>x.id===id)){ await ARMAZEM.remover(id); mudou=true; }
  const novos=lista.filter(x=>!fora[x.id]&&falhas[x.id]!==x.sha&&(!tem.has(x.id)||tem.get(x.id)&&tem.get(x.id)!==x.sha));
  for(const [i,x] of novos.entries()){
    if(vazio){ ov.style.display='flex'; $('ovMsg').textContent=`Preparando os livros (${i+1} de ${novos.length}): “${x.id}”…`; $('ovBar').value=0; }
    try{
      const r=await fetch('livros/'+enc(x.arq)); if(!r.ok) continue;      // enviado agora há pouco: entra na próxima visita
      const md=ehMd(x.arq)?deMarkdown(await r.text(),x.id):await transcrever(new Uint8Array(await r.arrayBuffer()),x.id,v=>{ $('ovBar').value=v; });
      await ARMAZEM.salvar(x.id,md,x.sha); mudou=true;
    }catch(e){ if(e instanceof TypeError) continue; falhas[x.id]=x.sha; guardados('asep-falhas',falhas); console.warn('arquivo da pasta livros não entrou: '+x.arq,e); }
  }
  ov.style.display='none'; return mudou;
}

/* ---------- comandos ---------- */
$('busca').onsubmit=e=>{ e.preventDefault(); if(LIB.length) fazBusca(); };
$('q').oninput=()=>{ $('bLimpa').hidden=!$('q').value; };
$('escopo').onchange=e=>{ S.escopo=e.target.value; save(); contaFiltros(); if($('q').value.trim()) fazBusca(); };
$('bLimpa').onclick=()=>{ $('q').value=''; fazBusca(); $('q').focus(); };
$('bPrev').onclick=()=>anda(-1); $('bNext').onclick=()=>anda(1);
$('aRes').onclick=()=>{ if(R) mostraAba('res'); else $('q').focus(); }; $('aCap').onclick=()=>{ mostraAba('cap'); pintaCapitulos(); $('capitulos').querySelector('.on')?.scrollIntoView({block:'nearest'}); };
$('fLivro').oninput=pintaLivros; $('fCap').oninput=pintaCapitulos;
document.querySelectorAll('#vistas button').forEach(b=>{ b.onclick=()=>vista(b.dataset.v); });
addEventListener('keydown',e=>{
  if(e.key==='Escape'){ fechaModais(); return; }
  if(e.ctrlKey||e.metaKey||e.altKey||/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)||Object.keys(MODAIS).some(m=>$(m).style.display==='block')) return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){ e.preventDefault(); anda(e.key==='ArrowRight'?1:-1); }
  if(e.key==='/'){ e.preventDefault(); $('q').focus(); $('q').select(); }
});
const doEndereco=()=>{ const m=/^#busca=(.+)$/.exec(location.hash); if(!m) return ''; try{ return decodeURIComponent(m[1]); }catch(e){ return ''; } };
addEventListener('hashchange',()=>{ const q=doEndereco(); if(q&&q!==$('q').value.trim()&&LIB.length){ $('q').value=q; fazBusca(); } });

(async()=>{
  letra(); $('letra').value=S.letra; $('pagina').checked=S.pagina; $('noite').checked=S.noite; $('q').value=doEndereco(); $('bLimpa').hidden=!$('q').value; mostraAba('cap'); vista('lista');
  try{
    await listar(); if(LIB.length) await mudouBiblioteca();
    if(await livrosDoSite()||!LIB.length) await mudouBiblioteca();
    if(matchMedia('(min-width:861px)').matches&&!R) $('q').focus();
  }catch(e){ alert('Não consegui abrir os livros guardados neste navegador: '+erroDe(e)); }
})();
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
