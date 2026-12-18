-- =============================================================================
-- Schema SQL — Vitrine de Adoção de Cães e Gatos (Supabase / PostgreSQL)
-- Execute este script completo no SQL Editor do seu projeto Supabase.
-- O script é idempotente: pode ser executado novamente com segurança.
-- =============================================================================

-- Extensão necessária para gen_random_uuid() (já ativa por padrão no Supabase)
create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. Tabela principal: public.caes (armazena cães e gatos para adoção)
-- -----------------------------------------------------------------------------
create table if not exists public.caes (
  id uuid primary key default gen_random_uuid(),
  especie text not null default 'Cachorro' check (especie in ('Cachorro', 'Gato')),
  nome text,
  sexo text not null check (sexo in ('Macho', 'Fêmea')),
  idade text not null,
  peso_aproximado numeric not null check (peso_aproximado > 0),
  porte text not null check (porte in ('Pequeno', 'Médio', 'Grande')),
  localizacao text not null,
  historia text not null,
  foto_url text not null,
  status text not null default 'disponivel' check (status in ('disponivel', 'adotado')),
  created_at timestamp with time zone not null default now()
);

-- Migração idempotente para bases já criadas anteriormente (marca registros existentes como 'Cachorro')
alter table public.caes
  add column if not exists especie text not null default 'Cachorro';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'caes_especie_check'
      and conrelid = 'public.caes'::regclass
  ) then
    alter table public.caes
      add constraint caes_especie_check check (especie in ('Cachorro', 'Gato'));
  end if;
end $$;

comment on table public.caes is 'Cadastro de cães e gatos disponíveis e adotados na vitrine de adoção.';
comment on column public.caes.especie is 'Espécie do animal: Cachorro ou Gato (padrão Cachorro).';
comment on column public.caes.nome is 'Nome do animal (opcional; quando nulo ou vazio a vitrine exibe "Aguardando um nome").';
comment on column public.caes.peso_aproximado is 'Peso aproximado em quilogramas (kg).';
comment on column public.caes.porte is 'Porte do animal: Pequeno, Médio ou Grande.';
comment on column public.caes.localizacao is 'Local atual onde o animal se encontra (ex: Abrigo Municipal, Feira Viva o Centro, Lar Temporário).';
comment on column public.caes.foto_url is 'URL pública da fotografia tratada salva no bucket fotos-caes.';

-- Índices para acelerar filtros e ordenação na vitrine
create index if not exists idx_caes_especie on public.caes (especie);
create index if not exists idx_caes_status on public.caes (status);
create index if not exists idx_caes_porte on public.caes (porte);
create index if not exists idx_caes_sexo on public.caes (sexo);
create index if not exists idx_caes_localizacao on public.caes (localizacao);
create index if not exists idx_caes_created_at on public.caes (created_at desc);

-- -----------------------------------------------------------------------------
-- 2. Permissões (GRANT) e Segurança em Nível de Linha (RLS) para public.caes
-- Leitura pública liberada para a vitrine; escrita restrita ao servidor via
-- SUPABASE_SERVICE_ROLE_KEY (que ignora RLS com segurança no backend).
-- -----------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;
grant select on table public.caes to anon, authenticated;
grant all on table public.caes to service_role;

alter table public.caes enable row level security;

drop policy if exists "Leitura pública de cães" on public.caes;
create policy "Leitura pública de cães"
  on public.caes
  for select
  to anon, authenticated
  using (true);

-- -----------------------------------------------------------------------------
-- 3. Bucket de armazenamento público: fotos-caes
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'fotos-caes',
  'fotos-caes',
  true,
  10485760, -- 10 MB por imagem
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Política de leitura pública para os objetos do bucket fotos-caes
drop policy if exists "Leitura pública das fotos de cães" on storage.objects;
create policy "Leitura pública das fotos de cães"
  on storage.objects
  for select
  to public
  using (bucket_id = 'fotos-caes');

-- -----------------------------------------------------------------------------
-- 4. Tabela de Adoções e Dados do Adotante: public.adocoes (uso restrito /admin)
-- RLS ativado SEM políticas públicas para proteger dados pessoais (LGPD).
-- Acesso exclusivo pelo backend autenticado via SUPABASE_SERVICE_ROLE_KEY.
-- -----------------------------------------------------------------------------
create table if not exists public.adocoes (
  id uuid primary key default gen_random_uuid(),
  cao_id uuid not null unique references public.caes(id) on delete cascade,
  data_adocao date not null default current_date,
  adotante_nome text not null,
  adotante_cpf text not null,
  adotante_rg text,
  adotante_telefone text not null,
  adotante_email text,
  adotante_endereco text not null,
  adotante_bairro text,
  adotante_cidade text not null default 'Londrina - PR',
  local_adocao text,
  observacoes text,
  termo_url text,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

alter table public.adocoes
  add column if not exists termo_url text;

create index if not exists idx_adocoes_data on public.adocoes (data_adocao desc);
create index if not exists idx_adocoes_cpf on public.adocoes (adotante_cpf);

alter table public.adocoes enable row level security;
grant all on table public.adocoes to service_role;
