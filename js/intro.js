/* Abertura cinematográfica (≈4,2 s) — uma vez por sessão.
   Um único relógio: o tempo do próprio vídeo (currentTime / requestVideoFrameCallback); depois que o vídeo
   termina, o relógio segue pelo tempo real até 4,2 s. Todas as animações são Web Animations pausadas e
   posicionadas nesse relógio a cada quadro, então nada perde a sincronia se o vídeo travar ou atrasar. */
(function () {
  var raiz = document.documentElement;
  if (!raiz.classList.contains('intro-on')) {   // sem abertura nesta visita: tira as camadas da página
    ['intro', 'introPular'].forEach(function (id) { var e = document.getElementById(id); if (e) e.remove(); });
    return;
  }
  var CHAVE = 'rp26_intro_played_v1', FIM = 4200;
  var $ = function (s) { return document.querySelector(s); };
  var box = $('#intro'), video = $('#introVideo'), luz = $('#introLuz'), pular = $('#introPular');
  if (!box || !video) { raiz.classList.remove('intro-on'); return; }

  // só um arquivo: retrato → versão vertical; paisagem → 16:9
  // o <head> já criou o vídeo e começou o download; aqui ele só entra no lugar da camada (mover não reinicia o carregamento)
  var pre = window.__rp26intro, inicio = pre ? pre.ini : performance.now();
  var retrato = pre ? pre.ret : innerHeight > innerWidth;
  if (pre && pre.v) { pre.v.className = video.className; pre.v.id = video.id; pre.v.setAttribute('disablepictureinpicture', ''); pre.v.setAttribute('disableremoteplayback', ''); video.replaceWith(pre.v); video = pre.v; }
  var VW = retrato ? 540 : 1280, VH = retrato ? 960 : 720;
  var ORIGEM = retrato ? [0.36, 0.47] : [0.47, 0.47];   // centro do palco no último trecho da panorâmica
  video.muted = true; video.defaultMuted = true; video.playsInline = true;
  if (!pre) { video.setAttribute('muted', ''); video.setAttribute('playsinline', ''); video.src = 'assets/video/intro-' + (retrato ? 'mobile' : 'desktop') + '.mp4'; }

  function posicionaLuz() {   // ponto do palco no vídeo (object-fit: cover) → pixels da tela
    var W = box.clientWidth || innerWidth, H = box.clientHeight || innerHeight, s = Math.max(W / VW, H / VH);
    var x = (W - VW * s) / 2 + ORIGEM[0] * VW * s, y = (H - VH * s) / 2 + ORIGEM[1] * VH * s;
    luz.style.setProperty('--ox', Math.round(x) + 'px'); luz.style.setProperty('--oy', Math.round(y) + 'px');
  }
  posicionaLuz();

  var EASE = 'cubic-bezier(0.22, 1, 0.36, 1)', anims = [];
  // anima(el, [[ms, {props}], …]) → uma animação de 4,2 s com keyframes nos tempos da timeline
  function anima(el, pontos) {
    if (!el) return;
    var kf = pontos.map(function (p) { var k = {}; for (var c in p[1]) k[c] = p[1][c]; k.offset = p[0] / FIM; k.easing = p[2] || EASE; return k; });
    if (kf[0].offset > 0) { var a = {}; for (var c in pontos[0][1]) a[c] = pontos[0][1][c]; a.offset = 0; kf.unshift(a); }
    if (kf[kf.length - 1].offset < 1) { var z = {}; for (var d in pontos[pontos.length - 1][1]) z[d] = pontos[pontos.length - 1][1][d]; z.offset = 1; kf.push(z); }
    var an = el.animate(kf, { duration: FIM, fill: 'both' }); an.pause(); an.currentTime = 0; anims.push(an);
  }
  function sobe(el, ini, dur, dy) { anima(el, [[ini, { opacity: 0, transform: 'translateY(' + dy + 'px)' }], [ini + dur, { opacity: 1, transform: 'none' }]]); }
  function surge(el, ini, dur) { anima(el, [[ini, { opacity: 0 }], [ini + dur, { opacity: 1 }]]); }

  var montado = false;
  function monta() {
    if (montado) return; montado = true;
    var mr = document.querySelector(".home__marca");   // a sombra de integração fica atrás da marca, onde ela realmente está
    if (mr) { var rr = mr.getBoundingClientRect(); box.style.setProperty("--my", Math.round(rr.top + rr.height / 2) + "px"); }
    anima(video, [[0, { opacity: 0 }, 'linear'], [160, { opacity: 1 }], [3250, { opacity: 1 }, 'ease-in-out'], [3850, { opacity: 0 }]]);
    anima($('.intro__escuro'), [[2750, { opacity: 0 }], [3170, { opacity: 1 }], [3520, { opacity: 1 }], [4200, { opacity: 0 }]]);
    anima($('.intro__fundo'), [[3520, { opacity: 1 }], [4200, { opacity: 0 }]]);   // revela a foto oficial do hero (680 ms)
    anima(luz, [[3140, { opacity: 0, transform: 'scale(0.65)' }], [3570, { opacity: 1, transform: 'scale(1.05)' }, 'cubic-bezier(0.4, 0, 0.2, 1)'], [4200, { opacity: 0, transform: 'scale(1.25)' }]]);
    sobe($('.home__marca'), 2750, 420, 14);                     // a mesma marca do hero, já na posição definitiva
    sobe($('.home__tag'), 3550, 350, 8);
    // botão principal: sobe 12px e cresce de 0,98; acessos secundários (link de ensaios, continuar ouvindo): sobem 8px
    anima($('#homeHint'), [[3650, { opacity: 0, transform: 'translateY(12px) scale(0.98)' }], [4070, { opacity: 1, transform: 'none' }]]);
    var acoes = document.querySelectorAll('.home__actions > :not(#homeHint)');
    for (var i = 0; i < acoes.length; i++) sobe(acoes[i], 3750, 400, 8);
    surge($('.louvor-sig--hero'), 3850, 350);
    surge($('.home__more'), 3850, 350); surge($('.home__list'), 3850, 350); surge($('.home__bar'), 3850, 350);
  }
  function posiciona(t) { for (var i = 0; i < anims.length; i++) anims[i].currentTime = Math.min(FIM, t); }

  var t = 0, tIni = 0, comecou = false, acabou = false, raf = 0, espera = 0;
  function quadro() {
    if (acabou) return;
    var agora = performance.now();
    if (!video.ended && !video.paused && video.readyState >= 2) { t = Math.max(t, video.currentTime * 1000); tIni = agora - t; }
    else if (video.ended || t >= 3600) t = agora - tIni;       // vídeo terminou: o relógio segue sozinho até 4,2 s
    posiciona(t);
    if (t >= FIM) return encerra(false);
    raf = requestAnimationFrame(quadro);
  }
  function começa() {
    if (comecou || acabou) return;
    if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", começa, { once: true }); return; }
    comecou = true; clearTimeout(limite);
    monta(); tIni = performance.now() - video.currentTime * 1000;
    raf = requestAnimationFrame(quadro);
  }
  function encerra(rapido) {
    if (acabou) return; acabou = true;
    clearTimeout(limite); clearTimeout(espera); cancelAnimationFrame(raf);
    try { sessionStorage.setItem(CHAVE, '1'); sessionStorage.setItem('rp26:abertura', '1'); } catch (e) {}
    document.removeEventListener('keydown', tecla); document.removeEventListener('visibilitychange', aba);
    removeEventListener('resize', posicionaLuz);
    var some = function () {
      try { video.pause(); video.removeAttribute('src'); video.load(); } catch (e) {}
      box.remove(); if (pular) pular.remove();
    };
    if (rapido) {        // pular / falha: a página aparece em ≤200 ms
      for (var i = 0; i < anims.length; i++) anims[i].cancel();
      raiz.classList.remove('intro-on');
      box.style.transition = 'opacity 180ms ease'; box.style.opacity = '0'; box.style.pointerEvents = 'none';
      if (pular) pular.style.display = 'none';
      setTimeout(some, 200);
    } else {             // fim natural: tudo já está no estado final; trocar as animações pelo CSS não move nada
      raiz.classList.remove('intro-on');
      for (var j = 0; j < anims.length; j++) anims[j].cancel();
      some();
    }
  }
  function tecla(e) { if (e.key === 'Escape') encerra(true); }
  function aba() { if (document.hidden) encerra(true); }   // trocou de aba: não reinicia, só libera a página

  // se o vídeo não começou ~1,2 s depois de pedido, a página aparece sem a abertura
  var limite = setTimeout(function () { if (!comecou) encerra(true); }, Math.max(200, 1200 - (performance.now() - inicio)));
  video.addEventListener('error', function () { encerra(true); });
  video.addEventListener('waiting', function () { if (comecou) { clearTimeout(espera); espera = setTimeout(function () { if (video.readyState < 3 && !video.ended) encerra(true); }, 700); } });
  video.addEventListener('playing', function () { clearTimeout(espera); });
  if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(começa);   // primeiro quadro na tela
  else video.addEventListener('playing', começa, { once: true });
  if (pular) pular.addEventListener('click', function () { encerra(true); });
  document.addEventListener('keydown', tecla);
  document.addEventListener('visibilitychange', aba);
  addEventListener('resize', posicionaLuz);
  // o play só sai com a página montada: assim o 1º quadro do vídeo é o instante zero da timeline
  function toca() { if (acabou) return; var p = video.play(); if (p && p.catch) p.catch(function () { encerra(true); }); }   // autoplay bloqueado → página direto
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', toca, { once: true }); else toca();
})();
