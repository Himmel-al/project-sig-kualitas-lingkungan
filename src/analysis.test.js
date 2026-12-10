import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateIKLP } from './analysis.js';

function block(name, centerLongitude = 0) {
  const radius = 0.00005;
  return {
    type: 'Feature',
    properties: { jenis: 'Blok', nama: name },
    geometry: {
      type: 'Polygon',
      coordinates: [[
        [centerLongitude - radius, -radius],
        [centerLongitude + radius, -radius],
        [centerLongitude + radius, radius],
        [centerLongitude - radius, radius],
        [centerLongitude - radius, -radius],
      ]],
    },
  };
}

function surveyPoint(type, name, blockName, condition, longitude = 0) {
  return {
    type: 'Feature',
    properties: { jenis: type, nama: name, blok: blockName, kondisi: condition },
    geometry: { type: 'Point', coordinates: [longitude, 0] },
  };
}

function collection(features) {
  return { type: 'FeatureCollection', features };
}

test('uses the adjusted three-indicator default weights', () => {
  const result = calculateIKLP(collection([block('default-weights')]));

  assert.deepEqual(result.weights, { trash: 0.4, drain: 0.4, tree: 0.2 });
  assert.deepEqual(Object.keys(result.rows[0].indicators), [
    'trashBadRatio',
    'drainBadRatio',
    'treeScore',
    'trash',
    'drain',
    'tree',
  ]);
});

test('maps poor drainage percentages to inverted 0/1/3/5 quality scores', () => {
  const samples = [
    { name: 'none', bad: 0, total: 4, expected: 1 },
    { name: 'quarter', bad: 1, total: 4, expected: 0.8 },
    { name: 'half', bad: 2, total: 4, expected: 0.8 },
    { name: 'three-quarters', bad: 3, total: 4, expected: 0.4 },
    { name: 'above-three-quarters', bad: 4, total: 5, expected: 0 },
  ];
  const features = [];

  samples.forEach((sample, index) => {
    const longitude = index * 0.001;
    features.push(block(sample.name, longitude));
    for (let pointIndex = 0; pointIndex < sample.total; pointIndex += 1) {
      features.push(surveyPoint(
        'Drainase',
        `Drainase ${pointIndex}`,
        sample.name,
        pointIndex < sample.bad ? 'Buruk' : 'Baik',
        longitude,
      ));
    }
  });

  const result = calculateIKLP(collection(features), { trash: 0, drain: 1, tree: 0 });
  const scores = new Map(result.rows.map((row) => [row.name, row.score]));
  samples.forEach((sample) => assert.equal(scores.get(sample.name), sample.expected));
});

test('scores tree density in three equal relative intervals', () => {
  const features = [];
  const counts = [0, 1, 2, 4];
  counts.forEach((count, index) => {
    const name = `block-${count}`;
    const longitude = index * 0.001;
    features.push(block(name, longitude));
    for (let treeIndex = 0; treeIndex < count; treeIndex += 1) {
      features.push(surveyPoint('Pohon', `Pohon ${treeIndex}`, name, null, longitude));
    }
  });

  const result = calculateIKLP(collection(features), { trash: 0, drain: 0, tree: 1 });
  const treeScores = new Map(result.rows.map((row) => [row.name, row.indicators.treeScore]));
  assert.deepEqual([...treeScores.entries()].sort(), [
    ['block-0', 1],
    ['block-1', 1],
    ['block-2', 2],
    ['block-4', 3],
  ]);
});

test('renormalizes weights when an indicator has no observed status', () => {
  const features = [
    block('covered'),
    surveyPoint('Tong sampah', 'Tong sampah 1', 'covered', 'Baik'),
  ];
  const result = calculateIKLP(collection(features), { trash: 1, drain: 1, tree: 0 });
  const [row] = result.rows;

  assert.equal(row.indicators.drainBadRatio, null);
  assert.equal(row.indicators.trashBadRatio, 0);
  assert.equal(row.effectiveWeights.drain, 0);
  assert.equal(row.effectiveWeights.trash, 1);
  assert.equal(row.score, 1);
});

test('uses equal-interval quality class boundaries', () => {
  const features = [
    block('one-third'),
    surveyPoint('Drainase', 'Good drain', 'one-third', 'Baik'),
    block('two-thirds', 0.001),
    surveyPoint('Tong sampah', 'Good bin', 'two-thirds', 'Baik', 0.001),
    surveyPoint('Drainase', 'Bad drain', 'two-thirds', 'Buruk', 0.001),
  ];
  const result = calculateIKLP(collection(features), { trash: 1, drain: 0.5, tree: 0 });
  const oneThird = result.rows.find((row) => row.name === 'one-third');
  const twoThirds = calculateIKLP(
    collection(features.filter((feature) => feature.properties.jenis === 'Blok' && feature.properties.nama === 'two-thirds'
      || feature.properties.blok === 'two-thirds')),
    { trash: 2, drain: 1, tree: 0 },
  ).rows[0];

  assert.equal(oneThird.score, 1 / 3);
  assert.equal(oneThird.className, 'Rendah');
  assert.equal(twoThirds.score, 2 / 3);
  assert.equal(twoThirds.className, 'Sedang');
});
