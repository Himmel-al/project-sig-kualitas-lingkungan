import {
  area,
  buffer,
  difference,
  featureCollection,
  intersect,
  union,
} from '@turf/turf';

const TYPES = ['Blok', 'Kawasan', 'Jalan', 'Drainase', 'Tong sampah', 'Pohon', 'Tempat masuk'];
const DEFAULT_WEIGHTS = { trash: 0.3, drain: 0.3, road: 0.25, tree: 0.15 };

function assignedFeatures(features, type, blockName) {
  return features.filter((feature) => feature.properties.jenis === type && feature.properties.blok === blockName);
}

function normalizedRatio(good, total) {
  return total ? good / total : 0;
}

function poorConditionRatio(features) {
  const observed = features.filter((feature) => ['Baik', 'Buruk'].includes(feature.properties.kondisi));
  if (!observed.length) return null;
  return normalizedRatio(observed.filter((feature) => feature.properties.kondisi === 'Buruk').length, observed.length);
}

function impactScore(poorRatio) {
  if (poorRatio === null) return null;
  if (poorRatio < 0.25) return 0;
  if (poorRatio <= 0.5) return 1;
  if (poorRatio <= 0.75) return 3;
  return 5;
}

function qualityScore(poorRatio) {
  const score = impactScore(poorRatio);
  return score === null ? null : 1 - score / 5;
}

function treeOrdinalScore(density, maxDensity) {
  if (density === null) return null;
  if (!maxDensity) return 1;
  const relativeDensity = density / maxDensity;
  if (relativeDensity <= 1 / 3) return 1;
  if (relativeDensity <= 2 / 3) return 2;
  return 3;
}

function classify(score) {
  if (score <= 1 / 3) return 'Rendah';
  if (score <= 2 / 3) return 'Sedang';
  return 'Tinggi';
}

export function calculateIKLP(data, weights = DEFAULT_WEIGHTS, bufferMeters = 50) {
  const features = data.features;
  const blocks = features.filter((feature) => feature.properties.jenis === 'Blok');
  const rawRows = blocks.map((block) => {
    const name = block.properties.nama;
    const trash = assignedFeatures(features, 'Tong sampah', name);
    const drains = assignedFeatures(features, 'Drainase', name);
    const trees = assignedFeatures(features, 'Pohon', name);
    const roads = assignedFeatures(features, 'Jalan', name);
    const goodBins = trash.filter((feature) => feature.properties.kondisi === 'Baik');
    let servedArea = 0;

    if (goodBins.length) {
      const binBuffers = goodBins
        .map((feature) => buffer(feature, bufferMeters, { units: 'meters', steps: 16 }))
        .filter(Boolean);
      if (binBuffers.length) {
        const mergedBuffers = binBuffers.reduce((merged, current) => (
          merged ? union(featureCollection([merged, current])) : current
        ), null);
        const covered = intersect(featureCollection([block, mergedBuffers]));
        if (covered) servedArea = area(covered);
      }
    }

    const blockArea = area(block);
    return {
      name,
      block,
      areaHa: blockArea / 10000,
      unservedRatio: blockArea ? Math.max(0, Math.min(1, 1 - servedArea / blockArea)) : null,
      drainBadRatio: poorConditionRatio(drains),
      treeDensity: blockArea ? trees.length / (blockArea / 10000) : null,
      roadBadRatio: poorConditionRatio(roads),
    };
  });

  const maxDensity = Math.max(0, ...rawRows.map((row) => row.treeDensity));
  const indicatorWeights = Object.fromEntries(
    Object.keys(DEFAULT_WEIGHTS).map((key) => [key, Math.max(0, Number(weights[key] ?? DEFAULT_WEIGHTS[key]) || 0)]),
  );
  const weightTotal = Object.values(indicatorWeights).reduce((total, value) => total + value, 0);
  if (!weightTotal) throw new Error('Minimal satu bobot indikator harus lebih besar dari nol.');

  const rows = rawRows.map((row) => {
    const treeScore = treeOrdinalScore(row.treeDensity, maxDensity);
    const indicators = {
      trashBadRatio: row.unservedRatio,
      drainBadRatio: row.drainBadRatio,
      treeScore,
      roadBadRatio: row.roadBadRatio,
      trash: qualityScore(row.unservedRatio),
      drain: qualityScore(row.drainBadRatio),
      tree: treeScore === null ? null : (treeScore - 1) / 2,
      road: qualityScore(row.roadBadRatio),
    };
    const availableWeightTotal = Object.entries(indicatorWeights).reduce(
      (total, [key, value]) => total + (indicators[key] === null ? 0 : value),
      0,
    );
    const effectiveWeights = Object.fromEntries(
      Object.entries(indicatorWeights).map(([key, value]) => [
        key,
        indicators[key] !== null && availableWeightTotal ? value / availableWeightTotal : 0,
      ]),
    );
    const score = availableWeightTotal
      ? Object.entries(effectiveWeights).reduce(
        (sum, [key, value]) => indicators[key] === null ? sum : sum + indicators[key] * value,
        0,
      )
      : null;
    return {
      ...row,
      indicators,
      effectiveWeights,
      score,
      className: score === null ? null : classify(score),
      unservedArea: row.unservedRatio === null ? null : row.areaHa * 10000 * row.unservedRatio,
    };
  }).sort((a, b) => {
    if (a.score === null) return b.score === null ? a.name.localeCompare(b.name) : 1;
    if (b.score === null) return -1;
    return b.score - a.score;
  });

  return {
    rows,
    blocks,
    weights: Object.fromEntries(Object.entries(indicatorWeights).map(([key, value]) => [key, value / weightTotal])),
  };
}

export function calculateServiceAreas(data, bufferMeters) {
  const bins = data.features.filter((feature) => (
    feature.properties.jenis === 'Tong sampah' && feature.properties.kondisi === 'Baik'
  ));
  const buffers = bins.map((feature) => buffer(feature, bufferMeters, { units: 'meters', steps: 16 })).filter(Boolean);
  const merged = buffers.reduce((result, current) => (
    result ? union(featureCollection([result, current])) : current
  ), null);
  const servedFeatures = merged ? [merged] : [];
  const unservedFeatures = [];
  const summaries = [];

  for (const block of data.features.filter((feature) => feature.properties.jenis === 'Blok')) {
    const covered = merged ? intersect(featureCollection([block, merged])) : null;
    const unserved = covered ? difference(featureCollection([block, covered])) : block;
    const blockArea = area(block);
    const coveredArea = covered ? area(covered) : 0;
    if (unserved) unservedFeatures.push(unserved);
    summaries.push({
      name: block.properties.nama,
      areaHa: blockArea / 10000,
      unservedHa: (unserved ? area(unserved) : blockArea) / 10000,
      unservedPercent: blockArea ? 100 * (blockArea - coveredArea) / blockArea : 0,
    });
  }
  return { merged, servedFeatures, unservedFeatures, summaries };
}

export function getHotspotFeatures(data) {
  const candidates = data.features.filter((feature) => (
    ['Drainase', 'Tong sampah'].includes(feature.properties.jenis) && feature.properties.kondisi === 'Buruk'
  ));
  const drains = candidates.filter((feature) => feature.properties.jenis === 'Drainase');
  const drainsWithElevation = drains.filter((feature) => (
    feature.properties.elevasi_m !== null && Number.isFinite(Number(feature.properties.elevasi_m))
  ));
  const meanElevation = drainsWithElevation.length
    ? drainsWithElevation.reduce((sum, feature) => sum + Number(feature.properties.elevasi_m), 0) / drainsWithElevation.length
    : null;
  return candidates.map((feature) => ({
    ...feature,
    properties: {
      ...feature.properties,
      prioritas_tinggi: feature.properties.jenis === 'Drainase' && meanElevation !== null
        && feature.properties.elevasi_m !== null && Number.isFinite(Number(feature.properties.elevasi_m))
        && Number(feature.properties.elevasi_m) < meanElevation,
    },
  }));
}

export function countByType(features) {
  return TYPES.map((type) => ({
    type,
    count: features.filter((feature) => feature.properties.jenis === type).length,
  }));
}
