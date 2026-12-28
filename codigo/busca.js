/* Motor da busca. O que se pode escrever:
   esquecer pecado        parágrafos com as duas palavras, em qualquer ordem
   "esquecer é pecado"    a frase exata
   fé OU confiança        uma ou outra
   -trevas  -"dia mau"    sem essa palavra ou frase
   perdo*                 começo da palavra: perdoar, perdoou, perdoado
   graça fé ~10           as palavras a no máximo 10 palavras uma da outra
   João 3:16              parágrafos que citam o texto bíblico, também dentro de um intervalo (João 3:14-17)
   Maiúsculas não contam. Palavra sem acento encontra com e sem; com acento, só com o acento. */
const semAcento = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const minusculas = s => s.toLowerCase().replace(/ü/g,'u');      // mantém o tamanho do texto, para as posições baterem
const VARIANTES = {a:'aáàâãä',e:'eéèêë',i:'iíìîï',o:'oóòôõö',u:'uúùûü',c:'cç',n:'nñ'};
const LETRA='\\p{L}\\p{N}';
const padraoPalavra = p => semAcento(p)===p ? [...p].map(ch=>VARIANTES[ch]?'['+VARIANTES[ch]+']':ch).join('') : p;

/* ---------- livros da Bíblia ---------- */
const BIBLIA=[['Gênesis','genesis|gen|gn'],['Êxodo','exodo|exod|ex'],['Levítico','levitico|lev|lv'],['Números','numeros|num|nm'],['Deuteronômio','deuteronomio|deut|dt'],['Josué','josue|jos|js'],['Juízes','juizes|juiz|jz'],['Rute','rute|rt'],
 ['Samuel','samuel|sam|sm',2],['Reis','reis|rs',2],['Crônicas','cronicas|cron|cr',2],['Esdras','esdras|esd|ed'],['Neemias','neemias|nee|ne'],['Ester','ester|est|et'],['Jó','jó'],['Salmos','salmos|salmo|sal|sl'],['Provérbios','proverbios|prov|pv'],['Eclesiastes','eclesiastes|ecl|ec'],
 ['Cantares','cantares de salomao|cantico dos canticos|cantares|canticos|cant|ct'],['Isaías','isaias|isa|is'],['Jeremias','jeremias|jer|jr'],['Lamentações','lamentacoes|lam|lm'],['Ezequiel','ezequiel|ezeq|eze|ez'],['Daniel','daniel|dan|dn'],['Oseias','oseias|os'],['Joel','joel|jl'],['Amós','amos|am'],['Obadias','obadias|obad|ob'],
 ['Jonas','jonas|jn'],['Miqueias','miqueias|miq|mq'],['Naum','naum|na'],['Habacuque','habacuque|hab|hc'],['Sofonias','sofonias|sof|sf'],['Ageu','ageu|ag'],['Zacarias','zacarias|zac|zc'],['Malaquias','malaquias|mal|ml'],['Mateus','mateus|mat|mt'],['Marcos','marcos|mar|mc'],['Lucas','lucas|luc|lc'],
 ['João','joao|jo',1],['Atos','atos dos apostolos|atos|at'],['Romanos','romanos|rom|rm'],['Coríntios','corintios|cor|co',2],['Gálatas','galatas|gal|gl'],['Efésios','efesios|efes|ef'],['Filipenses','filipenses|filip|fil|fp'],['Colossenses','colossenses|colossences|col|cl'],['Tessalonicenses','tessalonicenses|tess|ts',2],
 ['Timóteo','timoteo|tim|tm',2],['Tito','tito|tt'],['Filemom','filemom|filem|fm'],['Hebreus','hebreus|heb|hb'],['Tiago','tiago|tia|tg'],['Pedro','pedro|ped|pe',2],['Judas','judas|jd'],['Apocalipse','apocalipse|apoc|ap']];
const NOMES=new Map(); BIBLIA.forEach(([n,v,num],i)=>v.split('|').forEach(x=>NOMES.set(x,{i,num:num||0,curto:semAcento(x).length<5&&!/^(jó|joel|amos|naum|ageu|atos|tito|rute)$/.test(x)})));
/* "Jo" é João e "Jó" é Jó: nesses dois o acento decide */
const RE_LIVRO='(?:([1-3]|i{1,3})\\s?[ªaº]?\\s?)?('+[...NOMES.keys()].sort((a,b)=>b.length-a.length).map(n=>n==='jó'?'jó':n==='jo'?'jo':padraoPalavra(n).replace(/ /g,'\\s+')).join('|')+')\\.?\\s+(\\d{1,3})(?![\\d\\p{L}])';
function citacoes(low){
  const r=[], re=new RegExp('(?<!['+LETRA+'])'+RE_LIVRO,'gu'); let m;
  while(m=re.exec(low)){
    const chave=m[2]==='jó'?'jó':semAcento(m[2]).replace(/\s+/g,' '), L=NOMES.get(chave); if(!L) continue;
    const n=m[1]?(/\d/.test(m[1])?+m[1]:m[1].length):0;
    if(L.num===2&&!n) continue;
    let p=m.index+m[0].length, cap=+m[3], i=m.index+(n&&!L.num?m[0].indexOf(m[2]):0); const num=L.num?n:0;
    for(let primeira=true;;primeira=false){
      const v=/^\s?:\s?(\d{1,3})(?!\d)/.exec(low.slice(p,p+8)), vs=[]; let f=p;
      if(v){
        f=p+v[0].length; let a=+v[1];
        for(;;){
          const t=low.slice(f,f+14), ate=/^\s?-\s?(\d{1,3})(?![\d:])/.exec(t);
          if(ate){ vs.push([a,+ate[1]]); f+=ate[0].length; }else vs.push([a,a]);
          const mais=/^(?:\s?,\s?|\s+e\s+)(\d{1,3})(?![\d:]|\s?:\s?\d|\s+\p{L}+\s+\d+:)/u.exec(low.slice(f,f+30)); if(!mais) break;
          a=+mais[1]; f+=mais[0].length;
        }
      }else if(L.curto&&primeira) break;                 // abreviação só vale com capítulo e versículo
      r.push({b:L.i,n:num,cap,vs,i,f});
      const outro=/^\s?;\s?(\d{1,3})(?=\s?:\s?\d)/.exec(low.slice(f,f+10)); if(!outro){ p=f; break; }
      i=f+outro[0].length-outro[1].length; cap=+outro[1]; p=f+outro[0].length;
    }
    re.lastIndex=Math.max(p,m.index+1);
  }
  return r;
}
const citaIgual=(q,c)=>q.b===c.b&&q.n===c.n&&q.cap===c.cap&&(!q.vs.length||q.vs.some(([a,b])=>c.vs.some(([x,y])=>a<=y&&x<=b)));
const nomeCita=c=>(c.n?c.n+' ':'')+BIBLIA[c.b][0]+' '+c.cap+(c.vs.length?':'+c.vs.map(([a,b])=>a===b?a:a+'-'+b).join(', '):'');

/* ---------- leitura do que foi digitado ---------- */
function lerBusca(q){
  q=q.normalize('NFC').replace(/[“”„«»]/g,'"').replace(/[\u2010-\u2015]/g,'-');
  const grupos=[], nao=[]; let perto=0, ou=false, soltas=[];
  const palavras=s=>minusculas(s).match(/[\p{L}\p{N}*]+/gu)||[];
  // entre as palavras de uma frase: a mesma pontuação digitada; sem pontuação digitada, o texto também não pode ter
  const entre=x=>{ const pt=(x||'').match(/[,.;:!?…]/g); return pt ? '\\s*'+pt.map(c=>'['+c+']').join('\\s*')+'[^'+LETRA+',.;:!?…]*' : '[^'+LETRA+',.;:!?…]+'; };
  const parte=p=>p.split('*').map(padraoPalavra).join('['+LETRA+']*');
  const novo=(ps,seps=[])=>({ps, simples:ps.flatMap(p=>semAcento(p).split('*')).filter(Boolean), re:new RegExp('(?<!['+LETRA+'])'+ps.map((p,i)=>(i?entre(seps[i]):'')+parte(p)).join('')+'(?!['+LETRA+'])','gu')});
  const vale=ps=>ps.length&&ps.every(p=>p.replace(/\*/g,'').length>0)&&ps.some(p=>!p.includes('*')||p.replace(/\*/g,'').length>1);
  const poe=(t,neg)=>{ if(neg){ nao.push(t); ou=false; return; } if(ou&&grupos.length) grupos[grupos.length-1].push(t); else if(!grupos.some(g=>g.length===1&&!t.cita&&!g[0].cita&&g[0].ps.join(' ')===t.ps.join(' '))) grupos.push([t]); ou=false; };
  // primeiro as frases entre aspas; no resto, as referências bíblicas; por fim, as palavras
  for(const m of q.matchAll(/(-?)"([^"]*)(?:"|$)|([^"]+?)(?=-?"|$)/g)){
    if(m[2]!==undefined){ const ps=palavras(m[2]); if(vale(ps)) poe(novo(ps,m[2].split(/[\p{L}\p{N}*]+/u)),m[1]); continue; }
    const s=m[3], low=minusculas(s), cs=citacoes(low); let c=0;
    const solto=x=>{ for(const w of x.split(/\s+/)){
      if(!w) continue;
      if(w==='OU'||w==='OR'||w==='|'){ ou=grupos.length>0; continue; }
      const d=/^~(\d{1,3})$/.exec(w); if(d){ perto=+d[1]; continue; }
      const neg=/^-/.test(w), ps=palavras(w); if(!vale(ps)) continue;
      if(!neg&&!ou&&ps.length===1&&!ps[0].includes('*')) soltas.push(ps[0]); else if(!neg) soltas.push(null);
      poe(novo(ps,w.replace(/^-/,'').split(/[\p{L}\p{N}*]+/u)),neg);
    } };
    for(const k of cs){
      if(k.i<c) continue;                                  // continuação da mesma citação (3:16; 5:24)
      let ini=k.i; const neg=low[ini-1]==='-'; solto(s.slice(c,neg?ini-1:ini)); poe({cita:k,nome:nomeCita(k)},neg); c=k.f; soltas.push(null);
    }
    solto(s.slice(c));
  }
  // sem aspas, os parágrafos em que as palavras aparecem juntas vêm primeiro
  return {grupos, nao, perto, junto: soltas.length>1&&!soltas.includes(null) ? novo(soltas) : null, citas:grupos.flat().filter(t=>t.cita).map(t=>t.nome)};
}
const PISTA=new Map();                                     // trechos que todo parágrafo com a citação tem de conter
const pista=i=>{ if(!PISTA.has(i)) PISTA.set(i,BIBLIA[i][1].split('|').map(semAcento)); return PISTA.get(i); };
function ocorre(t, x, low){
  if(t.cita){ if(!pista(t.cita.b).some(p=>x.k.includes(p))) return []; return (x.c||(x.c=citacoes(low))).filter(c=>citaIgual(t.cita,c)).map(c=>({i:c.i,f:c.f})); }
  if(!t.simples.every(p=>x.k.includes(p))) return [];
  const r=[]; t.re.lastIndex=0; for(const m of low.matchAll(t.re)) if(m[0]) r.push({i:m.index,f:m.index+m[0].length}); return r;
}
/* menor janela que contém um termo de cada grupo */
function janela(ps,total){
  const conta=new Map(); let melhor=null, e=0;
  for(let d=0;d<ps.length;d++){
    conta.set(ps[d].n,(conta.get(ps[d].n)||0)+1);
    while(conta.size===total){
      let f=0; for(let k=e;k<=d;k++) f=Math.max(f,ps[k].f);
      const i=ps[e].i; if(!melhor||f-i<melhor.f-melhor.i) melhor={i,f,e,d};
      const n=ps[e++].n; if(conta.get(n)===1) conta.delete(n); else conta.set(n,conta.get(n)-1);
    }
  }
  return melhor;
}
const quantas=(low,ps,j)=>{ let n=(low.slice(j.i,j.f).match(/[\p{L}\p{N}]+/gu)||[]).length; for(const p of ps.slice(j.e,j.d+1)) n-=(low.slice(p.i,p.f).match(/[\p{L}\p{N}]+/gu)||[]).length; return Math.max(0,n); };
/* itens: {t texto, k texto sem acento, ...}. Devolve [{x,ps,j,peso}] na ordem dos livros */
function buscar(b, itens){
  const g=b.grupos, r=[]; if(!g.length) return r;
  prox: for(const x of itens){
    for(const alt of g) if(!alt.some(t=>t.cita?pista(t.cita.b).some(p=>x.k.includes(p)):t.simples.every(p=>x.k.includes(p)))) continue prox;
    const low=minusculas(x.t), ps=[];
    for(let n=0;n<g.length;n++){ let achou=false; for(const t of g[n]) for(const o of ocorre(t,x,low)){ achou=true; ps.push({n,i:o.i,f:o.f}); } if(!achou) continue prox; }
    if(b.nao.some(t=>ocorre(t,x,low).length)) continue;
    ps.sort((p,q)=>p.i-q.i||q.f-p.f);
    const j=janela(ps,g.length);
    if(b.perto&&g.length>1&&quantas(low,ps,j)>b.perto) continue;
    let junto=false; if(b.junto){ b.junto.re.lastIndex=0; junto=b.junto.re.test(low); }
    r.push({x,ps,j,peso:g.length<2?0:junto?-1:j.f-j.i});
  }
  return r;
}
/* partes do parágrafo mostradas na lista: [{i,f}] */
function recortes(r, tam=260){
  const {ps,j}=r, texto=r.x.t, curta=j.f-j.i<220, folga=curta?Math.max(40,(tam-(j.f-j.i))/2):45, partes=[];
  const alvos=curta?[j]:ps.slice(j.e,j.d+1).filter((p,k,l)=>l.findIndex(q=>q.n===p.n)===k);
  for(const a of alvos){
    let i=Math.max(0,Math.round(a.i-folga)), f=Math.min(texto.length,Math.round(a.f+folga));
    while(i>0&&/\S/.test(texto[i-1])) i--; while(f<texto.length&&/\S/.test(texto[f])) f++;
    const u=partes[partes.length-1]; if(u&&i<=u.f+15) u.f=Math.max(u.f,f); else partes.push({i,f});
  }
  return partes;
}
/* frase em volta do achado, sem acento nem pontuação: serve para juntar o mesmo trecho publicado em livros diferentes */
function digital(r){
  const t=r.x.t; let i=r.j.i, f=r.j.f; while(i>0&&!/[.!?]/.test(t[i-1])) i--; while(f<t.length&&!/[.!?]/.test(t[f])) f++;
  const s=semAcento(t.slice(i,f)).replace(/[^a-z0-9]+/g,' ').trim(); return s.length<60 ? null : s;
}
