/* =========================================================
   editor.js — editor de sincronização (marcação por Espaço)
   ========================================================= */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const audio = $('edAudio');
  const KEY = 'praise26:editor:v1';
  const PLAY_D = 'M7 4.5v15a1 1 0 0 0 1.5.86l12.3-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5Z';
  const PAUSE_D = 'M6 4h4v16H6zM14 4h4v16h-4z';

  // rows: { time: number|null, text: string, instrumental: boolean }
  let rows = [];
  let cursor = 0;
  let undo = [];
  let audioName = '';
  let objectUrl = null;
  let playUntil = null;
  let raf = 0;

  const preview = new Lyrics.LyricsView($('edLyrics'), { anchor: 0.42, onSeek: (t) => { audio.currentTime = t + 0.01; } });

  /* ---------- Persistência ---------- */
  let saveT = null;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      try { localStorage.setItem(KEY, JSON.stringify({ rows, cursor, title: $('edTitle').value, text: $('edText').value, audioName })); } catch (e) { /* sem espaço */ }
    }, 300);
  }
  function restore() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!d) return;
      rows = d.rows || []; cursor = d.cursor || 0;
      $('edTitle').value = d.title || ''; $('edText').value = d.text || '';
      if (rows.length) status('Trabalho anterior restaurado' + (d.audioName ? ' — carregue de novo o áudio “' + d.audioName + '”.' : '.'), 5000);
    } catch (e) { /* ignorar */ }
  }

  /* ---------- Áudio ---------- */
  function setAudio(src, name) {
    if (objectUrl && objectUrl !== src) URL.revokeObjectURL(objectUrl);
    audio.src = src; audio.load();
    audioName = name;
    $('audioName').textContent = 'Áudio: ' + name;
    ['edPlay', 'edBack', 'edFwd', 'edSeek', 'btnMark', 'btnUndo', 'btnInstr'].forEach((id) => { $(id).disabled = false; });
    save();
  }
  $('fileAudio').addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (!f) return;
    objectUrl = URL.createObjectURL(f);
    setAudio(objectUrl, f.name);
  });

  // abrir do repertório (áudio e, se existir, a letra já sincronizada)
  fetch('data/repertorio.json', { cache: 'no-cache' }).then((r) => r.json()).then((d) => {
    (d.musicas || []).forEach((m) => {
      const o = document.createElement('option');
      o.value = m.id; o.textContent = m.titulo; o.dataset.audio = m.audio; o.dataset.letra = m.letra || ''; o.dataset.texto = m.texto || '';
      $('repSelect').appendChild(o);
    });
  }).catch(() => { $('repSelect').disabled = true; });
  $('repSelect').addEventListener('change', (e) => {
    const o = e.target.selectedOptions[0];
    if (!o || !o.value) return;
    setAudio(o.dataset.audio, o.textContent);
    if (!$('edTitle').value) $('edTitle').value = o.textContent;
    if (o.dataset.letra) {
      fetch(o.dataset.letra, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw 0; return r.text(); })
        .then((t) => {
          if (rows.some((r) => r.time != null) && !confirm('Substituir as marcações atuais pela letra salva desta música?')) return;
          importText(t, o.dataset.letra);
        })
        .catch(() => loadPlainText(o.dataset.texto));
    } else loadPlainText(o.dataset.texto);
  });

  // música sem tempos: traz o texto da letra já dividido em linhas
  function loadPlainText(path) {
    if (!path) { status('Esta música ainda não tem letra. Cole a letra e marque os versos.', 4500); return; }
    fetch(path, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw 0; return r.text(); }).then((t) => {
      if (rows.some((r) => r.time != null) && !confirm('Substituir as marcações atuais pela letra desta música?')) return;
      const parsed = Lyrics.parseText(t);
      $('edText').value = parsed.items.map((i) => (i.type === 'line' ? i.text : i.type === 'gap' ? '' : null)).filter((x) => x !== null).join('\n').trim();
      splitText();
      status('Letra carregada: ' + rows.length + ' linhas. Dê o play e marque com Espaço. Se um refrão se repetir, use “Duplicar”.', 6000);
    }).catch(() => status('Não foi possível carregar a letra desta música.', 4000));
  }

  function togglePlay() { if (!audio.src) return; if (audio.paused) audio.play(); else audio.pause(); }
  $('edPlay').addEventListener('click', togglePlay);
  $('edBack').addEventListener('click', () => { audio.currentTime = Math.max(0, audio.currentTime - 2); });
  $('edFwd').addEventListener('click', () => { audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 2); });
  $('edRate').addEventListener('change', (e) => { audio.preservesPitch = true; audio.playbackRate = Number(e.target.value); });
  $('edSeek').addEventListener('input', (e) => { audio.currentTime = Number(e.target.value); tick(true); });
  audio.addEventListener('loadedmetadata', () => { $('edSeek').max = audio.duration; tick(true); });
  audio.addEventListener('play', () => { $('edPlayIcon').setAttribute('d', PAUSE_D); $('edPlay').setAttribute('aria-label', 'Pausar'); loop(); });
  audio.addEventListener('pause', () => { $('edPlayIcon').setAttribute('d', PLAY_D); $('edPlay').setAttribute('aria-label', 'Reproduzir'); cancelAnimationFrame(raf); raf = 0; tick(true); });
  audio.addEventListener('timeupdate', () => tick());
  audio.addEventListener('seeked', () => tick(true));
  audio.addEventListener('error', () => { if (audio.getAttribute('src')) status('Não foi possível abrir este áudio.', 4000); });

  function loop() { if (raf) return; const f = () => { tick(); raf = requestAnimationFrame(f); }; raf = requestAnimationFrame(f); }
  let lastPlayingRow = -1;
  function tick(force) {
    const t = audio.currentTime || 0;
    if (playUntil != null && t >= playUntil) { audio.pause(); playUntil = null; }
    $('edTime').textContent = fmt(t);
    const s = $('edSeek'); s.value = t; s.style.setProperty('--fill', (audio.duration ? t / audio.duration * 100 : 0) + '%');
    preview.update(t, force);
    // linha sendo tocada na tabela
    let idx = -1;
    rows.forEach((r, i) => { if (r.time != null && r.time <= t && (idx < 0 || r.time >= rows[idx].time)) idx = i; });
    if (idx !== lastPlayingRow) {
      lastPlayingRow = idx;
      document.querySelectorAll('#rowsBody tr').forEach((tr, i) => tr.classList.toggle('is-playing', i === idx));
    }
  }

  /* ---------- Letra ---------- */
  $('btnSplit').addEventListener('click', () => {
    if (rows.some((r) => r.time != null) && !confirm('Já existem marcações. Dividir de novo apaga os tempos. Continuar?')) return;
    splitText();
    if (rows.length) status(rows.length + ' linhas prontas para marcar.', 2500);
  });
  function splitText() {
    const lines = Lyrics.textLines($('edText').value);
    if (!lines.length) { status('Cole a letra primeiro.', 2500); return; }
    rows = lines.map((text) => ({ time: null, text, instrumental: false }));
    cursor = 0; undo = [];
    render(); save();
  }

  $('fileLyrics').addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (!f) return;
    f.text().then((t) => importText(t, f.name)).catch(() => status('Não foi possível ler o arquivo.', 3000));
    e.target.value = '';
  });

  function importText(text, name) {
    try {
      const hint = /\.json$/i.test(name) ? 'json' : (/\.lrc$/i.test(name) ? 'lrc' : null);
      const parsed = Lyrics.parseAuto(text, hint);
      const lines = parsed.lines.filter((l) => !l.intro);
      if (!lines.length) throw new Error('vazio');
      rows = lines.map((l) => ({ time: l.start, text: l.instrumental ? '' : l.text, instrumental: l.instrumental }));
      if (parsed.meta && parsed.meta.ti && !$('edTitle').value) $('edTitle').value = parsed.meta.ti;
      $('edText').value = rows.filter((r) => !r.instrumental).map((r) => r.text).join('\n');
      cursor = rows.length; undo = [];
      render(); save();
      status('Importado: ' + rows.length + ' linhas.', 2500);
    } catch (err) { status('Arquivo inválido: use LRC ou JSON.', 3500); }
  }

  /* ---------- Marcação ---------- */
  function mark() {
    if (!audio.src || cursor >= rows.length) { if (cursor >= rows.length && rows.length) status('Todas as linhas já foram marcadas.', 2000); return; }
    undo.push({ i: cursor, prev: rows[cursor].time, cursor });
    rows[cursor].time = round2(audio.currentTime);
    cursor++;
    const b = $('btnMark'); b.classList.add('flash'); setTimeout(() => b.classList.remove('flash'), 120);
    render(); save();
  }
  function doUndo() {
    const u = undo.pop();
    if (!u) return;
    if (u.insert) { rows.splice(u.i, 1); } else { rows[u.i].time = u.prev; }
    cursor = u.cursor;
    render(); save();
  }
  function insertInstrumental() {
    if (!audio.src) return;
    const t = round2(audio.currentTime);
    rows.splice(cursor, 0, { time: t, text: '', instrumental: true });
    undo.push({ i: cursor, insert: true, cursor });
    cursor++;
    render(); save();
  }
  $('btnMark').addEventListener('click', mark);
  $('btnUndo').addEventListener('click', doUndo);
  $('btnInstr').addEventListener('click', insertInstrumental);

  document.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'textarea' || tag === 'select' || (tag === 'input' && e.target.type !== 'range')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === ' ') {                                          // marca SEM pausar
      e.preventDefault();
      if (tag === 'button' || tag === 'input') e.target.blur();   // evita o "clique" do botão em foco no keyup
      if (!e.repeat) mark();
    }
    else if (e.key === 'p' || e.key === 'P') { e.preventDefault(); togglePlay(); }
    else if (e.key === 'z' || e.key === 'Z') { e.preventDefault(); doUndo(); }
    else if (e.key === 'ArrowLeft' && tag !== 'input') { e.preventDefault(); audio.currentTime = Math.max(0, audio.currentTime - 2); }
    else if (e.key === 'ArrowRight' && tag !== 'input') { e.preventDefault(); audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 2); }
  });

  /* ---------- Tabela ---------- */
  function render() {
    const body = $('rowsBody');
    body.innerHTML = '';
    $('rowsEmpty').hidden = rows.length > 0;
    rows.forEach((r, i) => {
      const tr = document.createElement('tr');
      if (i === cursor) tr.classList.add('is-cursor');
      if (r.instrumental) tr.classList.add('r-instr');
      const prevT = rows.slice(0, i).reverse().find((x) => x.time != null);
      if (r.time != null && prevT && r.time < prevT.time) tr.classList.add('is-warn');
      tr.innerHTML =
        '<td><button class="r-num" type="button"></button></td>' +
        '<td><input class="r-time" type="text" inputmode="decimal" placeholder="--:--.--"></td>' +
        '<td><div class="r-adjust"><button class="mini" data-d="-0.1" type="button">−100 ms</button><button class="mini" data-d="0.1" type="button">+100 ms</button></div></td>' +
        '<td><input class="r-text" type="text"></td>' +
        '<td><div class="r-actions"><button class="mini r-listen" type="button">Ouvir</button><button class="mini r-dup" type="button">Duplicar</button><button class="mini r-instr-btn" type="button">Instrumental</button><button class="mini r-del" type="button">Excluir</button></div></td>';
      const num = tr.querySelector('.r-num');
      num.textContent = i + 1;
      num.setAttribute('aria-label', 'Continuar marcando a partir da linha ' + (i + 1));
      num.addEventListener('click', () => { cursor = i; render(); save(); });
      const time = tr.querySelector('.r-time');
      time.value = r.time != null ? Lyrics.formatLrcTime(r.time) : '';
      time.setAttribute('aria-label', 'Início da linha ' + (i + 1));
      time.addEventListener('change', () => {
        const v = time.value.trim();
        if (!v) { r.time = null; } else {
          const t = /:/.test(v) ? Lyrics.parseTimeTag(v) : parseFloat(v.replace(',', '.'));
          if (isFinite(t) && t >= 0) r.time = round2(t); else status('Tempo inválido. Use mm:ss.cc', 2500);
        }
        render(); save();
      });
      tr.querySelectorAll('[data-d]').forEach((b) => {
        b.setAttribute('aria-label', (b.dataset.d < 0 ? 'Antecipar' : 'Atrasar') + ' linha ' + (i + 1) + ' em 100 milissegundos');
        b.addEventListener('click', () => {
          if (r.time == null) return;
          r.time = round2(Math.max(0, r.time + Number(b.dataset.d)));
          render(); save();
          listen(i);
        });
      });
      const text = tr.querySelector('.r-text');
      text.value = r.instrumental ? '(instrumental)' : r.text;
      text.disabled = r.instrumental;
      text.setAttribute('aria-label', 'Texto da linha ' + (i + 1));
      text.addEventListener('change', () => { r.text = text.value.trim(); refreshPreview(); save(); });
      tr.querySelector('.r-listen').addEventListener('click', () => listen(i));
      const ib = tr.querySelector('.r-instr-btn');
      ib.classList.toggle('is-on', r.instrumental);
      ib.setAttribute('aria-pressed', String(r.instrumental));
      ib.addEventListener('click', () => { r.instrumental = !r.instrumental; render(); save(); });
      tr.querySelector('.r-dup').setAttribute('aria-label', 'Duplicar linha ' + (i + 1) + ' logo abaixo');
      tr.querySelector('.r-dup').addEventListener('click', () => {
        rows.splice(i + 1, 0, { time: null, text: r.text, instrumental: r.instrumental });
        if (cursor > i) cursor++;
        render(); save();
      });
      tr.querySelector('.r-del').addEventListener('click', () => {
        rows.splice(i, 1);
        if (cursor > i) cursor--;
        render(); save();
      });
      body.appendChild(tr);
    });
    const next = rows[cursor];
    $('nextLine').textContent = next ? (next.instrumental ? '(instrumental)' : next.text) : (rows.length ? 'Tudo marcado' : '—');
    const cur = body.children[cursor];
    if (cur) cur.scrollIntoView({ block: 'nearest' });
    refreshPreview();
  }

  // ouvir um trecho: toca do início da linha até o início da próxima
  function listen(i) {
    const r = rows[i];
    if (r.time == null || !audio.src) return;
    const nextT = rows.slice(i + 1).find((x) => x.time != null && x.time > r.time);
    audio.currentTime = r.time;
    playUntil = nextT ? nextT.time : r.time + 5;
    audio.play();
  }

  function timedLines() {
    const raw = rows.filter((r) => r.time != null).map((r) => ({ start: r.time, text: r.instrumental ? '' : r.text, instrumental: r.instrumental }));
    return Lyrics.normalize(raw, isFinite(audio.duration) ? audio.duration : undefined);
  }
  function refreshPreview() {
    const lines = timedLines();
    preview.setLines(lines);
    tick(true);
    const meta = $('edTitle').value ? { ti: $('edTitle').value } : null;
    $('edOut').value = lines.length ? Lyrics.toLRC(lines, meta) : '';
  }
  $('edTitle').addEventListener('input', () => { refreshPreview(); save(); });
  $('edText').addEventListener('input', save);

  /* ---------- Exportar ---------- */
  function slug() { return ($('edTitle').value || 'letra').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'letra'; }
  function download(name, content, type) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function checkExport() {
    const missing = rows.filter((r) => r.time == null).length;
    if (!rows.length || missing === rows.length) { status('Nada marcado para exportar.', 2500); return false; }
    if (missing && !confirm(missing + ' linha(s) sem tempo serão ignoradas. Exportar mesmo assim?')) return false;
    return true;
  }
  $('btnExpLrc').addEventListener('click', () => { if (checkExport()) download(slug() + '.lrc', Lyrics.toLRC(timedLines(), $('edTitle').value ? { ti: $('edTitle').value } : null), 'text/plain;charset=utf-8'); });
  $('btnExpJson').addEventListener('click', () => { if (checkExport()) download(slug() + '.json', Lyrics.toJSON(timedLines()), 'application/json'); });
  $('btnCopy').addEventListener('click', () => {
    const v = $('edOut').value;
    if (!v) { status('Nada para copiar.', 2000); return; }
    (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(() => status('LRC copiado.', 2000)).catch(() => { $('edOut').select(); status('Selecione e copie com Ctrl+C.', 2500); });
  });
  $('btnReset').addEventListener('click', () => {
    if (!confirm('Apagar a letra e todas as marcações deste editor?')) return;
    rows = []; cursor = 0; undo = []; $('edText').value = ''; $('edTitle').value = '';
    try { localStorage.removeItem(KEY); } catch (e) { /* ignorar */ }
    render();
  });

  /* ---------- Util ---------- */
  function fmt(t) { const m = Math.floor(t / 60); return m + ':' + (t - m * 60).toFixed(2).padStart(5, '0'); }
  function round2(n) { return Math.round(n * 100) / 100; }
  let statusT = null;
  function status(msg, ms) {
    const s = $('edStatus');
    s.textContent = msg; s.classList.add('is-on');
    clearTimeout(statusT); statusT = setTimeout(() => s.classList.remove('is-on'), ms || 2500);
  }

  restore();
  render();
})();
