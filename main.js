import './style.css';
import 'ol/ol.css';
import Map from 'ol/Map';
import View from 'ol/View';
import Feature from 'ol/Feature';
import GeoJSON from 'ol/format/GeoJSON';
import TileLayer from 'ol/layer/Tile';
import VectorLayer from 'ol/layer/Vector';
import HeatmapLayer from 'ol/layer/Heatmap';
import XYZ from 'ol/source/XYZ';
import OSM from 'ol/source/OSM';
import VectorSource from 'ol/source/Vector';
import Overlay from 'ol/Overlay';
import Draw from 'ol/interaction/Draw';
import { fromLonLat } from 'ol/proj';
import { Fill, Icon, Stroke, Style, Text } from 'ol/style';
import { booleanIntersects, booleanPointInPolygon, buffer } from '@turf/turf';
import { calculateIKLP, calculateServiceAreas, getHotspotFeatures } from './src/analysis.js';
import { loadData } from './src/data.js';

const TYPES = ['Blok', 'Kawasan', 'Jalan', 'Drainase', 'Tong sampah', 'Pohon', 'Tempat masuk'];
const TYPE_COLORS = {
  Blok: '#739087',
  Kawasan: '#8562a8',
  Jalan: '#23a36d',
  Drainase: '#d94c43',
  'Tong sampah': '#d49b37',
  Pohon: '#6984a0',
  'Tempat masuk': '#5274c7',
};
const KAWASAN_MARGIN_NAMES = new Set([
  'kembang sari',
  'umban sari permai',
]);
const kawasanDisplayGeometryCache = new WeakMap();
const POINT_ICON_PATHS = {
  Drainase: '<path d="M16 8c-3.1 4.1-5.3 7-5.3 10.1a5.3 5.3 0 0 0 10.6 0C21.3 15 19.1 12.1 16 8Z" fill="none" stroke="#fff" stroke-width="1.8"/><path d="M11 23h10m-8 2.5h6" fill="none" stroke="#fff" stroke-linecap="round" stroke-width="1.6"/>',
  'Tong sampah': '<path d="M10 13h12l-1 11h-10l-1-11Zm-1.5-2h15M13 11l.7-2h4.6l.7 2m-5.5 4v6m4-6v6" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"/>',
  Pohon: '<path d="m16 8-6 8h3l-4 5h5v5h4v-5h5l-4-5h3l-6-8Z" fill="#fff"/>',
  'Tempat masuk': '<path d="m8 16 8-6 8 6v9h-5v-6h-6v6H8v-9Zm6 9v-6h4v6" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"/>',
};
const pointIconCache = new Map();
const LAYER_DEFINITIONS = [
  { id: 'Blok', label: 'Blok permukiman', icon: '▱', color: TYPE_COLORS.Blok },
  { id: 'Kawasan', label: 'Batas kawasan', icon: '⬡', color: TYPE_COLORS.Kawasan },
  { id: 'Jalan', label: 'Jalan', icon: '━', color: TYPE_COLORS.Jalan },
  { id: 'Drainase', label: 'Drainase', icon: '●', color: TYPE_COLORS.Drainase },
  { id: 'Tong sampah', label: 'Tong sampah', icon: '■', color: TYPE_COLORS['Tong sampah'] },
  { id: 'Pohon', label: 'Pohon', icon: '▲', color: TYPE_COLORS.Pohon },
  { id: 'Tempat masuk', label: 'Tempat masuk', icon: '★', color: TYPE_COLORS['Tempat masuk'] },
  { id: 'IKLP', label: 'Kelas hasil IKLP', icon: '◉', color: '#237b5c' },
  { id: 'Cakupan', label: 'Buffer layanan sampah', icon: '◌', color: '#42a9aa' },
  { id: 'Rekomendasi', label: 'Area rekomendasi', icon: '▧', color: '#d6883d' },
  { id: 'Hotspot', label: 'Hotspot kondisi buruk', icon: '✳', color: '#c84242' },
];
const LAYER_DEFAULTS = {
  Blok: true, Kawasan: true, Jalan: true, Drainase: true, 'Tong sampah': true, Pohon: true,
  'Tempat masuk': true, IKLP: false, Cakupan: false, Rekomendasi: false, Hotspot: false,
};
const geojsonFormat = new GeoJSON();
const state = {
  raw: null,
  map: null,
  layers: {},
  sources: {},
  layerVisibility: { ...LAYER_DEFAULTS },
  ranking: [],
  service: null,
  hotspot: [],
  drawInteraction: null,
  activeBasemap: 'osm',
  route: 'home',
  didFitSurveyExtent: false,
};

const byId = (id) => document.getElementById(id);

function safeText(value) {
  const element = document.createElement('span');
  element.textContent = value === null || value === undefined || value === '' ? '—' : String(value);
  return element.innerHTML;
}

<<<<<<< HEAD
=======
function classForScore(score) {
  if (score < 0.4) return 'Rendah';
  if (score <= 0.7) return 'Sedang';
  return 'Tinggi';
}

>>>>>>> himmel/main
function getLayerFeatureColor(feature) {
  const condition = feature.get('kondisi');
  if (condition === 'Baik') return '#20865c';
  if (condition === 'Buruk') return '#cf4d45';
  return '#6984a0';
}

function pointIconSvg(type, color) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="38" viewBox="0 0 32 38"><path d="M16 1.5C8 1.5 1.5 8 1.5 16c0 10 14.5 20.5 14.5 20.5S30.5 26 30.5 16C30.5 8 24 1.5 16 1.5Z" fill="${color}" stroke="#fff" stroke-width="1.5"/>${POINT_ICON_PATHS[type]}</svg>`;
}

function getPointIconSource(type, color) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(pointIconSvg(type, color))}`;
}

function pointIconMarkup(type, color, className) {
  return `<img class="${className}" src="${getPointIconSource(type, color)}" alt="" aria-hidden="true">`;
}

function getPointStyle(feature) {
  const type = feature.get('jenis');
  const color = getLayerFeatureColor(feature);
  const key = `${type}|${color}`;
  let image = pointIconCache.get(key);
  if (!image) {
    image = new Icon({
      src: getPointIconSource(type, color),
      anchor: [0.5, 1],
      scale: 0.85,
    });
    pointIconCache.set(key, image);
  }
  const isHighPriority = feature.get('prioritas_tinggi') === true;
  return new Style({
    image,
    ...(isHighPriority ? { text: new Text({ text: '!', font: 'bold 12px sans-serif', offsetY: -13, fill: new Fill({ color: '#a82720' }) }) } : {}),
  });
}

function blockStyle(feature, analyzed = false) {
  const name = feature.get('nama') || '';
  const ranking = state.ranking.find((item) => item.name === name);
  let fill = 'rgba(255,255,255,0.12)';
  let stroke = '#46635e';
  if (analyzed && ranking) {
    fill = ranking.className === 'Tinggi' ? 'rgba(48,151,104,0.43)'
<<<<<<< HEAD
      : ranking.className === 'Sedang' ? 'rgba(226,177,67,0.48)'
        : ranking.className === 'Rendah' ? 'rgba(205,77,69,0.46)' : 'rgba(105,132,160,0.25)';
    stroke = ranking.className === 'Tinggi' ? '#23865d'
      : ranking.className === 'Sedang' ? '#b8841d'
        : ranking.className === 'Rendah' ? '#bd4943' : '#6984a0';
=======
      : ranking.className === 'Sedang' ? 'rgba(226,177,67,0.48)' : 'rgba(205,77,69,0.46)';
    stroke = ranking.className === 'Tinggi' ? '#23865d'
      : ranking.className === 'Sedang' ? '#b8841d' : '#bd4943';
>>>>>>> himmel/main
  }
  return new Style({
    fill: new Fill({ color: fill }),
    stroke: new Stroke({ color: stroke, width: analyzed ? 2 : 1.7 }),
    text: new Text({
      text: name, font: '600 12px Inter, sans-serif',
      fill: new Fill({ color: '#263c38' }),
      stroke: new Stroke({ color: 'rgba(255,255,255,0.92)', width: 3 }),
      overflow: true,
    }),
  });
}

function roadStyle(feature) {
  const condition = feature.get('kondisi');
  const color = condition === 'Baik' ? '#23875e' : condition === 'Buruk' ? '#cf4d45' : '#78847f';
  return new Style({ stroke: new Stroke({ color, width: 4, lineCap: 'round', lineJoin: 'round' }) });
}

function kawasanStyle(feature) {
  let geometry = feature.getGeometry();
  const housingName = String(feature.get('perumahan') || '').trim().toLowerCase();
  if (KAWASAN_MARGIN_NAMES.has(housingName)) {
    geometry = kawasanDisplayGeometryCache.get(feature);
    if (!geometry) {
      const bufferedFeature = buffer(geometryToTurf(feature.getGeometry()), 5, { units: 'meters' });
      geometry = geojsonFormat.readGeometry(bufferedFeature.geometry, {
        dataProjection: 'EPSG:4326',
        featureProjection: 'EPSG:3857',
      });
      kawasanDisplayGeometryCache.set(feature, geometry);
    }
  }
  return new Style({
    geometry,
    stroke: new Stroke({ color: TYPE_COLORS.Kawasan, width: 2, lineDash: [8, 5] }),
  });
}

function createLayers() {
  const makeVector = (key, features, style, zIndex) => {
    const source = new VectorSource({ features });
    const layer = new VectorLayer({ source, style, zIndex });
    state.sources[key] = source;
    state.layers[key] = layer;
    return layer;
  };
  const vectorFeatures = geojsonFormat.readFeatures(state.raw, {
    dataProjection: 'EPSG:4326',
    featureProjection: 'EPSG:3857',
  });
  const layers = [];
  for (const type of TYPES) {
    const features = vectorFeatures.filter((feature) => feature.get('jenis') === type);
    const layer = makeVector(type, features, (feature, resolution) => {
      if (type === 'Blok') return blockStyle(feature, false);
      if (type === 'Kawasan') return kawasanStyle(feature);
      if (type === 'Jalan') return roadStyle(feature);
      return getPointStyle(feature);
    }, type === 'Blok' ? 3 : type === 'Kawasan' ? 4 : type === 'Jalan' ? 5 : 6);
    layers.push(layer);
  }

  const analysisFeatures = geojsonFormat.readFeatures({
    type: 'FeatureCollection',
    features: state.raw.features.filter((feature) => feature.properties.jenis === 'Blok'),
  }, { dataProjection: 'EPSG:4326', featureProjection: 'EPSG:3857' });
  const analysisLayer = makeVector('IKLP', analysisFeatures, (feature) => blockStyle(feature, true), 4);
  layers.push(analysisLayer);
  const serviceLayer = makeVector('Cakupan', [], new Style({
    fill: new Fill({ color: 'rgba(41,160,169,0.22)' }),
    stroke: new Stroke({ color: '#25999b', width: 1.5, lineDash: [5, 4] }),
  }), 2);
  layers.push(serviceLayer);
  const recommendationLayer = makeVector('Rekomendasi', [], new Style({
    fill: new Fill({ color: 'rgba(221,132,51,0.42)' }),
    stroke: new Stroke({ color: '#c77931', width: 2, lineDash: [7, 4] }),
  }), 7);
  layers.push(recommendationLayer);
  const hotspotFeatures = geojsonFormat.readFeatures({ type: 'FeatureCollection', features: [] }, {
    dataProjection: 'EPSG:4326', featureProjection: 'EPSG:3857',
  });
  const hotspotSource = new VectorSource({ features: hotspotFeatures });
  const hotspotLayer = new HeatmapLayer({
    source: hotspotSource, blur: 20, radius: 13,
    weight: (feature) => feature.get('prioritas_tinggi') ? 1 : 0.65,
    gradient: ['#4433a5', '#3288bd', '#65c16e', '#f8db55', '#ee743b', '#b9262e'],
    zIndex: 8,
  });
  state.sources.Hotspot = hotspotSource;
  state.layers.Hotspot = hotspotLayer;
  layers.push(hotspotLayer);
  state.sources.Query = new VectorSource();
  state.layers.Query = new VectorLayer({
    source: state.sources.Query,
    style: new Style({ fill: new Fill({ color: 'rgba(73,116,194,0.15)' }), stroke: new Stroke({ color: '#456fc1', width: 2, lineDash: [7, 4] }) }),
    zIndex: 10,
  });
  layers.push(state.layers.Query);
  return layers;
}

function addGeoJSON(source, features) {
  source.clear();
  if (!features.length) return;
  const transformed = geojsonFormat.readFeatures({ type: 'FeatureCollection', features }, {
    dataProjection: 'EPSG:4326',
    featureProjection: 'EPSG:3857',
  });
  source.addFeatures(transformed);
}

function isFeatureFiltered(feature) {
  const type = feature.get('jenis');
  const condition = byId('condition-filter').value;
  const block = byId('block-filter').value;
  const featureCondition = feature.get('kondisi');
  if (type !== 'Kawasan' && condition !== 'Semua' && featureCondition !== condition) return true;
  if (block !== 'Semua' && feature.get('blok') !== block && feature.get('nama') !== block) return true;
  return !TYPES.includes(type);
}

function updateLayerVisibility() {
  for (const type of TYPES) {
    state.layers[type].setVisible(state.layerVisibility[type]);
    if (type !== 'Blok') {
      state.layers[type].setStyle((feature, resolution) => (
        isFeatureFiltered(feature) ? null : type === 'Jalan'
          ? roadStyle(feature)
          : type === 'Kawasan'
            ? kawasanStyle(feature)
          : getPointStyle(feature)
      ));
    }
  }
  state.layers.IKLP.setVisible(state.layerVisibility.IKLP && state.layerVisibility.Blok && state.ranking.length > 0);
  state.layers.Cakupan.setVisible(state.layerVisibility.Cakupan);
  state.layers.Rekomendasi.setVisible(state.layerVisibility.Rekomendasi);
  state.layers.Hotspot.setVisible(state.layerVisibility.Hotspot);
  refreshCount();
  updateLegend();
}

function refreshCount() {
  let surveyCount = 0;
  for (const type of TYPES) {
    if (!state.layerVisibility[type]) continue;
    for (const feature of state.sources[type].getFeatures()) {
      if (type === 'Blok' && byId('block-filter').value !== 'Semua' && feature.get('nama') !== byId('block-filter').value) continue;
      if (type !== 'Blok' && isFeatureFiltered(feature)) continue;
      surveyCount += 1;
    }
  }
  let resultCount = 0;
  for (const key of ['IKLP', 'Cakupan', 'Rekomendasi', 'Hotspot']) {
    if (state.layerVisibility[key]) resultCount += state.sources[key].getFeatures().length;
  }
  byId('visible-count').textContent = `${surveyCount} survei${resultCount ? ` + ${resultCount} hasil` : ''} / ${state.raw.features.length}`;
}

function updateLegend() {
  const active = LAYER_DEFINITIONS.filter((item) => state.layerVisibility[item.id]);
  byId('legend-content').innerHTML = active.map((item) => {
    if (item.id === 'IKLP') {
      return '<div class="legend-row"><span class="legend-swatches"><i class="swatch-high"></i><i class="swatch-mid"></i><i class="swatch-low"></i></span><span>Kelas IKLP · Tinggi / Sedang / Rendah</span></div>';
    }
    if (item.id === 'Cakupan') return `<div class="legend-row"><i class="legend-area" style="--legend-color:${item.color}"></i><span>Buffer tong sampah baik</span></div>`;
    if (item.id === 'Rekomendasi') return `<div class="legend-row"><i class="legend-area" style="--legend-color:${item.color}"></i><span>Area belum terlayani</span></div>`;
    if (item.id === 'Hotspot') return '<div class="legend-row"><span class="hotspot-key"></span><span>Kepadatan kondisi buruk</span></div>';
    if (item.id === 'Blok') return `<div class="legend-row"><i class="legend-line" style="--legend-color:${item.color}"></i><span>Batas blok · ${LAYER_DEFAULTS.Blok ? 'nama blok' : ''}</span></div>`;
    if (item.id === 'Kawasan') return `<div class="legend-row"><i class="legend-line" style="--legend-color:${item.color}"></i><span>Batas luar perumahan · tidak masuk IKLP</span></div>`;
    if (item.id === 'Jalan') return '<div class="legend-row"><i class="legend-line" style="--legend-color:#23875e"></i><span>Baik <i class="legend-line legend-road-bad"></i> buruk <i class="legend-line legend-road-unknown"></i> tanpa status</span></div>';
    if (POINT_ICON_PATHS[item.id]) {
      const conditionLabel = item.id === 'Pohon' || item.id === 'Tempat masuk'
        ? ' · tanpa data kondisi' : ' · ';
      const status = item.id === 'Pohon' || item.id === 'Tempat masuk'
        ? '' : '<i class="legend-condition-good"></i> Baik <i class="legend-condition-bad"></i> Buruk';
      return `<div class="legend-row">${pointIconMarkup(item.id, item.color, 'legend-icon')}<span>${item.label}${conditionLabel}${status}</span></div>`;
    }
    return `<div class="legend-row"><i class="legend-point" style="--legend-color:${item.color}">${item.icon}</i><span>${item.label} · <i class="legend-condition-good"></i> Baik <i class="legend-condition-bad"></i> Buruk</span></div>`;
  }).join('') || '<p class="empty-legend">Aktifkan lapisan untuk melihat legenda.</p>';
}

function renderLayerControls() {
  byId('layer-controls').innerHTML = LAYER_DEFINITIONS.map((item) => `
    <label class="layer-option">
      <input type="checkbox" data-layer="${safeText(item.id)}" ${state.layerVisibility[item.id] ? 'checked' : ''}>
      ${POINT_ICON_PATHS[item.id]
    ? pointIconMarkup(item.id, item.color, 'layer-icon')
    : `<span class="layer-symbol" style="--layer-color:${item.color}">${item.icon}</span>`}
      <span class="layer-name">${item.label}</span>
      <span class="layer-check" aria-hidden="true">✓</span>
    </label>`).join('');
  byId('layer-controls').addEventListener('change', (event) => {
    const id = event.target.dataset.layer;
    if (!id) return;
    state.layerVisibility[id] = event.target.checked;
    updateLayerVisibility();
  });
}

function setupFilters() {
  const blockNames = state.raw.features.filter((feature) => feature.properties.jenis === 'Blok')
    .map((feature) => feature.properties.nama);
  byId('block-filter').innerHTML = '<option value="Semua">Semua blok</option>'
    + blockNames.map((name) => `<option value="${safeText(name)}">${safeText(name)}</option>`).join('');
  for (const id of ['condition-filter', 'block-filter']) {
    byId(id).addEventListener('change', () => {
      updateLayerVisibility();
      if (state.map && id === 'block-filter' && byId(id).value !== 'Semua') {
        const feature = state.sources.Blok.getFeatures().find((item) => item.get('nama') === byId(id).value);
        if (feature) state.map.getView().fit(feature.getGeometry().getExtent(), { padding: [70, 80, 70, 80], maxZoom: 19, duration: 500 });
      }
    });
  }
}

function renderHomeSummary() {
  const counts = TYPES.map((type) => ({
    type, count: state.raw.features.filter((feature) => feature.properties.jenis === type).length,
  }));
  byId('home-data-summary').innerHTML = counts.map((item) => (
    `<span>${item.type}<strong>${item.count}</strong></span>`
  )).join('');
  byId('total-features').textContent = state.raw.features.length;
  byId('total-blocks').textContent = counts.find((item) => item.type === 'Blok').count;
}

function createMap() {
  const osmLayer = new TileLayer({ source: new OSM(), visible: true, zIndex: 0 });
  const satelliteLayer = new TileLayer({
    source: new XYZ({
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      attributions: 'Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community',
      maxZoom: 19,
    }),
    visible: false, zIndex: 0,
  });
  const layers = createLayers();
  state.map = new Map({
    target: 'map',
    layers: [osmLayer, satelliteLayer, ...layers],
    view: new View({ center: fromLonLat([101.4705, 0.5365]), zoom: 17.5, minZoom: 10, maxZoom: 20 }),
    controls: undefined,
  });
  state.layers.BaseOSM = osmLayer;
  state.layers.BaseSatellite = satelliteLayer;
  const popup = new Overlay({
    element: byId('feature-popup'), autoPan: { animation: { duration: 220 } },
    offset: [0, -12], positioning: 'bottom-center',
  });
  state.map.addOverlay(popup);
  byId('popup-close').addEventListener('click', () => {
    popup.setPosition(undefined);
    byId('feature-popup').hidden = true;
  });
  byId('feature-panel-close').addEventListener('click', () => {
    byId('feature-panel').hidden = true;
  });

  state.map.on('singleclick', (event) => {
    let hitFeature;
    state.map.forEachFeatureAtPixel(event.pixel, (feature) => {
      hitFeature = feature;
      return true;
    }, { hitTolerance: 6 });
    if (!hitFeature) {
      popup.setPosition(undefined);
      byId('feature-popup').hidden = true;
      byId('feature-panel').hidden = true;
      return;
    }
    const type = hitFeature.get('jenis');
    if (type === 'Blok') runSpatialQuery(hitFeature.getGeometry());
    if (!type) return;
    renderPopup(hitFeature);
    renderFeaturePanel(hitFeature);
    byId('feature-popup').hidden = false;
    byId('feature-panel').hidden = false;
    popup.setPosition(event.coordinate);
  });
  updateLayerVisibility();
  return state.map;
}

function renderPopup(feature) {
  const props = feature.getProperties();
  const fields = Object.entries(props).filter(([key]) => key !== 'geometry' && key !== 'photo' && key !== 'photos');
  const name = feature.get('nama') || feature.get('jenis') || 'Fitur peta';
  const photos = feature.get('photos') || (feature.get('photo') ? [feature.get('photo')] : []);
  const photoMarkup = photos.length
    ? `<div class="popup-photo-gallery">${photos.map((photo) => `<img class="popup-photo" src="${safeText(`${import.meta.env.BASE_URL}${photo}`)}" alt="Foto ${safeText(name)}" loading="lazy" decoding="async">`).join('')}</div>`
    : '';
  byId('popup-content').innerHTML = `
    <div class="popup-eyebrow">${safeText(feature.get('jenis'))}</div>
    <h3>${safeText(name)}</h3>
    ${photoMarkup}
    <dl>${fields.map(([key, value]) => `<div><dt>${safeText(key.replaceAll('_', ' '))}</dt><dd>${safeText(value)}</dd></div>`).join('')}</dl>`;
}

function renderFeaturePanel(feature) {
  const props = feature.getProperties();
  const source = props.sumber_data || '';
  const blockName = props.jenis === 'Blok' || props.jenis === 'Kawasan'
    ? props.nama
    : props.blok || props.lokasi_blok || props.nama;
  const isJondul = /jondul/i.test(`${source} ${props.blok || ''} ${props.nama || ''}`);
  const normalizeName = (value) => String(value || '').trim().replace(/^perumahan\s+/i, '').toLowerCase();
  let title = blockName || 'Area survei';
  let eyebrow = 'RINGKASAN BLOK';
  let belongsToArea;

  if (isJondul) {
    title = 'Perumahan Jondul Lama';
    eyebrow = 'RINGKASAN PERUMAHAN';
    belongsToArea = (candidate) => /jondul/i.test([
      candidate.sumber_data, candidate.perumahan, candidate.blok, candidate.nama,
    ].filter(Boolean).join(' '));
  } else if (props.perumahan) {
    const housingName = normalizeName(props.perumahan);
    const isUnattributedEntry = ['Tempat masuk', 'Kawasan'].includes(props.jenis) && !source;
    title = `Perumahan ${props.perumahan.replace(/^perumahan\s+/i, '')}`;
    eyebrow = 'RINGKASAN PERUMAHAN';
    belongsToArea = (candidate) => (
      normalizeName(candidate.perumahan) === housingName
      || normalizeName(candidate.blok) === housingName
      || (['Blok', 'Kawasan'].includes(candidate.jenis) && normalizeName(candidate.nama) === housingName)
      || (isUnattributedEntry && !candidate.sumber_data)
    );
  } else {
    belongsToArea = (candidate) => (
      candidate.blok === blockName
      || (['Blok', 'Kawasan'].includes(candidate.jenis) && candidate.nama === blockName)
    );
  }

  const areaFeatures = state.raw.features
    .map((item) => item.properties)
    .filter(belongsToArea);
  if (!areaFeatures.some((candidate) => candidate.jenis === props.jenis && candidate.nama === props.nama)) {
    areaFeatures.push(props);
  }
  const surveyFeatures = areaFeatures.filter((item) => !['Blok', 'Kawasan'].includes(item.jenis));
  const goodCount = surveyFeatures.filter((item) => item.kondisi === 'Baik').length;
  const badCount = surveyFeatures.filter((item) => item.kondisi === 'Buruk').length;
  const typeCounts = TYPES
    .filter((type) => type !== 'Kawasan')
    .map((type) => ({ type, count: areaFeatures.filter((item) => item.jenis === type).length }))
    .filter((item) => item.count > 0);
  const condition = props.kondisi;
  const conditionClass = condition === 'Baik' ? 'good' : condition === 'Buruk' ? 'bad' : 'unknown';
  const fields = Object.entries(props).filter(([key]) => !['geometry', 'photo', 'photos'].includes(key));

  byId('feature-panel-eyebrow').textContent = eyebrow;
  byId('feature-panel-title').textContent = title;
  byId('feature-panel-content').innerHTML = `
    <div class="feature-panel-selected">
      <span class="feature-panel-type">${safeText(props.jenis)}</span>
      <strong>${safeText(props.nama || props.jenis || 'Fitur terpilih')}</strong>
      <span class="feature-panel-condition ${conditionClass}">${safeText(condition || 'Kondisi belum dicatat')}</span>
    </div>
    <div class="feature-panel-metrics">
      <div><strong>${surveyFeatures.length}</strong><span>FITUR SURVEI</span></div>
      <div><strong>${goodCount}</strong><span>KONDISI BAIK</span></div>
      <div><strong>${badCount}</strong><span>PERLU PERHATIAN</span></div>
    </div>
    <section class="feature-panel-section">
      <h3>Komposisi data</h3>
      <div class="feature-panel-types">${typeCounts.map((item) => `
        <div><span>${safeText(item.type)}</span><strong>${item.count}</strong></div>`).join('')}</div>
    </section>
    <section class="feature-panel-section">
      <h3>Detail fitur terpilih</h3>
      <dl>${fields.map(([key, value]) => `
        <div><dt>${safeText(key.replaceAll('_', ' '))}</dt><dd>${safeText(value)}</dd></div>`).join('')}</dl>
    </section>`;
}

function geometryToTurf(geometry) {
  const feature = new Feature(geometry.clone());
  return geojsonFormat.writeFeatureObject(feature, {
    featureProjection: 'EPSG:3857',
    dataProjection: 'EPSG:4326',
  });
}

function runSpatialQuery(geometry) {
  const polygon = geometryToTurf(geometry);
  const matches = state.raw.features.filter((feature) => {
    try {
      if (feature.geometry.type === 'Point') return booleanPointInPolygon(feature, polygon);
      return booleanIntersects(feature, polygon);
    } catch (error) {
      console.error('Geometri tidak dapat diuji pada query spasial:', error);
      return false;
    }
  });
  const rows = TYPES.map((type) => {
    const group = matches.filter((feature) => feature.properties.jenis === type);
    const badCount = group.filter((feature) => feature.properties.kondisi === 'Buruk').length;
    return `<div><span>${safeText(type)}</span><strong>${group.length}</strong><small>${badCount} buruk</small></div>`;
  });
  byId('query-results').innerHTML = `<p class="query-summary"><strong>${matches.length} fitur</strong> beririsan dengan area terpilih</p>${rows.join('')}`;
}

function getWeights() {
  return {
    trash: Number(byId('weight-trash').value),
    drain: Number(byId('weight-drain').value),
<<<<<<< HEAD
=======
    road: Number(byId('weight-road').value),
>>>>>>> himmel/main
    tree: Number(byId('weight-tree').value),
  };
}

<<<<<<< HEAD
function formatPercent(ratio) {
  return ratio === null ? '—' : `${(ratio * 100).toFixed(0)}%`;
}

=======
>>>>>>> himmel/main
function updateRankingTable(result, showLayer) {
  state.ranking = result.rows;
  if (showLayer) state.layerVisibility.IKLP = true;
  syncLayerCheckboxes();
  byId('ranking-body').innerHTML = result.rows.map((row, index) => `
    <tr>
<<<<<<< HEAD
      <td><span class="rank-number">${row.score === null ? '—' : String(index + 1).padStart(2, '0')}</span><strong>${safeText(row.name)}</strong></td>
      <td>${formatPercent(row.indicators.trashBadRatio)}</td>
      <td>${formatPercent(row.indicators.drainBadRatio)}</td>
      <td>${row.indicators.treeScore === null ? '—' : row.indicators.treeScore}</td>
      <td>${row.score === null
    ? '<span class="score-pill score-na">Data tidak cukup</span>'
    : `<span class="score-pill score-${row.className.toLowerCase()}">${row.score.toFixed(2)} <i>${row.className}</i></span>`}</td>
    </tr>`).join('');
  const worst = result.rows.filter((row) => row.score !== null).slice(-1)[0];
=======
      <td><span class="rank-number">${String(index + 1).padStart(2, '0')}</span><strong>${safeText(row.name)}</strong></td>
      <td>${row.indicators.trashGood.toFixed(2)}</td><td>${row.indicators.coverage.toFixed(2)}</td>
      <td>${row.indicators.drain.toFixed(2)}</td>
      <td>${row.indicators.tree.toFixed(2)}</td><td>${row.indicators.road.toFixed(2)}</td>
      <td><span class="score-pill score-${row.className.toLowerCase()}">${row.score.toFixed(2)} <i>${row.className}</i></span></td>
    </tr>`).join('');
  const worst = result.rows[result.rows.length - 1];
>>>>>>> himmel/main
  const priorityDrains = getHotspotFeatures(state.raw).filter((feature) => (
    feature.properties.jenis === 'Drainase' && feature.properties.prioritas_tinggi
  ));
  byId('conclusion-content').innerHTML = `
<<<<<<< HEAD
    ${worst
    ? `<p>Blok dengan IKLP terendah adalah <strong>${safeText(worst.name)}</strong> dengan skor <strong>${worst.score.toFixed(2)} (${worst.className})</strong>. Prioritaskan peningkatan indikator sampah dan drainase di blok tersebut.</p>`
    : '<p>IKLP belum dapat dihitung karena tidak ada indikator berbobot yang memiliki data untuk blok-blok ini.</p>'}
=======
    <p>Blok dengan IKLP terendah adalah <strong>${safeText(worst.name)}</strong> dengan skor <strong>${worst.score.toFixed(2)} (${worst.className})</strong>. Prioritaskan peningkatan indikator sampah dan drainase di blok tersebut.</p>
>>>>>>> himmel/main
    <p class="insight-stat"><strong>${priorityDrains.length}</strong> titik drainase buruk berelevasi di bawah rata-rata survei drainase (${(
      state.raw.features.filter((feature) => feature.properties.jenis === 'Drainase')
        .reduce((sum, feature) => sum + Number(feature.properties.elevasi_m || 0), 0)
      / state.raw.features.filter((feature) => feature.properties.jenis === 'Drainase').length
    ).toFixed(2)} m).</p>`;
  addGeoJSON(state.sources.IKLP, result.blocks.map((block) => block));
  state.layers.IKLP.setStyle((feature) => blockStyle(feature, true));
  state.layers.IKLP.changed();
  byId('map-status').textContent = 'Kelas IKLP per blok';
  updateLayerVisibility();
}

function runIKLP(showLayer = false) {
  try {
    const result = calculateIKLP(state.raw, getWeights(), Number(byId('buffer-distance').value));
    updateRankingTable(result, showLayer);
    if (state.layerVisibility.Cakupan || state.layerVisibility.Rekomendasi) runBufferAnalysis(false);
  } catch (error) {
    console.error('Perhitungan IKLP gagal:', error);
    byId('conclusion-content').innerHTML = `<p class="inline-error">Perhitungan IKLP gagal: ${safeText(error.message)}</p>`;
  }
}

function runBufferAnalysis(showMessage = true) {
  try {
    const distance = Number(byId('buffer-distance').value);
    state.service = calculateServiceAreas(state.raw, distance);
    addGeoJSON(state.sources.Cakupan, state.service.servedFeatures);
    addGeoJSON(state.sources.Rekomendasi, state.service.unservedFeatures);
    const ordered = [...state.service.summaries].sort((a, b) => b.unservedPercent - a.unservedPercent);
    const totalUnservedHa = state.service.summaries.reduce((sum, row) => sum + row.unservedHa, 0);
    byId('coverage-content').innerHTML = `
      <p>Dengan jangkauan <strong>${distance} m</strong>, sekitar <strong>${totalUnservedHa.toFixed(2)} ha</strong> area blok belum terlayani.</p>
      <div class="coverage-list">${ordered.map((row) => `<div><span>${safeText(row.name)}</span><strong>${row.unservedPercent.toFixed(0)}%</strong><small>${row.unservedHa.toFixed(2)} ha</small></div>`).join('')}</div>
      <p class="recommendation-note">Area jingga pada peta menunjukkan bagian blok di luar buffer tong sampah baik; gunakan sebagai indikasi lokasi survei lanjutan.</p>`;
    state.layerVisibility.Cakupan = true;
    state.layerVisibility.Rekomendasi = true;
    syncLayerCheckboxes();
    if (showMessage) byId('map-status').textContent = `Buffer layanan tong sampah · ${distance} m`;
    updateLayerVisibility();
  } catch (error) {
    console.error('Analisis buffer layanan gagal:', error);
    byId('coverage-content').innerHTML = `<p class="inline-error">Analisis buffer gagal: ${safeText(error.message)}</p>`;
  }
}

function runHotspotAnalysis() {
  try {
    state.hotspot = getHotspotFeatures(state.raw);
    addGeoJSON(state.sources.Hotspot, state.hotspot);
    state.layerVisibility.Hotspot = true;
    syncLayerCheckboxes();
    const priority = state.hotspot.filter((feature) => feature.properties.prioritas_tinggi).length;
    byId('conclusion-content').insertAdjacentHTML('beforeend', `<p class="recommendation-note">Hotspot memetakan ${state.hotspot.length} titik kondisi buruk. ${priority} drainase buruk bertanda prioritas elevasi rendah.</p>`);
    byId('map-status').textContent = `Hotspot kondisi buruk · ${state.hotspot.length} titik`;
    updateLayerVisibility();
  } catch (error) {
    console.error('Analisis hotspot gagal:', error);
    byId('conclusion-content').insertAdjacentHTML('beforeend', `<p class="inline-error">Analisis hotspot gagal: ${safeText(error.message)}</p>`);
  }
}

function syncLayerCheckboxes() {
  document.querySelectorAll('#layer-controls input[data-layer]').forEach((input) => {
    input.checked = state.layerVisibility[input.dataset.layer];
  });
}

function startDrawQuery() {
  if (!state.map) return;
  if (state.drawInteraction) {
    state.map.removeInteraction(state.drawInteraction);
    state.drawInteraction = null;
    byId('draw-query').innerHTML = 'Gambar area query <span aria-hidden="true">＋</span>';
    return;
  }
  const drawSource = state.sources.Query;
  state.drawInteraction = new Draw({ source: drawSource, type: 'Polygon' });
  state.map.addInteraction(state.drawInteraction);
  byId('draw-query').innerHTML = 'Selesaikan gambar di peta… <span aria-hidden="true">×</span>';
  state.drawInteraction.once('drawend', (event) => {
    runSpatialQuery(event.feature.getGeometry());
    state.map.removeInteraction(state.drawInteraction);
    state.drawInteraction = null;
    byId('draw-query').innerHTML = 'Gambar area query <span aria-hidden="true">＋</span>';
  });
}

function setBasemap(name) {
  state.activeBasemap = name;
  state.layers.BaseOSM.setVisible(name === 'osm');
  state.layers.BaseSatellite.setVisible(name === 'satellite');
  document.querySelectorAll('.basemap-button').forEach((button) => {
    button.classList.toggle('active', button.dataset.basemap === name);
  });
}

function setupAnalysisControls() {
  byId('run-iklp').addEventListener('click', () => runIKLP(true));
  byId('run-buffer').addEventListener('click', () => runBufferAnalysis());
  byId('run-hotspot').addEventListener('click', runHotspotAnalysis);
  byId('draw-query').addEventListener('click', startDrawQuery);
  for (const [id, labelId] of [
    ['weight-trash', 'weight-trash-value'], ['weight-drain', 'weight-drain-value'],
<<<<<<< HEAD
    ['weight-tree', 'weight-tree-value'],
=======
    ['weight-road', 'weight-road-value'], ['weight-tree', 'weight-tree-value'],
>>>>>>> himmel/main
  ]) {
    byId(id).addEventListener('input', () => {
      byId(labelId).textContent = `${byId(id).value}%`;
      runIKLP(false);
    });
  }
  byId('buffer-distance').addEventListener('input', () => {
    byId('buffer-distance-value').textContent = `${byId('buffer-distance').value} m`;
    if (state.ranking.length) runIKLP(false);
    if (state.service) runBufferAnalysis(false);
  });
  document.querySelectorAll('.basemap-button').forEach((button) => {
    button.addEventListener('click', () => setBasemap(button.dataset.basemap));
  });
}

function setRoute() {
  const requested = window.location.hash.replace('#', '') || 'home';
  const route = ['home', 'peta', 'analisis', 'tentang'].includes(requested) ? requested : 'home';
  state.route = route;
  byId('home-page').hidden = route !== 'home';
  byId('about-page').hidden = route !== 'tentang';
  byId('map-page').hidden = route !== 'peta' && route !== 'analisis';
  byId('analysis-page').hidden = route !== 'analisis';
  document.querySelectorAll('.main-nav [data-route]').forEach((link) => {
    link.classList.toggle('active', link.dataset.route === route);
  });
  document.body.classList.toggle('map-open', route === 'peta' || route === 'analisis');
  if (route === 'analisis' && state.map && state.ranking.length === 0) runIKLP(true);
  if (route === 'peta' || route === 'analisis') {
    requestAnimationFrame(() => {
      if (!state.map) return;
      state.map.updateSize();
      if (state.didFitSurveyExtent) return;
      const extent = state.sources.Blok.getExtent();
      if (extent.every(Number.isFinite)) {
        state.map.getView().fit(extent, { padding: [70, 80, 70, 80], maxZoom: 14, duration: 500 });
        state.didFitSurveyExtent = true;
      }
    });
  }
  if (route !== 'peta' && route !== 'analisis' && state.drawInteraction) {
    state.map.removeInteraction(state.drawInteraction);
    state.drawInteraction = null;
  }
}

async function initialize() {
  try {
    state.raw = await loadData();
    if (!state.raw || !Array.isArray(state.raw.features)) throw new Error('Berkas GeoJSON tidak memiliki daftar fitur yang valid.');
    renderHomeSummary();
    setupFilters();
    renderLayerControls();
    createMap();
    setupAnalysisControls();
    byId('mobile-sidebar-open').addEventListener('click', () => document.body.classList.add('sidebar-visible'));
    byId('sidebar-toggle').addEventListener('click', () => document.body.classList.remove('sidebar-visible'));
    window.addEventListener('hashchange', setRoute);
    setRoute();
  } catch (error) {
    console.error('Inisialisasi WebGIS gagal:', error);
    document.body.insertAdjacentHTML('beforeend', `<div class="fatal-error">Aplikasi gagal dimuat: ${safeText(error.message)}</div>`);
  }
}

initialize();
