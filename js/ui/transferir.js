// Levar um personagem a outro aparelho por QR code: a ficha vai compactada dentro do link (#qr=...), sem o retrato.
const QR_LIMITE = 2600; // caracteres do link; acima disso o QR fica denso demais para ler na tela
const _TEXTOS_FOLHA = ['historia', 'aparencia', 'personalidade', 'ideais', 'vinculos', 'defeitos', 'aliados', 'notas'];

const _b64url = (u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const _deB64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function _fluxo(entrada, Transform) { return new Uint8Array(await new Response(new Blob([entrada]).stream().pipeThrough(new Transform('deflate-raw'))).arrayBuffer()); }

const _catalogoDe = (ref) => String(ref).startsWith('magico-') ? (db.magicos || []).find(m => m.id === ref) : lojaPorId(ref);
// Itens da loja viajam só com o que difere do catálogo (o resto é refeito no destino pelo `ref`).
function _compactarItem(i) {
    const l = i.ref && _catalogoDe(i.ref); if (!l) return i;
    const base = itemDeLoja(l), c = { id: i.id, ref: i.ref, qtd: i.qtd };
    Object.keys(i).forEach(k => { if (!(k in c) && JSON.stringify(i[k]) !== JSON.stringify(base[k])) c[k] = i[k]; });
    c.c = 1; return c;
}
function _expandirItem(c) {
    if (!c.c) return c;
    const l = _catalogoDe(c.ref); if (!l) return c;
    const { c: _, ...resto } = c; return { ...itemDeLoja(l), ...resto };
}
function _registroLeve(reg, semTextos) {
    const r = JSON.parse(JSON.stringify(reg));
    delete r.estado.retrato; delete r.estado.retratoOrig; delete r.estado.retratoPos;
    r.estado.inventario = (r.estado.inventario || []).map(_compactarItem);
    if (semTextos && r.estado.folha) _TEXTOS_FOLHA.forEach(k => { r.estado.folha[k] = ''; });
    return r;
}
// { url, semTextos } ou { erro }. Tenta a ficha inteira (sem retrato) e, se não couber, sem os textos longos.
async function linkQrDoPersonagem(id) {
    const reg = obterPersonagem(id); if (!reg) return { erro: 'Personagem não encontrado.' };
    if (typeof CompressionStream === 'undefined') return { erro: 'Este navegador não comprime dados: use Exportar (JSON).' };
    const base = location.origin + location.pathname;
    for (const semTextos of [false, true]) {
        const url = base + '#qr=' + _b64url(await _fluxo(JSON.stringify(_registroLeve(reg, semTextos)), CompressionStream));
        if (url.length <= QR_LIMITE) return { url, semTextos };
    }
    return { erro: 'A ficha é grande demais para caber num QR code. Use Exportar (JSON).' };
}

function _fecharQr() { const m = porId('qr-modal'); if (m) m.remove(); }
async function abrirQr(id) {
    _fecharQr();
    const m = document.createElement('div'); m.id = 'qr-modal'; m.className = 'qr-modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'Levar para o celular');
    m.innerHTML = '<div class="qr-caixa"><p>Gerando...</p></div>'; document.body.appendChild(m);
    m.addEventListener('click', (e) => { if (e.target === m) _fecharQr(); });
    const r = await linkQrDoPersonagem(id), caixa = m.firstChild;
    const local = ['localhost', '127.0.0.1'].includes(location.hostname);
    const aviso = `<div class="aviso info"><b>Melhor forma de levar tudo</b>Para levar o personagem completo, com o retrato, use <b>Exportar</b> (arquivo JSON) e importe no celular. O QR code leva a ficha sem a imagem.</div>`;
    const botoes = `<div class="qr-acoes"><button type="button" onclick="UI.exportar('${id}')">Baixar JSON</button><button type="button" class="sec" onclick="UI.qrFechar()">Fechar</button></div>`;
    if (r.erro) { caixa.innerHTML = `<h3>Levar para o celular</h3><div class="aviso erro"><b>Não foi possível gerar o QR code</b>${esc(r.erro)}</div>${aviso}${botoes}`; return; }
    const qr = qrcode(0, 'L'); qr.addData(r.url); qr.make();
    caixa.innerHTML = `<h3>Levar para o celular</h3>
        <div class="qr-img">${qr.createSvgTag({ cellSize: 4, margin: 4, scalable: true })}</div>
        <p class="meta">Aponte a câmera do celular para o código. O app abre, importa o personagem e mostra a Ficha ao vivo.</p>
        ${local ? '<div class="aviso erro"><b>Endereço local</b>Este app está em localhost: o celular só abre o link se o app estiver publicado (ex.: GitHub Pages).</div>' : ''}
        <p><b>Vai no QR code:</b> raça, classe, nível, atributos, escolhas, inventário, PV, espaços e usos gastos, moedas${r.semTextos ? '' : ' e os textos (história, personalidade, anotações)'}.</p>
        <p><b>Não vai:</b> o retrato${r.semTextos ? ' e os textos longos (história, personalidade, anotações), que não couberam' : ''}.</p>
        ${aviso}${botoes}`;
}

// Ao abrir o app por um link de QR code: importa o personagem e abre a Ficha ao vivo.
async function importarDoLink() {
    if (!location.hash.startsWith('#qr=')) return;
    const dados = location.hash.slice(4); history.replaceState(null, '', location.pathname + location.search);
    try {
        const o = JSON.parse(new TextDecoder().decode(await _fluxo(_deB64url(dados), DecompressionStream)));
        o.estado.inventario = (o.estado.inventario || []).map(_expandirItem);
        const r = importarPersonagem(JSON.stringify(o));
        if (r.erro) return avisar(r.erro, true);
        UI.abrirViva(r.id); avisar('Personagem recebido por QR code.');
    } catch (e) { avisar('QR code inválido ou incompleto.', true); }
}

Object.assign(UI, { qr: abrirQr, qrFechar: _fecharQr });
