// Dados 3D na tela (biblioteca dice-box, MIT, em vendor/dice-box). Se n\u00e3o carregar ou o aparelho n\u00e3o aguentar, o sorteio simples assume.
const DADOS3D_K = 'dnd5e.dados3d.v1', DADOS3D_MAX = 12;
const dados3dLigado = () => { try { return localStorage.getItem(DADOS3D_K) !== '0'; } catch (e) { return true; } };
function dados3dDefinir(ligado) { try { localStorage.setItem(DADOS3D_K, ligado ? '1' : '0'); } catch (e) { /* sem armazenamento */ } }
let _dadosCaixa = null, _dadosFalhou = false, _dadosLimpa = null;
const _d20Simples = () => { const b = new Uint32Array(1); crypto.getRandomValues(b); return 1 + b[0] % 20; };

function carregarDados3D() {
    if (_dadosFalhou) return Promise.reject(new Error('dados 3D indispon\u00edveis'));
    if (_dadosCaixa) return _dadosCaixa;
    _dadosCaixa = (async () => {
        if (!(window.WebGLRenderingContext || window.WebGL2RenderingContext)) throw new Error('sem WebGL');
        let el = document.getElementById('dados3d');
        if (!el) { el = document.createElement('div'); el.id = 'dados3d'; el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el); }
        const modulo = await import(new URL('vendor/dice-box/dice-box.es.min.js', document.baseURI).href);
        const caixa = new modulo.default({ container: '#dados3d', assetPath: new URL('vendor/dice-box/assets/', document.baseURI).pathname, origin: location.origin, theme: 'default', themeColor: '#c9a24a', scale: 5.6 });
        await caixa.init();
        return caixa;
    })().catch(e => { _dadosFalhou = true; _dadosCaixa = null; throw e; });
    return _dadosCaixa;
}
// Rola n d20 e devolve os valores. Com os dados 3D ligados eles caem na tela e o resultado \u00e9 o que ficou para cima.
async function rolarD20(n) {
    const simples = () => Array.from({ length: n }, _d20Simples);
    if (n < 1 || n > DADOS3D_MAX || !dados3dLigado() || _dadosFalhou) return simples();
    try {
        const caixa = await Promise.race([carregarDados3D(), new Promise((_, rej) => setTimeout(() => rej(new Error('demorou')), 20000))]);
        const el = document.getElementById('dados3d'); clearTimeout(_dadosLimpa); caixa.clear(); el.classList.add('ativo');
        const res = await Promise.race([caixa.roll(n + 'd20'), new Promise((_, rej) => setTimeout(() => rej(new Error('demorou')), 12000))]);
        const valores = (Array.isArray(res) ? res : []).map(r => Math.floor(Number(r.value))).filter(v => v >= 1 && v <= 20);
        _dadosLimpa = setTimeout(() => { try { caixa.clear(); } catch (e) { /* j\u00e1 limpo */ } el.classList.remove('ativo'); }, 1500);
        return valores.length === n ? valores : simples();
    } catch (e) {
        const el = document.getElementById('dados3d'); if (el) el.classList.remove('ativo');
        return simples();
    }
}
