/* Leaflet de mentira para os testes: só o que o site chama, sem desenhar nada. */
(function () {
  function chain() { var o = {}; ['addTo', 'on', 'once', 'setView', 'fitBounds', 'invalidateSize', 'clearLayers', 'addLayer', 'pad', 'bindPopup'].forEach(function (k) { o[k] = function () { return o; }; }); o.getZoom = function () { return 12; }; o.getCenter = function () { return { lat: 13.75, lng: 100.5 }; }; o.getLatLng = function () { return { lat: 0, lng: 0 }; }; return o; }
  window.L = { map: chain, tileLayer: chain, layerGroup: chain, marker: chain, polyline: chain, divIcon: chain, latLngBounds: chain, control: { layers: chain } };
})();
