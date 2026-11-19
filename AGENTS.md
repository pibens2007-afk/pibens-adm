# AGENTS.md

## Fluxo de trabalho

- Sempre, após qualquer alteração aprovada, fazer commit e push direto para `main`.
- O deploy é automático via GitHub Actions (GitHub Pages) a cada push em `main`.
- Antes de commitar, validar a sintaxe dos arquivos JS alterados com `node --check`.
- Mensagens de commit em inglês, no imperativo, seguindo o estilo do histórico do repositório.

## Projeto

- Site estático (HTML/CSS/JS puro) — sem build step.
- Módulos em `js/`, um por área (`presenca.js`, `membros.js`, etc.).
- Datas podem chegar em `AAAA-MM-DD` ou `DD/MM/AAAA`; sempre normalizar antes de ordenar.
