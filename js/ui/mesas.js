// Mesas (jogo em grupo): criar, entrar e listar. Fala com a API em api/index.php (projeto dnd_mesas).
// O navegador se identifica por um token aleatório guardado aqui; a chave do mestre só aparece uma vez, por isso fica guardada neste aparelho.
const MESAS_API = 'api/index.php';
const MESAS_K_DISP = 'dnd5e.dispositivo.v1', MESAS_K_LOCAL = 'dnd5e.mesas.v1';
const mesasEst = { lista: null, erro: null, carregando: false, aberta: null, nova: null, form: null, mais: {}, combatePorMesa: {}, imagens: {}, descSel: {}, pedidoDesde: null, pcAberto: {}, persTodos: false, rasc: { nome: '', apelido: '', modo: 'livre', livros: {}, imagem: null } };

function mesasDispositivo() {
    let t = null; try { t = localStorage.getItem(MESAS_K_DISP); } catch (e) { /* sem armazenamento */ }
    if (!/^[a-f0-9]{64}$/.test(t || '')) {
        const b = new Uint8Array(32); crypto.getRandomValues(b); t = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
        try { localStorage.setItem(MESAS_K_DISP, t); } catch (e) { /* sem armazenamento */ }
    }
    return t;
}
const mesasLocal = () => { try { return JSON.parse(localStorage.getItem(MESAS_K_LOCAL)) || {}; } catch (e) { return {}; } };
function mesasGuardar(codigo, dados) { const l = mesasLocal(); l[codigo] = Object.assign(l[codigo] || {}, dados); try { localStorage.setItem(MESAS_K_LOCAL, JSON.stringify(l)); } catch (e) { /* sem armazenamento */ } }
const mesaLink = (codigo) => location.origin + location.pathname + '#/mesa/' + codigo;

async function apiMesas(acao, opcoes) {
    const o = opcoes || {};
    let r;
    try {
        r = await fetch(MESAS_API + '?acao=' + acao + (o.query ? '&' + new URLSearchParams(o.query) : ''), { method: o.corpo ? 'POST' : 'GET', headers: { 'X-Dispositivo': mesasDispositivo(), 'Content-Type': 'application/json' }, body: o.corpo ? JSON.stringify(o.corpo) : undefined });
    } catch (e) { throw new Error('Não foi possível falar com o servidor das mesas.'); }
    let d = null; try { d = await r.json(); } catch (e) { /* resposta que não é JSON */ }
    if (!d || typeof d !== 'object') throw new Error('O servidor das mesas não está disponível neste endereço.');
    if (!d.ok) throw new Error(d.erro || 'Erro no servidor das mesas.');
    return d;
}

const _papelRot = (p) => p === 'mestre' ? 'Mestre' : 'Jogador';

// Miniatura redonda (96px) do retrato: vai no resumo para a mesa e o mestre reconhecerem o personagem.
const _miniFotos = {};
const _miniChave = (src) => src.length + ':' + src.slice(60, 100) + src.slice(-40);
const _miniFotoCache = (src) => (src ? _miniFotos[_miniChave(src)] || null : null);
function _miniFotoGerar(src, foco) {
    const chave = _miniChave(src) + (foco ? '@' + foco.join(',') : '');
    if (_miniFotos[chave] !== undefined) return Promise.resolve(_miniFotos[chave]);
    return new Promise(ok => {
        const img = new Image();
        img.onload = () => {
            try {
                const n = 96, cv = document.createElement('canvas'); cv.width = cv.height = n;
                const ctx = cv.getContext('2d'); ctx.fillStyle = '#2a2318'; ctx.fillRect(0, 0, n, n);
                const k = Math.max(n / img.width, n / img.height), w = img.width * k, h = img.height * k;
                ctx.drawImage(img, (n - w) * (foco ? foco[0] / 100 : 0.5), (n - h) * (foco ? foco[1] / 100 : 0.5), w, h);
                const url = cv.toDataURL('image/jpeg', 0.72); _miniFotos[chave] = url.length <= 15000 ? url : null;
            } catch (e) { _miniFotos[chave] = null; }
            ok(_miniFotos[chave]);
        };
        img.onerror = () => { _miniFotos[chave] = null; ok(null); };
        img.src = src;
    });
}
async function _resumoComFoto() { if (charState.retrato) await _miniFotoGerar(charState.retrato); return mesaResumoAtual(); }
// Classes do resumo ("Mago 5 / Ladino 2") com a cor de cada classe, como nos cartões de Meus personagens.
function htmlClassesColoridas(txt) {
    const cor = (nome) => { const c = (db.classes || []).find(x => nomeCurtoDaClasse(x) === nome), id = c && c.id; return (id && (COR_CLASSE[id] || COR_CLASSE[String(id).replace(/-.*$/, '')])) || 'var(--ouro-claro)'; };
    return String(txt || '').split(' / ').map(s => { s = s.trim(); const m = /^(.*?)\s+\d+$/.exec(s); return `<span class="cl" style="--cor:${cor(m ? m[1] : s)}">${esc(s)}</span>`; }).join(' / ');
}

// Imagem de fundo da mesa: o servidor guarda uma só; cada aparelho baixa quando muda e só aplica nas telas da mesa.
async function _imagemMesaCodificar(arq) {
    if (!arq || !/^image\/(jpeg|png|webp|gif|bmp)$/.test(arq.type)) throw new Error('Escolha uma imagem (JPG, PNG ou WebP).');
    const url = URL.createObjectURL(arq);
    try {
        const img = await new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => erro(new Error('Não foi possível ler a imagem.')); i.src = url; });
        let m = 1600, q = 0.8;
        for (let t = 0; t < 8; t++) {
            const k = Math.min(1, m / Math.max(img.width, img.height)), cv = document.createElement('canvas');
            cv.width = Math.max(1, Math.round(img.width * k)); cv.height = Math.max(1, Math.round(img.height * k));
            const ctx = cv.getContext('2d'); ctx.fillStyle = '#111'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.drawImage(img, 0, 0, cv.width, cv.height);
            const out = cv.toDataURL('image/jpeg', q);
            if (out.length <= 560000) return out;
            m = Math.round(m * 0.8); q = Math.max(0.5, q - 0.05);
        }
        throw new Error('A imagem é grande demais, escolha outra.');
    } finally { URL.revokeObjectURL(url); }
}
function mesasAplicarFundo() {
    const a = mesasEst.aberta, cod = a && a.mesa && a.mesa.codigo, img = cod && ['mesa', 'mestre'].includes(ui.tela) ? mesasEst.imagens[cod] : null, h = document.documentElement;
    if (img) { h.style.setProperty('--mesa-fundo', `url("${img.url}")`); h.style.setProperty('--mesa-fundo-pos', (img.foco || [50, 50]).join('% ') + '%'); h.classList.add('fundo-mesa'); } else { h.classList.remove('fundo-mesa'); h.style.removeProperty('--mesa-fundo'); h.style.removeProperty('--mesa-fundo-pos'); }
}
async function mesaCarregarImagem(codigo, em) {
    const c = mesasEst.imagens[codigo];
    if (!em) { if (c) { delete mesasEst.imagens[codigo]; mesasAplicarFundo(); } return; }
    if (c && c.em === em) return;
    try { const r = await apiMesas('mesa_imagem', { query: { codigo } }); if (r.imagem) mesasEst.imagens[codigo] = { url: r.imagem, em: r.imagemEm, foco: _focoDe(r.foco) }; else delete mesasEst.imagens[codigo]; } catch (x) { return; }
    mesasAplicarFundo();
}
const _renderTudoOrig = renderTudo;
renderTudo = function () { const r = _renderTudoOrig.apply(this, arguments); mesasAplicarFundo(); rotaSincronizar(); mesaPublicarJogadoresMapa(); return r; };
const _focoDe = (s) => { const m = /^(\d{1,3}),(\d{1,3})$/.exec(s || ''); return m ? [Math.min(100, +m[1]), Math.min(100, +m[2])] : [50, 50]; };
const _dimDe = (url) => new Promise(ok => { const im = new Image(); im.onload = () => ok({ w: im.naturalWidth, h: im.naturalHeight }); im.onerror = () => ok(null); im.src = url; });
// Quadro 16:9 que mostra como a imagem fica de fundo; arrastar muda o enquadramento. A bolinha é a miniatura da lista de mesas.
function htmlPosicionador(url, foco, alvo) {
    const pos = foco[0] + '% ' + foco[1] + '%', bg = `background-image:url('${esc(url)}');background-position:${pos}`;
    return `<div class="pos-wrap"><div class="pos-frame" onpointerdown="UI.posIniciar(event, '${alvo}')" style="${bg}" role="img" aria-label="Enquadramento da imagem: arraste para mover"></div><div class="pos-lado"><div class="pos-bola" style="${bg}"></div><small class="meta">Arraste a imagem para escolher o enquadramento. A bolinha mostra como fica na lista de mesas.</small></div></div>`;
}
function htmlImagemForm(r) {
    return `<div class="mesa-img-campo"><span>Imagem da mesa (opcional)</span>${r.imagem ? htmlPosicionador(r.imagem, r.foco || [50, 50], 'criar') : ''}<div class="mesa-acoes"><label class="sec" style="cursor:pointer"><button type="button" class="sec mini" onclick="this.nextElementSibling.click()">${r.imagem ? 'Trocar imagem' : 'Escolher imagem'}</button><input type="file" accept="image/*" hidden onchange="UI.mesaImagemEscolher(this)"></label>${r.imagem ? '<button type="button" class="sec mini" onclick="UI.mesaImagemLimpar()">Remover</button>' : ''}</div><small class="meta">Vira o fundo da tela da mesa para todos. É reduzida automaticamente.</small></div>`;
}
// Botão de descanso longo do painel: brilha quando há pedido e ignora cliques nos primeiros 2 s (evita aceitar por reflexo).
let _tmrDescanso = null;
function htmlDescanso(a) {
    const pend = a.pedidos || [], pids = new Set(pend.map(x => x.pid)), ps = a.personagens || [];
    // Pedido novo reinicia a janela de 2 s: o botão pisca e ignora cliques só nesse tempo.
    const novos = pend.some(x => !(mesasEst.pedidosPids || []).includes(x.pid));
    mesasEst.pedidosPids = pend.map(x => x.pid);
    if (!pend.length) mesasEst.pedidoDesde = null;
    else if (novos || !mesasEst.pedidoDesde) { mesasEst.pedidoDesde = Date.now(); clearTimeout(_tmrDescanso); _tmrDescanso = setTimeout(_atualizarDescanso, 2100); }
    const aguarde = !!pend.length && Date.now() - mesasEst.pedidoDesde < 2000, sel = (p) => mesasEst.descSel[p.pid] !== false, nSel = ps.filter(sel).length;
    const nome = (p) => (p.resumo || {}).nome || '?';
    const lista = ps.map(p => `<label class="descanso-item"><input type="checkbox" ${sel(p) ? 'checked' : ''} onchange="UI.descansoMarcar(${+p.pid}, this.checked)"> <span>${esc(nome(p))}</span>${pids.has(p.pid) ? '<small class="descanso-pediu">pediu</small>' : ''}</label>`).join('');
    const quem = ps.filter(p => pids.has(p.pid)).map(nome).join(', ');
    mesasEst.sigDescanso = pend.map(x => x.pid).join(',') + '|' + (aguarde ? 1 : 0) + '|' + ps.map(p => p.pid + (sel(p) ? '1' : '0') + nome(p)).join(';');
    return `<div class="descanso-grupo" id="descanso-area"><button type="button" class="descanso-bt${pend.length ? ' pedido' : ''}${aguarde ? ' aguarde' : ''}" title="${pend.length ? esc(quem) + ' pediu descanso longo' : 'Descanso longo'}" onclick="UI.descansoLongo()">Descanso longo${pend.length ? ` (${pend.length})` : ''}</button><details class="descanso-menu" ontoggle="if (!this.open) _atualizarDescanso(true)"><summary aria-label="Escolher quem descansa" title="Escolher quem descansa">⋮</summary><div class="descanso-lista"><small class="meta descanso-cont">Quem descansa (${nSel}/${ps.length})</small>${lista || '<small class="meta">Nenhum personagem na mesa.</small>'}<div class="descanso-acoes"><button type="button" class="sec mini" onclick="UI.descansoTodos(true)">Todos</button><button type="button" class="sec mini" onclick="UI.descansoTodos(false)">Nenhum</button>${pend.length ? '<button type="button" class="sec mini perigo-txt" onclick="UI.descansoRecusar()">Recusar pedidos</button>' : ''}</div></div></details></div>`;
}
// Redesenha só quando algo mudou (senão o brilho reiniciaria a cada consulta) e não fecha o menu aberto.
function _atualizarDescanso(forcar) {
    const a = mesasEst.aberta, el = porId('descanso-area'); if (!a || !a.mesa || a.papel !== 'mestre' || !el) return;
    const aberto = !!(el.querySelector('details') || {}).open, antes = mesasEst.sigDescanso, novo = htmlDescanso(a);
    if (!forcar && mesasEst.sigDescanso === antes) return;
    if (aberto && !forcar) {
        // Menu aberto: troca só o botão (brilho e contagem); a lista é atualizada quando o menu fechar.
        const tmp = document.createElement('div'); tmp.innerHTML = novo; el.replaceChild(tmp.querySelector('.descanso-bt'), el.querySelector('.descanso-bt')); return;
    }
    el.outerHTML = novo;
    if (aberto) { const d = porId('descanso-area').querySelector('details'); if (d) d.open = true; }
}
// Fichas que o mestre controla sozinho (aliados, NPCs), fora do controle de qualquer jogador.
function htmlSemJogador(a) {
    const meus = typeof listarPersonagens === 'function' ? listarPersonagens() : [], ja = new Set((a.personagens || []).filter(p => p.orfao).map(p => p.localId)), lista = meus.filter(p => !ja.has(p.id));
    return `<details class="bloco"><summary><b>Adicionar ficha sem jogador</b></summary><p class="meta">Fichas suas que ficam na mesa só sob seu controle (aliados, NPCs). Você muda PV, espaços e recursos aqui no painel e pode colocá-las no combate.</p>${lista.length ? `<ul class="mesa-membros">${lista.map(p => `<li><span><b>${esc(p.nome)}</b> <small class="meta">${esc(p.estado.raca || '')}</small></span><button type="button" class="mini" onclick="UI.mesaSemJogador('${esc(p.id)}')">Adicionar</button></li>`).join('')}</ul>` : '<p class="meta">Nenhuma ficha sua disponível. Crie ou importe em "Meus personagens".</p>'}</details>`;
}
// Só livros que mudam a criação (raças, subclasses, talentos, antecedentes, variantes ou magias); os que só trazem itens ficam de fora.
const _livrosSemPHB = () => (typeof catalogoLivros === 'function' ? catalogoLivros() : []).filter(l => l.chave !== CHAVE_PHB && ['racas', 'subclasses', 'talentos', 'antecedentes', 'variantes', 'magias'].some(t => l.qtd[t]));
function htmlRegrasForm(r) {
    const op = (v, t) => `<label class="mesa-modo"><input type="radio" name="mesa-modo" ${r.modo === v ? 'checked' : ''} onchange="UI.mesaModo('${v}')"> ${t}</label>`;
    const lista = r.modo === 'livre' ? '' : `<input type="search" class="mesa-busca-livro" placeholder="Buscar livro..." aria-label="Buscar livro" oninput="UI.mesaBuscarLivro(this.value)"><div class="mesa-livros">${_livrosSemPHB().map(l => `<label><input type="checkbox" ${r.livros[l.chave] ? 'checked' : ''} onchange="UI.mesaLivro('${esc(l.chave)}', this.checked)"> ${esc(l.nome)}</label>`).join('')}</div>`;
    return `<fieldset class="mesa-regras"><legend>Livros da mesa (opcional)</legend>${op('livre', 'Livre: o jogador usa o que quiser')}${op('permitir', 'Permitir só estes livros')}${op('bloquear', 'Bloquear estes livros')}${lista}<small class="meta">O Player's Handbook vale sempre.</small></fieldset>`;
}
function htmlRegrasMesa(g) {
    if (!g || g.modo === 'livre') return '<p class="meta">Livres: sem restrição de livros nesta mesa.</p>';
    const nomes = Object.fromEntries(_livrosSemPHB().map(l => [l.chave, l.nome]));
    const lista = (g.livros || []).map(k => `<li>${esc(nomes[k] || k)}</li>`).join('');
    return `<p class="meta">${g.modo === 'permitir' ? 'Só valem o Player\'s Handbook e estes livros:' : 'Estes livros não valem nesta mesa:'}</p><ul class="mesa-membros">${lista || '<li>Nenhum livro listado.</li>'}</ul>`;
}
function htmlTelaMesas() {
    const e = mesasEst, local = mesasLocal();
    const cartoes = (e.lista || []).map(m => `<div class="pers mesa-pers"><span class="pers-canto c1"></span><span class="pers-canto c2"></span><span class="pers-canto c3"></span><span class="pers-canto c4"></span><div class="pers-topo"><div class="pers-fotobox"><div class="pers-foto${m.mini ? '' : ' inicial'}">${m.mini ? `<img src="${esc(m.mini)}" alt="">` : esc((String(m.nome || '?').trim()[0] || '?').toUpperCase())}</div></div><div class="pers-info"><b>${esc(m.nome)}</b><span class="pers-raca">como ${esc(m.apelido)}</span><span class="pers-classes"><span class="mesa-cod">${esc(m.codigo)}</span> <span class="mesa-papel ${m.papel === 'mestre' ? 'mestre' : ''}">${_papelRot(m.papel)}</span></span></div></div><div class="pers-div"></div><div class="acoes"><button type="button" class="abrir" onclick="UI.mesaAbrir('${esc(m.codigo)}')">Abrir</button><button type="button" class="sec subir" onclick="UI.mesaCopiar('${esc(mesaLink(m.codigo))}')">Copiar link</button>${m.papel === 'mestre' ? `<button type="button" class="sec subir excluir-mesa" onclick="UI.mesaExcluir('${esc(m.codigo)}')">Excluir</button>` : ''}</div></div>`).join('');
    const f = e.form;
    const formCriar = f === 'criar' ? `<div class="bloco mesa-form"><h3>Criar mesa</h3><label>Nome da mesa<input type="text" id="mesa-nome" maxlength="60" placeholder="Campanha de Phandalin" value="${esc(e.rasc.nome)}"></label><label>Seu nome na mesa<input type="text" id="mesa-apelido" maxlength="40" placeholder="Mestre" value="${esc(e.rasc.apelido)}"></label>${htmlImagemForm(e.rasc)}${htmlRegrasForm(e.rasc)}<div class="mesa-acoes"><button type="button" onclick="UI.mesaCriar()">Criar</button><button type="button" class="sec" onclick="UI.mesaForm(null)">Cancelar</button></div></div>` : '';
    const formEntrar = f === 'entrar' ? `<div class="bloco mesa-form"><h3>Entrar numa mesa</h3><label>Código da mesa (6 caracteres; não precisa se for entrar só com a chave do mestre)<input type="text" id="mesa-codigo" maxlength="6" autocapitalize="characters" placeholder="PJBU9Z" style="text-transform:uppercase"></label><label>Seu nome na mesa<input type="text" id="mesa-apelido" maxlength="40" placeholder="Seu nome ou o do personagem"></label><label>Chave do mestre (só se você for o mestre)<input type="text" id="mesa-chave" maxlength="24" autocapitalize="characters" placeholder="XXXX-XXXX-XXXX-XXXX" style="text-transform:uppercase"></label><div class="mesa-acoes"><button type="button" onclick="UI.mesaEntrar()">Entrar</button><button type="button" class="sec" onclick="UI.mesaForm(null)">Cancelar</button></div></div>` : '';
    const vazio = !e.carregando && !e.erro && e.lista && !e.lista.length ? '<p class="vazio">Você ainda não está em nenhuma mesa. Crie uma ou entre com o código que o mestre passou.</p>' : '';
    return `<div class="cab-pers"><h2>Mesas</h2><div class="busca"><button type="button" onclick="UI.mesaForm('criar')">Criar mesa</button><button type="button" class="sec" onclick="UI.mesaForm('entrar')">Entrar com código</button></div></div>
        ${e.erro ? `<div class="aviso erro"><b>Mesas indisponíveis</b>${esc(e.erro)}</div>` : ''}${formCriar}${formEntrar}
        ${e.carregando ? '<p class="vazio">Carregando...</p>' : ''}<div class="lista-personagens">${cartoes}</div>${vazio}`;
}

// Encontro: monstros do mestre, guardados só neste aparelho (não vão para o servidor).
const MESAS_K_MOBS = 'dnd5e.mobs.v1';
// Cada grupo de monstros iguais tem uma cor (a mesma borda dos tokens no mapa); monstros antigos recebem a cor na primeira leitura.
const MOB_CORES = ['#800020', '#2563eb', '#16a34a', '#eab308', '#9333ea', '#ea580c', '#06b6d4', '#ec4899', '#84cc16', '#f43f5e'];
function _corDoGrupo(lista, base) {
    const existente = lista.find(m => m.base === base && m.cor); if (existente) return existente.cor;
    const usadas = new Set(lista.filter(m => m.cor).map(m => m.cor));
    return MOB_CORES.find(c => !usadas.has(c)) || MOB_CORES[new Set(lista.map(m => m.base)).size % MOB_CORES.length];
}
const MESAS_K_JOGADORES = 'dnd5e.mesaJogadores.v1';
const MESAS_K_COMBSNAP = 'dnd5e.mesaCombate.v1';
// Mesma base do mapa.html (mesma origem): so le os nomes dos mapas guardados.
function _mapasSalvosLer() {
    return new Promise((res) => {
        let r; try { r = indexedDB.open('RPGTabletopDB', 1); } catch (e) { return res([]); }
        r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('gameState')) r.result.createObjectStore('gameState'); };
        r.onerror = () => res([]);
        r.onsuccess = () => {
            const db = r.result, fim = (v) => { db.close(); res(v); };
            try {
                const q = db.transaction('gameState').objectStore('gameState').get('autosave');
                q.onsuccess = () => { const d = q.result; fim(d && Array.isArray(d.mapLibrary) ? d.mapLibrary.map((m) => ({ id: m.id, nome: m.name || 'Mapa' })) : []); };
                q.onerror = () => fim([]);
            } catch (e) { fim([]); }
        };
    });
}
// O mapa (outra janela) usa estes jogadores, com a foto da ficha, para colocar os bonecos.
function mesaPublicarJogadoresMapa() {
    const a = mesasEst.aberta; if (!a || !a.mesa || !a.mesa.codigo) return;
    const lista = (a.personagens || []).filter(p => p.resumo).map(p => ({ pid: p.pid, nome: p.resumo.nome || 'Jogador', foto: p.resumo.foto || null, classes: p.resumo.classes || '' }));
    try {
        const t = JSON.parse(localStorage.getItem(MESAS_K_JOGADORES)) || {}, novo = JSON.stringify(lista);
        if (JSON.stringify(t[a.mesa.codigo] || null) === novo) return;
        t[a.mesa.codigo] = lista; localStorage.setItem(MESAS_K_JOGADORES, JSON.stringify(t));
    } catch (e) { /* sem armazenamento */ }
    mesaPublicarCombateMapa();
}
// Ordem de iniciativa e resumo dos jogadores para a janela de combate do mapa (somente leitura lá).
function mesaPublicarCombateMapa() {
    const a = mesasEst.aberta; if (!a || !a.mesa || !a.mesa.codigo) return;
    const rolls = (a.combate && a.combate.rolls) || {}, ativo = combAtivo(a);
    const jogadores = ativo ? (a.personagens || []).filter(p => Object.prototype.hasOwnProperty.call(rolls, p.pid)).map(p => {
        const r = p.resumo || {}, d = rolls[p.pid] == null ? null : +rolls[p.pid];
        return { pid: p.pid, nome: r.nome || '?', d20: d, bonus: r.ini || 0, ini: d == null ? null : d + (r.ini || 0), pv: r.pv || 0, pvMax: r.pvMax || 0, pvTemp: r.pvTemp || 0, ca: r.ca || 0, slots: r.slots || [], recursos: r.recursos || [] };
    }) : [];
    try {
        const t = JSON.parse(localStorage.getItem(MESAS_K_COMBSNAP)) || {}, novo = JSON.stringify({ ativo, jogadores });
        if (JSON.stringify(t[a.mesa.codigo] || null) === novo) return;
        t[a.mesa.codigo] = { ativo, jogadores }; localStorage.setItem(MESAS_K_COMBSNAP, JSON.stringify(t));
    } catch (e) { /* sem armazenamento */ }
}
function mobsLer(c) {
    let lista; try { lista = (JSON.parse(localStorage.getItem(MESAS_K_MOBS)) || {})[c] || []; } catch (e) { return []; }
    if (lista.some(m => !m.cor)) { lista.forEach(m => { if (!m.cor) m.cor = _corDoGrupo(lista, m.base); }); mobsGravar(c, lista); }
    return lista;
}
function mobsGravar(c, lista) {
    let t = {}; try { t = JSON.parse(localStorage.getItem(MESAS_K_MOBS)) || {}; } catch (e) { /* começa vazio */ }
    t[c] = lista; try { localStorage.setItem(MESAS_K_MOBS, JSON.stringify(t)); } catch (e) { avisar('Não foi possível guardar o encontro neste aparelho.', true); }
}
const _d20 = () => { const b = new Uint32Array(1); crypto.getRandomValues(b); return 1 + b[0] % 20; };
const _sinalN = (n) => (n >= 0 ? '+' : '') + n;
const _espadaSvg = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="M13 19l6-6M16 16l4 4M19 21l2-2"/></svg>';
// Número da iniciativa; em edição vira um campo (vazio = rolar de novo, só para monstros).
function htmlIniCelula(key, ini, d20, bonus) {
    if (mesasEst.iniEdit === key) {
        return `<span class="mob-ini-ed"><input type="number" id="ini-ed" min="1" max="20" inputmode="numeric" value="${+d20 || ''}" aria-label="d20" onkeydown="if(event.key==='Enter')UI.iniConfirmar('${key}');if(event.key==='Escape')UI.iniEditar(null)"><button type="button" class="mp-bt" title="Confirmar" aria-label="Confirmar d20" onclick="UI.iniConfirmar('${key}')">\u2713</button></span>`;
    }
    if (d20 == null) return `<button type="button" class="mob-ini" title="Ainda sem iniciativa. Clique para digitar o d20 ou use Rolar iniciativa dos monstros" aria-label="Iniciativa ${ini}. Digitar o d20" onclick="UI.iniEditar('${key}')">${ini}</button>`;
    return `<button type="button" class="mob-ini" title="d20 ${+d20} ${_sinalN(bonus)}. Clique para digitar o d20" aria-label="Iniciativa ${ini}. Digitar o d20" onclick="UI.iniEditar('${key}')">${ini}</button>`;
}
function htmlLinhaMob(m, turno) {
    const pct = m.pvMax ? Math.round(m.pv / m.pvMax * 100) : 0, cor = /^#[0-9a-f]{3,8}$/i.test(m.cor || '') ? m.cor : '#888888';
    return `<li class="mob-linha${m.pv === 0 ? ' morto' : ''}${turno === 'm' + m.id ? ' turno' : ''}" style="--cor:${cor}" onclick="UI.combateTurno('m${m.id}', event)">${htmlIniCelula('m' + m.id, m.ini, m.d20, m.bonus)}
        <div class="mob-info"><b><i class="mob-cor" aria-hidden="true"></i>${esc(m.nome)}</b><span>${m.pv} / ${m.pvMax}</span><div class="vv-barra"><i style="width:${pct}%"></i></div></div>
        <div class="mp-pv-acoes"><input type="number" min="0" inputmode="numeric" id="mob-q-${m.id}" placeholder="0" aria-label="Valor de dano ou cura" onkeydown="if(event.key==='Enter')UI.mobPv('${m.id}','dano')"><button type="button" class="perigo mp-bt" title="Dano" aria-label="Aplicar dano" onclick="UI.mobPv('${m.id}','dano')">${_espadaSvg}</button><button type="button" class="mp-bt cura" title="Cura" aria-label="Aplicar cura" onclick="UI.mobPv('${m.id}','cura')">+</button></div>
        <button type="button" class="mp-pm" title="Remover" aria-label="Remover ${esc(m.nome)}" onclick="UI.mobRemover('${m.id}')">✕</button></li>`;
}
// Espaços de magia e recursos do jogador, só para o mestre acompanhar o que ele vai gastando.
function htmlRecursosLeitura(r) {
    const slots = (r.slots || []).map(s => `<span class="mp-slot"><b>${s.pacto ? 'P' : ''}${s.n}º</b>${Array.from({ length: Math.min(s.total, 9) }, (_, i) => `<i class="${i < s.total - s.usados ? 'livre' : ''}"></i>`).join('')}</span>`).join('');
    const rec = (r.recursos || []).map(x => `<span class="mp-rec">${esc(x.nome)} <b>${x.max - x.usados}/${x.max}</b></span>`).join('');
    return slots || rec ? `<div class="cmb-extra">${slots ? `<div class="mp-slots">${slots}</div>` : ''}${rec ? `<div class="mp-recs">${rec}</div>` : ''}</div>` : '';
}
// Jogador na ordem de combate: o mestre altera a vida na hora e informa ou corrige o d20.
function htmlLinhaJogadorCombate(x, turno) {
    const r = x.p.resumo || {}, pct = r.pvMax ? Math.max(0, Math.min(100, Math.round(r.pv / r.pvMax * 100))) : 0, pid = +x.pid, espera = x.ini == null;
    const primeira = espera
        ? `<span class="mob-ini-ed"><input type="number" min="1" max="20" inputmode="numeric" id="cmb-d20-${pid}" placeholder="d20" aria-label="d20 de ${esc(x.nome)}" onkeydown="if(event.key==='Enter')UI.combateDefinir(${pid})"><button type="button" class="mp-bt" title="Definir o d20" aria-label="Definir d20" onclick="UI.combateDefinir(${pid})">✓</button></span>`
        : htmlIniCelula('p' + pid, x.ini, x.d20, x.bonus);
    const campo = 'cmb-q-' + pid;
    const controles = `<div class="mp-pv-acoes"><input type="number" min="0" inputmode="numeric" id="${campo}" placeholder="0" aria-label="Valor de dano ou cura de ${esc(x.nome)}" onkeydown="if(event.key==='Enter')UI.mesaPv(${pid},'dano','${campo}')"><button type="button" class="perigo mp-bt" title="Dano" aria-label="Aplicar dano" onclick="UI.mesaPv(${pid},'dano','${campo}')">${_espadaSvg}</button><button type="button" class="mp-bt cura" title="Cura" aria-label="Aplicar cura" onclick="UI.mesaPv(${pid},'cura','${campo}')">+</button></div>`;
    return `<li class="mob-linha jogador${espera ? ' espera' : ''}${r.pv === 0 ? ' caido' : ''}${turno === 'p' + pid ? ' turno' : ''}" onclick="UI.combateTurno('p${pid}', event)">${primeira}
        <div class="mob-info"><b>${esc(x.nome)}</b><span>${r.pv} / ${r.pvMax}${r.pvTemp ? ` +${r.pvTemp}` : ''}</span><div class="vv-barra"><i style="width:${pct}%"></i></div>${htmlRecursosLeitura(r)}</div>
        <span class="cmb-ca" title="Classe de Armadura">CA <b>${+r.ca || 0}</b></span>${controles}</li>`;
}
function htmlListaMobs(codigo) {
    const todos = mobsLer(codigo), lista = todos.filter(m => !m.fora).sort((a, b) => b.ini - a.ini || a.nome.localeCompare(b.nome, 'pt', { numeric: true }));
    const fora = todos.filter(m => m.fora && m.pv > 0).length, nota = fora ? `<li class="vazio">+ ${fora} monstro(s) no mapa fora do combate. Quem entra no combate é escolhido no mapa.</li>` : '';
    return (lista.length ? lista.map(m => htmlLinhaMob(m)).join('') : '<li class="vazio">Nenhum monstro no encontro.</li>') + nota;
}
// Ordem de combate: jogadores que informaram o d20 e monstros, do maior para o menor; quem ainda n\u00e3o informou fica no fim.
function ordemCombate(a) {
    const rolls = (a.combate && a.combate.rolls) || {};
    const jog = (a.personagens || []).filter(p => Object.prototype.hasOwnProperty.call(rolls, p.pid)).map(p => { const r = p.resumo || {}, d = rolls[p.pid] == null ? null : +rolls[p.pid]; return { tipo: 'p', key: 'p' + p.pid, pid: p.pid, nome: r.nome || '?', d20: d, bonus: r.ini || 0, ini: d == null ? null : d + (r.ini || 0), p }; });
    const mobs = mobsLer(a.mesa.codigo).filter(m => !m.fora).map(m => ({ tipo: 'm', key: 'm' + m.id, nome: m.nome, d20: m.d20, bonus: m.bonus, ini: m.ini, m }));
    const todos = jog.concat(mobs);
    const peso = (x) => (x.tipo === 'p' ? 0 : 1);
    const com = todos.filter(x => x.ini != null).sort((x, y) => y.ini - x.ini || y.bonus - x.bonus || peso(x) - peso(y) || x.nome.localeCompare(y.nome, 'pt', { numeric: true }));
    return { com, espera: todos.filter(x => x.ini == null) };
}
const MESAS_K_COMB = 'dnd5e.combate.v1';
const combLer = (c) => { try { return Object.assign({ rodada: 1, turno: null }, (JSON.parse(localStorage.getItem(MESAS_K_COMB)) || {})[c]); } catch (e) { return { rodada: 1, turno: null }; } };
function combGravar(c, est) {
    let t = {}; try { t = JSON.parse(localStorage.getItem(MESAS_K_COMB)) || {}; } catch (e) { /* come\u00e7a vazio */ }
    t[c] = est; try { localStorage.setItem(MESAS_K_COMB, JSON.stringify(t)); } catch (e) { /* sem armazenamento */ }
}
const combAtivo = (a) => !!(a && a.combate && a.combate.ativo);
function htmlListaEncontro(a) {
    if (!combAtivo(a)) return htmlListaMobs(a.mesa.codigo);
    const { com, espera } = ordemCombate(a), turno = combLer(a.mesa.codigo).turno;
    const linha = (x) => x.tipo === 'm' ? htmlLinhaMob(x.m, turno) : htmlLinhaJogadorCombate(x, turno);
    const todos = espera.filter(x => x.tipo === 'p').length > 1 ? '<li class="cmb-todos"><button type="button" class="sec mini" onclick="UI.combateDefinirTodos()">Confirmar todos os d20 digitados</button></li>' : '';
    return (com.concat(espera).map(linha).join('') + todos) || '<li class="vazio">Ninguém no combate ainda.</li>';
}
// Quem entra no combate: marcado na hora de iniciar e ajustável durante.
const _selCombate = (a) => { const s = mesasEst.cmbSel; return (a.personagens || []).filter(p => s ? s[p.pid] !== false : true); };
function htmlParticipantes(a) {
    const rolls = (a.combate && a.combate.rolls) || {}, ativo = combAtivo(a), ps = a.personagens || [];
    if (!ps.length) return ativo ? '' : '<small class="meta">Nenhum jogador na mesa ainda. Você ainda pode iniciar só com monstros.</small>';
    const marcado = (p) => ativo ? Object.prototype.hasOwnProperty.call(rolls, p.pid) : (mesasEst.cmbSel ? mesasEst.cmbSel[p.pid] !== false : true);
    return `<fieldset class="cmb-part"><legend>Quem entra no combate</legend>${ps.map(p => `<label><input type="checkbox" ${marcado(p) ? 'checked' : ''} onchange="UI.combateParticipante(${+p.pid}, this.checked)"> ${esc((p.resumo || {}).nome || '?')} <small>${esc(p.dono || '')}</small></label>`).join('')}</fieldset>`;
}
function htmlCombateTopo(a) {
    if (!combAtivo(a)) return `${htmlParticipantes(a)}<div class="mesa-acoes"><button type="button" onclick="UI.combateIniciar()">Iniciar combate</button><small class="meta">Os jogadores marcados informam o d20 e a ordem aparece aqui.</small></div>`;
    return `<div class="cmb-topo"><div><b>Rodada ${+combLer(a.mesa.codigo).rodada || 1}</b><small class="meta">Ordem pela iniciativa, do maior para o menor.</small></div><div class="mesa-acoes"><button type="button" onclick="UI.combateRodada(1)">Próxima rodada</button><button type="button" class="sec mini" title="Voltar uma rodada" aria-label="Voltar uma rodada" onclick="UI.combateRodada(-1)">−</button><button type="button" class="sec" onclick="UI.combateEncerrar()">Encerrar combate</button></div></div>${htmlParticipantes(a)}`;
}
function htmlEncontro(a) {
    return `<section class="bloco mob-encontro"><h3>Encontro</h3><div id="cmb-topo">${htmlCombateTopo(a)}</div>
        <div class="mob-form" onkeydown="if(event.key==='Enter')UI.mobAdicionar()"><label class="mob-campo"><small>Nome</small><input type="text" id="mob-nome" maxlength="40" placeholder="Ex.: Goblin"></label><label class="mob-campo"><small>PV m\u00e1x.</small><input type="number" id="mob-pv" min="1" inputmode="numeric" placeholder="7"></label><label class="mob-campo"><small>Qtd.</small><input type="number" id="mob-qtd" min="1" max="30" inputmode="numeric" value="1"></label><label class="mob-campo"><small>Iniciativa +</small><input type="number" id="mob-bonus" inputmode="numeric" placeholder="0"></label><label class="mob-campo"><small>d20 (se rolou)</small><input type="number" id="mob-d20" min="1" max="20" inputmode="numeric" placeholder="auto"></label><button type="button" onclick="UI.mobAdicionar()">Adicionar</button></div>
        <div class="mesa-acoes"><button type="button" class="sec mini" onclick="UI.mapaAbrir()">Abrir mapa</button><button type="button" class="sec mini" onclick="UI.mobRolar()">Rolar iniciativa dos monstros</button><button type="button" class="sec mini" onclick="UI.mobLimpar('mortos')">Remover derrotados</button><button type="button" class="sec mini" onclick="UI.mobLimpar('todos')">Limpar encontro</button><label class="cmb-3d"><input type="checkbox" ${dados3dLigado() ? 'checked' : ''} onchange="dados3dDefinir(this.checked)"> Dados 3D</label></div>
        <ul id="mob-lista" class="mob-lista">${htmlListaEncontro(a)}</ul></section>`;
}
function htmlTelaMestre() {
    const a = mesasEst.aberta;
    if (!a || !a.mesa || a.papel !== 'mestre') return '<p class="vazio">Carregando...</p>';
    const cartoes = (a.personagens || []).map(p => htmlCartaoPers(p, 'mestre')).join('');
    return `<div class="cab-pers"><h2>${esc(a.mesa.nome)} · Painel do mestre</h2><div class="busca"><div class="descanso-grupo"><button type="button" class="mapa-bt" title="Abrir o mapa desta mesa em outra janela" onclick="UI.mapaAbrir()">Abrir mapa</button><details class="descanso-menu" ontoggle="UI.mapaMenu(this)"><summary aria-label="Escolher um mapa salvo" title="Escolher um mapa salvo">▾</summary><div class="descanso-lista" id="mapa-lista"></div></details></div>${htmlDescanso(a)}<button type="button" class="sec" onclick="UI.mesaVoltarDoPainel()">Voltar à mesa</button></div></div>
        <div id="mestre-grade" class="mp-grade mp-painel">${cartoes || '<p class="vazio">Nenhum personagem na mesa ainda.</p>'}</div>
        ${htmlSemJogador(a)}
        <div id="encontro-area">${htmlEncontroArea(a)}</div>`;
}
// O encontro e o combate ficam fechados até o mestre abrir; o resumo mostra o que está em andamento.
function htmlEncontroArea(a) {
    const aberto = !!mesasEst.encontroAberto, todosMobs = mobsLer(a.mesa.codigo), mobs = todosMobs.filter(m => !m.fora), vivos = mobs.filter(m => m.pv > 0).length, foraN = todosMobs.length - mobs.length;
    const resumo = combAtivo(a) ? `Combate em andamento · Rodada ${+combLer(a.mesa.codigo).rodada || 1}` : (mobs.length || foraN ? `${mobs.length} monstro(s), ${vivos} em pé${foraN ? ` · ${foraN} fora do combate` : ''}` : 'Monstros e iniciativa');
    return `<button type="button" class="sec encontro-bt" aria-expanded="${aberto}" onclick="UI.encontroAbrir()"><b>Encontro e combate</b><small id="encontro-resumo">${esc(resumo)}</small><span class="encontro-seta${aberto ? ' aberta' : ''}">▾</span></button>${aberto ? htmlEncontro(a) : ''}`;
}
const _CANTOS = '<span class="pers-canto c1"></span><span class="pers-canto c2"></span><span class="pers-canto c3"></span><span class="pers-canto c4"></span>';
// Lista compacta (foto, nome e vida); o ⋮ abre o cartão completo do personagem.
function htmlItemPers(p) {
    if (mesasEst.pcAberto[p.pid]) return `<div class="pc aberto">${htmlCartaoPers(p, '', true)}</div>`;
    return `<div class="pc-cartao">${htmlCartaoPers(p, 'compacto')}</div>`;
}
function htmlListaPersMesa(a) {
    const ps = a.personagens || [], limite = 3, vis = mesasEst.persTodos ? ps : ps.slice(0, limite);
    return (vis.map(htmlItemPers).join('') || '<p class="vazio">Nenhum personagem na mesa ainda.</p>') + (ps.length > limite ? `<button type="button" class="link-mais" onclick="UI.mesaPersTodos()">${mesasEst.persTodos ? 'Mostrar menos' : `+ ${ps.length - limite} outros personagens...`}</button>` : '');
}
// Formatação simples das notas: **negrito**, *itálico*, "- item" (lista) e "# título". Tudo é escapado antes, então nada vira código.
function htmlNotasTexto(txt) {
    const inline = (s) => esc(s)
        .replace(/\*\*([^\s*](?:[^*]*[^\s*])?)\*\*/g, '<b>$1</b>')
        .replace(/\*([^\s*](?:[^*]*[^\s*])?)\*/g, '<i>$1</i>');
    const out = []; let lista = false;
    String(txt || '').split('\n').forEach(l => {
        const li = /^\s*-\s+(.*)$/.exec(l), h = /^#{1,3}\s+(.*)$/.exec(l);
        if (li) { if (!lista) { out.push('<ul>'); lista = true; } out.push('<li>' + inline(li[1]) + '</li>'); return; }
        if (lista) { out.push('</ul>'); lista = false; }
        if (h) out.push('<h4>' + inline(h[1]) + '</h4>');
        else if (l.trim() === '') out.push('<br>');
        else out.push('<p>' + inline(l) + '</p>');
    });
    if (lista) out.push('</ul>');
    return out.join('');
}
// Notas da mesa: o mestre escreve, todos leem. Com texto não salvo, a tela não é refeita (para não apagar o que ele digita).
function htmlNotas(a) {
    const n = a.notas || { texto: '', em: null };
    if (a.papel === 'mestre') {
        mesasEst.notasSuja = false;
        return `<h3>Notas da mesa</h3><p class="meta">O que você escrever aqui aparece para todos na mesa depois de salvar: regras da casa, resumo da sessão, avisos.</p><p class="meta">Formatação: <b>**negrito**</b>, <i>*itálico*</i>, <code>- item</code> para lista e <code># título</code>.</p><textarea id="notas-txt" class="notas-campo" rows="6" maxlength="6000" placeholder="Escreva as notas da campanha..." oninput="UI.mesaNotasSuja()">${esc(n.texto)}</textarea><div class="mesa-acoes"><button type="button" class="mini" id="notas-bt" onclick="UI.mesaNotasSalvar()">Salvar notas</button><small class="meta" id="notas-st">${n.texto ? 'Salvo.' : ''}</small></div><div class="notas-texto notas-previa" id="notas-previa">${htmlNotasTexto(n.texto)}</div>`;
    }
    return `<h3>Notas do mestre</h3>${n.texto ? `<div class="notas-texto">${htmlNotasTexto(n.texto)}</div>` : '<p class="meta">O mestre ainda não escreveu notas.</p>'}`;
}
function _atualizarNotasNaTela(n) {
    const el = porId('mesa-notas'); if (!el) return;
    const sig = JSON.stringify(n.notas || null);
    if (sig === el.dataset.sig || mesasEst.notasSuja || _focoEm(el)) return;
    el.dataset.sig = sig; el.innerHTML = _CANTOS + htmlNotas(n);
}
function htmlTelaMesa() {
    const e = mesasEst, a = e.aberta;
    if (!a) return '<p class="vazio">Carregando...</p>';
    const topo = `<div class="cab-pers"><h2>${a.erro ? 'Mesa' : esc(a.mesa.nome)}${a.erro || !a.papel ? '' : ` <span class="mesa-status${combAtivo(a) ? ' combate' : ''}">${combAtivo(a) ? 'Em combate' : 'Mesa ativa'}</span>`}</h2><div class="busca">${a.papel === 'mestre' ? '<button type="button" onclick="UI.mesaPainel()">Painel do mestre</button>' : ''}<button type="button" class="sec" onclick="UI.telaMesas()">Todas as mesas</button></div></div>`;
    if (a.erro) return topo + `<div class="aviso erro"><b>Não foi possível abrir a mesa</b>${esc(a.erro)}</div>`;
    const link = mesaLink(a.mesa.codigo), local = mesasLocal()[a.mesa.codigo] || {};
    if (!a.papel) return topo + `<div class="bloco"><h3>Convite</h3><p>Código <b class="mesa-cod">${esc(a.mesa.codigo)}</b></p></div><div class="bloco mesa-form"><h3>Entrar nesta mesa</h3><p class="meta">${a.totalMembros} pessoa(s) na mesa.</p><label>Seu nome na mesa<input type="text" id="mesa-apelido" maxlength="40" placeholder="Seu nome ou o do personagem"></label><label>Chave do mestre (só se você for o mestre)<input type="text" id="mesa-chave" maxlength="24" autocapitalize="characters" placeholder="XXXX-XXXX-XXXX-XXXX" style="text-transform:uppercase"></label><div class="mesa-acoes"><button type="button" onclick="UI.mesaEntrarAberta()">Entrar</button></div></div>`;
    const mestre = a.papel === 'mestre', ps = a.personagens || [], membrosL = a.membros || [];
    const jogadores = membrosL.map(m => `<li><span class="mesa-jog-ic" aria-hidden="true">${m.papel === 'mestre' ? '♛' : '☺'}</span><span>${esc(m.apelido)}</span>${m.papel === 'mestre' ? '<span class="mesa-papel mestre">Mestre</span>' : ''}</li>`).join('');
    const naMesa = new Set(ps.filter(p => p.meu).map(p => p.localId));
    const meus = typeof listarPersonagens === 'function' ? listarPersonagens().filter(p => !naMesa.has(p.id)) : [];
    const colocar = meus.length ? `<details class="mesa-colocar"><summary>Colocar um personagem seu na mesa</summary><ul class="mesa-membros">${meus.map(p => `<li><span><b>${esc(p.nome)}</b> <small class="meta">${esc(p.estado.raca || '')}</small></span><button type="button" class="mini" onclick="UI.mesaColocar('${esc(p.id)}')">Colocar</button></li>`).join('')}</ul></details>` : '';
    const criar = mestre || naMesa.size ? '' : '<div class="mesa-acoes"><button type="button" onclick="UI.mesaCriarPers()">Criar personagem para esta mesa</button></div>';
    const g = a.regras, livrosVal = !g || g.modo === 'livre' ? 'Sem restrições' : `${(g.livros || []).length} livro(s) ${g.modo === 'permitir' ? 'liberado(s)' : 'bloqueado(s)'}`;
    const linha = (rot, val, corpo, aberta) => `<details class="cfg-linha"${aberta ? ' open' : ''}><summary><span>${rot}</span><span class="cfg-val">${val} ›</span></summary><div class="cfg-corpo">${corpo}</div></details>`;
    const ed = mesasEst.imgEdit;
    const imagemCorpo = ed ? `${htmlPosicionador(ed.url, ed.foco, 'cfg')}<div class="mesa-acoes"><button type="button" class="mini" onclick="UI.imgEditSalvar()">Salvar</button><button type="button" class="sec mini" onclick="UI.imgEditCancelar()">Cancelar</button></div>` : `<p class="meta">Fundo da tela desta mesa para todos.</p><div class="mesa-acoes"><label class="sec" style="cursor:pointer"><button type="button" class="sec mini" onclick="this.nextElementSibling.click()">${a.imagemEm ? 'Trocar imagem' : 'Escolher imagem'}</button><input type="file" accept="image/*" hidden onchange="UI.mesaImagemTrocar(this)"></label>${a.imagemEm ? '<button type="button" class="sec mini" onclick="UI.imgPosicionar()">Posicionar</button><button type="button" class="sec mini" onclick="UI.mesaImagemRemover()">Remover imagem</button>' : ''}</div>`;
    const chaveCorpo = local.chaveMestre ? `<p class="meta">Guarde com cuidado: com ela você volta a ser mestre desta mesa em outro aparelho.</p><p><b class="mesa-chave">${esc(local.chaveMestre)}</b> <button type="button" class="sec mini" onclick="UI.mesaCopiar('${esc(local.chaveMestre)}')">Copiar chave</button></p>` : '<p class="meta">A chave do mestre não está guardada neste aparelho (ela só aparece quando a mesa é criada).</p>';
    const perigo = mestre ? '<button type="button" class="cfg-perigo" onclick="UI.mesaExcluir()">Excluir mesa</button>' : '<button type="button" class="cfg-perigo" onclick="UI.mesaSair()">Sair da mesa</button>';
    return topo + `<div id="cmb-jog">${htmlBannersCombate(a)}</div>
        <div class="mesa-grid">
            <section class="mesa-card2">${_CANTOS}<h3>Personagens</h3><div class="mesa-chips"><span class="chip">${ps.length} personagen${ps.length === 1 ? '' : 's'}</span><span class="chip verde">${membrosL.length} na mesa</span></div><div id="mesa-pers" class="pc-lista">${htmlListaPersMesa(a)}</div>${colocar}${criar}${htmlMesaProntos(a)}</section>
            <aside class="mesa-card2 mesa-lateral">${_CANTOS}<h3>Jogadores</h3><ul class="mesa-jog">${jogadores}</ul><hr><h3>Convite</h3><div class="mesa-conv-cod">${esc(a.mesa.codigo)}</div><small class="meta">Código da mesa</small><button type="button" class="mesa-conv-bt" onclick="UI.mesaCopiar('${esc(link)}')">Copiar convite</button></aside>
        <section class="mesa-card2 mesa-notas" id="mesa-notas">${_CANTOS}${htmlNotas(a)}</section>
        <section class="mesa-card2 mesa-cfg">${_CANTOS}<h3>Configurações da campanha</h3>${linha('Livros permitidos', livrosVal, htmlRegrasMesa(a.regras))}${mestre ? linha('Imagem da mesa', a.imagemEm ? 'Trocar' : 'Personalizar', imagemCorpo, !!ed) + linha('Chave do mestre', 'Consultar', chaveCorpo) : ''}<div class="cfg-rodape">${perigo}</div></section>
        </div>`;
}

// Resumo de jogo do personagem que está carregado (charState): só isso vai para a mesa, nunca a ficha inteira.
function mesaResumoAtual() {
    const c = calcularPersonagem(), f = garantirFolha(), v = f.vivo || {}, pvMax = c.maxPV, pv = charState.pvAtual == null ? pvMax : Math.min(charState.pvAtual, pvMax);
    const cj = conjuracoesDaFicha(c)[0], per = periciasDaFicha(c), pas = (n) => (per.find(p => p.nome === n) || {}).passiva || 10;
    const as = asEscondidoDaFicha(c), magiaAs = as && as.atual && magiaPorNome(as.atual.nome);
    return {
        destaques: as && as.atual ? [{ nome: 'Ás Escondido', valor: magiaAs ? nomeMagia(magiaAs) : as.atual.nome, usado: !!as.atual.usado }] : [],
        foto: _miniFotoCache(charState.retrato),
        nome: charState.nomePersonagem || 'Sem nome', raca: nomeDe(charState.raca), classes: todasClasses().map(x => nomeCurtoDaClasse(x.classe) + ' ' + x.nivel).join(' / '), nivel: nivelTotal(),
        pv, pvMax, pvTemp: charState.pvTemp || 0, ca: c.caFinal, ini: c.iniciativa, desl: c.deslBase + ' m', prof: c.profBonus, inspiracao: !!v.inspiracao, inspBardo: !!v.inspBardo,
        morte: pv === 0 && v.morte ? { suc: v.morte.suc || 0, fal: v.morte.fal || 0, instantanea: !!v.morte.instantanea } : null,
        slots: espacosDeMagia().map(e => ({ n: e.nivel, usados: Math.min((v.slots || {})[(e.pacto ? 'p' : 'n') + e.nivel] || 0, e.total), total: e.total, pacto: !!e.pacto })),
        recursos: recursosDaFicha(c).filter(r => !r.ilimitado).map(r => ({ id: r.id, recarga: r.recarga, nota: r.nota || '', nome: r.nome, usados: Math.min((v.usos || {})[r.id] || 0, r.max), max: r.max })),
        magias: magiasDaFicha().filter(m => m.preparada).slice(0, 80).map(m => ({ n: m.nivel, nome: m.exibir, origem: m.origem })),
        cd: cj ? cj.cd : null, ataqueMagia: cj ? cj.ataque : null, passivas: { per: pas('Percepção'), int: pas('Intuição'), inv: pas('Investigação') },
        pericias: per.filter(x => x.treinada).map(x => ({ nome: x.nome, bonus: x.bonus, esp: !!x.especialista })),
        salvas: salvaguardasDaFicha(c).filter(x => x.proficiente).map(x => ({ nome: x.nome, bonus: x.bonus }))
    };
}
const mesasDoPersonagem = (localId) => Object.entries(mesasLocal()).filter(([, m]) => (m.personagens || []).includes(localId)).map(([c]) => c);
function mesasVincular(codigo, localId, sim) {
    const l = (mesasLocal()[codigo] || {}).personagens || [], n = sim ? Array.from(new Set(l.concat(localId))) : l.filter(x => x !== localId);
    mesasGuardar(codigo, { personagens: n });
}
let _tmrSync = null;
// Chamada quando a ficha ao vivo muda: manda o resumo novo para as mesas em que este personagem está.
function mesaSincronizarAtual() {
    const id = ui.idSalvo; if (!id || !mesasDoPersonagem(id).length) return;
    clearTimeout(_tmrSync);
    _tmrSync = setTimeout(async () => { if (charState.retrato) await _miniFotoGerar(charState.retrato); if (ui.idSalvo !== id) return; const resumo = mesaResumoAtual(); mesasDoPersonagem(id).forEach(codigo => apiMesas('personagem_publicar', { corpo: { codigo, localId: id, resumo } }).then(r => { if (r.desvinculado) mesasVincular(codigo, id, false); }).catch(() => { /* sem conexão: tenta na próxima mudança */ })); }, 700);
}

const _estrela = '<svg class="mp-insp" viewBox="0 0 24 24" aria-label="Inspiração"><path d="M12 2l2.9 6.9 7.1.6-5.4 4.7 1.7 7-6.3-3.8-6.3 3.8 1.7-7L2 9.5l7.1-.6z"/></svg>';
const _nota = '<svg class="mp-insp" viewBox="0 0 24 24" role="img" aria-label="Inspiração de Bardo"><title>Inspiração de Bardo</title><path d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3z"/></svg>';
const chaveMaisBase = (p, painel) => (painel ? 'm' : '') + p.pid;
function htmlCartaoPers(p, modo, pc) {
    const painel = modo === 'mestre', compacto = modo === 'compacto';
    const r = p.resumo || {}, pct = r.pvMax ? Math.max(0, Math.min(100, Math.round(r.pv / r.pvMax * 100))) : 0;
    const morto = r.morte && (r.morte.instantanea || r.morte.fal >= 3), caido = r.pv === 0 && !morto;
    const estado = morto ? '<span class="mp-estado morto">Morto</span>' : caido ? `<span class="mp-estado caido">Caído${r.morte ? ` (✓ ${r.morte.suc} · ✗ ${r.morte.fal})` : ''}</span>` : '';
    const slots = compacto ? '' : (r.slots || []).map(s => `<span class="mp-slot"><b>${s.pacto ? 'P' : ''}${s.n}º</b>${Array.from({ length: Math.min(s.total, 9) }, (_, i) => { const livre = i < s.total - s.usados; return painel ? `<button type="button" class="mp-cx${livre ? ' livre' : ''}" aria-label="${livre ? 'Gastar' : 'Recuperar'} espaço de ${s.n}º círculo" onclick="UI.mesaSlotUso(${+p.pid},'${s.pacto ? 'p' : 'n'}${+s.n}',${livre ? 1 : -1})"></button>` : `<i class="${livre ? 'livre' : ''}"></i>`; }).join('')}</span>`).join('');
    const rec = compacto ? '' : (r.recursos || []).map(x => {
        const total = `<span class="mp-rec">${esc(x.nome)} <b>${x.max - x.usados}/${x.max}</b></span>`;
        if (!painel || !x.id) return total;
        const bt = (txt, d, rot) => `<button type="button" class="mp-pm" aria-label="${rot} ${esc(x.nome)}" onclick="UI.mesaRecUso(${+p.pid},'${esc(x.id)}',${d})">${txt}</button>`;
        return `<div class="mp-rec-linha"><span>${esc(x.nome)}</span><span class="mp-rec-ctl">${bt('\u2212', 1, 'Gastar')}<b>${x.max - x.usados}/${x.max}</b>${bt('+', -1, 'Recuperar')}</span></div>`;
    }).join('');
    const dest = compacto ? '' : (r.destaques || []).map(d => `<span class="mp-dest"><b>${esc(d.nome)}</b> ${esc(d.valor)}${d.usado ? ' <em>(usada)</em>' : ''}</span>`).join('');
    const pas = compacto ? '' : r.passivas ? (painel ? `Perc. ${r.passivas.per} · Intu. ${r.passivas.int} · Inv. ${r.passivas.inv}` : `Percepção ${r.passivas.per} · Intuição ${r.passivas.int} · Investigação ${r.passivas.inv}`) : '';
    const chaveMais = (painel ? 'm' : '') + p.pid, aberto = !!pc || !!mesasEst.mais[chaveMais], sinal = (n) => (n >= 0 ? '+' : '') + n;
    const pericias = (r.pericias || []).map(x => `<span class="mp-tag">${esc(x.nome)} <b>${x.esp ? '<i class="mp-esp" title="Especialização">★</i>' : ''}${sinal(x.bonus)}</b></span>`).join('');
    const salvas = (r.salvas || []).map(x => `<span class="mp-tag">${esc(x.nome)} <b>${sinal(x.bonus)}</b></span>`).join('');
    const acoes = p.meu || mesasEst.aberta.papel === 'mestre' ? `<div class="mesa-acoes">${p.meu && !painel ? `<button type="button" class="mini" onclick="UI.abrirViva('${esc(p.localId)}')">Ficha ao vivo</button>` : ''}${mesasEst.aberta.papel === 'mestre' && !p.meu && !p.orfao ? `<button type="button" class="sec mini" onclick="UI.mesaDesvincular(${+p.pid})">Desvincular jogador</button>` : ''}${painel && (r.magias || []).some(x => x.n >= 1) ? `<button type="button" class="sec mini" onclick="UI.mesaMagias(${+p.pid})">Magias preparadas</button>` : ''}<button type="button" class="sec mini" onclick="UI.mesaTirar(${p.meu ? `'${esc(p.localId)}'` : `null,${+p.pid}`})">Tirar da mesa</button></div>` : '';
    const mais = `<div class="mp-mais">${painel ? `<small class="meta">${esc(p.dono)} · ${esc(r.raca)} · ${esc(r.classes)}</small><label class="mp-temp">PV temporários<input type="number" min="0" inputmode="numeric" value="${+r.pvTemp || 0}" onchange="UI.mesaTemp(${+p.pid}, this.value)"></label>` : ''}<div class="mp-stats"><span>Ini <b>${sinal(r.ini || 0)}</b></span><span>Desloc. <b>${esc(r.desl)}</b></span><span>Bônus prof. <b>${sinal(r.prof || 0)}</b></span>${r.cd != null ? `<span>CD <b>${r.cd}</b></span>` : ''}${r.ataqueMagia != null ? `<span>Ataque mágico <b>${sinal(r.ataqueMagia)}</b></span>` : ''}</div>${pericias ? `<div class="mp-grupo"><small class="meta">Perícias treinadas</small><div class="mp-tags">${pericias}</div></div>` : ''}${salvas ? `<div class="mp-grupo"><small class="meta">Salvaguardas</small><div class="mp-tags">${salvas}</div></div>` : ''}${acoes}</div>`;
    const espada = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="M13 19l6-6M16 16l4 4M19 21l2-2"/></svg>';
    const ctrlPv = painel ? `<div class="mp-pv-acoes"><input type="number" min="0" inputmode="numeric" id="mp-q-${+p.pid}" placeholder="0" aria-label="Valor de dano ou cura"><button type="button" class="perigo mp-bt" title="Dano" aria-label="Aplicar dano" onclick="UI.mesaPv(${+p.pid},'dano')">${espada}</button><button type="button" class="mp-bt cura" title="Cura" aria-label="Aplicar cura" onclick="UI.mesaPv(${+p.pid},'cura')">+</button></div>` : '';
    const pvBloco = `<div class="mp-pv"><div class="vv-barra"><i style="width:${pct}%"></i></div><span><b>${r.pv}</b> / ${r.pvMax}${r.pvTemp ? ` <em>+${r.pvTemp}</em>` : ''}</span></div>`;
    const morte = painel && caido ? `<div class="mp-morte">${['suc', 'fal'].map(t => `<span>${t === 'suc' ? '✓' : '✗'}${[0, 1, 2].map(i => `<button type="button" class="mp-cx${i < ((r.morte || {})[t] || 0) ? ' livre' : ''}" onclick="UI.mesaMorte(${+p.pid},'${t}',${i})"></button>`).join('')}</span>`).join('')}</div>` : '';
    const estrelaBt = (painel ? `<button type="button" class="mp-insp-bt${r.inspiracao ? ' ligada' : ''}" aria-pressed="${!!r.inspiracao}" aria-label="Inspiração" onclick="UI.mesaInsp(${+p.pid})">${_estrela}</button>` : (r.inspiracao ? _estrela : '')) + (r.inspBardo ? _nota : '');
    return `<article class="mp-card pers${morto ? ' morto' : caido ? ' caido' : ''}${aberto ? ' aberto' : ''}"><span class="pers-canto c1"></span><span class="pers-canto c2"></span><span class="pers-canto c3"></span><span class="pers-canto c4"></span><button type="button" class="mp-menu" aria-label="${pc ? 'Recolher' : 'Mais informações'}" aria-expanded="${aberto}" onclick="${pc || compacto ? `UI.mesaPc(${+p.pid})` : `UI.mesaMais('${chaveMais}')`}">${pc ? '▴' : '⋮'}</button>${painel ? `<div class="mp-rapido"><span class="mp-nome"><b>${esc(r.nome)}</b>${estrelaBt}</span><span class="pers-classes">${htmlClassesColoridas(r.classes)}</span><span class="mp-ca" title="Classe de Armadura">CA <b>${r.ca}</b></span>${estado}<span class="meta peq">${esc(p.dono)}</span></div>` : `<div class="pers-topo"><div class="pers-fotobox"><div class="pers-foto${r.foto ? '' : ' vazia'}">${r.foto ? `<img src="${esc(r.foto)}" alt="">` : ''}</div><span class="pers-nivel" title="Nível">${+r.nivel || 1}</span></div><div class="pers-info"><span class="mp-nome"><b>${esc(r.nome)}</b>${estrelaBt}</span><span class="pers-raca">${esc(r.raca || '')}</span><span class="pers-classes">${htmlClassesColoridas(r.classes)}</span><span class="meta peq">${esc(p.dono)}</span></div></div><div class="mp-chips"><span class="mp-ca" title="Classe de Armadura">CA <b>${r.ca}</b></span>${estado}${compacto ? pvBloco : ''}</div><div class="pers-div"></div>`}
        ${compacto ? '' : `<div class="mp-pv-linha">${pvBloco}${ctrlPv}</div>`}${morte}
        ${slots ? `<div class="mp-slots">${slots}</div>` : ''}${rec ? `<div class="mp-recs">${rec}</div>` : ''}${dest ? `<div class="mp-dests">${dest}</div>` : ''}<small class="meta">${esc(pas)}</small>${aberto ? mais : ''}</article>`;
}
let _tmrPoll = null;
function _redesenharEncontro() {
    const a = mesasEst.aberta; if (!a || !a.mesa) return;
    mesaPublicarCombateMapa();
    const area = porId('encontro-area');
    if (area && !mesasEst.encontroAberto) { area.innerHTML = htmlEncontroArea(a); return; }
    const t = porId('cmb-topo'), l = porId('mob-lista'), r = porId('encontro-resumo');
    // Guarda o que já foi digitado nos campos de d20 para não apagar ao atualizar a lista.
    const digitado = {}; document.querySelectorAll('#mob-lista [id^="cmb-d20-"], #mob-lista [id^="cmb-q-"], #mob-lista [id^="mob-q-"]').forEach(i => { if (i.value !== '') digitado[i.id] = i.value; });
    if (r) r.textContent = htmlEncontroArea(a).match(/<small id="encontro-resumo">(.*?)<\/small>/)[1].replace(/&amp;/g, '&');
    if (t) t.innerHTML = htmlCombateTopo(a);
    if (l) l.innerHTML = htmlListaEncontro(a);
    Object.keys(digitado).forEach(id => { const el = porId(id); if (el) el.value = digitado[id]; });
    mesaPublicarCombateMapa();
}
const _redesenharMobs = _redesenharEncontro;
// O mapa (outra janela) mexe na mesma lista: apagar um token tira o monstro, e a lista aqui acompanha.
window.addEventListener('storage', (e) => { if ((e.key === MESAS_K_MOBS || e.key === MESAS_K_COMB) && mesasEst.aberta && mesasEst.aberta.mesa) _redesenharEncontro(); });
// Pedidos do mapa (outra janela) para iniciar ou encerrar o combate.
window.addEventListener('storage', (e) => {
    if (e.key !== 'dnd5e.mesaComando.v1' || !e.newValue) return;
    let c; try { c = JSON.parse(e.newValue); } catch (x) { return; }
    const a = mesasEst.aberta; if (!a || !a.mesa || a.mesa.codigo !== c.mesa) return;
    if (c.cmd === 'iniciar' && !combAtivo(a)) UI.combateIniciar(); else if (c.cmd === 'encerrar' && combAtivo(a)) UI.combateEncerrar(true);
});
async function _combateAtualizar() {
    const c = mesasEst.aberta.mesa.codigo;
    mesasEst.aberta = await apiMesas('mesa_obter', { query: { codigo: c } }); _redesenharEncontro();
}
// O mestre muda o resumo na tela na hora e manda o valor novo; o servidor guarda e o aparelho do jogador aplica na ficha dele.
function _mestreCmd(pid, tipo, alterar, dadosDe) {
    const a = mesasEst.aberta, p = a && (a.personagens || []).find(x => x.pid === pid); if (!p) return;
    const r = p.resumo; alterar(r);
    const dados = dadosDe ? dadosDe(r) : { pv: r.pv, pvTemp: r.pvTemp || 0, morte: r.morte || null };
    const el = porId('mestre-grade'); if (el) el.innerHTML = a.personagens.map(x => htmlCartaoPers(x, 'mestre')).join('');
    _redesenharEncontro();
    apiMesas('comando_enviar', { corpo: { codigo: a.mesa.codigo, pid, tipo, dados, resumo: r } }).catch(x => avisar(x.message, true));
}
// Aplica no registro salvo (sem trocar a ficha aberta) e só recarrega a tela se for a ficha que está aberta.
// Descanso longo: o jogador pede pela ficha dele e o mestre aceita no painel; só então a ficha é restaurada.
function mesaPedirDescanso() {
    const id = ui.idSalvo, mesas = id ? mesasDoPersonagem(id) : [];
    if (!mesas.length) return false;
    Promise.all(mesas.map(codigo => apiMesas('descanso_pedir', { corpo: { codigo, localId: id } })))
        .then(() => avisar('Pedido de descanso longo enviado ao mestre. Ele vale quando o mestre aceitar.'), x => avisar('Não foi possível avisar o mestre: ' + x.message, true));
    return true;
}
// Aplica o descanso aceito pelo mestre; sem poder agora (outra ficha em uso), devolve false e tenta no próximo ciclo.
function mesaAplicarDescanso(c) {
    if (!obterPersonagem(c.localId)) return true;
    const aberta = ui.idSalvo === c.localId && !!charState.raca;
    if (!aberta && ['criacao', 'viva', 'ficha', 'subir'].includes(ui.tela)) return false;
    try {
        const tela = ui.tela;
        if (!aberta) carregarPersonagem(c.localId);
        _descansoLongoAplicar();
        if (salvarPersonagem((charState.nomePersonagem || '').trim(), c.localId).erro) return false;
        const base = mesaResumoAtual(), src = charState.retrato, mesas = mesasDoPersonagem(c.localId);
        (src ? _miniFotoGerar(src) : Promise.resolve(null)).then(f => { const resumo = Object.assign(base, { foto: f || base.foto }); mesas.forEach(codigo => apiMesas('personagem_publicar', { corpo: { codigo, localId: c.localId, resumo } }).catch(() => { /* sem conexão */ })); });
        if (!aberta) { novoPersonagem(); ui.tela = tela; }
        avisar('O mestre aceitou o descanso longo: PV, espaços e usos restaurados.');
        return true;
    } catch (x) { return false; }
}
function mesaAplicarComando(c) {
    if (c.tipo === 'descanso') return mesaAplicarDescanso(c);
    const todos = _lerJSON(ARMAZ.chaves.personagens, []), reg = todos.find(p => p.id === c.localId);
    if (!reg || !reg.estado) return true;
    const e = reg.estado, f = e.folha = e.folha || {}, v = f.vivo = f.vivo || { slots: {}, usos: {} }, d = c.dados || {};
    v.slots = v.slots || {}; v.usos = v.usos || {};
    if (c.tipo === 'pv') { e.pvAtual = d.pv; e.pvTemp = d.pvTemp || 0; if (d.morte) v.morte = { suc: d.morte.suc, fal: d.morte.fal, instantanea: !!d.morte.instantanea }; else delete v.morte; }
    else if (c.tipo === 'slot') { if (d.usados > 0) v.slots[d.chave] = d.usados; else delete v.slots[d.chave]; }
    else if (c.tipo === 'uso') { if (d.usados > 0) v.usos[d.id] = d.usados; else delete v.usos[d.id]; }
    else if (c.tipo === 'inspiracao') v.inspiracao = !!d.valor;
    else return true;
    reg.atualizadoEm = new Date().toISOString();
    return !_gravarJSON(ARMAZ.chaves.personagens, todos);
}
let _aplicando = false;
// Ao abrir o app, reenvia o resumo dos personagens que estão em mesas (assim os campos novos, como o id dos recursos, chegam ao mestre).
async function mesasRepublicarTodos() {
    if (ui.tela !== 'inicio' || charState.raca) return;
    // As miniaturas ficam prontas antes, sem mexer na ficha carregada.
    for (const m of Object.values(mesasLocal())) for (const id of (m.personagens || [])) { const reg = obterPersonagem(id); if (reg && reg.estado && reg.estado.retrato) await _miniFotoGerar(reg.estado.retrato); }
    if (ui.tela !== 'inicio' || charState.raca) return;
    const envios = [];
    Object.entries(mesasLocal()).forEach(([codigo, m]) => (m.personagens || []).forEach(id => {
        if (!obterPersonagem(id)) return;
        try { carregarPersonagem(id); envios.push({ codigo, localId: id, resumo: mesaResumoAtual() }); } catch (x) { /* ficha incompatível: ignora */ }
    }));
    if (!envios.length) return;
    novoPersonagem(); ui.tela = 'inicio'; ui.idSalvo = null; charState.idSalvo = null;
    envios.forEach(e => apiMesas('personagem_publicar', { corpo: e }).then(r => { if (r.desvinculado) mesasVincular(e.codigo, e.localId, false); }).catch(() => { /* sem conexão: fica para a próxima abertura */ }));
}
const _vers = {};
let _verBusca = null;
// Pergunta ao servidor (sem usar o banco) se houve alguma gravacao desde a ultima vez; de tempos em tempos consulta mesmo assim.
async function _verMudou(chave, forcarMs) {
    if (!_verBusca) { _verBusca = fetch(MESAS_API + '?acao=mudou').then(r => r.json()).catch(() => null); setTimeout(() => { _verBusca = null; }, 1500); }
    const d = await _verBusca, agora = Date.now(), ant = _vers[chave];
    if (!d || !d.ok) return false;
    if (!ant || ant.v !== d.v || agora - ant.t > forcarMs) { _vers[chave] = { v: d.v, t: agora }; return true; }
    return false;
}
async function mesasAplicarComandos() {
    if (_aplicando || ['criacao', 'subir'].includes(ui.tela)) return;
    if (!(await _verMudou('cmd', 90000))) return;
    _aplicando = true;
    try {
        for (const [codigo, m] of Object.entries(mesasLocal())) {
            if (!(m.personagens || []).length) continue;
            let r; try { r = await apiMesas('comandos_pendentes', { query: { codigo } }); } catch (x) { continue; }
            if (r.combate) {
                const antes = JSON.stringify(mesasEst.combatePorMesa[codigo]);
                mesasEst.combatePorMesa[codigo] = { ativo: !!r.combate.ativo, rolls: Object.assign({}, r.combate.rolls) };
                if (antes !== JSON.stringify(mesasEst.combatePorMesa[codigo]) && ui.tela === 'viva') { const vv = porId('viva-tela'); if (vv && !_focoEm(vv)) vv.outerHTML = htmlTelaViva(); }
            }
            const feitos = (r.comandos || []).filter(mesaAplicarComando).map(c => c.id), tocados = new Set((r.comandos || []).map(c => c.localId));
            if (!feitos.length) continue;
            try { await apiMesas('comando_confirmar', { corpo: { codigo, ids: feitos } }); } catch (x) { /* reaplica de forma idempotente no próximo ciclo */ }
            if (['viva', 'ficha'].includes(ui.tela) && tocados.has(ui.idSalvo)) { carregarPersonagem(ui.idSalvo); renderTudo(); }
        }
    } finally { _aplicando = false; }
}
setInterval(() => { if (!document.hidden) mesasAplicarComandos(); }, 6000);
function htmlListaProntos(a) {
    const mestre = a.papel === 'mestre', ps = a.prontos || [], jaTem = ps.some(p => p.meu) || (a.personagens || []).some(p => p.meu);
    return ps.map(p => {
        const r = p.resumo || {}, info = `${esc(r.raca || '')} · ${esc(r.classes || '')} · PV ${+r.pvMax || 0} · CA ${+r.ca || 0}`;
        const estado = p.livre ? '<span class="mp-estado livre">Livre</span>' : `<span class="mp-estado">${p.meu ? 'Seu' : 'Escolhido por ' + esc(p.escolhidoPor)}</span>`;
        const acoes = (p.livre && !mestre && !jaTem ? `<button type="button" class="mini" onclick="UI.mesaProntoEscolher(${+p.id})">Escolher</button>` : '') + (mestre ? `${p.livre ? '' : `<button type="button" class="sec mini" onclick="UI.mesaProntoLiberar(${+p.id})">Liberar</button>`}<button type="button" class="sec mini" onclick="UI.mesaProntoRemover(${+p.id})">Remover</button>` : '');
        return `<li class="mesa-pronto"><span><b>${esc(r.nome)}</b> <small class="meta">${info}</small></span>${estado}<span class="mesa-acoes">${acoes}</span></li>`;
    }).join('');
}
function htmlMesaProntos(a) {
    const mestre = a.papel === 'mestre', ps = a.prontos || [];
    if (!mestre && !ps.length) return '';
    const meus = typeof listarPersonagens === 'function' ? listarPersonagens() : [];
    const add = mestre ? `<div class="mesa-acoes"><label class="sec" style="cursor:pointer"><button type="button" class="sec" onclick="this.nextElementSibling.click()">Importar arquivos JSON</button><input type="file" accept="application/json,.json" multiple hidden onchange="UI.mesaProntoArquivos(this)"></label></div>` + (meus.length ? `<details class="bloco"><summary><b>Deixar um personagem meu como pronto</b></summary><ul class="mesa-membros">${meus.map(p => `<li><span><b>${esc(p.nome)}</b> <small class="meta">${esc(p.estado.raca || '')}</small></span><button type="button" class="mini" onclick="UI.mesaProntoAdd('${esc(p.id)}')">Deixar pronto</button></li>`).join('')}</ul></details>` : '<p class="meta">Crie personagens em "Meus personagens" para deixá-los prontos aqui.</p>') : '';
    const dica = mestre ? 'Os jogadores que entrarem pelo convite escolhem um destes personagens.' : (ps.some(p => p.meu) ? 'Você já escolheu o seu personagem.' : 'Escolha um dos personagens que o mestre deixou prontos.');
    return `<div class="bloco"><h3>${mestre ? 'Personagens prontos' : 'Escolha seu personagem'}</h3><p class="meta">${dica}</p><ul id="mesa-prontos" class="mesa-membros">${htmlListaProntos(a) || '<li class="vazio">Nenhum personagem pronto ainda.</li>'}</ul></div>${add}`;
}
// O mestre pode ter tirado um personagem: para de reenviar o resumo dele.
function mesaDesvincularRemovidos(n) {
    if (!n || !n.mesa) return;
    const vivos = new Set((n.personagens || []).filter(p => p.meu).map(p => p.localId));
    ((mesasLocal()[n.mesa.codigo] || {}).personagens || []).forEach(id => { if (!vivos.has(id)) mesasVincular(n.mesa.codigo, id, false); });
}
let _destinoCriacao = null;
// Chamada ao salvar um personagem novo: se a criação partiu de uma mesa, já o coloca nela.
function mesaAposSalvar(localId) {
    const codigo = _destinoCriacao; _destinoCriacao = null; if (!codigo) return false;
    carregarPersonagem(localId);
    _resumoComFoto().then(resumo => apiMesas('personagem_publicar', { corpo: { codigo, localId, resumo } }))
        .then(() => { mesasVincular(codigo, localId, true); avisar('Personagem salvo e colocado na mesa.'); })
        .catch(x => avisar('Personagem salvo, mas não foi possível colocá-lo na mesa: ' + x.message, true))
        .then(() => UI.mesaAbrir(codigo));
    return true;
}
const _novoOriginal = UI.novo;
UI.novo = function () { _destinoCriacao = null; _novoOriginal(); };
const _sigEncontro = (n) => JSON.stringify([n.combate, (n.personagens || []).map(p => { const r = p.resumo || {}; return [p.pid, r.pv, r.pvMax, r.nome, r.ini, r.ca]; }), combLer(n.mesa.codigo)]);
// Guarda o que o jogador precisa saber do combate (d20 já informado de cada personagem dele).
function _combateDeObter(n) {
    const meus = {}, rolls = (n.combate && n.combate.rolls) || {};
    (n.personagens || []).filter(p => p.meu && Object.prototype.hasOwnProperty.call(rolls, p.pid)).forEach(p => { meus[p.localId] = rolls[p.pid] == null ? null : +rolls[p.pid]; });
    mesasEst.combatePorMesa[n.mesa.codigo] = { ativo: !!(n.combate && n.combate.ativo), rolls: meus };
}
const _focoEm = (el) => !!(el && document.activeElement && el.contains(document.activeElement));
function htmlBannersCombate(a) { return (a.personagens || []).filter(p => p.meu).map(p => mesaHtmlCombate(p.localId)).join(''); }
function _atualizarCombateNaTela(n) {
    _combateDeObter(n);
    const sig = _sigEncontro(n), lista = porId('mob-lista');
    if (lista && sig !== mesasEst.sigEnc && !_focoEm(lista)) { mesasEst.sigEnc = sig; _redesenharEncontro(); }
    const cj = porId('cmb-jog'), bs = JSON.stringify(mesasEst.combatePorMesa[n.mesa.codigo]);
    if (cj && bs !== cj.dataset.sig && !_focoEm(cj)) { cj.dataset.sig = bs; cj.innerHTML = htmlBannersCombate(n); }
}
// Aviso de combate para o jogador: pede o d20 de iniciativa do personagem (na mesa e na Ficha ao vivo).
function mesaHtmlCombate(localId) {
    return Object.entries(mesasLocal()).map(([codigo, m]) => {
        if (!(m.personagens || []).includes(localId)) return '';
        const c = mesasEst.combatePorMesa[codigo]; if (!c || !c.ativo || !(localId in (c.rolls || {}))) return '';
        const d = (c.rolls || {})[localId], campo = 'cmb-j-' + codigo + '-' + localId;
        return `<div class="aviso info cmb-jog"><b>Combate em ${esc(m.nome || codigo)}</b>${d == null ? 'Role o d20 de iniciativa e informe o resultado:' : `Você informou <b>${+d}</b>. Para corrigir, envie de novo:`}<span class="cmb-form"><input type="number" min="1" max="20" inputmode="numeric" id="${esc(campo)}" placeholder="d20" value="${d == null ? '' : +d}" onkeydown="if(event.key==='Enter')UI.combateEnviar('${esc(codigo)}','${esc(localId)}')"><button type="button" class="mini" onclick="UI.combateEnviar('${esc(codigo)}','${esc(localId)}')">Enviar</button></span></div>`;
    }).join('');
}
function mesaIniciarAtualizacao() {
    clearInterval(_tmrPoll);
    _tmrPoll = setInterval(async () => {
        const a = mesasEst.aberta; if (!['mesa', 'mestre'].includes(ui.tela) || !a || !a.mesa) { clearInterval(_tmrPoll); return; }
        if (document.hidden || !(await _verMudou('mesa', 60000))) return;
        try { const n = await apiMesas('mesa_obter', { query: { codigo: a.mesa.codigo } }); const antes = JSON.stringify(a.prontos); mesasEst.aberta = n; mesaPublicarJogadoresMapa(); mesaCarregarImagem(n.mesa.codigo, n.imagemEm); mesaDesvincularRemovidos(n); const pl = porId('mesa-prontos'); if (pl && JSON.stringify(n.prontos) !== antes) pl.innerHTML = htmlListaProntos(n) || '<li class="vazio">Nenhum personagem pronto ainda.</li>'; const el = porId('mesa-pers'); if (el) el.innerHTML = htmlListaPersMesa(n); const gm = porId('mestre-grade'); if (gm) gm.innerHTML = (n.personagens || []).map(p => htmlCartaoPers(p, 'mestre')).join('') || '<p class="vazio">Nenhum personagem na mesa ainda.</p>'; _atualizarCombateNaTela(n); _atualizarNotasNaTela(n); _atualizarDescanso(); } catch (x) { /* tenta de novo no próximo ciclo */ }
    }, 4000);
}

async function mesasCarregar() {
    const e = mesasEst; e.carregando = true; e.erro = null; if (ui.tela === 'mesas') renderTudo();
    try { e.lista = (await apiMesas('minhas_mesas')).mesas; } catch (x) { e.erro = x.message; e.lista = []; }
    e.carregando = false; if (ui.tela === 'mesas') renderTudo();
}
const _val = (id) => ((porId(id) || {}).value || '').trim();
// Com a chave do mestre preenchida, entra como mestre (e guarda a chave neste aparelho); sem ela, entra como jogador.
async function _entrarNaMesa(codigo) {
    const chave = _val('mesa-chave');
    if (!chave) return apiMesas('mesa_entrar', { corpo: { codigo, apelido: _val('mesa-apelido') } });
    const r = await apiMesas('mesa_recuperar', { corpo: { codigo, chaveMestre: chave, apelido: _val('mesa-apelido') } });
    mesasGuardar(r.mesa.codigo, { chaveMestre: chave.toUpperCase() });
    return r;
}
// Ao deixar pronto: tira o original do retrato e recomprime o recorte, para não mandar uma ficha gigante.
async function _retratoEnxuto(estado) {
    estado.retratoOrig = null; estado.retratoPos = null;
    const src = estado.retrato; if (!src || src.length < 120000) return;
    try {
        const img = await new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = src; });
        const k = Math.min(1, 512 / Math.max(img.width, img.height)), cv = document.createElement('canvas'), alfa = _temAlfa(img);
        cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
        const ctx = cv.getContext('2d'); if (!alfa) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); }
        ctx.drawImage(img, 0, 0, cv.width, cv.height);
        const nova = _codificarRetrato(cv, alfa, 0.85); if (nova.length < src.length) estado.retrato = nova;
    } catch (x) { /* mantém o retrato como está */ }
}
// Confirmação no visual do app (a caixa nativa do navegador não segue o tema). Devolve true ou false.
function confirmarTema(titulo, texto, rotuloOk) {
    return new Promise(resolver => {
        const fundo = document.createElement('div'); fundo.className = 'janela-fundo janela-fundo-alto'; fundo.setAttribute('role', 'alertdialog'); fundo.setAttribute('aria-modal', 'true');
        fundo.innerHTML = `<div class="janela janela-confirma"><div class="janela-corpo"><h3>${esc(titulo)}</h3><p>${esc(texto)}</p></div><div class="janela-rodape"><button type="button" class="sec" data-r="0">Cancelar</button><button type="button" class="perigo" data-r="1">${esc(rotuloOk || 'Confirmar')}</button></div></div>`;
        const fechar = (v) => { document.removeEventListener('keydown', tecla); fundo.remove(); resolver(v); };
        const tecla = (e) => { if (e.key === 'Escape') fechar(false); };
        fundo.addEventListener('click', (e) => { const b = e.target.closest('button[data-r]'); if (b) fechar(b.dataset.r === '1'); else if (e.target === fundo) fechar(false); });
        document.addEventListener('keydown', tecla); document.body.appendChild(fundo);
        const ok = fundo.querySelector('button[data-r="1"]'); if (ok) ok.focus();
    });
}
async function _prontoPublicar(codigo, localId) {
    carregarPersonagem(localId); ui.idSalvo = localId;
    const o = JSON.parse(JSON.stringify(obterPersonagem(localId)));
    if (o.estado) await _retratoEnxuto(o.estado);
    let dados = JSON.stringify(o);
    if (dados.length > 280000 && o.estado) { o.estado.retrato = null; dados = JSON.stringify(o); }
    if (dados.length > 280000) throw new Error('A ficha é grande demais para deixar pronta.');
    await apiMesas('pronto_publicar', { corpo: { codigo, resumo: await _resumoComFoto(), dados } });
}
async function _prontoAcao(acao, id, pergunta) {
    if (!(await confirmarTema('Confirmar', pergunta, 'Confirmar'))) return;
    const codigo = mesasEst.aberta.mesa.codigo;
    try { await apiMesas(acao, { corpo: { codigo, id } }); mesasEst.aberta = await apiMesas('mesa_obter', { query: { codigo } }); renderTudo(); } catch (x) { avisar(x.message, true); }
}

Object.assign(UI, {
    telaMesas() { UI.subirAbortar(); ui.tela = 'mesas'; ui.confirmar = null; mesasEst.nova = null; renderTudo(); window.scrollTo(0, 0); mesasCarregar(); },
    mesaForm(qual) { mesasEst.form = qual; renderTudo(); const el = porId(qual === 'entrar' ? 'mesa-codigo' : 'mesa-nome'); if (el) el.focus(); },
    async mesaCriar() {
        try {
            const r = await apiMesas('mesa_criar', { corpo: { nome: _val('mesa-nome'), apelido: _val('mesa-apelido'), regras: { modo: mesasEst.rasc.modo, livros: Object.keys(mesasEst.rasc.livros).filter(k => mesasEst.rasc.livros[k]) } } });
            const imagem = mesasEst.rasc.imagem, foco = mesasEst.rasc.foco || [50, 50];
            mesasEst.rasc = { nome: '', apelido: '', modo: 'livre', livros: {}, imagem: null };
            mesasGuardar(r.mesa.codigo, { nome: r.mesa.nome, papel: 'mestre', chaveMestre: r.chaveMestre });
            if (imagem) { try { await apiMesas('mesa_imagem_salvar', { corpo: { codigo: r.mesa.codigo, imagem, foco: foco.join(','), miniatura: await _miniFotoGerar(imagem, foco) } }); } catch (x) { avisar('Mesa criada, mas a imagem não foi enviada: ' + x.message, true); } }
            mesasEst.nova = { nome: r.mesa.nome, codigo: r.mesa.codigo, chaveMestre: r.chaveMestre }; mesasEst.form = null; await mesasCarregar();
        } catch (x) { avisar(x.message, true); }
    },
    async mesaEntrar() {
        try {
            const r = await _entrarNaMesa(_val('mesa-codigo'));
            mesasGuardar(r.mesa.codigo, { nome: r.mesa.nome, papel: r.papel }); mesasEst.form = null; UI.mesaAbrir(r.mesa.codigo);
        } catch (x) { avisar(x.message, true); }
    },
    async mesaAbrir(codigo) {
        ui.tela = 'mesa'; mesasEst.aberta = null; mesasEst.imgEdit = null; renderTudo(); window.scrollTo(0, 0);
        try { mesasEst.aberta = await apiMesas('mesa_obter', { query: { codigo } }); if (mesasEst.aberta.mesa) { _combateDeObter(mesasEst.aberta); mesaCarregarImagem(codigo, mesasEst.aberta.imagemEm); } } catch (x) { mesasEst.aberta = { erro: x.message }; }
        if (ui.tela === 'mesa') { renderTudo(); if (!mesasEst.aberta.erro && mesasEst.aberta.papel) mesaIniciarAtualizacao(); }
    },
    async mesaColocar(localId) {
        const codigo = mesasEst.aberta.mesa.codigo;
        try {
            carregarPersonagem(localId); ui.idSalvo = localId;
            await apiMesas('personagem_publicar', { corpo: { codigo, localId, resumo: await _resumoComFoto() } });
            mesasVincular(codigo, localId, true); avisar('Personagem colocado na mesa.');
            mesasEst.aberta = await apiMesas('mesa_obter', { query: { codigo } }); renderTudo();
        } catch (x) { avisar(x.message, true); }
    },
    // Lista de magias preparadas do jogador (vem no resumo que a ficha dele publica), só para leitura.
    mesaMagias(pid) {
        const p = (mesasEst.aberta.personagens || []).find(x => +x.pid === +pid); if (!p || !p.resumo) return;
        const lista = (p.resumo.magias || []).slice().sort((a, b) => a.n - b.n || String(a.nome).localeCompare(String(b.nome), 'pt')), grupos = {};
        lista.forEach(m => { (grupos[m.n] = grupos[m.n] || []).push(m); });
        const corpo = Object.keys(grupos).map(Number).sort((a, b) => a - b).map(n => `<h4>${n === 0 ? 'Truques' : n + 'º círculo'}</h4><ul class="mg-lista">${grupos[n].map(m => `<li><b>${esc(m.nome)}</b> <small>${esc(m.origem || '')}</small></li>`).join('')}</ul>`).join('') || '<p class="meta">Nenhuma magia preparada.</p>';
        const fundo = document.createElement('div'); fundo.className = 'janela-fundo janela-fundo-alto'; fundo.setAttribute('role', 'dialog'); fundo.setAttribute('aria-modal', 'true');
        fundo.innerHTML = `<div class="janela janela-confirma"><div class="janela-corpo"><h3>Magias preparadas · ${esc(p.resumo.nome)}</h3>${corpo}</div><div class="janela-rodape"><button type="button" class="sec" data-fechar="1">Fechar</button></div></div>`;
        const fechar = () => { document.removeEventListener('keydown', tecla); fundo.remove(); };
        const tecla = (e) => { if (e.key === 'Escape') fechar(); };
        fundo.addEventListener('click', (e) => { if (e.target === fundo || e.target.closest('[data-fechar]')) fechar(); });
        document.addEventListener('keydown', tecla); document.body.appendChild(fundo);
        const ok = fundo.querySelector('button'); if (ok) ok.focus();
    },
    async mesaTirar(localId, pid) {
        const codigo = mesasEst.aberta.mesa.codigo;
        if (pid && !(await confirmarTema('Tirar da mesa', 'Tirar este personagem da mesa? O dono continua com a ficha dele.', 'Tirar da mesa'))) return;
        try { await apiMesas('personagem_remover', { corpo: pid ? { codigo, pid } : { codigo, localId } }); if (localId) mesasVincular(codigo, localId, false); mesasEst.aberta = await apiMesas('mesa_obter', { query: { codigo } }); renderTudo(); } catch (x) { avisar(x.message, true); }
    },
    mesaModo(m) { mesasEst.rasc.nome = _val('mesa-nome'); mesasEst.rasc.apelido = _val('mesa-apelido'); mesasEst.rasc.modo = m; renderTudo(); },
    mesaLivro(chave, on) { mesasEst.rasc.livros[chave] = !!on; },
    async mesaImagemEscolher(inp) {
        const f = inp.files && inp.files[0]; inp.value = '';
        try { mesasEst.rasc.nome = _val('mesa-nome'); mesasEst.rasc.apelido = _val('mesa-apelido'); const url = await _imagemMesaCodificar(f); mesasEst.rasc.imagem = url; mesasEst.rasc.foco = [50, 50]; mesasEst.rasc.dim = await _dimDe(url); renderTudo(); } catch (x) { avisar(x.message, true); }
    },
    mesaImagemLimpar() { mesasEst.rasc.nome = _val('mesa-nome'); mesasEst.rasc.apelido = _val('mesa-apelido'); mesasEst.rasc.imagem = null; renderTudo(); },
    // Escolher ou reposicionar a imagem da mesa: primeiro o enquadramento, depois Salvar.
    async mesaImagemTrocar(inp) {
        const f = inp.files && inp.files[0]; inp.value = '';
        try { const url = await _imagemMesaCodificar(f); mesasEst.imgEdit = { url, foco: [50, 50], novo: true, dim: await _dimDe(url) }; renderTudo(); } catch (x) { avisar(x.message, true); }
    },
    async imgPosicionar() {
        const img = mesasEst.imagens[mesasEst.aberta.mesa.codigo]; if (!img) return;
        mesasEst.imgEdit = { url: img.url, foco: (img.foco || [50, 50]).slice(), novo: false, dim: await _dimDe(img.url) }; renderTudo();
    },
    imgEditCancelar() { mesasEst.imgEdit = null; renderTudo(); },
    async imgEditSalvar() {
        const ed = mesasEst.imgEdit, codigo = mesasEst.aberta.mesa.codigo; if (!ed) return;
        try {
            const corpo = { codigo, foco: ed.foco.join(','), miniatura: await _miniFotoGerar(ed.url, ed.foco) };
            if (ed.novo) corpo.imagem = ed.url;
            const r = await apiMesas('mesa_imagem_salvar', { corpo });
            mesasEst.imagens[codigo] = { url: ed.url, em: r.imagemEm, foco: ed.foco.slice() }; mesasEst.aberta.imagemEm = r.imagemEm; mesasEst.imgEdit = null; renderTudo(); avisar('Imagem da mesa atualizada.');
        } catch (x) { avisar(x.message, true); }
    },
    // Arrastar o quadro move o enquadramento (background-position) como se a imagem acompanhasse o dedo.
    posIniciar(ev, alvo) {
        const dono = alvo === 'criar' ? mesasEst.rasc : mesasEst.imgEdit, fr = ev.currentTarget; if (!dono || !dono.foco) return;
        ev.preventDefault(); try { fr.setPointerCapture(ev.pointerId); } catch (x) { /* sem captura */ }
        const W = fr.clientWidth, H = fr.clientHeight, d = dono.dim || { w: W * 1.5, h: H * 1.5 }, esc = Math.max(W / d.w, H / d.h);
        const ox = d.w * esc - W, oy = d.h * esc - H, x0 = ev.clientX, y0 = ev.clientY, p0 = dono.foco.slice();
        fr.classList.add('arrastando');
        const mover = (e) => {
            if (ox > 1) dono.foco[0] = Math.round(Math.max(0, Math.min(100, p0[0] - 100 * (e.clientX - x0) / ox)));
            if (oy > 1) dono.foco[1] = Math.round(Math.max(0, Math.min(100, p0[1] - 100 * (e.clientY - y0) / oy)));
            const pos = dono.foco[0] + '% ' + dono.foco[1] + '%', b = fr.parentNode.querySelector('.pos-bola');
            fr.style.backgroundPosition = pos; if (b) b.style.backgroundPosition = pos;
        };
        const fim = () => { fr.classList.remove('arrastando'); fr.removeEventListener('pointermove', mover); fr.removeEventListener('pointerup', fim); fr.removeEventListener('pointercancel', fim); };
        fr.addEventListener('pointermove', mover); fr.addEventListener('pointerup', fim); fr.addEventListener('pointercancel', fim);
    },
    async mesaImagemRemover() {
        const codigo = mesasEst.aberta.mesa.codigo;
        try { await apiMesas('mesa_imagem_salvar', { corpo: { codigo, imagem: null } }); delete mesasEst.imagens[codigo]; mesasEst.aberta.imagemEm = null; renderTudo(); avisar('Imagem removida.'); } catch (x) { avisar(x.message, true); }
    },
    async mesaDesvincular(pid) {
        const a = mesasEst.aberta, p = (a.personagens || []).find(x => x.pid === pid), nome = p && p.resumo ? p.resumo.nome : 'este personagem';
        if (!(await confirmarTema('Desvincular jogador', `${p ? p.dono : 'O jogador'} deixa de controlar ${nome}. A ficha continua na mesa e só você a controla (PV, espaços, recursos e combate). A ficha que o jogador tem no aparelho dele não muda.`, 'Desvincular'))) return;
        try { await apiMesas('personagem_desvincular', { corpo: { codigo: a.mesa.codigo, pid } }); mesasEst.aberta = await apiMesas('mesa_obter', { query: { codigo: a.mesa.codigo } }); renderTudo(); avisar('Jogador desvinculado.'); } catch (x) { avisar(x.message, true); }
    },
    descansoMarcar(pid, on) {
        mesasEst.descSel[pid] = !!on;
        const ps = mesasEst.aberta.personagens || [], c = document.querySelector('#descanso-area .descanso-cont');
        if (c) c.textContent = `Quem descansa (${ps.filter(p => mesasEst.descSel[p.pid] !== false).length}/${ps.length})`;
    },
    descansoTodos(on) { (mesasEst.aberta.personagens || []).forEach(p => { mesasEst.descSel[p.pid] = !!on; }); _atualizarDescanso(true); },
    async descansoLongo() {
        const a = mesasEst.aberta;
        if ((a.pedidos || []).length && mesasEst.pedidoDesde && Date.now() - mesasEst.pedidoDesde < 2000) return;
        const ps = (a.personagens || []).filter(p => mesasEst.descSel[p.pid] !== false);
        if (!ps.length) { avisar('Marque quem vai descansar no ⋮ ao lado do botão.', true); return; }
        if (!(await confirmarTema('Descanso longo', `Restaurar PV, espaços de magia e usos de: ${ps.map(p => (p.resumo || {}).nome || '?').join(', ')}?`, 'Aplicar descanso'))) return;
        try {
            await apiMesas('descanso_aplicar', { corpo: { codigo: a.mesa.codigo, pids: ps.map(p => p.pid) } });
            mesasEst.aberta = await apiMesas('mesa_obter', { query: { codigo: a.mesa.codigo } }); mesasEst.pedidoDesde = null; renderTudo(); avisar('Descanso longo aplicado.');
        } catch (x) { avisar(x.message, true); }
    },
    async descansoRecusar() {
        const a = mesasEst.aberta;
        try { await apiMesas('descanso_recusar', { corpo: { codigo: a.mesa.codigo } }); mesasEst.aberta = await apiMesas('mesa_obter', { query: { codigo: a.mesa.codigo } }); _atualizarDescanso(true); avisar('Pedidos recusados.'); } catch (x) { avisar(x.message, true); }
    },
    async mesaSemJogador(localId) {
        const codigo = mesasEst.aberta.mesa.codigo;
        try {
            carregarPersonagem(localId); ui.idSalvo = localId;
            await apiMesas('personagem_publicar', { corpo: { codigo, localId, resumo: await _resumoComFoto(), semJogador: true } });
            mesasVincular(codigo, localId, false); avisar('Ficha adicionada sem jogador.');
            mesasEst.aberta = await apiMesas('mesa_obter', { query: { codigo } }); renderTudo();
        } catch (x) { avisar(x.message, true); }
    },
    mesaBuscarLivro(v) {
        const q = String(v || '').trim().toLowerCase();
        document.querySelectorAll('.mesa-livros label').forEach(l => { l.hidden = !!q && !l.textContent.toLowerCase().includes(q); });
    },
    mesaMais(chave) {
        mesasEst.mais[chave] = !mesasEst.mais[chave];
        const painel = ui.tela === 'mestre', a = mesasEst.aberta || {}, el = porId(painel ? 'mestre-grade' : 'mesa-pers'); if (el) el.innerHTML = painel ? (a.personagens || []).map(p => htmlCartaoPers(p, 'mestre')).join('') : htmlListaPersMesa(a);
    },
    async mesaNotasSalvar() {
        const a = mesasEst.aberta, campo = porId('notas-txt'), st = porId('notas-st'), bt = porId('notas-bt'); if (!a || !campo) return;
        if (bt) bt.disabled = true; if (st) st.textContent = 'Salvando...';
        try {
            const r = await apiMesas('mesa_notas_salvar', { corpo: { codigo: a.mesa.codigo, texto: campo.value } });
            a.notas = r.notas; mesasEst.notasSuja = false; campo.value = r.notas.texto;
            const pv = porId('notas-previa'); if (pv) pv.innerHTML = htmlNotasTexto(r.notas.texto);
            const el = porId('mesa-notas'); if (el) el.dataset.sig = JSON.stringify(r.notas);
            if (st) st.textContent = 'Salvo.';
        } catch (x) { if (st) st.textContent = ''; avisar(x.message, true); }
        if (bt) bt.disabled = false;
    },
    mesaNotasSuja() {
        mesasEst.notasSuja = true; const st = porId('notas-st'); if (st) st.textContent = 'Alterações não salvas.';
        const pv = porId('notas-previa'), c = porId('notas-txt'); if (pv && c) pv.innerHTML = htmlNotasTexto(c.value);
    },
    mesaPc(pid) { mesasEst.pcAberto[pid] = !mesasEst.pcAberto[pid]; const el = porId('mesa-pers'); if (el) el.innerHTML = htmlListaPersMesa(mesasEst.aberta || {}); },
    mesaPersTodos() { mesasEst.persTodos = !mesasEst.persTodos; const el = porId('mesa-pers'); if (el) el.innerHTML = htmlListaPersMesa(mesasEst.aberta || {}); },
    mesaPainel() { ui.tela = 'mestre'; renderTudo(); window.scrollTo(0, 0); mesaIniciarAtualizacao(); },
    mesaVoltarDoPainel() { ui.tela = 'mesa'; renderTudo(); window.scrollTo(0, 0); mesaIniciarAtualizacao(); },
    mesaPv(pid, modo, campo) {
        const el = porId(campo || 'mp-q-' + pid), q = Math.max(0, Math.floor(Number(el && el.value)) || 0); if (!q) return;
        if (el) el.value = '';
        _mestreCmd(pid, 'pv', (r) => {
            if (modo === 'cura') { r.pv = Math.min(r.pvMax, r.pv + q); r.morte = null; return; }
            const antes = r.pv; let resto = q, temp = r.pvTemp || 0; const t = Math.min(temp, resto); temp -= t; resto -= t;
            r.pvTemp = temp; r.pv = Math.max(0, antes - resto);
            if (resto > 0 && r.pv === 0) {
                const m = r.morte || { suc: 0, fal: 0, instantanea: false };
                if (resto - antes >= r.pvMax) { m.fal = 3; m.instantanea = true; } else if (antes === 0) m.fal = Math.min(3, m.fal + 1);
                r.morte = m;
            }
        });
    },
    mesaTemp(pid, v) { _mestreCmd(pid, 'pv', (r) => { r.pvTemp = Math.max(0, Math.floor(Number(v)) || 0); }); },
    mesaMorte(pid, tipo, i) {
        _mestreCmd(pid, 'pv', (r) => { const m = r.morte = r.morte || { suc: 0, fal: 0, instantanea: false }; m[tipo] = _novoUso(m[tipo] || 0, i); if (tipo === 'fal' && m.fal < 3) m.instantanea = false; });
    },
    mesaSlotUso(pid, chave, delta) {
        _mestreCmd(pid, 'slot', (r) => { const s = (r.slots || []).find(x => (x.pacto ? 'p' : 'n') + x.n === chave); if (s) s.usados = Math.max(0, Math.min(s.total, s.usados + delta)); }, (r) => { const s = (r.slots || []).find(x => (x.pacto ? 'p' : 'n') + x.n === chave); return { chave, usados: s ? s.usados : 0 }; });
    },
    mesaRecUso(pid, id, delta) {
        _mestreCmd(pid, 'uso', (r) => { const x = (r.recursos || []).find(y => y.id === id); if (x) x.usados = Math.max(0, Math.min(x.max, x.usados + delta)); }, (r) => { const x = (r.recursos || []).find(y => y.id === id); return { id, usados: x ? x.usados : 0 }; });
    },
    mesaInsp(pid) { _mestreCmd(pid, 'inspiracao', (r) => { r.inspiracao = !r.inspiracao; }, (r) => ({ valor: !!r.inspiracao })); },
    async mobAdicionar() {
        const codigo = mesasEst.aberta.mesa.codigo, num = (id, pad) => { const n = Math.floor(Number(_val(id))); return Number.isFinite(n) ? n : pad; };
        const pvMax = Math.min(9999, num('mob-pv', 0)), qtd = Math.max(1, Math.min(30, num('mob-qtd', 1))), bonus = Math.max(-10, Math.min(20, num('mob-bonus', 0)));
        const base = _val('mob-nome') || 'Monstro', manual = Math.floor(Number(_val('mob-d20'))), temManual = manual >= 1 && manual <= 20;
        if (pvMax < 1) { avisar('Informe a vida máxima do monstro.', true); const el = porId('mob-pv'); if (el) el.focus(); return; }
        // Sem d20 digitado, o monstro entra com iniciativa 0; ela só é rolada pelo botão "Rolar iniciativa dos monstros".
        const lista = mobsLer(codigo), mesmos = lista.filter(m => m.base === base).length;
        for (let i = 0; i < qtd; i++) {
            const d20 = temManual ? manual : null;
            lista.push({ id: 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), base, nome: qtd > 1 || mesmos ? `${base} ${mesmos + i + 1}` : base, cor: _corDoGrupo(lista, base), pvMax, pv: pvMax, bonus, d20, ini: temManual ? d20 + bonus : 0, manual: temManual });
        }
        mobsGravar(codigo, lista); _redesenharMobs();
        const el = porId('mob-nome'); if (el) { el.value = ''; el.focus(); }
        const d = porId('mob-d20'); if (d) d.value = '';
    },
    // Clique no número da iniciativa: o próprio número vira um campo para digitar o d20 que saiu na mesa.
    iniEditar(key) {
        mesasEst.iniEdit = key; _redesenharEncontro();
        const el = porId('ini-ed'); if (el) { el.focus(); el.select(); }
    },
    async iniConfirmar(key) {
        const a = mesasEst.aberta, codigo = a.mesa.codigo, el = porId('ini-ed'), txt = String(el ? el.value : '').trim(), n = Math.floor(Number(txt));
        const valido = n >= 1 && n <= 20;
        if (key[0] === 'm') {
            const lista = mobsLer(codigo), m = lista.find(x => 'm' + x.id === key); if (!m) { mesasEst.iniEdit = null; return _redesenharEncontro(); }
            if (txt === '') { m.d20 = (await rolarD20(1))[0]; m.manual = false; } else if (valido) { m.d20 = n; m.manual = true; } else return avisar('O d20 deve ficar entre 1 e 20.', true);
            m.ini = m.d20 + m.bonus; mobsGravar(codigo, lista); mesasEst.iniEdit = null; _redesenharEncontro();
        } else {
            if (!valido) return avisar('O d20 deve ficar entre 1 e 20.', true);
            mesasEst.iniEdit = null; await UI.combateDefinir(+key.slice(1), n);
        }
    },
    mobPv(id, modo) {
        const codigo = mesasEst.aberta.mesa.codigo, el = porId('mob-q-' + id), q = Math.max(0, Math.floor(Number(el && el.value)) || 0); if (!q) return;
        if (el) el.value = '';
        const lista = mobsLer(codigo), m = lista.find(x => x.id === id); if (!m) return;
        m.pv = modo === 'cura' ? Math.min(m.pvMax, m.pv + q) : Math.max(0, m.pv - q);
        mobsGravar(codigo, lista); _redesenharMobs();
    },
    async mobRolar(id) {
        const codigo = mesasEst.aberta.mesa.codigo, ids = mobsLer(codigo).filter(m => !m.fora && (id ? m.id === id : m.pv > 0 && !m.manual)).map(m => m.id);
        if (!ids.length) return;
        const dados = await rolarD20(ids.length), lista = mobsLer(codigo);
        ids.forEach((mid, i) => { const m = lista.find(x => x.id === mid); if (m) { m.d20 = dados[i]; m.ini = m.d20 + m.bonus; m.manual = false; } });
        mobsGravar(codigo, lista); _redesenharMobs();
    },
    mobRemover(id) { const c = mesasEst.aberta.mesa.codigo; mobsGravar(c, mobsLer(c).filter(m => m.id !== id)); _redesenharMobs(); },
    mapaAbrir(id) {
        const c = mesasEst.aberta.mesa.codigo, j = mesasEst.mapaJanela;
        mesaPublicarJogadoresMapa();
        if (j && !j.closed) {
            if (id) { try { j.postMessage({ tipo: 'mapa-abrir', id }, location.origin); } catch (x) { /* janela sem acesso */ } }
            j.focus(); return;
        }
        mesasEst.mapaJanela = window.open('mapa.html?mesa=' + encodeURIComponent(c) + (id ? '&mapa=' + encodeURIComponent(id) : ''), 'mapa-' + c);
    },
    // Lista os mapas já guardados no navegador (a biblioteca do próprio mapa) para abrir direto.
    async mapaMenu(det) {
        if (!det.open) return;
        const lista = porId('mapa-lista'); if (!lista) return;
        lista.textContent = 'Carregando...';
        const mapas = await _mapasSalvosLer();
        lista.textContent = '';
        if (!mapas.length) { const s = document.createElement('small'); s.className = 'meta'; s.textContent = 'Nenhum mapa salvo ainda. Abra o mapa e carregue uma imagem.'; lista.appendChild(s); return; }
        mapas.forEach((m) => {
            const b = document.createElement('button'); b.type = 'button'; b.className = 'mapa-item'; b.textContent = m.nome;
            b.addEventListener('click', () => { det.open = false; UI.mapaAbrir(m.id); });
            lista.appendChild(b);
        });
    },
    async combateIniciar() {
        const a = mesasEst.aberta, codigo = a.mesa.codigo;
        try {
            await apiMesas('combate_iniciar', { corpo: { codigo, participantes: _selCombate(a).map(p => p.pid) } });
            combGravar(codigo, { rodada: 1, turno: null });
            await _combateAtualizar();
        } catch (x) { avisar(x.message, true); }
    },
    // Marcar ou desmarcar quem entra no combate: antes de iniciar só guarda a escolha; durante, avisa o servidor.
    async combateParticipante(pid, marcado) {
        const a = mesasEst.aberta, codigo = a.mesa.codigo;
        if (!combAtivo(a)) { mesasEst.cmbSel = mesasEst.cmbSel || {}; mesasEst.cmbSel[pid] = !!marcado; return; }
        const atuais = Object.keys((a.combate && a.combate.rolls) || {}).map(Number).filter(x => x !== pid), lista = marcado ? atuais.concat(pid) : atuais;
        try { await apiMesas('combate_participantes', { corpo: { codigo, participantes: lista } }); await _combateAtualizar(); } catch (x) { avisar(x.message, true); await _combateAtualizar().catch(() => {}); }
    },
    // Confirma de uma vez todos os d20 que o mestre digitou nas linhas "aguardando".
    async combateDefinirTodos() {
        const codigo = mesasEst.aberta.mesa.codigo, itens = [];
        document.querySelectorAll('#mob-lista [id^="cmb-d20-"]').forEach(i => { const d20 = Math.floor(Number(i.value)); if (i.value !== '' && d20 >= 1 && d20 <= 20) itens.push({ pid: +i.id.replace('cmb-d20-', ''), d20 }); });
        if (!itens.length) return avisar('Digite o d20 de pelo menos um jogador.', true);
        try { await Promise.all(itens.map(x => apiMesas('combate_rolar', { corpo: { codigo, pid: x.pid, d20: x.d20 } }))); await _combateAtualizar(); } catch (x) { avisar(x.message, true); await _combateAtualizar().catch(() => {}); }
    },
    async combateEncerrar(semConfirmar) {
        const codigo = mesasEst.aberta.mesa.codigo; if (!semConfirmar && !(await confirmarTema('Encerrar combate', 'Os monstros saem da lista e as iniciativas dos jogadores são apagadas.', 'Encerrar combate'))) return;
        try { await apiMesas('combate_encerrar', { corpo: { codigo } }); combGravar(codigo, { rodada: 1, turno: null }); mobsGravar(codigo, []); await _combateAtualizar(); } catch (x) { avisar(x.message, true); }
    },
    // Contador de rodada: o mestre avança quando todos já jogaram (guardado só neste aparelho).
    // Clicar na linha (fora dos campos e botões) marca de quem é o turno; clicar de novo desmarca.
    combateTurno(chave, ev) {
        if (ev && ev.target && ev.target.closest('button, input, select, textarea, a, label')) return;
        const codigo = mesasEst.aberta.mesa.codigo, est = combLer(codigo);
        combGravar(codigo, { rodada: est.rodada, turno: est.turno === chave ? null : chave }); _redesenharEncontro();
    },
    combateRodada(delta) {
        const codigo = mesasEst.aberta.mesa.codigo, est = combLer(codigo);
        combGravar(codigo, { rodada: Math.max(1, (+est.rodada || 1) + delta), turno: null }); _redesenharEncontro();
    },
    encontroAbrir() { mesasEst.encontroAberto = !mesasEst.encontroAberto; if (mesasEst.encontroAberto && dados3dLigado()) carregarDados3D().catch(() => { /* cai no sorteio simples */ }); const a = mesasEst.aberta, area = porId('encontro-area'); if (area && a && a.mesa) area.innerHTML = htmlEncontroArea(a); },
    async combateDefinir(pid, valor) {
        const a = mesasEst.aberta, el = porId('cmb-d20-' + pid), d20 = Math.floor(Number(valor !== undefined ? valor : el && el.value));
        if (!(d20 >= 1 && d20 <= 20)) return avisar('O d20 deve ficar entre 1 e 20.', true);
        try { await apiMesas('combate_rolar', { corpo: { codigo: a.mesa.codigo, pid, d20 } }); await _combateAtualizar(); } catch (x) { avisar(x.message, true); }
    },
    async combateEnviar(codigo, localId) {
        const el = porId('cmb-j-' + codigo + '-' + localId), d20 = Math.floor(Number(el && el.value));
        if (!(d20 >= 1 && d20 <= 20)) return avisar('O d20 deve ficar entre 1 e 20.', true);
        const redesenhar = () => {
            const cj = porId('cmb-jog'); if (cj && mesasEst.aberta && mesasEst.aberta.mesa) cj.innerHTML = htmlBannersCombate(mesasEst.aberta);
            const vv = porId('viva-tela'); if (vv) vv.outerHTML = htmlTelaViva();
        };
        const naMesa = ((mesasLocal()[codigo] || {}).personagens || []).includes(localId), c = mesasEst.combatePorMesa[codigo];
        if (!naMesa || !c || !c.ativo) { delete mesasEst.combatePorMesa[codigo]; redesenhar(); return avisar('Este personagem não está em nenhum combate agora.', true); }
        try {
            await apiMesas('combate_rolar', { corpo: { codigo, localId, d20 } });
            c.rolls[localId] = d20; avisar('Iniciativa enviada: d20 = ' + d20 + '.'); redesenhar();
        } catch (x) { delete mesasEst.combatePorMesa[codigo]; redesenhar(); avisar(x.message, true); }
    },
    async mobLimpar(quais) {
        const c = mesasEst.aberta.mesa.codigo, lista = mobsLer(c); if (!lista.length) return;
        if (quais === 'todos' && !(await confirmarTema('Limpar encontro', 'Remover todos os monstros do encontro?', 'Limpar'))) return;
        mobsGravar(c, quais === 'todos' ? [] : lista.filter(m => m.pv > 0)); _redesenharMobs();
    },
    async mesaProntoAdd(localId) {
        const codigo = mesasEst.aberta.mesa.codigo;
        try {
            await _prontoPublicar(codigo, localId);
            avisar('Personagem deixado pronto na mesa.'); mesasEst.aberta = await apiMesas('mesa_obter', { query: { codigo } }); renderTudo();
        } catch (x) { avisar(x.message, true); }
    },
    // Vários arquivos .json de uma vez: cada um vira um personagem pronto, sem ficar em "Meus personagens".
    async mesaProntoArquivos(input) {
        const codigo = mesasEst.aberta.mesa.codigo, arqs = Array.from(input.files || []); input.value = '';
        let ok = 0; const erros = [];
        for (const f of arqs) {
            let id = null;
            try {
                const itens = [].concat(JSON.parse(await f.text()));
                for (const it of itens) {
                    const imp = importarPersonagem(JSON.stringify(it)); if (imp.erro) throw new Error(imp.erro);
                    id = imp.id; await _prontoPublicar(codigo, id); excluirPersonagem(id); id = null; ok++;
                }
            } catch (x) { erros.push(f.name + ': ' + (x instanceof SyntaxError ? 'não é um JSON válido' : x.message)); if (id) excluirPersonagem(id); }
        }
        ui.idSalvo = null;
        try { mesasEst.aberta = await apiMesas('mesa_obter', { query: { codigo } }); } catch (x) { /* o próximo ciclo atualiza */ }
        renderTudo();
        avisar((ok ? ok + (ok === 1 ? ' personagem deixado pronto.' : ' personagens deixados prontos.') : 'Nenhum personagem importado.') + (erros.length ? ' Falhas: ' + erros.slice(0, 2).join('; ') : ''), !ok || !!erros.length);
    },
    async mesaProntoRemover(id) { await _prontoAcao('pronto_remover', id, 'Tirar este personagem pronto da mesa?'); },
    async mesaProntoLiberar(id) { await _prontoAcao('pronto_liberar', id, 'Liberar este personagem para outra pessoa escolher? Quem o escolheu continua com a c\u00f3pia dele.'); },
    async mesaProntoEscolher(id) {
        const codigo = mesasEst.aberta.mesa.codigo;
        try {
            const r = await apiMesas('pronto_escolher', { corpo: { codigo, id } });
            const imp = importarPersonagem(r.dados); if (imp.erro) throw new Error(imp.erro);
            carregarPersonagem(imp.id); ui.idSalvo = imp.id;
            await apiMesas('personagem_publicar', { corpo: { codigo, localId: imp.id, resumo: await _resumoComFoto() } });
            mesasVincular(codigo, imp.id, true); avisar('Personagem escolhido. Ele j\u00e1 est\u00e1 em "Meus personagens".');
        } catch (x) { avisar(x.message, true); }
        try { mesasEst.aberta = await apiMesas('mesa_obter', { query: { codigo } }); renderTudo(); } catch (x) { /* o pr\u00f3ximo ciclo atualiza */ }
    },
    mesaCriarPers() {
        const a = mesasEst.aberta, g = a.regras || { modo: 'livre', livros: [] }, c = a.mesa.codigo;
        if (g.modo !== 'livre') {
            const lista = new Set(g.livros); config.livros = {};
            _livrosSemPHB().forEach(l => { if ((g.modo === 'permitir') === lista.has(l.chave)) config.livros[l.chave] = true; });
            charState.tasha = !!config.livros[CHAVE_TASHA]; UI.aplicarFontes();
        }
        _novoOriginal(); _destinoCriacao = c;
    },
    async mesaEntrarAberta() {
        try { const r = await _entrarNaMesa(mesasEst.aberta.mesa.codigo); mesasGuardar(r.mesa.codigo, { nome: r.mesa.nome, papel: r.papel }); UI.mesaAbrir(r.mesa.codigo); } catch (x) { avisar(x.message, true); }
    },
    async mesaSair() {
        try { await apiMesas('mesa_sair', { corpo: { codigo: mesasEst.aberta.mesa.codigo } }); avisar('Você saiu da mesa.'); UI.telaMesas(); } catch (x) { avisar(x.message, true); }
    },
    async mesaExcluir(cod) {
        const a = mesasEst.aberta, codigo = cod || a.mesa.codigo;
        const item = (mesasEst.lista || []).find(m => m.codigo === codigo), nome = item ? item.nome : (a && a.mesa ? a.mesa.nome : codigo);
        if (!(await confirmarTema('Excluir mesa', `Excluir a mesa "${nome}" para todos? Os jogadores saem da mesa e o resumo dos personagens, o combate e os prontos são apagados. As fichas de cada jogador continuam com eles. Não dá para desfazer.`, 'Excluir mesa'))) return;
        try {
            await apiMesas('mesa_excluir', { corpo: { codigo } });
            const l = mesasLocal(); delete l[codigo]; try { localStorage.setItem(MESAS_K_LOCAL, JSON.stringify(l)); } catch (x) { /* sem armazenamento */ }
            [MESAS_K_MOBS, MESAS_K_COMB].forEach(k => { try { const t = JSON.parse(localStorage.getItem(k)) || {}; delete t[codigo]; localStorage.setItem(k, JSON.stringify(t)); } catch (x) { /* ignora */ } });
            mesasEst.nova = null; avisar('Mesa excluída.'); UI.telaMesas();
        } catch (x) { avisar(x.message, true); }
    },
    mesaCopiar(texto) {
        const ok = () => avisar('Copiado.');
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(texto).then(ok, () => avisar('Não foi possível copiar.', true));
        else { const t = document.createElement('textarea'); t.value = texto; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); ok(); } catch (x) { avisar('Não foi possível copiar.', true); } t.remove(); }
    }
});

// Link de convite (#/mesa/CÓDIGO): abre a mesa direto.
// Clicar fora do botão de descanso (ou Esc) recolhe o menu de quem descansa.
document.addEventListener('click', (e) => {
    const det = document.querySelector('#descanso-area details[open]');
    if (det && e.target.isConnected && !det.closest('#descanso-area').contains(e.target)) det.open = false;
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { const d = document.querySelector('#descanso-area details[open]'); if (d) d.open = false; } });
// Clicar fora da lista do combate desmarca o turno (alvo j\u00e1 removido por um redesenho n\u00e3o conta como fora).
document.addEventListener('click', (e) => {
    const a = mesasEst.aberta; if (ui.tela !== 'mestre' || !a || !a.mesa || !e.target.isConnected || e.target.closest('.mob-linha')) return;
    const est = combLer(a.mesa.codigo); if (!est.turno) return;
    combGravar(a.mesa.codigo, { rodada: est.rodada, turno: null }); _redesenharEncontro();
});
// Rotas por hash: a URL acompanha a tela (#/mesas, #/mesa/CODIGO, #/mesa/CODIGO/painel...) e voltar/avançar do navegador funciona.
let _rotaPronta = false;
const _ROTAS_FIXAS = { inicio: '', personagens: '#/personagens', mesas: '#/mesas', criacao: '#/criar', ficha: '#/ficha', viva: '#/ficha-viva', consulta: '#/consulta', 'consulta-itens': '#/itens', 'consulta-talentos': '#/talentos' };
function rotaDaTela() {
    if (ui.tela === 'mesa' || ui.tela === 'mestre') { const cod = mesasEst.aberta && mesasEst.aberta.mesa && mesasEst.aberta.mesa.codigo; return cod ? '#/mesa/' + cod + (ui.tela === 'mestre' ? '/painel' : '') : null; }
    return Object.prototype.hasOwnProperty.call(_ROTAS_FIXAS, ui.tela) ? _ROTAS_FIXAS[ui.tela] : null;
}
function rotaSincronizar(substituir) {
    if (!_rotaPronta) return;
    const alvo = rotaDaTela(), atual = location.hash;
    if (alvo === null || atual.startsWith('#qr=')) return;
    if (alvo === '' ? (atual === '' || atual === '#' || atual === '#/') : atual === alvo) return;
    history[substituir ? 'replaceState' : 'pushState'](null, '', location.pathname + location.search + alvo);
}
async function rotear() {
    const h = location.hash;
    if (!_rotaPronta || h.startsWith('#qr=') || !(typeof db !== 'undefined' && db.racas && db.racas.length)) return;
    // Criação e envio em andamento não são abandonados pelo botão voltar: a URL volta para a da tela atual.
    if (['criacao', 'subir'].includes(ui.tela)) { const r = rotaDaTela(); if (r !== null && h !== r) history.replaceState(null, '', location.pathname + location.search + r); return; }
    let m;
    if (h === '' || h === '#' || h === '#/') { if (['personagens', 'mesas', 'mesa', 'mestre'].includes(ui.tela)) UI.inicio(); return; }
    if (h === '#/personagens') { if (ui.tela !== 'personagens') UI.telaPersonagens(); return; }
    if (h === '#/mesas') { if (ui.tela !== 'mesas') UI.telaMesas(); return; }
    if ((m = /^#\/mesa\/([A-Za-z0-9]{6})(\/painel)?$/.exec(h))) {
        const cod = m[1].toUpperCase(), aberta = mesasEst.aberta && mesasEst.aberta.mesa && mesasEst.aberta.mesa.codigo === cod;
        if (!(aberta && ['mesa', 'mestre'].includes(ui.tela))) await UI.mesaAbrir(cod);
        if (m[2] && mesasEst.aberta && mesasEst.aberta.papel === 'mestre' && ui.tela === 'mesa') UI.mesaPainel();
        else if (!m[2] && ui.tela === 'mestre') UI.mesaVoltarDoPainel();
    }
}
// Chamada uma vez, quando os dados carregaram: abre a tela da URL e alinha a URL com a tela inicial.
function rotaIniciar() { _rotaPronta = true; rotear(); rotaSincronizar(true); }
window.addEventListener('hashchange', rotear);
