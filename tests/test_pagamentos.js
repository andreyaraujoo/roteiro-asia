/* Teste dos pagamentos entre pessoas, com banco simulado. Roda com: node tests/test_pagamentos.js (precisa de jsdom).
   Não testa as regras reais do Firebase, o login de verdade nem o desenho da tela. */
const fs = require('fs'), path = require('path'), { JSDOM } = require('jsdom');
const ROOT = path.dirname(__dirname), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let bad = 0; const check = (c, m) => { console.log((c ? 'ok    ' : 'FALHA ') + m); if (!c) bad++; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
async function open(db) {
  const errs = [], dom = new JSDOM(rd('index.html').replace(/<script src=[^>]*><\/script>/g, '').replace(/<link[^>]*>/g, ''), { url: 'https://teste.local/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window; w.addEventListener('error', e => errs.push(e.message)); w.HTMLElement.prototype.scrollIntoView = () => {};
  w.fetch = u => /firebase-config|roteiro-dados/.test(u) ? Promise.resolve({ ok: true, json: () => Promise.resolve(JSON.parse(rd(String(u).split('?')[0]))) }) : Promise.reject(new Error('sem rede'));
  w.__asks = []; w.__yes = true; w.confirm = t => { w.__asks.push(t); return w.__yes; };
  if (db) w.__DB = db;
  w.eval(rd('tests/stubs/viagem-pagamentos.js')); w.eval(rd('tests/stubs/leaflet.js')); w.eval(rd('tests/stubs/firebase.js'));
  w.eval([...rd('index.html').matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n'));
  await wait(150); w.eval("cview = 'despesas'; go('custos')"); await wait();
  const panel = () => w.document.getElementById('panel');
  return { w, errs, text: () => panel().textContent.replace(/\u00a0/g, ' '), toast: () => w.document.getElementById('toast').textContent.replace(/\u00a0/g, ' '),
    lines: () => [...panel().querySelectorAll('.card')][0] ? [...[...panel().querySelectorAll('.card')][0].querySelectorAll('.day')] : [],
    line(t) { return this.lines().find(l => l.textContent.replace(/\u00a0/g, ' ').includes(t)); },
    async click(root, label) { const b = [...(root || panel()).querySelectorAll('button')].find(x => x.textContent === label); if (!b) throw new Error('sem botão ' + label); b.click(); await wait(); },
    async type(id, v) { const n = w.document.getElementById(id); n.value = v; n.dispatchEvent(new w.Event('input')); },
    acertos: () => Object.values(w.__fbGet('trips/T1/acertos') || {}) };
}
(async () => {
  /* Base: Caio +700 e Duda +300; Ana e Bruno -500 cada. */
  let s = await open(); const T = m => s.text().includes(m);
  check(T('Você deve R$ 500,00') && T('Ana deve R$ 500,00 a Caio') && T('Bruno deve R$ 200,00 a Caio') && T('Bruno deve R$ 300,00 a Duda'), 'saldos iniciais');
  await s.click(s.line('Ana deve'), 'Pagou uma parte');
  await s.type('pv', '180,50'); check(T('ainda faltam R$ 319,50'), 'prévia do que falta');
  await s.click(null, 'Registrar pagamento');
  check(T('Ana ainda deve R$ 319,50 a Caio') && T('Já pagou R$ 180,50 de R$ 500,00.') && T('Você deve R$ 319,50'), 'primeira parte abatida');
  check(T('Bruno deve R$ 200,00 a Caio') && T('Bruno deve R$ 300,00 a Duda'), 'as dívidas dos outros não mudam');
  check(s.w.__asks.length === 0 && s.toast().includes('Ainda faltam R$ 319,50'), 'sem pergunta, com aviso do que falta');
  await s.click(s.line('Ana ainda'), 'Pagou uma parte'); await s.type('pm', 'thb'); await s.type('pv', '1.000');
  check(T('São R$ 160,00. Depois deste pagamento, ainda faltam R$ 159,50'), 'prévia em outra moeda, com ponto de milhar');
  await s.click(null, 'Registrar pagamento');
  const th = s.acertos().find(a => a.mo); check(th && th.v === 160 && th.vo === 1000 && th.r === 0.16 && T('Ana ainda deve R$ 159,50 a Caio') && /Ana pagou R\$ 160,00 a Caio \(฿ 1\.000\)/.test(s.text()), 'segunda parte em outra moeda');
  await s.click(s.line('Ana ainda'), 'Pagou uma parte'); await s.type('pm', 'XYZ'); await s.type('pv', '10'); await s.click(null, 'Registrar pagamento');
  check(s.acertos().length === 2 && s.toast().includes('Não achei a cotação de XYZ'), 'moeda sem cotação não grava');
  await s.type('pm', 'BRL'); for (const v of ['', '0', 'abc', '-5']) { await s.type('pv', v); await s.click(null, 'Registrar pagamento'); }
  check(s.acertos().length === 2, 'valor vazio, zero, texto ou negativo não grava');
  s.w.__yes = false; await s.type('pv', '200'); await s.click(null, 'Registrar pagamento');
  check(s.acertos().length === 2 && s.w.__asks.length === 1 && s.w.__asks[0].replace(/\u00a0/g, ' ').includes('R$ 40,50 a mais'), 'valor acima do que falta pergunta antes, e o não respeita');
  s.w.__yes = true; await s.click(null, 'Cancelar'); check(!s.w.document.getElementById('pv'), 'cancelar fecha o formulário');
  await s.click(s.line('Ana ainda'), 'Pagou o resto'); check(!T('Ana ainda deve') && T('Você está em dia') && T('Bruno deve R$ 200,00 a Caio'), 'o resto quita');
  const card = [...s.w.document.querySelectorAll('.card')].find(c => c.textContent.includes('Pagamentos registrados')), wrong = [...card.querySelectorAll('.day')].find(d => d.textContent.replace(/\u00a0/g, ' ').includes('180,50'));
  await s.click(wrong, 'Desfazer'); check(T('Ana ainda deve R$ 180,50 a Caio') && T('Já pagou R$ 319,50 de R$ 500,00.'), 'desfazer devolve só aquele valor');
  /* Pagou a mais e confirmou. */
  await s.click(s.line('Ana ainda'), 'Pagou uma parte'); await s.type('pv', '200'); await s.click(null, 'Registrar pagamento');
  check(T('Você tem R$ 19,50 a receber'), 'o que passou fica a favor de quem pagou');
  check(s.errs.length === 0, 'sem erros na página: ' + s.errs.join('; '));
  /* Outra pessoa registra enquanto o formulário está aberto. */
  s = await open(); await s.click(s.line('Ana deve'), 'Pagou uma parte'); await s.type('pv', '100');
  s.w.eval("FB.ref('trips/T1/acertos/k9').set({ de: 'ana', para: 'caio', v: 100, t: 5, por: 'Caio' })"); await s.click(null, 'Registrar pagamento');
  check(s.acertos().length === 1 && s.toast().includes('Outra pessoa mexeu') && s.text().includes('Ana ainda deve R$ 400,00 a Caio'), 'não lança em dobro quando outro já registrou');
  /* Acertos antigos, gravados antes desta mudança, só com de/para/v/t/por. */
  s.w.eval("exp = null; FB.ref('trips/T1/acertos').set({ a: { de: 'ana', para: 'caio', v: 500, t: 1, por: 'Caio' } }); go('custos')"); await wait();
  check(!/Ana (ainda )?deve/.test(s.text()) && s.text().includes('Bruno deve R$ 200,00 a Caio'), 'acerto antigo continua valendo');
  /* Sorteio: o total de cada pessoa bate sempre e pagar uma parte só mexe naquele par. */
  const r = s.w.eval(`(function () {
    var U = ['a','b','c','d','e'], R = function (n) { return Math.floor(Math.random() * n); }, bad = [], keep = [exp, pays, tpeople], N = 3000;
    for (var i = 0; i < N && bad.length < 3; i++) {
      var us = U.slice(0, 2 + R(4)); tpeople = us.map(function (u) { return { uid: u, name: u }; }); pays = []; exp = [];
      var novo = function () { var dv = {}; us.forEach(function (u) { if (R(3)) dv[u] = 1 + R(3); }); if (!Object.keys(dv).length) dv[us[0]] = 1; exp.push({ v: (1 + R(90000)) / 100, r: R(2) ? 1 : 0.1637, pg: us[R(us.length)], div: dv }); };
      for (var n = 1 + R(6); n--;) novo();
      for (var step = 0; step < 6; step++) {
        var b = balances(), ds = debts(), net = {}; pays.forEach(function (p) { b[p.de] += p.v; b[p.para] -= p.v; }); us.forEach(function (u) { net[u] = 0; }); ds.forEach(function (d) { if (!(d.v > 0) || d.de === d.para) bad.push('linha inválida'); net[d.de] -= d.v; net[d.para] += d.v; });
        us.forEach(function (u) { if (Math.abs(net[u] - b[u]) > 0.05) bad.push('total ' + u + ' ' + net[u] + ' x ' + b[u] + ' ' + JSON.stringify([exp, pays])); });
        if (!ds.length) break;
        var x = ds[R(ds.length)], full = !R(3), v = full ? x.v : Math.round(x.v * (0.1 + Math.random() * 0.8) * 100) / 100; if (!(v > 0)) continue;
        pays.push({ de: x.de, para: x.para, v: v, t: step }); var af = debts();
        ds.forEach(function (d) { var m = af.filter(function (y) { return y.de === d.de && y.para === d.para; })[0], want = d === x ? d.v - v : d.v; if (Math.abs((m ? m.v : 0) - want) > 0.05) bad.push('par ' + d.de + d.para + ' ' + (m && m.v) + ' x ' + want + ' ' + JSON.stringify([exp, pays])); });
        if (!R(5)) novo(); if (!R(6)) { var y = ds[0]; pays.push({ de: y.de, para: y.para, v: 500, t: step }); }
      }
    }
    exp = keep[0]; pays = keep[1]; tpeople = keep[2]; return bad;
  })()`);
  check(r.length === 0, 'sorteio de 3000 viagens ' + r.join(' | ').slice(0, 1500));
  console.log(bad ? bad + ' falha(s)' : 'tudo certo'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
