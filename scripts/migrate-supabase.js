import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { photoByFeature } from '../src/photo-map.js';

function readJson(relativePath) {
  return JSON.parse(readFileSync(new URL(relativePath, import.meta.url), 'utf8'));
}

const kuantan = readJson('../data/kuantan_regency.json');
const jondul = readJson('../data/jondul_lama.json');
const kembang = readJson('../data/kembang_sari.json');
const griya = readJson('../data/griya_padat_karya_3.json');
const umban = readJson('../data/umban_sari_permai.json');

const kuantanFeatures = kuantan.features.map((feature) => {
  const { jenis, nama } = feature.properties;
  const photo = photoByFeature[`${jenis}|${nama}`];
  const properties =
    feature.geometry.type === 'Point'
      ? { ...feature.properties, perumahan: 'Kuantan Regency' }
      : feature.properties;

  return {
    ...feature,
    properties: photo ? { ...properties, photo } : properties,
  };
});

const features = [
  ...kuantanFeatures,
  ...jondul.features,
  ...kembang.features,
  ...griya.features,
  ...umban.features,
];

const supabaseUrl =
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl) {
  throw new Error(
    'Set SUPABASE_URL atau VITE_SUPABASE_URL di .env.local.',
  );
}

if (!serviceRoleKey) {
  throw new Error(
    'Isi SUPABASE_SERVICE_ROLE_KEY di .env.local dengan Service role key atau secret key yang mempunyai role service_role.',
  );
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

const { data: insertedCount, error } = await supabase.rpc(
  'replace_survey_features',
  { p_features: features },
);

if (error) {
  throw new Error(`Migrasi gagal: ${error.message}`);
}

console.log(`Berhasil memigrasikan ${insertedCount} fitur ke Supabase.`);
