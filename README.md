# Roteiro Tailândia e Vietnã

Site do roteiro de viagem (8 a 23 de fevereiro de 2027), com mapa do OpenStreetMap, busca de lugares, hospedagens e rota do dia.

- `index.html`: o app inteiro (Leaflet + OpenStreetMap, busca pelo Photon, rotas pelo OSRM).
- `roteiro-dados.json`: bases, dias, pontos turísticos e rotas de cada dia.

Sem chaves de API e sem serviços pagos. As alterações ficam salvas no navegador de cada pessoa.

Para publicar: Settings > Pages > Deploy from a branch > `main` / raiz.


## A cada entrega

- Acrescentar a novidade no topo de `novidades.json` (id, data, título, o que é, como usar, `go`).
- Mover o item em `roadmap.json` de `fila` para `feito`.
