/* ============================================================
   PIBENS ADM — Módulo Presença v2.8
   ============================================================
   - Check-in com Apelido
   - Alerta de ausentes com WhatsApp humanizado
   ============================================================ */

const Presenca = {

  _dados: [],
  _membros: [],
  _CACHE_KEY: 'pibens_presenca_cache_v1',

  _salvarCache() {
    try {
      localStorage.setItem(this._CACHE_KEY, JSON.stringify({
        ts: Date.now(),
        cultos: this._dados,
        membros: this._membros
      }));
    } catch (e) {}
  },

  _lerCache() {
    try {
      const raw = localStorage.getItem(this._CACHE_KEY);
      if (!raw) return null;
      const cache = JSON.parse(raw);
      if (!cache || !Array.isArray(cache.cultos)) return null;
      return cache;
    } catch (e) { return null; }
  },

  _dataISO(v) {
    if (!v) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(v)) {
      const [d, m, a] = v.split('/');
      return `${a}-${m}-${d}`;
    }
    return '';
  },

  _ordenarPorData(lista) {
    return [...lista].sort((a, b) => {
      const da = this._dataISO(a.Data);
      const db = this._dataISO(b.Data);
      if (!da) return 1;
      if (!db) return -1;
      return db.localeCompare(da);
    });
  },

  async render() {
    const c = document.getElementById('content');
    if (!c) return;

    c.innerHTML = UI.loading('Carregando cultos...');

    try {
      const [cultos, membros] = await Promise.all([
        API.listar(CONFIG.TABELAS.PRESENCAS),
        API.listar(CONFIG.TABELAS.MEMBROS)
      ]);
      
      this._dados = cultos || [];
      this._membros = membros || [];
      this._salvarCache();
      this._renderTudo();
    } catch (e) {
      const cache = e.transitorio ? this._lerCache() : null;
      if (cache) {
        this._dados = cache.cultos;
        this._membros = cache.membros || [];
        this._renderTudo();
        UI.toast('Sem conexão com o servidor — exibindo dados salvos.', 'warning', 6000);
        return;
      }

      c.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon" style="color:#dc2626;"><i class="fas fa-exclamation-triangle"></i></div>
          <div class="empty-state-title">Erro ao carregar</div>
          <div class="empty-state-text">${UI.escapar(e.message)}</div>
          <button class="btn btn-primary" style="margin-top:16px;" onclick="Presenca.render()">
            <i class="fas fa-rotate-right"></i> Tentar novamente
          </button>
        </div>
      `;
    }
  },

  _renderTudo() {
    const c = document.getElementById('content');
    const lista = this._ordenarPorData(this._dados);

    c.innerHTML = `
      <div class="data-card" style="margin-bottom:24px; background:linear-gradient(135deg, #2563eb, #7c3aed); color:#fff; border:none; padding:24px; border-radius:16px; display:flex; justify-content:space-between; align-items:center;">
        <div>
          <h2 style="margin:0 0 8px 0; font-size:22px; display:flex; align-items:center; gap:8px;">
            <i class="fas fa-church"></i> Cultos
          </h2>
          <p style="margin:0; font-size:14px; opacity:0.9;">${lista.length} culto(s) no período</p>
        </div>
        <button class="btn btn-success" style="background:#10b981; border:none; font-weight:700;" onclick="Presenca.novo()">
          <i class="fas fa-plus"></i> Novo culto
        </button>
      </div>

      ${this._renderAlertaFaltasGraves()}

      <div class="data-card" style="padding:0; overflow:hidden;">
        <div class="data-table-wrap">
          <table class="data-table">
            <thead style="background:#1e293b; color:#fff;">
              <tr>
                <th>Data</th>
                <th>Tipo</th>
                <th>Tema</th>
                <th>Pregador</th>
                <th>Presentes</th>
                <th>Taxa</th>
                <th>Faltantes</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              ${lista.length === 0 ? '<tr><td colspan="8" style="text-align:center; padding:20px;">Nenhum culto registrado</td></tr>' : ''}
              ${lista.map((p, index) => this._renderLinha(p, index, lista)).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  _listarFaltasGraves() {
    const lista = this._ordenarPorData(this._dados);
    const ultimos = lista.slice(0, 6);
    if (ultimos.length < 6) return [];

    const presentesPorCulto = ultimos.map(culto => {
      try { return new Set(JSON.parse(culto.MembrosPresentes || '[]').map(String)); }
      catch (e) { return new Set(); }
    });

    const compareceuAntes = new Set();
    for (let i = 6; i < lista.length; i++) {
      let ids = [];
      try { ids = JSON.parse(lista[i].MembrosPresentes || '[]'); } catch (e) {}
      ids.forEach(id => compareceuAntes.add(String(id)));
    }

    return this._membros
      .filter(m => (m.Situação || 'Ativo') === 'Ativo')
      .filter(m => compareceuAntes.size === 0 || compareceuAntes.has(String(m.sheetRowIndex)))
      .map(m => ({
        membro: m,
        faltas: presentesPorCulto.filter(set => !set.has(String(m.sheetRowIndex))).length
      }))
      .filter(x => x.faltas === 6)
      .sort((a, b) => (a.membro.Nome || '').localeCompare(b.membro.Nome || ''));
  },

  _renderAlertaFaltasGraves() {
    const graves = this._listarFaltasGraves();
    if (graves.length === 0) return '';

    return `
      <div class="pres-faltas-graves" style="margin-bottom:24px;">
        <h4 class="pres-faltas-graves-titulo">
          <i class="fas fa-hand-holding-heart"></i> Tratamento Especial: irmãos ausentes nos 6 últimos cultos (${graves.length})
        </h4>
        <div class="pres-faltas-graves-lista">
          ${graves.map(({ membro: m, faltas }) => {
            const telLimpo = (m.Telefone || '').replace(/\D/g, '');
            const nomeChamada = m.Apelido ? m.Apelido : (m.Nome || '').split(' ')[0];
            const msgWpp = encodeURIComponent(`Olá ${nomeChamada}, a paz do Senhor! Passamos só para deixar um abraço e saber como você está. Sentimos sua falta nos últimos cultos e ficamos um pouco preocupados — não é cobrança, é porque você é como família para nós e nos importamos de verdade com você. O próprio Jesus disse: "Vinde a mim, todos os que estais cansados e oprimidos, e eu vos aliviarei" (Mateus 11:28). Se estiver passando por algo difícil, seja de saúde, no trabalho, na família ou qualquer outra coisa, por favor não guarde isso só para você: o pastor está à disposição para conversar e te acolher com muito carinho, como o bom pastor que cuida das suas ovelhas (Salmos 23:1). Pode falar ou mandar uma mensagem para ele clicando direto aqui: https://wa.me/557196590773 (número +55 71 9659-0773). Estamos orando por você e por sua família, confiando que "o meu Deus suprirá todas as vossas necessidades" (Filipenses 4:19). Queremos muito te ver de novo, mas acima de tudo queremos que você esteja bem. Um abraço apertado da família PIBENS!`);

            return `
              <div class="pres-faltas-graves-item">
                <div class="pres-faltas-graves-info">
                  <span class="pres-faltas-graves-membro"><strong>${UI.escapar(m.Nome)}</strong>${m.Apelido ? ` (${UI.escapar(m.Apelido)})` : ''}</span>
                  <span class="pres-faltas-graves-badge"><i class="fas fa-user-slash"></i> ${faltas} cultos seguidos</span>
                </div>
                ${telLimpo
                  ? `<a href="https://wa.me/55${telLimpo}?text=${msgWpp}" target="_blank" rel="noopener noreferrer" class="pres-faltas-graves-whatsapp"><i class="fab fa-whatsapp"></i> Zap — Tratamento Especial</a>`
                  : `<span class="pres-alerta-sem-telefone">Sem telefone</span>`}
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  },

  _renderLinha(p, index, listaCompleta) {
    const total = parseInt(p.TotalPresentes) || 0;
    const taxa = total > 0 ? Math.min(Math.round((total / 60) * 100), 100) : 0;
    const corTaxa = taxa >= 70 ? '#10b981' : taxa >= 50 ? '#f59e0b' : '#dc2626';

    let faltantesDesteCulto = [];

    const cultoAnterior = listaCompleta[index + 1];
    if (cultoAnterior) {
      let presAnterior = [];
      let presAtual = [];
      try { presAnterior = JSON.parse(cultoAnterior.MembrosPresentes || '[]'); } catch(e) {}
      try { presAtual = JSON.parse(p.MembrosPresentes || '[]'); } catch(e) {}

      faltantesDesteCulto = this._membros.filter(m => 
        presAnterior.includes(String(m.sheetRowIndex)) && 
        !presAtual.includes(String(m.sheetRowIndex)) &&
        (m.Situação || 'Ativo') === 'Ativo'
      );
    }

    const qtdFaltantes = faltantesDesteCulto.length;

    const botaoFaltantes = qtdFaltantes > 0 
      ? `<button class="btn btn-sm pres-faltantes-btn" onclick="Presenca.ver('${p.sheetRowIndex}')" title="Ver quem faltou"><i class="fas fa-user-slash"></i> ${qtdFaltantes}</button>`
      : `<span class="pres-sem-faltantes">—</span>`;

    const temLink = p['Link do Culto'] && p['Link do Culto'].trim() !== '';
    const botaoYoutube = temLink 
      ? `<a href="${p['Link do Culto']}" target="_blank" class="btn btn-danger btn-sm" style="background:#dc2626; border:none; display:flex; align-items:center; justify-content:center;" title="Assistir no YouTube"><i class="fab fa-youtube"></i></a>` 
      : '';

    return `
      <tr>
        <td style="font-weight:600;">${UI.dataBR(p.Data)}</td>
        <td><span class="badge pres-tipo-badge">${UI.escapar(p.Tipo)}</span></td>
        <td>${UI.escapar(p.Tema || '—')}</td>
        <td>${UI.escapar(p.Pregador || '—')}</td>
        <td style="font-weight:700;">${total}</td>
        <td style="color:${corTaxa}; font-weight:700;">${taxa}%</td>
        <td style="text-align:center;">${botaoFaltantes}</td>
        <td class="col-actions" style="display:flex; gap:6px;">
          ${botaoYoutube}
          <button class="btn btn-success btn-sm" onclick="Presenca.editar('${p.sheetRowIndex}')" title="Editar"><i class="fas fa-edit"></i></button>
          <button class="btn btn-primary btn-sm" onclick="Presenca.ver('${p.sheetRowIndex}')" title="Fazer Check-in"><i class="fas fa-eye"></i></button>
          <button class="btn btn-danger btn-sm" onclick="Presenca.remover('${p.sheetRowIndex}')" title="Remover"><i class="fas fa-trash"></i></button>
        </td>
      </tr>
    `;
  },

  novo() { this._abrirForm(null); },
  editar(id) { const r = this._dados.find(p => p.sheetRowIndex == id); if (r) this._abrirForm(r); },

  async ver(id, focarFaltantes = false) {
    const p = this._dados.find(x => x.sheetRowIndex == id);
    if (!p) return;

    UI.openModal(`📋 Chamada: ${UI.dataBR(p.Data)} - ${UI.escapar(p.Tipo)}`, UI.loading('Carregando membros...'), '');

    try {
      const listaMembros = this._membros.filter(m => (m.Situação || 'Ativo') === 'Ativo').sort((a,b) => (a.Nome||'').localeCompare(b.Nome||''));
      let presentes = [];
      try { if (p.MembrosPresentes) presentes = JSON.parse(p.MembrosPresentes); } catch (e) { presentes = []; }

      const listaCompleta = this._ordenarPorData(this._dados);
      const indexAtual = listaCompleta.findIndex(x => x.sheetRowIndex == id);
      
      let faltantes = [];
      if (indexAtual < listaCompleta.length - 1) {
        const cultoAnterior = listaCompleta[indexAtual + 1];
        let presAnterior = [];
        try { presAnterior = JSON.parse(cultoAnterior.MembrosPresentes || '[]'); } catch(e) {}
        
        faltantes = listaMembros.filter(m => 
          presAnterior.includes(String(m.sheetRowIndex)) && 
          !presentes.includes(String(m.sheetRowIndex))
        );
      }

      const linkYoutube = p['Link do Culto'] && p['Link do Culto'].trim() !== ''
        ? `<div style="margin-bottom:16px;"><a href="${p['Link do Culto']}" target="_blank" style="display:inline-flex; align-items:center; gap:8px; background:#dc2626; color:#fff; padding:10px 16px; border-radius:8px; text-decoration:none; font-weight:600; font-size:14px;"><i class="fab fa-youtube"></i> Assistir Gravação do Culto</a></div>`
        : '';

      const html = `
        ${faltantes.length > 0 ? `
          <div class="pres-alerta-ausentes ${focarFaltantes ? 'is-focused' : ''}">
            <h4 class="pres-alerta-ausentes-titulo">
              <i class="fas fa-heart"></i> Cuidado Pastoral: Ausentes neste culto (${faltantes.length})
            </h4>
            <div class="pres-alerta-ausentes-lista">
              ${faltantes.map(m => {
                const telLimpo = (m.Telefone || '').replace(/\D/g, '');
                
                // LÓGICA HUMANIZADA: Pega o apelido ou o primeiro nome
                const nomeChamada = m.Apelido ? m.Apelido : (m.Nome || '').split(' ')[0];
                
                // Mensagem mais acolhedora e pessoal
                const msgWpp = encodeURIComponent(`Olá ${nomeChamada}, a paz do Senhor! Sentimos muito a sua falta no culto de ${UI.dataBR(p.Data)}. Sua presença faz falta à nossa família da igreja, e o culto não é o mesmo sem você. Queremos lembrar, com carinho, do nosso compromisso de nos reunirmos para congregar e fortalecer a fé uns dos outros. Esperamos você no próximo culto! Se estiver passando por um momento difícil ou precisar conversar, conte conosco. Estamos orando por você e por sua família. Receba nosso abraço fraterno.`);
                
                return `
                  <div class="pres-alerta-ausentes-item">
                    <span class="pres-alerta-ausentes-membro"><strong>${UI.escapar(m.Nome)}</strong> ${m.Apelido ? `(${UI.escapar(m.Apelido)})` : ''}</span>
                    ${telLimpo ? `<a href="https://wa.me/55${telLimpo}?text=${msgWpp}" target="_blank" rel="noopener noreferrer" class="pres-alerta-whatsapp"><i class="fab fa-whatsapp"></i> Enviar Carinho</a>` : `<span class="pres-alerta-sem-telefone">Sem telefone</span>`}
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}

        ${linkYoutube}

        <div class="pres-modal-resumo">
          <div class="pres-modal-resumo-card"><span class="pres-modal-resumo-label">TOTAL PRESENTES</span><div class="pres-modal-resumo-total">${p.TotalPresentes || 0}</div></div>
          <div class="pres-modal-resumo-card"><span class="pres-modal-resumo-label">VISITANTES</span><div class="pres-modal-resumo-valor">${UI.escapar(p.Visitantes || 'Nenhum')}</div></div>
          <div class="pres-modal-resumo-card"><span class="pres-modal-resumo-label">PREGADOR</span><div class="pres-modal-resumo-valor">${UI.escapar(p.Pregador || '—')}</div></div>
        </div>

        <div class="pres-modal-lista">
          <div class="pres-modal-lista-header"><strong>Lista de Presença</strong><span id="contador-checkin">${presentes.length} marcados</span></div>
          <div class="pres-modal-lista-itens">
            ${listaMembros.map(m => {
              const isChecked = presentes.includes(String(m.sheetRowIndex)) || presentes.includes(m.Nome);
              const nomeExibicao = `${UI.escapar(m.Nome)}${m.Apelido ? ` <span class="pres-modal-apelido">(${UI.escapar(m.Apelido)})</span>` : ''}`;
              return `<label class="pres-modal-checkin-item ${isChecked ? 'is-checked' : ''}"><input type="checkbox" class="check-membro" value="${m.sheetRowIndex}" ${isChecked ? 'checked' : ''} onchange="Presenca._atualizarContador(this)"><span class="pres-modal-checkin-nome">${nomeExibicao}</span></label>`;
            }).join('')}
          </div>
        </div>
      `;

      const botoes = `<button class="btn btn-neutral" onclick="UI.closeModal()">Fechar</button><button class="btn btn-success" onclick="Presenca._salvarCheckin('${p.sheetRowIndex}')"><i class="fas fa-check-double"></i> Salvar Presença</button>`;
      document.getElementById('modal-body').innerHTML = html;
      document.getElementById('modal-footer').innerHTML = botoes;

    } catch (err) { UI.toast('Erro: ' + err.message, 'error'); }
  },

  _atualizarContador(input) {
    if (input) input.closest('.pres-modal-checkin-item')?.classList.toggle('is-checked', input.checked);
    const m = document.querySelectorAll('.check-membro:checked').length;
    const el = document.getElementById('contador-checkin');
    if (el) el.textContent = m + ' marcados';
  },

  async _salvarCheckin(idCulto) {
    const checkboxes = document.querySelectorAll('.check-membro:checked');
    const presentes = Array.from(checkboxes).map(cb => cb.value);
    const p = this._dados.find(x => x.sheetRowIndex == idCulto);
    if (!p) return UI.toast('Registro não encontrado. Recarregue a página e tente novamente.', 'error');

    const dadosAtualizados = { ...p, TotalPresentes: presentes.length.toString(), MembrosPresentes: JSON.stringify(presentes) };

    try {
      await API.salvar(CONFIG.TABELAS.PRESENCAS, dadosAtualizados, idCulto);
      const idx = this._dados.findIndex(x => x.sheetRowIndex == idCulto);
      if (idx >= 0) this._dados[idx] = dadosAtualizados;
      this._salvarCache();
      UI.toast('Presença salva com sucesso!', 'success');
      UI.closeModal();
      this.render();
    } catch (e) { UI.toast('Erro ao salvar: ' + e.message, 'error'); }
  },

  _abrirForm(registro) {
    const ehEdicao = !!registro;
    const campos = CONFIG.CAMPOS.Presencas;

    const camposHTML = campos.map(campo => {
      let valor = registro ? (registro[campo.nome] || '') : '';
      if (campo.tipo === 'date' && valor) valor = UI.dataInput(valor);
      let placeholder = campo.nome;
      if (campo.nome === 'Visitantes') placeholder = 'Ex: Maria Silva, João Pedro (2)';
      else if (campo.nome === 'Observacoes') placeholder = 'Alguma observação sobre o culto...';
      else if (campo.nome === 'Tema') placeholder = 'Ex: O amor de Deus';
      else if (campo.nome === 'Pregador') placeholder = 'Ex: Pastor Alexandro';
      else if (campo.nome === 'Link do Culto') placeholder = 'Ex: https://www.youtube.com/watch?v=...';

      let input = '';
      if (campo.nome === 'Visitantes' || campo.tipo === 'textarea') input = `<textarea class="form-textarea" name="${campo.nome}" rows="3" placeholder="${placeholder}">${UI.escapar(valor)}</textarea>`;
      else if (campo.tipo === 'select') { const opts = (campo.opcoes || []).map(o => `<option value="${o}" ${valor === o ? 'selected' : ''}>${o}</option>`).join(''); input = `<select class="form-select" name="${campo.nome}"><option value="">— Selecione —</option>${opts}</select>`; }
      else input = `<input class="form-input" type="${campo.tipo}" name="${campo.nome}" value="${UI.escapar(valor)}" placeholder="${placeholder}">`;

      const isFull = (campo.nome === 'Visitantes' || campo.tipo === 'textarea' || campo.nome === 'Tema' || campo.nome === 'Link do Culto');
      const classeGrid = isFull ? 'form-grid-full' : '';

      return `<div class="form-group ${classeGrid}"><label class="form-label ${campo.obrigatorio ? 'form-label-required' : ''}">${campo.nome}</label>${input}</div>`;
    }).join('');

    const html = `<div class="form-secao"><div class="form-grid">${camposHTML}</div></div>`;
    const botoes = `<button class="btn btn-neutral" onclick="UI.closeModal()">Cancelar</button><button class="btn btn-success" onclick="Presenca._salvar('${registro?.sheetRowIndex || ''}')"><i class="fas fa-save"></i> Salvar</button>`;
    UI.openModal(ehEdicao ? '✏️ Editar Culto' : '⛪ Novo Culto', html, botoes);
  },

  async _salvar(id) {
    const form = document.getElementById('modal-body');
    const dados = {};
    CONFIG.CAMPOS.Presencas.forEach(campo => { const input = form.querySelector(`[name="${campo.nome}"]`); if (input) dados[campo.nome] = input.value.trim(); });
    if (!dados.Data || !dados.Tipo) return UI.toast('Data e Tipo são obrigatórios', 'error');
    if (id) {
      const existente = this._dados.find(x => x.sheetRowIndex == id);
      if (existente && existente.MembrosPresentes) dados.MembrosPresentes = existente.MembrosPresentes;
    }
    try { await API.salvar(CONFIG.TABELAS.PRESENCAS, dados, id ? parseInt(id) : null); UI.toast('Culto salvo com sucesso!', 'success'); UI.closeModal(); this.render(); } catch (e) { UI.toast('Erro: ' + e.message, 'error'); }
  },

  async remover(id) {
    const ok = await UI.confirmar(`Remover este registro de culto?`, 'Remover');
    if (!ok) return;
    try { await API.remover(id, 'Presencas'); UI.toast('Culto removido!', 'success'); this.render(); } catch (e) { UI.toast('Erro: ' + e.message, 'error'); }
  }

};
console.log('%c[Presenca] Módulo carregado v2.8 (WhatsApp Pastoral)', 'color:#64748b;font-size:11px;');
