/* Converte um PDF da coleção EGW em {title, chapters:[{n,title,paras:[{t,p}]}]} */
async function parsePdfBook(buf, onProgress){
  const pdf = await pdfjsLib.getDocument({data: buf}).promise;
  let title = '';
  try{ const md = await pdf.getMetadata(); title = (md.info && md.info.Title) || ''; }catch(e){}

  /* outline entries (all levels) → {title, page} */
  const marks = [];
  try{
    const ol = await pdf.getOutline() || [];
    const walk = async (items) => {
      for(const it of items){
        let page = null;
        try{
          let dest = it.dest;
          if(typeof dest === 'string') dest = await pdf.getDestination(dest);
          if(dest) page = await pdf.getPageIndex(dest[0]) + 1;
        }catch(e){}
        marks.push({title: (it.title||'').trim(), page});
        if(it.items && it.items.length) await walk(it.items);
      }
    };
    await walk(ol);
  }catch(e){}

  const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const SKIP = /^(informa..es sobre este livro|conte.do|.ndice|sum.rio)/i;

  /* read all pages into lines */
  const pages = [];
  const sizeCount = {};
  for(let pn=1; pn<=pdf.numPages; pn++){
    const page = await pdf.getPage(pn);
    const vp = page.getViewport({scale:1});
    const tc = await page.getTextContent();
    const items = tc.items.filter(i=>i.str && i.str.trim()!=='' || (i.str===' ')).map(i=>{
      const size = Math.hypot(i.transform[0], i.transform[1]);
      return {s:i.str, x:i.transform[4], y:vp.height - i.transform[5], w:i.width, size};
    });
    items.sort((a,b)=> (a.y-b.y) || (a.x-b.x));
    const lines = [];
    for(const it of items){
      let L = lines.find(l => Math.abs(l.y - it.y) < 2.5);
      if(!L){ L = {y:it.y, parts:[]}; lines.push(L); }
      L.parts.push(it);
    }
    for(const L of lines){
      L.parts.sort((a,b)=>a.x-b.x);
      // split far-apart groups (margin markers live in the same baseline)
      const groups = [[L.parts[0]]];
      for(let k=1;k<L.parts.length;k++){
        const prev = L.parts[k-1], cur = L.parts[k];
        if(cur.x - (prev.x+prev.w) > 30 || /^\s*\[(\d+|[ivxlcdm]+)\]\s*$/.test(cur.s) || /^\s*\[(\d+|[ivxlcdm]+)\]\s*$/.test(prev.s)) groups.push([cur]); else groups[groups.length-1].push(cur);
      }
      L.groups = groups.map(g=>{
        let t=''; let end=null;
        for(const p of g){
          if(end!==null && p.x - end > p.size*0.15 && !t.endsWith(' ') && !p.s.startsWith(' ')) t+=' ';
          t+=p.s; end=p.x+p.w;
        }
        return {t:t.replace(/\s+/g,' ').trim(), x:g[0].x, e:end, size:Math.max(...g.map(p=>p.size))};
      }).filter(g=>g.t);
    }
    const out = [];
    for(const L of lines.sort((a,b)=>a.y-b.y)){
      for(const g of L.groups){
        out.push({t:g.t, x:g.x, e:g.e, y:L.y, size:g.size});
        const k = Math.round(g.size*2)/2; sizeCount[k]=(sizeCount[k]||0)+g.t.length;
      }
    }
    pages.push({pn, h:vp.height, lines:out});
    if(onProgress && pn%10===0) onProgress(pn/pdf.numPages);
  }
  if(!Object.keys(sizeCount).length) throw new Error('não encontrei texto neste PDF. Se ele for escaneado (imagem), precisa passar por OCR antes.');
  const body = +Object.entries(sizeCount).sort((a,b)=>b[1]-a[1])[0][0];

  /* left margin per page = most common x among body lines */
  for(const P of pages){
    const c={}; P.lines.forEach(l=>{ if(Math.abs(l.size-body)<1){ const k=Math.round(l.x); c[k]=(c[k]||0)+1; } });
    const e=Object.entries(c).sort((a,b)=>b[1]-a[1]);
    P.margin = e.length ? +e[0][0] : 72;
  }
  /* página quase toda de citações recuadas: a posição mais comum é o recuo, não a margem.
     Vale então a margem usual do livro que aparece mais à esquerda na página. */
  const mc={}; pages.forEach(P=>{ if(P.lines.length) mc[P.margin]=(mc[P.margin]||0)+1; });
  const usuais=Object.keys(mc).map(Number).filter(m=>mc[m]>=pages.length*0.1);
  for(const P of pages){
    const cand=usuais.filter(m=>m<P.margin && (!usuais.includes(P.margin) || P.lines.some(l=>Math.abs(l.size-body)<1 && Math.abs(l.x-m)<2)));
    if(cand.length) P.margin=Math.min(...cand);
  }

  /* walk */
  const chapters = [];
  let cur=null, para=null, paraPage=0, headRun=null, skipping=false;
  const flush = () => { if(cur && para) cur.raw.push([para, paraPage]); para=null; };
  const firstReal = marks.find(m => m.page && !SKIP.test(m.title));
  const startPage = firstReal ? firstReal.page : 1;
  const markOn = (pn, text) => {
    const nt = norm(text);
    return marks.find(m => m.page && Math.abs(m.page-pn)<=1 && (norm(m.title).startsWith(nt) || nt.startsWith(norm(m.title))));
  };

  /* PDF comum (não é da coleção EGW): parágrafo pelo espaço entre as linhas, pelo recuo ou pela linha curta com ponto final;
     cabeçalho e rodapé só saem se forem número de página ou se repetirem pelas páginas */
  const egw = /Ellen G\. White Estate, Inc/.test(pages.slice(0,6).map(P=>P.lines.map(l=>l.t).join(' ')).join(' '));
  if(!egw){
    const chave=t=>t.replace(/\d+/g,'#').trim(), borda=(P,l)=>l.y<P.h*.1||l.y>P.h*.9, vezes={}, passos={};
    const corpo=l=>Math.abs(l.size-body)<1;
    for(const P of pages){
      new Set(P.lines.filter(l=>borda(P,l)).map(l=>chave(l.t))).forEach(k=>{ vezes[k]=(vezes[k]||0)+1; });
      P.lines.forEach((l,k)=>{ const a=P.lines[k-1]; if(a&&corpo(a)&&corpo(l)&&l.y-a.y>2){ const g=Math.round((l.y-a.y)*2)/2; passos[g]=(passos[g]||0)+1; } });
    }
    const passo=+(Object.entries(passos).sort((a,b)=>b[1]-a[1])[0]||[body*1.3])[0], repete=Math.max(3,pages.length*.4);
    const fins=pages.flatMap(P=>P.lines.filter(corpo).map(l=>l.e)).sort((a,b)=>a-b), direita=fins[Math.floor(fins.length*.95)]||500;
    let ant=null;
    for(const P of pages) for(const l of P.lines){
      if(borda(P,l)){
        const num=l.t.match(/^(?:p[áa]g(?:ina)?\.?|page)?\s*[-–]?\s*(\d+|[ivxlc]+)\s*[-–]?(?:\s*(?:de|of|\/)\s*\d+)?$/i);
        if(num){ P.printed=num[1]; continue; }
        if(vezes[chave(l.t)]>=repete) continue;
      }
      const recuo=l.x-P.margin, h=l.size>body*1.1&&l.t.length<160;
      if(h){
        if(ant&&ant.h&&ant.P===P&&l.y-ant.y<l.size*2&&Math.abs(ant.size-l.size)<1){ if(ant.cap) cur.title+=' '+l.t; else cur.raw[cur.raw.length-1][0].push(l.t); ant={...l,P,h,cap:ant.cap}; continue; }
        flush();
        const cap=!marks.length||!cur||!!markOn(P.pn,l.t);
        if(cap){ cur={title:l.t, raw:[]}; chapters.push(cur); } else cur.raw.push([[l.t],P.pn]);
        ant={...l,P,h,cap}; continue;
      }
      if(!cur){ cur={title:'Texto', raw:[]}; chapters.push(cur); }
      const ponto=ant&&/[.!?…:;”"’)]$/.test(ant.t), mesma=ant&&ant.P===P&&Math.abs(l.y-ant.y)<2.5, curta=ant&&ant.e<P.margin+(direita-P.margin)*.8;
      const nova=!para||!ant||ant.h||(!mesma&&(ant.P===P&&l.y-ant.y>passo*1.35 || recuo>8&&recuo<60&&ant.recuo<=8 || ponto&&curta));
      if(nova){ flush(); para=[l.t]; paraPage=P.pn; } else para.push(l.t);
      ant={...l,P,h,recuo};
    }
  }
  else for(const P of pages){
    if(P.pn < startPage) continue;
    for(const l of P.lines){
      const t=l.t.replace(/^\[(\d+|[ivxlcdm]+)\]\s*/,'').replace(/\s*\[(\d+|[ivxlcdm]+)\]$/,'');
      if(!t) continue;
      if(l.y < 66 && l.size < body*1.05){ if(/^\d+$/.test(t)) P.printed=t; continue; }   // running header
      if(l.y > P.h-60 && /^[0-9ivxlc]+$/i.test(t)){ P.printed=t; continue; }            // page number
      if(l.x < P.margin-20) continue;                               // margin note
      if(/^\*+$/.test(t) || (l.size<body*0.8 && /^\d{1,3}$/.test(t))) continue;   // chamada de nota de rodapé (sobrescrita)
      if(l.size > body*1.1){                                        // heading
        if(headRun && headRun.pn===P.pn && headRun.last===chapters.length){
          headRun.text += ' '+t;
          const c = chapters[chapters.length-1]; if(c) c.title = headRun.text;
          continue;
        }
        if(SKIP.test(t)){ flush(); cur=null; headRun=null; skipping=true; continue; }
        flush(); skipping=false;
        const m = markOn(P.pn, t) || !marks.length;
        if(m || !cur){
          cur = {title:t, raw:[]}; chapters.push(cur);
          headRun = {pn:P.pn, text:t, last:chapters.length};
        }else{
          cur.raw.push([[t], P.pn]); headRun=null;                  // sub-heading as its own line
        }
        continue;
      }
      headRun=null;
      if(skipping) continue;
      if(!cur){ cur={title:title||'Início', raw:[]}; chapters.push(cur); }
      const indent = l.x - P.margin;
      if(!para || (indent > 12 && indent < 34)){ flush(); para=[t]; paraPage=P.pn; continue; }
      para.push(t);
    }
  }
  flush();

  /* de-hyphenation with the book's own vocabulary */
  const PREF=new Set("sobre anti auto contra extra infra intra semi ultra super inter hiper pré pós recém ex vice bem mal além sem co não sub pan neo proto pseudo arqui".split(' '));
  const CLIT=new Set("se me te lhe lhes nos vos o a os as lo la los las no na nas ia ias iam á ão ei emos eis íamos".split(' '));
  const vocab = {};
  chapters.forEach(c=>c.raw.forEach(([ls])=>ls.join(' ').toLowerCase().replace(/[\wÀ-ÿ-]+/g, w=>{vocab[w]=(vocab[w]||0)+1;})));
  const join = ls => {
    let s=ls[0];
    for(const n of ls.slice(1)){
      if(/[A-Za-zÀ-ÿ]-$/.test(s) && /^[A-Za-zÀ-ÿ]/.test(n)){
        const lw=(s.slice(0,-1).match(/[\wÀ-ÿ-]+$/)||[''])[0], rw=(n.match(/^[\wÀ-ÿ]+/)||[''])[0];
        const j=(lw+rw).toLowerCase(), h=(lw+'-'+rw).toLowerCase();
        if((vocab[h]||0) > (vocab[j]||0)) s+=n;
        else if(vocab[j]) s=s.slice(0,-1)+n;
        else if(CLIT.has(rw.toLowerCase()) || PREF.has(lw.toLowerCase())) s+=n;
        else s=s.slice(0,-1)+n;
      } else s+=' '+n;
    }
    return s.replace(/\s+/g,' ').trim();
  };

  let seq=0;
  const pmap={}; pages.forEach(P=>{ pmap[P.pn]=P.printed||P.pn; });
  const res = chapters.map(c=>{
    const tt=c.title.replace(/\s+/g,' ').trim();
    const m=tt.match(/^Cap[íi]tulo\s+(\d+)\s*[\u2014\u2013-]\s*(.*)$/i);
    return {n: m?+m[1]:null, title: m?m[2]:tt, paras:c.raw.map(([ls,pg])=>{ const t=join(ls); const o={t, p:pmap[pg]}; if(t.length<90 && !/[.!?:;,”"’…)\]]$/.test(t)) o.h=1; return o; })};
  }).filter(c=>c.paras.length && !SKIP.test(c.title));
  res.forEach(c=>{ if(c.n===null){ c.n = /^introdu/i.test(c.title)||/^pref/i.test(c.title) ? 0 : ++seq; if(c.n) c.seq=1; } else seq=c.n; });
  return {title: (title||'Livro').replace(/\s*\(\d{4}\)\s*$/,''), chapters: res, pages: pdf.numPages};
}

