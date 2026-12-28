/* Guarda os arquivos do programa para ele abrir sem internet. Com internet, usa sempre a versão mais nova. */
const NOME='advanced-search-ep-2';
const ARQ=['./','index.html','app.webmanifest','codigo/app.js','codigo/armazem.js','codigo/busca.js','codigo/estilo.css','codigo/icone.png','codigo/leitor-pdf.js','codigo/livro-md.js','codigo/pdf.min.js','codigo/pdf.worker.min.js'];
addEventListener('install',e=>e.waitUntil(caches.open(NOME).then(c=>c.addAll(ARQ)).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(l=>Promise.all(l.filter(n=>n.startsWith('advanced-search-ep-')&&n!==NOME).map(n=>caches.delete(n)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{
  const u=new URL(e.request.url); if(e.request.method!=='GET'||u.origin!==location.origin||!u.href.startsWith(registration.scope)) return;
  e.respondWith(fetch(e.request).then(r=>{ if(r.ok&&!u.pathname.includes('/livros/')){ const c=r.clone(); caches.open(NOME).then(k=>k.put(e.request,c)); } return r; }).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||Response.error())));
});
