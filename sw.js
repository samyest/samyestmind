// Lembretes com o site fechado (RFC 0014). Este arquivo só recebe o aviso e trata o
// toque. Não guarda página nem arquivo de propósito: com cache aqui, quem já usa o
// site continuaria vendo a versão antiga depois de uma publicação.

self.addEventListener('install', ()=>self.skipWaiting());
self.addEventListener('activate', (e)=>e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e)=>{
  let a = {};
  try{ a = e.data.json(); }catch(err){}
  // Sempre mostra algo: o iPhone corta os avisos de quem recebe e não mostra.
  e.waitUntil(self.registration.showNotification(a.titulo || 'samyest.mind', {
    body: a.corpo || 'Você tem um lembrete.',
    tag: a.tag || 'lembrete',
    renotify: true,
    icon: '/icones/icone-192.png',
    lang: 'pt-BR',
    data: {abrir: /^[tr]-[0-9a-f-]{36}$/.test(a.abrir || '') ? a.abrir : ''}
  }));
});

self.addEventListener('notificationclick', (e)=>{
  e.notification.close();
  const abrir = (e.notification.data && e.notification.data.abrir) || '';
  e.waitUntil((async ()=>{
    const janelas = await self.clients.matchAll({type: 'window', includeUncontrolled: true});
    // A página do app, e não a de privacidade ou a de download abertas em outra aba.
    const app = janelas.find(j=>['/', '/index.html'].includes(new URL(j.url).pathname));
    if(app){
      app.postMessage({lembrete: abrir});
      try{ await app.focus(); return; }catch(err){}
    }
    await self.clients.openWindow(abrir ? `/?aviso=${abrir}` : '/');
  })());
});
