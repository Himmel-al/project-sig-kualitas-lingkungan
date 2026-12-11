import kuantanRegencyData from '../data/kuantan_regency.json';
import jondulLamaData from '../data/jondul_lama.json';
import kembangSariData from '../data/kembang_sari.json';
import griyaPadatKaryaData from '../data/griya_padat_karya_3.json';
import umbanSariPermaiData from '../data/umban_sari_permai.json';
import { createClient } from '@supabase/supabase-js';
import { photoByFeature } from './photo-map.js';
import { applySyntheticEnvironmentalConditions } from './synthetic-road-data.js';

const LEGACY_HOUSING_NAME = 'Kuantan Regency';

export async function loadData() {
  const supabaseUrl = import.meta.env?.VITE_SUPABASE_URL;
  const supabaseAnonKey = import.meta.env?.VITE_SUPABASE_ANON_KEY;

  if (supabaseUrl && supabaseAnonKey) {
    const supabase = createClient(supabaseUrl, supabaseAnonKey);
    const { data, error } = await supabase.rpc('get_survey_geojson');

    if (error) {
      throw new Error(`Gagal memuat data Supabase: ${error.message}`);
    }

    if (data?.features) {
      return data;
    }
  }

  const kuantanFeatures = kuantanRegencyData.features.map((feature) => {
    const { jenis, nama } = feature.properties;
    const photo = photoByFeature[`${jenis}|${nama}`];
    const properties = { ...feature.properties, perumahan: LEGACY_HOUSING_NAME };
    return {
      ...feature,
      properties: photo ? { ...properties, photo } : properties,
    };
  });
  const addSettlementName = (features, perumahan) =>
    applySyntheticEnvironmentalConditions(
      features.map((feature) => ({
        ...feature,
        properties: { ...feature.properties, perumahan },
      })),
      perumahan,
    );

  return {
    type: 'FeatureCollection',
    name: 'kualitas_lingkungan_permukiman',
    features: [
      ...kuantanFeatures,
      ...addSettlementName(jondulLamaData.features, 'Jondul Lama'),
      ...addSettlementName(kembangSariData.features, 'Kembang Sari'),
      ...addSettlementName(griyaPadatKaryaData.features, 'Griya Padat Karya 3'),
      ...addSettlementName(umbanSariPermaiData.features, 'Umban Sari Permai'),
    ],
  };
}
