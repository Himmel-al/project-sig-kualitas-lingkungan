import * as turf from '@turf/turf';

const SYNTHETIC_NEAR_BLOCK_RADIUS_METERS = 100;

export function applySyntheticRoadConditions(features, perumahan) {
  const jondulBlocks =
    perumahan === 'Jondul Lama'
      ? features.filter(
          (feature) =>
            feature.properties?.jenis === 'Blok'
            && ['Jondul - Blok FF', 'Jondul - Blok GG'].includes(feature.properties.nama),
        )
      : [];

  const jondulBadRoads = new Set(
    jondulBlocks.flatMap((block) => {
      const nearbyArea = turf.buffer(block, SYNTHETIC_NEAR_BLOCK_RADIUS_METERS, {
        units: 'meters',
      });

      return features
        .filter(
          (feature) =>
            feature.properties?.jenis === 'Jalan'
            && turf.booleanIntersects(feature, nearbyArea),
        )
        .map((feature) => feature.properties?.nama);
    }),
  );

  return features.map((feature) => {
    if (feature.properties?.jenis !== 'Jalan') {
      return feature;
    }

    const nearJondulPoorBlock =
      perumahan === 'Jondul Lama'
      && jondulBadRoads.has(feature.properties.nama);
    const kondisi = nearJondulPoorBlock ? 'Buruk' : 'Baik';

    return {
      ...feature,
      properties: {
        ...feature.properties,
        perumahan,
        kondisi,
        skor: kondisi === 'Baik' ? 1 : 0,
        lokasi_blok: feature.properties.lokasi_blok
          || (perumahan === 'Jondul Lama'
            ? 'Perumahan Jondul Lama'
            : `Perumahan ${perumahan}`),
      },
    };
  });
}
