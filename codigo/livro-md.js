/* Converte {title, chapters:[{n,title,paras:[{t,p,h}]}]} <-> Markdown.
   Formato:  "## Capítulo 3 - Título" = número impresso no livro
             "## 3. Título"           = numeração em sequência (o livro não numera)
             "## Título"              = introdução/prefácio
             "### Texto"              = intertítulo
             "<!-- p. 48 -->"         = página impressa a partir dali                    */
/* Padrão do projeto: só hífen simples e "x" comum, mesmo quando o PDF usa travessão ou sinal de multiplicação */
function hifenSimples(s){
  return s
    .replace(/[ \t]*[\u2014\u2015]+[ \t]*/g, (m,i,t)=>{
      const antes=t[i-1], depois=t[i+m.length];
      return (!antes || /[“‘"'(\[]/.test(antes) ? '' : ' ')+'-'+(!depois || /[,.;:!?”’")\]]/.test(depois) ? '' : ' ');
    })
    .replace(/[\u2010-\u2013\u2212]/g,'-').replace(/\u00d7/g,'x');
}
function livroParaMd(b, arquivoPdf){
  const np=b.chapters.reduce((a,c)=>a+c.paras.length,0);
  const out=['---','titulo: '+b.title,'fonte: '+arquivoPdf,'paginas: '+(b.pages||''),'capitulos: '+b.chapters.length,'paragrafos: '+np,'---','','# '+b.title,''];
  let pag='';
  for(const c of b.chapters){
    out.push('## '+(c.n ? (c.seq ? c.n+'. ' : 'Capítulo '+c.n+' - ') : '')+c.title,'');
    for(const x of c.paras){
      if(String(x.p)!==pag){ pag=String(x.p); out.push('<!-- p. '+pag+' -->',''); }
      out.push(x.h ? '### '+x.t : x.t.replace(/^(#|<!--|\\)/,'\\$1'),'');
    }
  }
  return out.map(hifenSimples).join('\n');
}
function mdParaLivro(md){
  const chapters=[]; let cur=null, pag='', title='';
  const linhas=md.replace(/^\uFEFF/,'').replace(/\r/g,'').split('\n').map(hifenSimples);
  let i=0;
  if(linhas[0]==='---'){ i=linhas.indexOf('---',1)+1; }
  let par=[];
  const fecha=()=>{ if(par.length){ if(!cur){ cur={n:0,title:title||'Início',paras:[]}; chapters.push(cur); } cur.paras.push({t:par.join(' ').replace(/^\\(#|<!--|\\)/,'$1'), p:pag}); par=[]; } };
  for(;i<linhas.length;i++){
    const l=linhas[i].trim(); let m;
    if(!l){ fecha(); continue; }
    if(m=l.match(/^<!--\s*p\.\s*(.*?)\s*-->$/)){ fecha(); pag=m[1]; continue; }
    if(m=l.match(/^(#{1,3})\s+(.*)$/)){
      fecha();
      if(m[1].length===1) title=m[2];
      else if(m[1].length===2){
        const a=m[2].match(/^Capítulo (\d+) - (.*)$/), s=!a && m[2].match(/^(\d+)\. (.*)$/), k=a||s;
        cur={n:k?+k[1]:0, title:k?k[2]:m[2], paras:[]}; if(s) cur.seq=1; chapters.push(cur);
      }else{ if(!cur){ cur={n:0,title:title||'Início',paras:[]}; chapters.push(cur); } cur.paras.push({t:m[2], p:pag, h:1}); }
      continue;
    }
    par.push(l);
  }
  fecha();
  return {title, chapters:chapters.filter(c=>c.paras.length)};
}
