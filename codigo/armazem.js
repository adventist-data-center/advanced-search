/* Guarda os livros no próprio navegador (IndexedDB). Nada é enviado para a internet. */
const ARMAZEM=(()=>{
  const abrir=(nome,criar)=>new Promise((ok,ruim)=>{
    const r=indexedDB.open(nome,1); let novo=false;
    r.onupgradeneeded=()=>{ novo=true; if(criar) r.result.createObjectStore('livros',{keyPath:'id'}); else r.transaction.abort(); };
    r.onsuccess=()=>ok(r.result); r.onerror=()=>novo&&!criar?ok(null):ruim(r.error);
  });
  let bd=null; const meu=()=>bd||(bd=abrir('advanced-search-ep',true).catch(e=>{ bd=null; throw e; }));
  const usar=async(modo,f)=>{ const d=await meu(); return new Promise((ok,ruim)=>{ const t=d.transaction('livros',modo), p=f(t.objectStore('livros')); t.oncomplete=()=>ok(p.result); t.onerror=t.onabort=()=>ruim(t.error||p.error); }); };
  return {
    todos:()=>usar('readonly',s=>s.getAll()),             // [{id,md,sha}]  sha vazio = adicionado por quem usa
    salvar:(id,md,sha='')=>{ if(navigator.storage&&navigator.storage.persist) navigator.storage.persist().catch(()=>{}); return usar('readwrite',s=>s.put({id,md,sha})); },
    remover:id=>usar('readwrite',s=>s.delete(id)),
    /* livros que a pessoa já adicionou no Transmissão EP, no mesmo navegador e endereço */
    async doTransmissao(){
      try{
        if(!indexedDB.databases||!(await indexedDB.databases()).some(d=>d.name==='transmissao-ep')) return [];
        const d=await abrir('transmissao-ep',false); if(!d) return [];
        const l=await new Promise((ok,ruim)=>{ const p=d.transaction('livros').objectStore('livros').getAll(); p.onsuccess=()=>ok(p.result); p.onerror=()=>ruim(p.error); });
        d.close(); return l.filter(x=>!x.sha).map(x=>({id:x.id,md:x.md}));
      }catch(e){ return []; }
    }
  };
})();
