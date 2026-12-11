create extension if not exists postgis;

create table if not exists public.survey_feature (
  id bigint generated always as identity primary key,
  feature_id text,
  perumahan text,
  jenis text not null
    check (jenis in ('Blok', 'Kawasan', 'Jalan', 'Drainase', 'Tong sampah', 'Pohon', 'Tempat masuk')),
  nama text not null,
  blok text,
  lokasi_blok text,
  kondisi text check (kondisi in ('Baik', 'Buruk') or kondisi is null),
  skor smallint check (skor in (0, 1) or skor is null),
  elevasi_m double precision,
  photo text,
  properties jsonb not null default '{}'::jsonb,
  geom geometry(Geometry, 4326) not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists survey_feature_feature_id_idx
  on public.survey_feature (feature_id)
  where feature_id is not null;
create index if not exists survey_feature_geom_gix
  on public.survey_feature using gist (geom);
create index if not exists survey_feature_kind_block_idx
  on public.survey_feature (perumahan, jenis, blok);

alter table public.survey_feature enable row level security;

drop policy if exists "Public can read survey features"
  on public.survey_feature;
create policy "Public can read survey features"
  on public.survey_feature
  for select
  to anon, authenticated
  using (true);

create or replace function public.get_survey_geojson()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'type', 'FeatureCollection',
    'name', 'kualitas_lingkungan_permukiman',
    'features', coalesce(
      jsonb_agg(
        jsonb_build_object(
          'type', 'Feature',
          'geometry', st_asgeojson(geom)::jsonb,
          'properties',
            case
              when photo is null then properties
              else properties || jsonb_build_object('photo', photo)
            end
        )
        order by id
      ),
      '[]'::jsonb
    )
  )
  from public.survey_feature;
$$;

create or replace function public.replace_survey_features(p_features jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  inserted_count integer;
begin
  truncate table public.survey_feature restart identity;

  insert into public.survey_feature (
    feature_id,
    perumahan,
    jenis,
    nama,
    blok,
    lokasi_blok,
    kondisi,
    skor,
    elevasi_m,
    photo,
    properties,
    geom
  )
  select
    coalesce(feature->>'id', feature->>'feature_id'),
    coalesce(feature_props.props->>'perumahan', feature_props.props->>'nama_perumahan'),
    feature_props.props->>'jenis',
    coalesce(feature_props.props->>'nama', ''),
    feature_props.props->>'blok',
    feature_props.props->>'lokasi_blok',
    feature_props.props->>'kondisi',
    case
      when feature_props.props->>'skor' ~ '^[0-9]+$'
      then (feature_props.props->>'skor')::smallint
      else null
    end,
    case
      when feature_props.props->>'elevasi_m' ~ '^-?[0-9]+([.][0-9]+)?$'
      then (feature_props.props->>'elevasi_m')::double precision
      else null
    end,
    feature_props.props->>'photo',
    feature_props.props,
    st_setsrid(st_geomfromgeojson(feature->>'geometry'), 4326)
  from jsonb_array_elements(p_features) as feature(feature)
  cross join lateral (
    select jsonb_extract_path(feature, 'properties') as props
  ) as feature_props
  where coalesce(feature_props.props->>'jenis', '') <> ''
    and feature ? 'geometry';

  get diagnostics inserted_count = row_count;
  return inserted_count;
end;
$$;

revoke all on function public.get_survey_geojson() from public, anon, authenticated;
grant execute on function public.get_survey_geojson() to anon, authenticated;

revoke all on function public.replace_survey_features(jsonb) from public, anon, authenticated;
grant execute on function public.replace_survey_features(jsonb) to service_role;
