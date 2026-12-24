/* Viagem inventada para testar os pagamentos entre pessoas. Usada por tests/test_pagamentos.js e tests/demo-pagamentos.html.
   Troca o localStorage por um em memória, para a página de demonstração não mexer nos dados do site de verdade. */
(function () {
  var mem = {}, S = { origem: 'nova', v: 1, title: 'Viagem de exemplo', subtitle: '', facts: '', alerts: [], docs: [], checklist: [], flights: [], notes: [], stays: {}, custosOn: true, cambio: { THB: { r: 0.16, d: '20/12', manual: true, quem: 'Ana' } },
    places: [{ id: 'p1', area: 'b1', name: 'Grande Palácio', lat: 13.75, lon: 100.49, q: 'Grande Palácio', price: '', tours: '', tips: '', care: '', visit: 60 }],
    stops: [{ id: 'b1', name: 'Bangkok', dates: '', nights: '', note: '', days: [{ title: 'Ter 09/02 · Templos', items: [{ t: '08:30', x: 'Grande Palácio' }], route: ['p1'] }] }] };
  var pessoa = function (n, r) { return { role: r || 'editor', name: n, email: n.toLowerCase() + '@example.com', code: 'xxxxxxxxxxxxxxxx' }; };
  var todos = { ana: 1, bruno: 1, caio: 1, duda: 1 };
  window.__USER = { uid: 'ana', displayName: 'Ana', email: 'ana@example.com' };
  window.__DB = window.__DB || { admin: 'outra-pessoa', pessoas: { ana: { name: 'Ana', t: 1, trip: 'T1' } }, trips: { T1: { json: JSON.stringify(S), t: 1, who: 'Ana', title: S.title,
    members: { ana: pessoa('Ana', 'owner'), bruno: pessoa('Bruno'), caio: pessoa('Caio'), duda: pessoa('Duda') },
    despesas: { d1: { x: 'Hotel em Bangkok', v: 1200, m: 'BRL', r: 1, d: '2027-02-08', pg: 'caio', div: todos, modo: 'todos', por: 'Caio', t: 1 }, d2: { x: 'Passeio de barco', v: 5000, m: 'THB', r: 0.16, d: '2027-02-09', pg: 'duda', div: todos, modo: 'todos', por: 'Duda', t: 2 } } } } };
  var ls = { getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; }, setItem: function (k, v) { mem[k] = String(v); }, removeItem: function (k) { delete mem[k]; }, clear: function () { mem = {}; }, key: function (i) { return Object.keys(mem)[i] || null; } };
  mem['roteiro-asia-v1'] = JSON.stringify(S); mem['roteiro-asia-v1-trip'] = 'T1';
  Object.defineProperty(window, 'localStorage', { configurable: true, value: ls });
})();
