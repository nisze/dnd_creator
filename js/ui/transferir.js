// Levar um personagem a outro aparelho por QR code: a ficha vai compactada dentro do link (#qr=...), sem o retrato.
const QR_LIMITE = 2600; // caracteres do link; acima disso o QR fica denso demais para ler na tela
const _TEXTOS_FOLHA = ['historia', 'historiaAuto', 'aparencia', 'personalidade', 'ideais', 'vinculos', 'defeitos', 'aliados', 'notas'];
// Do mais completo ao mais enxuto; cada nível tira mais coisas até a ficha caber. `omite` aparece na janela.
const QR_NIVEIS = [
    { omite: [] },
    { omite: ['os textos da ficha (história, personalidade, anotações)'] },
    { omite: ['os textos da ficha (história, personalidade, anotações)', 'as justificativas do antecedente e o histórico de níveis'] },
    { omite: ['os textos da ficha (história, personalidade, anotações)', 'as justificativas do antecedente e o histórico de níveis', 'cabeçalho e defesas extras da ficha'] }
];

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
function _registroLeve(reg, nivel) {
    const r = JSON.parse(JSON.stringify(reg)), e = r.estado;
    delete e.retrato; delete e.retratoOrig; delete e.retratoPos;
    e.inventario = (e.inventario || []).map(_compactarItem);
    if (nivel >= 1 && e.folha) _TEXTOS_FOLHA.forEach(k => { e.folha[k] = ''; });
    if (nivel >= 2) { e.justificativas = {}; e.historico = []; }
    if (nivel >= 3 && e.folha) { const f = e.folha; e.folha = { moedas: f.moedas, vivo: f.vivo, ouroAutoPC: f.ouroAutoPC, xp: f.xp }; }
    return r;
}
// { url, omite } ou { erro }. Tenta a ficha inteira (sem retrato) e vai tirando partes até caber.
async function linkQrDoPersonagem(id) {
    const reg = obterPersonagem(id); if (!reg) return { erro: 'Personagem não encontrado.' };
    if (typeof CompressionStream === 'undefined') return { erro: 'Este navegador não comprime dados: use Exportar (JSON).' };
    const base = location.origin + location.pathname;
    for (let n = 0; n < QR_NIVEIS.length; n++) {
        const url = base + '#qr=' + _b64url(await _fluxo(JSON.stringify(_registroLeve(reg, n)), CompressionStream));
        if (url.length <= QR_LIMITE) return { url, omite: QR_NIVEIS[n].omite };
    }
    return { erro: 'A ficha é grande demais para caber num QR code, mesmo só com o essencial. Use Exportar (JSON).' };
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
        <p><b>Vai no QR code:</b> raça, classe, nível, atributos, escolhas, inventário, PV, espaços e usos gastos e moedas${r.omite.length ? '' : ', além dos textos (história, personalidade, anotações)'}.</p>
        <p><b>Não vai:</b> o retrato${r.omite.length ? ', ' + r.omite.join(', ') + ' (não couberam)' : ''}.</p>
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
