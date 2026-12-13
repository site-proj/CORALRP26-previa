# Ensaio — Renascer Praise 26 · Remember

Player de ensaio com letras sincronizadas (HTML, CSS e JS puros, sem build).

## Abrir localmente
O navegador não carrega áudio/JSON abrindo o arquivo direto (file://). Use o servidor incluso:

    node tools/servidor.js 5517

e acesse http://localhost:5517 (player) e http://localhost:5517/editor.html (editor).

## Adicionar ou atualizar músicas
1. Coloque o MP3 em `assets/audio/` (de preferência ~64 kbps mono: veja abaixo).
2. Sincronize a letra no `editor.html` e salve o `.lrc` (ou `.json`) em `assets/lyrics/`.
3. Registre a música em `data/repertorio.json`:

```json
{
  "id": "celebramos",
  "titulo": "Celebramos",
  "audio": "assets/audio/01-celebramos-todos.mp3",
  "letra": "assets/lyrics/01-celebramos.lrc",
  "capa": null,
  "naipes": { "soprano": "assets/audio/01-celebramos-soprano.mp3", "tenor": "..." }
}
```
`naipes` aceita `soprano`, `contralto`, `tenor`, `baixo`; só aparecem os que existirem.
Campo opcional `"texto"`: a letra em texto simples (`.txt`). Enquanto não houver `.lrc`, o player mostra esse texto parado
(sem acompanhar o áudio) e o editor já carrega as linhas para marcar. No `.txt`: `> Composição: ...` é o crédito,
`# REFRÃO` é rótulo de parte (não é cantado) e linha vazia separa estrofes.
As letras das 13 músicas do PDF estão em `assets/lyrics/` (as 4 com áudio) e `assets/lyrics/textos/` (as demais).

## Formatos de letra
- LRC: `[mm:ss.cc]texto`. Linha com tempo e sem texto = intervalo instrumental. `[offset:±ms]` é respeitado.
  LRC "enhanced" (`<mm:ss.cc>palavra`) já é lido para o futuro palavra-por-palavra.
- JSON: `[{ "start": 5.0, "end": 9.5, "text": "..." }]` (`"instrumental": true` opcional; `"words"` opcional).

## Áudios leves
`tools/convert.mjs` recomprime MP3 para mono 64 kbps (precisa de `npm i mpg123-decoder @breezystack/lamejs`
numa pasta à parte). As 4 faixas atuais já foram convertidas (de 4–5,6 MB para 2–2,7 MB).

## Repertório atual
13 músicas com áudio (pasta do Drive do coral), letra parada com rolagem manual. Só entra no repertório música que tem áudio.

## Segurança do editor
`editor.html` não aparece no player, mas **não tem senha**: em site estático, qualquer pessoa com o endereço
consegue abri-lo. Ele só salva no navegador de quem usa e não altera o site.

## Publicação
Caminhos relativos, compatível com GitHub Pages. Nada foi publicado.
