/* Instalação, offline e atualização. Script clássico, carregado depois do app.js.
   - No desenvolvimento (servidor com LEMBRA_DEV) o service worker NÃO é registrado, para não
     atrapalhar a recarga automática; use ?sw=1 na URL para testar. */
(function(){
  'use strict';
  var dev=!!window.LEMBRA_DEV,force=/[?&]sw=1(&|$)/.test(location.search);
  var standalone=(window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||window.navigator.standalone===true;

  // Instalado na tela inicial: pede para o navegador não apagar os dados sozinho.
  if(standalone&&navigator.storage&&navigator.storage.persist){
    navigator.storage.persisted().then(function(ok){return ok||navigator.storage.persist();}).catch(function(){});
  }

  if(!('serviceWorker' in navigator))return;

  if(dev&&!force){
    // sem service worker no dev; se sobrou um de um teste com ?sw=1, tira para não atrapalhar
    navigator.serviceWorker.getRegistrations().then(function(rs){
      return Promise.all(rs.map(function(r){return r.unregister();}));
    }).then(function(rs){
      if(rs&&rs.length&&window.caches)return caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return k.indexOf('lembra-')===0;}).map(function(k){return caches.delete(k);}));});
    }).catch(function(){});
    return;
  }

  var tapped=false,bar=null;
  function showUpdate(worker){
    if(bar)return;
    bar=document.createElement('div');bar.className='upd';bar.setAttribute('role','status');
    bar.innerHTML='<span>Nova versão disponível</span><span aria-hidden="true">·</span><button type="button" class="upd-go">Atualizar</button><button type="button" class="upd-later" aria-label="Agora não">Depois</button>';
    bar.querySelector('.upd-go').onclick=function(){
      tapped=true;
      bar.querySelector('.upd-go').textContent='Atualizando…';
      worker.postMessage({type:'SKIP_WAITING'}); // ativa; o controllerchange abaixo recarrega
    };
    bar.querySelector('.upd-later').onclick=function(){bar.remove();bar=null;};
    document.body.appendChild(bar);
  }

  // só recarrega depois que a pessoa tocou em "Atualizar" (nunca no meio de um estudo, sozinho)
  navigator.serviceWorker.addEventListener('controllerchange',function(){if(tapped)location.reload();});

  function track(reg){
    function watch(w){
      if(!w)return;
      w.addEventListener('statechange',function(){
        if(w.state==='installed'&&navigator.serviceWorker.controller)showUpdate(w);
      });
    }
    if(reg.waiting&&navigator.serviceWorker.controller)showUpdate(reg.waiting);
    watch(reg.installing);
    reg.addEventListener('updatefound',function(){watch(reg.installing);});
    var last=Date.now();
    function check(){last=Date.now();reg.update().catch(function(){});}
    document.addEventListener('visibilitychange',function(){if(!document.hidden&&Date.now()-last>10*60*1000)check();});
    setInterval(check,60*60*1000);
  }

  window.addEventListener('load',function(){
    navigator.serviceWorker.register('sw.js').then(track).catch(function(e){console.warn('Lembra: sem modo offline',e);});
  });
})();
