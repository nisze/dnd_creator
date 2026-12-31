// Ficha ao vivo: tela para acompanhar PV, espaços de magia, usos, moedas e perícias durante a mesa (pensada para o celular).
// O estado de jogo fica em charState.pvAtual/pvTemp e charState.folha.vivo, e vai junto no JSON exportado.
const _VIVA_ATTR = { For: 'Força', Des: 'Destreza', Con: 'Constituição', Int: 'Inteligência', Sab: 'Sabedoria', Car: 'Carisma' };

function _vivo() { const f = garantirFolha(); if (!f.vivo) f.vivo = { slots: {}, usos: {} }; f.vivo.slots = f.vivo.slots || {}; f.vivo.usos = f.vivo.usos || {}; f.vivo.dados = f.vivo.dados || {}; return f.vivo; }
const _chaveSlot = (e) => (e.pacto ? 'p' : 'n') + e.nivel;
const _kMagia = (m) => m.chave.replace(/[^a-z0-9]/gi, '-');
function _pvAtual(calc) { return charState.pvAtual == null ? calc.maxPV : Math.min(charState.pvAtual, calc.maxPV); }
function _persistirViva() {
    const r = salvarPersonagem((charState.nomePersonagem || '').trim(), ui.idSalvo);
    if (r.erro) avisar(r.erro, true); else ui.idSalvo = r.id;
    if (typeof mesaSincronizarAtual === 'function') mesaSincronizarAtual();
    _atualizarViva();
    const prev = porId('ficha-previa'); if (prev) { prev.innerHTML = htmlPaginasFicha(); ajustarTextosFicha(); }
}
// Redesenha a ficha ao vivo e a janela Magias da ficha normal, mantendo a rolagem das listas.
function _atualizarViva() {
    const sels = ['#ficha-janela .fj-corpo', '#ficha-janela .vv-prep-lista', '#viva-tela .vv-prep-lista'];
    const pos = sels.map(s => { const e = document.querySelector(s); return e ? e.scrollTop : 0; });
    const el = porId('viva-tela'); if (el) el.outerHTML = htmlTelaViva();
    if (porId('ficha-janela') && ui.fichaJanela === 'magias') _atualizarJanelaFicha();
    sels.forEach((s, i) => { const e = document.querySelector(s); if (e) e.scrollTop = pos[i]; });
}
// Descanso longo na ficha carregada: PV cheios, espaÃ§os e usos de volta, metade dos dados de vida (mÃ­nimo 1), comeÃ§ando pelos maiores.
function _descansoLongoAplicar() {
    const calc = calcularPersonagem(), v = _vivo();
    v.slots = {}; v.usos = {}; delete v.morte; delete v.asEscondido; delete v.inspBardo; charState.pvAtual = calc.maxPV; charState.pvTemp = 0;
    const dv = dadosDeVida(calc); let resta = Math.max(1, Math.floor(dv.reduce((s, d) => s + d.total, 0) / 2));
    dv.forEach(d => { const k = 'd' + d.dado, volta = Math.min(resta, Math.min(v.dados[k] || 0, d.total)); if (volta) { v.dados[k] = (v.dados[k] || 0) - volta; resta -= volta; } });
}
// Marcas usadas: clicar numa caixa vazia marca até ela; clicar na última marcada desmarca uma.
function _caixasViva(total, usados, chamada) {
    return Array.from({ length: total }, (_, i) => `<button type="button" class="vv-cx${i < usados ? ' usada' : ''}" aria-pressed="${i < usados}" onclick="${chamada(i)}"></button>`).join('');
}
// Caixas acesas: as livres ficam à esquerda; clicar numa acesa gasta um uso, clicar numa apagada recupera um.
function _caixasAcesas(total, usados, chamada) {
    const livres = total - usados;
    return Array.from({ length: total }, (_, i) => { const livre = i < livres; return `<button type="button" class="vv-cx${livre ? '' : ' usada'}" aria-pressed="${!livre}" aria-label="${livre ? 'Gastar' : 'Recuperar'}" onclick="${chamada(livre ? 1 : -1)}"></button>`; }).join('');
}
const _novoUso = (usados, i) => (i + 1 === usados ? i : i + 1);

function _htmlVivaPV(calc) {
    const max = calc.maxPV, atual = _pvAtual(calc), temp = charState.pvTemp || 0, pct = max ? Math.max(0, Math.min(100, Math.round(atual / max * 100))) : 0;
    return `<section class="vv-bloco vv-pv"><h3>Pontos de vida</h3>
        <div class="vv-pv-num"><b>${atual}</b><span>/ ${max}</span>${temp ? `<em title="PV temporários">+${temp} temp</em>` : ''}</div>
        <div class="vv-barra"><i style="width:${pct}%"></i></div>
        <div class="vv-pv-acoes"><input type="number" id="vv-qtd" min="0" inputmode="numeric" placeholder="Valor" aria-label="Valor de dano ou cura"><button type="button" class="perigo" onclick="UI.vivaDano()">Dano</button><button type="button" onclick="UI.vivaCura()">Cura</button></div>
        <label class="vv-linha">PV temporários<input type="number" min="0" inputmode="numeric" value="${temp}" onchange="UI.vivaTemp(this.value)"></label></section>`;
}
function _htmlVivaDadosVida(calc) {
    const dv = dadosDeVida(calc); if (!dv.length) return '';
    const v = _vivo(), mod = calc.mods.Con;
    return `<section class="vv-bloco"><h3>Dados de vida</h3><p class="meta">Descanso curto: gaste um dado e role + Con (${formatMod(mod)}).</p>${dv.map(d => { const u = Math.min(v.dados['d' + d.dado] || 0, d.total), livres = d.total - u; return `<div class="vv-linha"><span><b>d${d.dado}</b> <small>${livres} / ${d.total}</small></span><span class="vv-cxs vv-acesas">${_caixasAcesas(d.total, u, k => `UI.vivaDVNum(${d.dado},${k},${d.total})`)}<button type="button" class="mini" onclick="UI.vivaDVRolar(${d.dado},${d.total})"${livres ? '' : ' disabled'}>Rolar</button></span></div>`; }).join('')}</section>`;
}
function _htmlVivaMorte(calc) {
    if (_pvAtual(calc) > 0) return '';
    const v = _vivo(), m = v.morte || { suc: 0, fal: 0 }, max = calc.maxPV;
    const estado = m.instantanea ? 'Morte instantânea por dano massivo.' : m.fal >= 3 ? 'Morto.' : m.suc >= 3 ? 'Estável (inconsciente, sem testes).' : 'Inconsciente: faça uma salvaguarda contra a morte no início de cada turno.';
    const linha = (rot, tipo, n) => `<div class="vv-linha"><span>${rot}</span><span class="vv-cxs">${_caixasViva(3, n, i => `UI.vivaMorte('${tipo}',${i})`)}</span></div>`;
    const dano = (rot, x) => `<div class="vv-linha vv-exc${x >= max ? ' letal' : ''}"><span>${rot}</span><b>${x} / ${max}</b></div>`;
    const excedente = (m.queda != null ? dano('Dano excedente ao cair', m.queda) : '') + (m.ultimo != null ? dano('Último dano sofrido caído', m.ultimo) : '');
    return `<section class="vv-bloco vv-morte"><h3>Salvaguardas contra a morte</h3><p class="vv-estado">${estado}</p>${excedente}${excedente ? `<small class="meta">Morte instantânea quando esse valor chega a ${max} (seus PV máximos).</small>` : ''}${linha('Sucessos', 'suc', m.suc)}${linha('Falhas', 'fal', m.fal)}
        <details class="vv-regra"><summary>Regras</summary><ul><li>d20 sem modificadores: 10 ou mais é sucesso; 9 ou menos é falha. 3 sucessos estabilizam; 3 falhas matam.</li><li>20 natural: volta com 1 PV. 1 natural: conta 2 falhas.</li><li>Sofrer dano com 0 PV: 1 falha (2 se for crítico ou acerto automático). Se o dano for igual ou maior que seus PV máximos (${max}), a morte é instantânea.</li><li>Dano massivo: se o dano que sobrar depois de zerar os PV for igual ou maior que ${max}, você morre na hora, sem salvaguardas.</li><li>Qualquer cura tira você dos 0 PV e zera os sucessos e as falhas.</li></ul></details></section>`;
}
function _htmlVivaEspacos() {
    const esp = espacosDeMagia(); if (!esp.length) return '';
    const v = _vivo();
    return `<section class="vv-bloco"><h3>Espaços de magia</h3>${esp.map(e => { const k = _chaveSlot(e), u = Math.min(v.slots[k] || 0, e.total); return `<div class="vv-linha"><span>${e.nivel}º círculo${e.pacto ? ' <small>(pacto)</small>' : ''}</span><span class="vv-cxs vv-acesas">${_caixasAcesas(e.total, u, d => `UI.vivaSlotNum('${k}',${d},${e.total})`)}</span></div>`; }).join('')}</section>`;
}
function _htmlVivaRecursos(calc) {
    const rec = recursosDaFicha(calc).filter(r => !r.ilimitado); if (!rec.length) return '';
    const v = _vivo();
    return `<section class="vv-bloco"><h3>Recursos</h3>${rec.map(r => { const u = Math.min(v.usos[r.id] || 0, r.max); return `<div class="vv-rec"><div class="vv-linha"><span><b>${_t(r.nome)}</b> <small>${r.recarga === 'curto' ? 'descanso curto' : 'descanso longo'}</small></span><span class="vv-cxs vv-acesas">${r.max > 12 || r.id === 'maos-consagradas' ? `<b>${r.max - u} / ${r.max}</b><button type="button" class="mini sec" onclick="UI.vivaUsoNum('${r.id}',1,${r.max})">-1</button><button type="button" class="mini sec" onclick="UI.vivaUsoNum('${r.id}',-1,${r.max})">+1</button>` : _caixasAcesas(r.max, u, d => `UI.vivaUsoNum('${r.id}',${d},${r.max})`)}</span></div>${r.nota ? `<small class="meta">${_t(r.nota)}</small>` : ''}</div>`; }).join('')}</section>`;
}
function _htmlVivaMoedas() {
    const m = garantirFolha().moedas;
    return `<section class="vv-bloco"><h3>Moedas</h3><div class="vv-moedas">${Object.keys(NOME_MOEDA).map(k => `<label>${NOME_MOEDA[k]}<input type="number" min="0" inputmode="numeric" value="${m[k] || 0}" onchange="UI.vivaMoeda('${k}', this.value)"></label>`).join('')}</div></section>`;
}
function _htmlVivaAtaques(calc) {
    if (!calc.ataques.length) return '';
    const notas = (calc.notasGerais || []).map(n => `<p class="meta"><b>${_t(n.nome)}:</b> ${_t(n.txt)}</p>`).join('');
    const tem = (calc.notasGerais || []).length > 0, letal = tem && !!_vivo().letal;
    const caixa = tem ? `<label class="vv-letal"><input type="checkbox" ${letal ? 'checked' : ''} onchange="UI.vivaLetal(this.checked)"> ${_t(calc.notasGerais[0].nome)}: -5 no acerto, +10 no dano</label>` : '';
    return `<section class="vv-bloco"><h3>Ataques</h3>${caixa}<ul class="vv-lista vv-atq">${calc.ataques.map(a => { const ap = letal && a.danoLetal; return `<li><b>${_t(a.nome)}</b><span>${formatMod(ap ? a.bonus - 5 : a.bonus)}</span><small>${_t(ap ? a.danoLetal : a.dano)}</small></li>`; }).join('')}</ul>${notas}</section>`;
}
function _textoCompletoMagia(id) {
    const pt = Idioma.tr('magias', id), t = db.magiasTexto && db.magiasTexto[id];
    if (pt && pt.descricao) return pt.descricao + (pt.em_niveis_superiores ? '\n\nEm Níveis Superiores. ' + pt.em_niveis_superiores : '');
    return t ? t.descricao_en + (t.em_niveis_superiores_en ? '\n\nAt Higher Levels. ' + t.em_niveis_superiores_en : '') : 'Texto não disponível.';
}
function _htmlTextoMagia(m) {
    const mg = magiaPorNome(m.nome); if (!mg) return '';
    const aberto = ui.vivaAberto['t:' + _kMagia(m)] && db.magiasTexto;
    return `<button type="button" class="sec mini vv-ver" onclick="UI.vivaTexto('${_kMagia(m)}')">${aberto ? 'Ocultar descrição completa' : 'Descrição completa'}</button>${aberto ? `<div class="vv-texto">${_t(_textoCompletoMagia(mg.id))}</div>` : ''}`;
}
const _kNome = (n) => String(n).toLowerCase().replace(/[^a-z0-9]/g, '-');
// Linha de uma magia numa lista de escolha: controle (caixa ou rádio), nome, botão Descrição e o texto aberto.
function _htmlOpcaoMagia(o, controle) {
    const k = _kNome(o.nome), desc = ui.vivaAberto['t:' + k] && db.magiasTexto, cam = caminhoMagia(o.magia.id);
    const det = desc ? `<div class="vv-det vv-prep-det">${cam ? htmlIcone(cam, o.exibir) : ''}${_t(resumoMagia(o.magia).join(' · '))}<div class="vv-texto">${_t(_textoCompletoMagia(o.magia.id))}</div></div>` : '';
    return `<li class="vv-prep-op"><label>${controle}<span><b>${_t(o.exibir)}</b> <small>${o.magia.nivel}º círculo</small></span></label><button type="button" class="sec mini" onclick="UI.vivaTexto('${k}')">${desc ? 'Ocultar' : 'Descrição'}</button>${det}</li>`;
}
const _htmlListaEscolha = (lista) => `<input type="search" class="vv-prep-busca" placeholder="Pesquisar magia..." aria-label="Pesquisar magia" oninput="UI.vivaPrepBusca(this)"><ul class="vv-lista vv-prep-lista">${lista || '<li class="meta">Nenhuma magia disponível.</li>'}</ul>`;
// Botão Preparar: abre a lista de magias da classe para marcar as do dia, até o limite.
function _htmlVivaPreparo(calc) {
    return todasClasses().map(c => {
        const p = preparoDaFicha(c.idx, calc); if (!p) return '';
        const aberto = (ui.vivaPrep || {})[c.idx], n = p.marcadas.length, cheio = n >= p.limite;
        let corpo = '';
        if (aberto) corpo = _htmlListaEscolha(p.opcoes.map(o => { const on = p.marcadas.includes(o.nome); return _htmlOpcaoMagia(o, `<input type="checkbox" ${on ? 'checked' : ''}${!on && cheio ? ' disabled' : ''} onchange="UI.vivaPreparar(${c.idx},'${_kNome(o.nome)}')">`); }).join(''));
        return `<div class="vv-prep"><div class="vv-linha"><span><b>${_t('Magias preparadas')}</b> <small>${_t(p.classe)} · ${n} / ${p.limite}</small></span><button type="button" class="mini" onclick="UI.vivaPrepAbre(${c.idx})">${aberto ? 'Concluir' : 'Preparar'}</button></div>${!aberto && !n ? '<small class="meta">Nenhuma preparada ainda: toque em Preparar para escolher.</small>' : ''}${corpo}</div>`;
    }).join('');
}
// Talento Cartomante: escolhe a magia imbuída na carta (Ás Escondido) e marca quando ela é usada.
function _htmlVivaAsEscondido(calc) {
    const a = asEscondidoDaFicha(calc); if (!a) return '';
    const aberto = ui.vivaAs, at = a.atual, m = at && magiaPorNome(at.nome);
    const estado = at ? `${_t(m ? nomeMagia(m) : at.nome)}${at.usado ? ' · ' + _t('usada') : ''}` : _t('nenhuma carta imbuída');
    const corpo = aberto ? _htmlListaEscolha(a.opcoes.map(o => _htmlOpcaoMagia(o, `<input type="radio" name="vv-as" ${at && at.nome === o.nome ? 'checked' : ''} onchange="UI.vivaAsEscolher('${_kNome(o.nome)}')">`)).join('')) : '';
    const usar = at && !at.usado && !aberto ? `<button type="button" class="sec mini" onclick="UI.vivaAsUsar()">${_t('Usar')}</button>` : '';
    return `<div class="vv-prep"><div class="vv-linha"><span><b>${_t('Ás Escondido')}</b> <small>${estado}</small></span><span>${usar}<button type="button" class="mini" onclick="UI.vivaAsAbre()">${aberto ? 'Concluir' : 'Escolher'}</button></span></div>${!aberto && !at ? '<small class="meta">Após o descanso longo, escolha a magia de 1 ação que vai na carta.</small>' : ''}${corpo}</div>`;
}
function _htmlVivaConjuracao(calc) {
    ui.vivaAberto = ui.vivaAberto || {};
    const cj = conjuracoesDaFicha(calc); if (!cj.length) return '';
    const cab = cj.map(c => `<li><b>${_t(c.classe)}</b><span>CD ${c.cd}</span><small>Ataque ${formatMod(c.ataque)} · ${_t(c.habilidade)}</small></li>`).join('');
    const mg = magiasDaFicha(), grupos = {};
    mg.forEach(m => { (grupos[m.nivel] = grupos[m.nivel] || []).push(m); });
    const lista = Object.keys(grupos).map(Number).sort((a, b) => a - b).map(n => `<h4>${n === 0 ? 'Truques' : n + 'º círculo'}</h4><ul class="vv-lista">${grupos[n].map(m => { const ab = ui.vivaAberto['m:' + _kMagia(m)], mg1 = magiaPorNome(m.nome), cam = mg1 && caminhoMagia(mg1.id); return `<li class="vv-item${ab ? ' aberto' : ''}"><button type="button" class="vv-tg" onclick="UI.vivaAbre('m:${_kMagia(m)}')">${cam ? htmlIcone(cam, m.exibir, true) : ''}<b>${_t(m.exibir)}</b><small>${_t(m.origem)}${m.preparada ? '' : ' · não preparada'}</small></button>${ab ? `<div class="vv-det">${cam ? htmlIcone(cam, m.exibir) : ''}${_t(m.resumo) || 'Sem resumo.'}${_htmlTextoMagia(m)}</div>` : ''}</li>`; }).join('')}</ul>`).join('');
    return `<section class="vv-bloco"><h3>Conjuração</h3><ul class="vv-lista">${cab}</ul>${_htmlVivaPreparo(calc)}${_htmlVivaAsEscondido(calc)}${lista}</section>`;
}
function _htmlVivaPericias(calc) {
    const sv = salvaguardasDaFicha(calc).map(s => `<li><span class="vv-pt${s.proficiente ? ' prof' : ''}"></span><b>${_t(s.nome)}</b><span>${formatMod(s.bonus)}</span></li>`).join('');
    const pe = periciasDaFicha(calc).map(p => {
        const ab = ui.vivaAberto['p:' + p.nome], desc = textoPericia(p.nome), prof = p.especialista ? 'dobro da proficiência' : p.treinada ? 'proficiente' : 'sem proficiência';
        return `<li class="vv-item${ab ? ' aberto' : ''}"><button type="button" class="vv-tg" onclick="UI.vivaAbre('p:${_t(p.nome)}')"><span class="vv-pt${p.especialista ? ' esp' : p.treinada ? ' prof' : ''}"></span><b>${_t(p.nome)}</b><small>${p.attr}</small><span class="vv-bn">${formatMod(p.bonus)}</span></button>${ab ? `<div class="vv-det"><p>${_VIVA_ATTR[p.attr]} (${formatMod(calc.mods[p.attr])}) · ${prof} · passiva ${p.passiva}</p>${desc ? `<p>${_t(desc)}</p>` : ''}</div>` : ''}</li>`;
    }).join('');
    return `${_secaoRecolhivel('sv', 'Salvaguardas', `<ul class="vv-lista vv-sv">${sv}</ul>`)}${_secaoRecolhivel('pe', 'Perícias', `<ul class="vv-lista">${pe}</ul>`)}`;
}
// Seção com título clicável (seta) que recolhe o conteúdo.
function _secaoRecolhivel(chave, titulo, corpo) {
    const fechada = ui.vivaRecolhido[chave];
    return `<section class="vv-bloco"><button type="button" class="vv-recolhe${fechada ? ' fechada' : ''}" aria-expanded="${!fechada}" onclick="UI.vivaRecolhe('${chave}')"><h3>${titulo}</h3><span class="vv-seta" aria-hidden="true"></span></button>${fechada ? '' : corpo}</section>`;
}
function _htmlVivaEquip(calc) {
    const c = cargaDaFicha(calc), estado = c.sobrecarregado ? 'Sobrecarregado: acima da capacidade' : c.nivel === 'pesada' ? 'Muito carregado: deslocamento -6 m e desvantagem' : c.nivel === 'leve' ? 'Carregado: deslocamento -3 m' : 'Carga normal';
    const carga = `<section class="vv-bloco"><h3>Carga</h3><div class="vv-linha"><b>${emKg(c.peso)} kg / ${emKg(c.capacidade)} kg</b><small>${estado}</small></div></section>`;
    const linha = (i) => {
        const id = _t(i.id), ab = ui.vivaAberto['i:' + i.id], b = i.bonus_magico || 0, mec = i.mec || {};
        const sint = i.sint ? `<label class="vv-sint"><input type="checkbox" ${i.sintonizado ? 'checked' : ''} onchange="UI.vivaSint('${id}')"> sintonizado</label>` : '';
        const dano = mec.dano ? `<p>Dano: ${_t(mec.dano)} ${_t(i.tipo_dano || mec.tipo_dano || '')}${b ? ' (+' + b + ')' : ''}</p>` : '';
        const props = (mec.propriedades || []).length ? `<p>Propriedades: ${_t(mec.propriedades.join(', '))}</p>` : '';
        const peso = i.peso_lb ? `<p>Peso: ${emKg(parseFloat(i.peso_lb))} kg cada</p>` : '';
        const texto = i.desc || i.obs || '';
        return `<li class="vv-item${ab ? ' aberto' : ''}${(i.qtd || 0) > 0 ? '' : ' vv-zero'}"><div class="vv-eq"><button type="button" class="vv-tg" onclick="UI.vivaAbre('i:${id}')"><b>${_t(nomeItem(i))}${b ? ' +' + b : ''}</b></button><span class="vv-qtd"><button type="button" class="sec mini" onclick="UI.vivaQtd('${id}',-1)" aria-label="Diminuir">-</button><b>${i.qtd || 0}</b><button type="button" class="sec mini" onclick="UI.vivaQtd('${id}',1)" aria-label="Aumentar">+</button></span></div>${sint}${ab ? `<div class="vv-det">${dano}${props}${peso}${texto ? `<p>${_t(texto)}</p>` : ''}${dano || props || peso || texto ? '' : '<p>Sem detalhes.</p>'}</div>` : ''}</li>`;
    };
    const normais = charState.inventario.filter(i => i.cat !== 'magico'), magicos = charState.inventario.filter(i => i.cat === 'magico');
    const lista = (t, l) => l.length ? `<section class="vv-bloco"><h3>${t}</h3><ul class="vv-lista">${l.map(linha).join('')}</ul></section>` : '';
    const vazio = !normais.length && !magicos.length ? '<section class="vv-bloco"><p class="meta">Sem itens no inventário.</p></section>' : '';
    const novo = `<label class="aj-campo">Nome<input type="text" id="vv-novo-nome" maxlength="80" placeholder="Chaveiro da minha irmã"></label><div class="vv-novo-linha"><label class="aj-campo">Qtd<input type="number" id="vv-novo-qtd" min="1" value="1" inputmode="numeric"></label><label class="aj-campo">Peso (kg)<input type="number" id="vv-novo-peso" min="0" step="0.1" value="0" inputmode="decimal"></label></div><label class="aj-campo">Observação (opcional)<input type="text" id="vv-novo-desc" maxlength="120"></label><button type="button" onclick="UI.vivaItemAdd()">Adicionar à mochila</button>`;
    const acoes = `<section class="vv-bloco"><div class="vv-novo-acoes"><button type="button" onclick="UI.fichaLoja()">Comprar na loja</button><button type="button" class="sec" onclick="UI.fichaMagicos()">Item mágico</button></div></section>${_secaoRecolhivel('novo', 'Adicionar item pessoal', `<div class="vv-novo">${novo}</div>`)}`;
    return `${carga}${acoes}${lista('Itens', normais)}${lista(`Itens mágicos (sintonizados ${totalSintonizados()}/${MAX_SINTONIAS})`, magicos)}${vazio}`;
}
// Inspiração concedida pelo mestre: não volta sozinha em descanso, por isso fica fora dos descansos.
function _htmlVivaInspiracao() {
    const tem = !!_vivo().inspiracao, bardo = !!_vivo().inspBardo;
    const estrela = `<button type="button" class="vv-insp${tem ? ' ativa' : ''}" role="switch" aria-checked="${tem}" onclick="UI.vivaInspiracao()"><span class="vv-insp-ico" aria-hidden="true"></span><b>Inspiração</b><small>${tem ? 'Você tem: vantagem em uma jogada' : 'Sem inspiração'}</small></button>`;
    const nota = `<button type="button" class="vv-insp${bardo ? ' ativa' : ''}" role="switch" aria-checked="${bardo}" onclick="UI.vivaInspBardo()"><svg class="vv-insp-nota" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3z"/></svg><b>Inspiração de Bardo</b><small>${bardo ? 'Você tem: some o dado a uma jogada' : 'Sem inspiração de bardo'}</small></button>`;
    return `<div class="vv-inspiracoes">${estrela}${nota}</div>`;
}
function htmlTelaViva() {
    ui.vivaAberto = ui.vivaAberto || {}; ui.vivaRecolhido = ui.vivaRecolhido || {};
    if (!('novo' in ui.vivaRecolhido)) ui.vivaRecolhido.novo = true;
    const calc = calcularPersonagem(), nivel = nivelTotal();
    const classes = todasClasses().map(c => `${_t(nomeCurtoDaClasse(c.classe))} ${c.nivel}`).join(' / ');
    const magias = _htmlVivaConjuracao(calc), abasDisp = magias ? [['jogo', 'Jogo'], ['magias', 'Magias'], ['equip', 'Equipamento']] : [['jogo', 'Jogo'], ['equip', 'Equipamento']];
    const aba = abasDisp.some(a => a[0] === ui.vivaAba) ? ui.vivaAba : 'jogo';
    const abas = `<nav class="vv-abas" role="tablist">${abasDisp.map(([k, r]) => `<button type="button" role="tab" aria-selected="${aba === k}" class="${aba === k ? 'ativa' : ''}" onclick="UI.vivaAba('${k}')">${r}</button>`).join('')}</nav>`;
    const jogo = `${typeof mesaHtmlCombate === 'function' ? mesaHtmlCombate(ui.idSalvo) : ''}${_htmlVivaInspiracao()}${_htmlVivaPV(calc)}${_htmlVivaMorte(calc)}${_htmlVivaDadosVida(calc)}
        <div class="vv-descansos"><button type="button" class="sec" onclick="UI.vivaDescanso('curto')">Descanso curto</button><button type="button" class="sec" onclick="UI.vivaDescanso('longo')">Descanso longo</button></div>
        ${_htmlVivaEspacos()}${_htmlVivaRecursos(calc)}${_htmlVivaMoedas()}${_htmlVivaAtaques(calc)}${_htmlVivaPericias(calc)}`;
    return `<div id="viva-tela" class="viva-tela">
        <header class="vv-topo"><div><h2>${_t(charState.nomePersonagem) || 'Sem nome'}</h2><span class="meta">${_t(nomeDe(charState.raca))} · ${classes} · nível ${nivel}</span></div><button type="button" class="sec mini" onclick="UI.vivaSair()">Fechar</button></header>
        <div class="vv-stats"><div><small>CA</small><b>${calc.caFinal}</b></div><div><small>Iniciativa</small><b>${formatMod(calc.iniciativa)}</b></div><div><small>Desloc.</small><b>${_t(calc.deslBase)} m</b></div><div><small>Prof.</small><b>${formatMod(calc.profBonus)}</b></div></div>
        ${abas}${aba === 'magias' ? magias : aba === 'equip' ? _htmlVivaEquip(calc) : jogo}
    </div>`;
}

Object.assign(UI, {
    viva() { ui.tela = 'viva'; ui.vivaAberto = {}; ui.vivaAba = 'jogo'; renderTudo(); window.scrollTo(0, 0); },
    abrirViva(id) { const r = carregarPersonagem(id); ui.idSalvo = id; ui.tela = 'viva'; ui.vivaAberto = {}; ui.vivaAba = 'jogo'; renderTudo(); window.scrollTo(0, 0); if (r.perdas.length) avisar('Itens que não existem mais foram ignorados: ' + r.perdas.slice(0, 2).join('; '), true); },
    vivaAba(a) { ui.vivaAba = a; const el = porId('viva-tela'); if (el) el.outerHTML = htmlTelaViva(); window.scrollTo(0, 0); },
    async vivaTexto(k) {
        if (!db.magiasTexto) { try { db.magiasTexto = await carregarJSON('dados/magias_texto.json'); } catch (e) { return avisar(e.message, true); } }
        ui.vivaAberto['t:' + k] = !ui.vivaAberto['t:' + k]; _atualizarViva();
    },
    vivaRecolhe(k) { ui.vivaRecolhido[k] = !ui.vivaRecolhido[k]; const el = porId('viva-tela'); if (el) el.outerHTML = htmlTelaViva(); },
    vivaSair() { ui.tela = 'ficha'; renderTudo(); },
    vivaAbre(k) { ui.vivaAberto[k] = !ui.vivaAberto[k]; _atualizarViva(); },
    vivaPrepAbre(idx) { ui.vivaPrep = ui.vivaPrep || {}; ui.vivaPrep[idx] = !ui.vivaPrep[idx]; _atualizarViva(); },
    vivaAsAbre() { ui.vivaAs = !ui.vivaAs; _atualizarViva(); },
    vivaAsEscolher(k) {
        const a = asEscondidoDaFicha(); const o = a && a.opcoes.find(x => _kNome(x.nome) === k); if (!o) return;
        _vivo().asEscondido = { nome: o.nome, usado: false }; _persistirViva();
    },
    vivaAsUsar() { const v = _vivo(); if (v.asEscondido) v.asEscondido.usado = true; _persistirViva(); },
    vivaPrepBusca(inp) { const q = normaliza(inp.value); inp.parentElement.querySelectorAll('.vv-prep-op').forEach(li => { li.hidden = !!q && !normaliza(li.textContent).includes(q); }); },
    vivaPreparar(idx, k) {
        const p = preparoDaFicha(idx); if (!p) return;
        const o = p.opcoes.find(x => _kNome(x.nome) === k); if (!o) return;
        const v = _vivo(); v.preparadas = v.preparadas || {};
        const atual = p.marcadas.slice(), i = atual.indexOf(o.nome);
        if (i >= 0) atual.splice(i, 1); else if (atual.length >= p.limite) return avisar(`Você só pode preparar ${p.limite} magias.`, true); else atual.push(o.nome);
        v.preparadas[idx] = atual; _persistirViva();
    },
    vivaDano() {
        const calc = calcularPersonagem(), q = Math.max(0, Math.floor(Number(porId('vv-qtd').value)) || 0); if (!q) return;
        const antes = _pvAtual(calc), v = _vivo();
        let resto = q, temp = charState.pvTemp || 0; const t = Math.min(temp, resto); temp -= t; resto -= t;
        charState.pvTemp = temp; charState.pvAtual = Math.max(0, antes - resto);
        if (resto > 0 && charState.pvAtual === 0) {
            const m = v.morte = v.morte || { suc: 0, fal: 0 };
            if (antes > 0) { m.queda = resto - antes; delete m.ultimo; } else m.ultimo = resto;
            if (resto - antes >= calc.maxPV) { m.fal = 3; m.instantanea = true; }
            else if (antes === 0) m.fal = Math.min(3, m.fal + 1);
        }
        _persistirViva();
    },
    vivaMorte(tipo, i) { const v = _vivo(), m = v.morte = v.morte || { suc: 0, fal: 0 }; m[tipo] = _novoUso(m[tipo] || 0, i); if (tipo === 'fal' && m.fal < 3) m.instantanea = false; _persistirViva(); },
    vivaCura() { const calc = calcularPersonagem(), q = Math.max(0, Math.floor(Number(porId('vv-qtd').value)) || 0); if (!q) return; charState.pvAtual = Math.min(calc.maxPV, _pvAtual(calc) + q); delete _vivo().morte; _persistirViva(); },
    vivaItemAdd() {
        const nome = (porId('vv-novo-nome').value || '').trim(); if (!nome) return avisar('Dê um nome ao item.', true);
        const qtd = Math.max(1, Math.floor(Number(porId('vv-novo-qtd').value)) || 1), kg = Math.max(0, Number(porId('vv-novo-peso').value) || 0);
        charState.inventario.push({ id: novoIdInv(), ref: null, cat: 'personalizado', nome, nome_en: '', qtd, custo: 0, peso_lb: +(kg / LB_KG).toFixed(3), mec: null, desc: (porId('vv-novo-desc').value || '').trim(), origem: 'personalizado' });
        ui.vivaRecolhido.novo = true; _persistirViva(); avisar(`${nome} adicionado à mochila.`);
    },
    vivaQtd(id, d) { const i = charState.inventario.find(x => String(x.id) === String(id)); if (!i) return; i.qtd = Math.max(0, (i.qtd || 0) + d); _persistirViva(); },
    vivaSint(id) {
        const i = charState.inventario.find(x => String(x.id) === String(id)); if (!i || !i.sint) return;
        if (!i.sintonizado && totalSintonizados() >= MAX_SINTONIAS) { _persistirViva(); return avisar(`Voc\u00ea s\u00f3 pode estar sintonizado a ${MAX_SINTONIAS} itens m\u00e1gicos ao mesmo tempo.`, true); }
        i.sintonizado = !i.sintonizado; _persistirViva();
    },
    vivaInspiracao() { const v = _vivo(); v.inspiracao = !v.inspiracao; _persistirViva(); },
    vivaInspBardo() { const v = _vivo(); v.inspBardo = !v.inspBardo; _persistirViva(); },
    vivaLetal(v) { _vivo().letal = !!v; _persistirViva(); },
    vivaTemp(v) { charState.pvTemp = Math.max(0, Math.floor(Number(v)) || 0); _persistirViva(); },
    vivaSlot(k, i) { const v = _vivo(); v.slots[k] = _novoUso(v.slots[k] || 0, i); _persistirViva(); },
    vivaSlotNum(k, d, max) { const v = _vivo(); v.slots[k] = Math.max(0, Math.min(max, (v.slots[k] || 0) + d)); _persistirViva(); },
    vivaDVNum(dado, d, max) { const v = _vivo(), k = 'd' + dado; v.dados[k] = Math.max(0, Math.min(max, (v.dados[k] || 0) + d)); _persistirViva(); },
    vivaDVRolar(dado, max) {
        const calc = calcularPersonagem(), v = _vivo(), k = 'd' + dado, usados = Math.min(v.dados[k] || 0, max);
        if (usados >= max) return avisar('Sem dados de vida d' + dado + ' disponíveis.', true);
        const b = new Uint32Array(1); crypto.getRandomValues(b); const rolou = 1 + b[0] % dado, mod = calc.mods.Con, cura = Math.max(0, rolou + mod), antes = _pvAtual(calc);
        v.dados[k] = usados + 1; charState.pvAtual = Math.min(calc.maxPV, antes + cura); if (charState.pvAtual > 0) delete v.morte;
        _persistirViva(); avisar(`d${dado}: ${rolou} ${mod < 0 ? '-' : '+'} ${Math.abs(mod)} = ${cura} PV (${antes} → ${charState.pvAtual}).`);
    },
    vivaUso(id, i) { const v = _vivo(); v.usos[id] = _novoUso(v.usos[id] || 0, i); _persistirViva(); },
    vivaUsoNum(id, d, max) { const v = _vivo(); v.usos[id] = Math.max(0, Math.min(max, (v.usos[id] || 0) + d)); _persistirViva(); },
    vivaMoeda(k, val) { const f = garantirFolha(); if (!(k in f.moedas)) return; f.moedas[k] = Math.max(0, Math.floor(Number(val)) || 0); _persistirViva(); },
    vivaDescanso(tipo) {
        // Personagem em mesa: o descanso longo vira um pedido ao mestre e sÃ³ Ã© aplicado quando ele aceitar.
        if (tipo === 'longo' && typeof mesaPedirDescanso === 'function' && mesaPedirDescanso()) return;
        const calc = calcularPersonagem(), v = _vivo();
        if (tipo === 'longo') _descansoLongoAplicar();
        else {
            Object.keys(v.slots).forEach(k => { if (k[0] === 'p') delete v.slots[k]; });
            delete v.inspBardo;
            recursosDaFicha(calc).forEach(r => { if (r.recarga === 'curto') delete v.usos[r.id]; });
        }
        _persistirViva(); avisar(tipo === 'longo' ? 'Descanso longo: PV, espaços e usos restaurados; metade dos dados de vida de volta.' : 'Descanso curto: usos e espaços de pacto restaurados.');
    }
});
