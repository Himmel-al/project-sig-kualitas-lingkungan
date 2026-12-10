import kuantanRegencyData from '../data/kuantan_regency.json';
import jondulLamaData from '../data/jondul_lama.json';
import kembangSariData from '../data/kembang_sari.json';
import griyaPadatKaryaData from '../data/griya_padat_karya_3.json';
import umbanSariPermaiData from '../data/umban_sari_permai.json';

const LEGACY_HOUSING_NAME = 'Kuantan Regency';

const photoByFeature = {
  'Blok|Blok B': 'photos/photo-01.jpg',
  'Blok|Blok G': 'photos/photo-02.jpg',
  'Blok|Blok F': 'photos/photo-03.jpg',
  'Blok|Cluster royal B': 'photos/photo-04.jpg',
  'Blok|Blok H': 'photos/photo-05.jpg',
  'Drainase|Drainase 1': 'photos/photo-06.jpg',
  'Drainase|Drainase 2': 'photos/photo-07.jpg',
  'Drainase|Drainase 3': 'photos/photo-08.jpg',
  'Drainase|Drainase 4': 'photos/photo-09.jpg',
  'Drainase|Drainase 5': 'photos/photo-10.jpg',
  'Drainase|Drainase 6': 'photos/photo-11.jpg',
  'Drainase|Drainase 7': 'photos/photo-12.jpg',
  'Drainase|Drainase 8': 'photos/photo-13.jpg',
  'Drainase|Drainase 9': 'photos/photo-14.jpg',
  'Drainase|Drainase 10': 'photos/photo-15.jpg',
  'Drainase|Drainase 11': 'photos/photo-16.jpg',
  'Drainase|Drainase 12': 'photos/photo-17.jpg',
  'Drainase|Drainase 13': 'photos/photo-18.jpg',
  'Drainase|Drainase 14': 'photos/photo-19.jpg',
  'Drainase|Drainase 15': 'photos/photo-20.jpg',
  'Pohon|Pohon 1': 'photos/photo-21.jpg',
  'Pohon|Pohon 2': 'photos/photo-22.jpg',
  'Pohon|Pohon 3': 'photos/photo-23.jpg',
  'Pohon|Pohon 4': 'photos/photo-24.jpg',
  'Pohon|Pohon 5': 'photos/photo-25.jpg',
  'Pohon|Pohon 6': 'photos/photo-26.jpg',
  'Pohon|Pohon 7': 'photos/photo-27.jpg',
  'Pohon|Pohon 8': 'photos/photo-28.jpg',
  'Pohon|Pohon 9': 'photos/photo-29.jpg',
  'Pohon|Pohon 10': 'photos/photo-30.jpg',
  'Tong sampah|Tong sampah 1': 'photos/photo-31.jpg',
  'Tong sampah|Tong sampah 2': 'photos/photo-32.jpg',
  'Tong sampah|Tong sampah 3': 'photos/photo-33.jpg',
  'Tong sampah|Tong sampah 4': 'photos/photo-34.jpg',
  'Tong sampah|Tong sampah 5': 'photos/photo-35.jpg',
  'Tong sampah|Tong sampah 6': 'photos/photo-36.jpg',
  'Tong sampah|Tong sampah 7': 'photos/photo-37.jpg',
  'Tong sampah|Tong sampah 8': 'photos/photo-38.jpg',
  'Tong sampah|Tong sampah 9': 'photos/photo-39.jpg',
  'Tong sampah|Tong sampah 10': 'photos/photo-40.jpg',
};

export async function loadData() {
  const kuantanFeatures = kuantanRegencyData.features.map((feature) => {
    const { jenis, nama } = feature.properties;
    const photo = photoByFeature[`${jenis}|${nama}`];
    const properties = feature.geometry.type === 'Point'
      ? { ...feature.properties, perumahan: LEGACY_HOUSING_NAME }
      : feature.properties;
    return {
      ...feature,
      properties: photo ? { ...properties, photo } : properties,
    };
  });

  return {
    type: 'FeatureCollection',
    name: 'kualitas_lingkungan_permukiman',
    features: [
      ...kuantanFeatures,
      ...jondulLamaData.features,
      ...kembangSariData.features,
      ...griyaPadatKaryaData.features,
      ...umbanSariPermaiData.features,
    ],
  };
}
