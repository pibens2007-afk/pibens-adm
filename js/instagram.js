/* ============================================================
   PIBENS ADM — Módulo Instagram v1.0
   ============================================================
   Publicação de posts via Instagram Graph API (backend Apps Script)
   ============================================================ */

const Instagram = {

  render() {
    const c = document.getElementById('content');
    if (!c) return;

    c.innerHTML = `
      <div class="data-card" style="margin-bottom:24px; background:linear-gradient(135deg, #e1306c, #8134af, #f58529); color:#fff; border:none; padding:24px; border-radius:16px;">
        <h2 style="margin:0 0 8px 0; font-size:22px; display:flex; align-items:center; gap:8px;">
          <i class="fab fa-instagram"></i> Publicar no Instagram
        </h2>
        <p style="margin:0; font-size:14px; opacity:0.92;">Escolha uma imagem do repositório e escreva a legenda.</p>
      </div>

      <div class="data-card">
        <div class="form-grid">
          <div class="form-group form-grid-full">
            <label class="form-label">Imagem (arquivo do repositório ou URL pública)</label>
            <input id="ig-imagem" class="form-input" placeholder="ex: img/culto.jpg ou https://...">
            <small style="color:var(--text-muted); font-size:12px; margin-top:6px; display:block;">
              O Instagram exige JPEG (.jpg/.jpeg). Para imagem no repositório, envie o arquivo e informe o caminho (ex: img/post.jpg).
            </small>
          </div>
          <div class="form-group form-grid-full">
            <label class="form-label">Legenda</label>
            <textarea id="ig-legenda" class="form-textarea" rows="5" placeholder="Escreva a legenda do post..."></textarea>
          </div>
        </div>

        <div id="ig-preview"></div>

        <div style="display:flex; gap:12px; margin-top:20px; flex-wrap:wrap;">
          <button class="btn btn-neutral" onclick="Instagram._atualizarPreview()">
            <i class="fas fa-eye"></i> Atualizar prévia
          </button>
          <button class="btn btn-success" id="ig-publicar" onclick="Instagram.publicar()">
            <i class="fab fa-instagram"></i> Publicar
          </button>
        </div>
      </div>
    `;

    const img = document.getElementById('ig-imagem');
    const leg = document.getElementById('ig-legenda');
    if (img) img.addEventListener('input', () => this._atualizarPreview());
    if (leg) leg.addEventListener('input', () => this._atualizarPreview());
    this._atualizarPreview();
  },

  _resolverUrl(valor) {
    const v = String(valor || '').trim();
    if (!v) return '';
    if (/^https?:\/\//i.test(v)) return v;
    const base = location.origin + location.pathname.replace(/[^/]*$/, '');
    return base + v.replace(/^\/+/, '');
  },

  _atualizarPreview() {
    const img = document.getElementById('ig-imagem');
    const leg = document.getElementById('ig-legenda');
    const box = document.getElementById('ig-preview');
    if (!box) return;

    const url = this._resolverUrl(img && img.value);
    const texto = leg ? leg.value.trim() : '';

    if (!url && !texto) {
      box.innerHTML = `<div style="margin-top:20px; padding:28px; text-align:center; color:var(--text-muted); border:1px dashed var(--border); border-radius:12px;">
        <i class="far fa-image" style="font-size:28px; display:block; margin-bottom:8px;"></i>
        A prévia do post aparecerá aqui.
      </div>`;
      return;
    }

    box.innerHTML = `
      <div style="margin-top:20px; display:flex; justify-content:center;">
        <div style="width:100%; max-width:360px; background:var(--bg-card); border:1px solid var(--border); border-radius:14px; overflow:hidden;">
          <div style="display:flex; align-items:center; gap:10px; padding:12px 14px;">
            <div style="width:36px; height:36px; border-radius:50%; background:linear-gradient(135deg, #e1306c, #8134af, #f58529); display:flex; align-items:center; justify-content:center; color:#fff;">
              <i class="fab fa-instagram"></i>
            </div>
            <strong style="color:var(--text);">pibens</strong>
          </div>
          ${url ? `<img src="${UI.escapar(url)}" alt="Prévia" style="width:100%; aspect-ratio:1/1; object-fit:cover; background:var(--bg-hover);" onerror="this.style.display='none'; this.parentElement.insertAdjacentHTML('afterbegin','<div style=&quot;aspect-ratio:1/1; display:flex; align-items:center; justify-content:center; color:var(--danger); font-size:13px; padding:20px; text-align:center;&quot;>Não foi possível carregar a imagem. Confira o caminho/URL.</div>');">` : ''}
          <div style="padding:14px; color:var(--text-soft); font-size:14px; white-space:pre-wrap;">${texto ? UI.escapar(texto) : '<span style="color:var(--text-muted);">Sem legenda</span>'}</div>
        </div>
      </div>
    `;
  },

  async publicar() {
    const img = document.getElementById('ig-imagem');
    const leg = document.getElementById('ig-legenda');
    const btn = document.getElementById('ig-publicar');

    const url = this._resolverUrl(img && img.value);
    const legenda = leg ? leg.value.trim() : '';

    if (!url) return UI.toast('Informe a imagem do post.', 'error');
    if (!/^https?:\/\//i.test(url)) return UI.toast('Caminho/URL da imagem inválido.', 'error');

    if (!/\.(jpe?g)(\?|#|$)/i.test(url)) {
      const ok = await UI.confirmar('O Instagram exige imagem JPEG (.jpg/.jpeg). Deseja continuar mesmo assim?', 'Continuar');
      if (!ok) return;
    }

    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Publicando...'; }

    try {
      const r = await API.call('instagramPublicar', [{ imageUrl: url, caption: legenda }]);
      UI.toast('Post publicado no Instagram!', 'success', 6000);

      const box = document.getElementById('ig-preview');
      if (box) {
        const link = r && r.permalink ? `<a href="${r.permalink}" target="_blank" rel="noopener noreferrer" style="color:var(--primary-dark); font-weight:700;">Ver post publicado</a>` : '';
        box.innerHTML = `<div style="margin-top:20px; padding:20px; text-align:center; border:1px solid var(--border); border-radius:12px; background:var(--bg-hover);">
          <i class="fas fa-check-circle" style="color:var(--success); font-size:32px; display:block; margin-bottom:8px;"></i>
          <strong style="display:block; margin-bottom:6px; color:var(--text);">Publicado com sucesso!</strong>
          ${link}
        </div>`;
      }
      if (img) img.value = '';
      if (leg) leg.value = '';
    } catch (e) {
      UI.toast('Erro ao publicar: ' + e.message, 'error', 8000);
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fab fa-instagram"></i> Publicar'; }
    }
  }

};

console.log('%c[Instagram] Módulo carregado v1.0', 'color:#64748b;font-size:11px;');
