// Ficha ao vivo: tela para acompanhar PV, espaços de magia, usos, moedas e perícias durante a mesa (pensada para o celular).
// O estado de jogo fica em charState.pvAtual/pvTemp e charState.folha.vivo, e vai junto no JSON exportado.
const _VIVA_ATTR = { For: 'Força', Des: 'Destreza', Con: 'Constituição', Int: 'Inteligência', Sab: 'Sabedoria', Car: 'Carisma' };

function _vivo() { const f = garantirFolha(); if (!f.vivo) f.vivo = { slots: {}, usos: {} }; f.vivo.slots = f.vivo.slots || {}; f.vivo.usos = f.vivo.usos || {}; return f.vivo; }
const _chaveSlot = (e) => (e.pacto ? 'p' : 'n') + e.nivel;
const _kMagia = (m) => m.chave.replace(/[^a-z0-9]/gi, '-');
function _pvAtual(calc) { return charState.pvAtual == null ? calc.maxPV : Math.min(charState.pvAtual, calc.maxPV); }
function _persistirViva() {
    const r = salvarPersonagem((charState.nomePersonagem || '').trim(), ui.idSalvo);
    if (r.erro) avisar(r.erro, true); else ui.idSalvo = r.id;
    const el = porId('viva-tela'); if (el) el.outerHTML = htmlTelaViva();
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
function _htmlVivaConjuracao(calc) {
    const cj = conjuracoesDaFicha(calc); if (!cj.length) return '';
    const cab = cj.map(c => `<li><b>${_t(c.classe)}</b><span>CD ${c.cd}</span><small>Ataque ${formatMod(c.ataque)} · ${_t(c.habilidade)}</small></li>`).join('');
    const mg = magiasDaFicha(), grupos = {};
    mg.forEach(m => { (grupos[m.nivel] = grupos[m.nivel] || []).push(m); });
    const lista = Object.keys(grupos).map(Number).sort((a, b) => a - b).map(n => `<h4>${n === 0 ? 'Truques' : n + 'º círculo'}</h4><ul class="vv-lista">${grupos[n].map(m => { const ab = ui.vivaAberto['m:' + _kMagia(m)]; return `<li class="vv-item${ab ? ' aberto' : ''}"><button type="button" class="vv-tg" onclick="UI.vivaAbre('m:${_kMagia(m)}')"><b>${_t(m.exibir)}</b><small>${_t(m.origem)}${m.preparada ? '' : ' · não preparada'}</small></button>${ab ? `<div class="vv-det">${_t(m.resumo) || 'Sem resumo.'}${_htmlTextoMagia(m)}</div>` : ''}</li>`; }).join('')}</ul>`).join('');
    return `<section class="vv-bloco"><h3>Conjuração</h3><ul class="vv-lista">${cab}</ul>${lista}</section>`;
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
    const tem = !!_vivo().inspiracao;
    return `<button type="button" class="vv-insp${tem ? ' ativa' : ''}" role="switch" aria-checked="${tem}" onclick="UI.vivaInspiracao()"><span class="vv-insp-ico" aria-hidden="true"></span><b>Inspiração</b><small>${tem ? 'Você tem: vantagem em uma jogada' : 'Sem inspiração'}</small></button>`;
}
function htmlTelaViva() {
    ui.vivaAberto = ui.vivaAberto || {}; ui.vivaRecolhido = ui.vivaRecolhido || {};
    if (!('novo' in ui.vivaRecolhido)) ui.vivaRecolhido.novo = true;
    const calc = calcularPersonagem(), nivel = nivelTotal();
    const classes = todasClasses().map(c => `${_t(nomeCurtoDaClasse(c.classe))} ${c.nivel}`).join(' / ');
    const magias = _htmlVivaConjuracao(calc), abasDisp = magias ? [['jogo', 'Jogo'], ['magias', 'Magias'], ['equip', 'Equipamento']] : [['jogo', 'Jogo'], ['equip', 'Equipamento']];
    const aba = abasDisp.some(a => a[0] === ui.vivaAba) ? ui.vivaAba : 'jogo';
    const abas = `<nav class="vv-abas" role="tablist">${abasDisp.map(([k, r]) => `<button type="button" role="tab" aria-selected="${aba === k}" class="${aba === k ? 'ativa' : ''}" onclick="UI.vivaAba('${k}')">${r}</button>`).join('')}</nav>`;
    const jogo = `${_htmlVivaInspiracao()}${_htmlVivaPV(calc)}${_htmlVivaMorte(calc)}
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
        ui.vivaAberto['t:' + k] = !ui.vivaAberto['t:' + k]; const el = porId('viva-tela'); if (el) el.outerHTML = htmlTelaViva();
    },
    vivaRecolhe(k) { ui.vivaRecolhido[k] = !ui.vivaRecolhido[k]; const el = porId('viva-tela'); if (el) el.outerHTML = htmlTelaViva(); },
    vivaSair() { ui.tela = 'ficha'; renderTudo(); },
    vivaAbre(k) { ui.vivaAberto[k] = !ui.vivaAberto[k]; const el = porId('viva-tela'); if (el) el.outerHTML = htmlTelaViva(); },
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
    vivaLetal(v) { _vivo().letal = !!v; _persistirViva(); },
    vivaTemp(v) { charState.pvTemp = Math.max(0, Math.floor(Number(v)) || 0); _persistirViva(); },
    vivaSlot(k, i) { const v = _vivo(); v.slots[k] = _novoUso(v.slots[k] || 0, i); _persistirViva(); },
    vivaSlotNum(k, d, max) { const v = _vivo(); v.slots[k] = Math.max(0, Math.min(max, (v.slots[k] || 0) + d)); _persistirViva(); },
    vivaUso(id, i) { const v = _vivo(); v.usos[id] = _novoUso(v.usos[id] || 0, i); _persistirViva(); },
    vivaUsoNum(id, d, max) { const v = _vivo(); v.usos[id] = Math.max(0, Math.min(max, (v.usos[id] || 0) + d)); _persistirViva(); },
    vivaMoeda(k, val) { const f = garantirFolha(); if (!(k in f.moedas)) return; f.moedas[k] = Math.max(0, Math.floor(Number(val)) || 0); _persistirViva(); },
    vivaDescanso(tipo) {
        const calc = calcularPersonagem(), v = _vivo();
        if (tipo === 'longo') { v.slots = {}; v.usos = {}; delete v.morte; charState.pvAtual = calc.maxPV; charState.pvTemp = 0; }
        else {
            Object.keys(v.slots).forEach(k => { if (k[0] === 'p') delete v.slots[k]; });
            recursosDaFicha(calc).forEach(r => { if (r.recarga === 'curto') delete v.usos[r.id]; });
        }
        _persistirViva(); avisar(tipo === 'longo' ? 'Descanso longo: PV, espaços e usos restaurados.' : 'Descanso curto: usos e espaços de pacto restaurados.');
    }
});
