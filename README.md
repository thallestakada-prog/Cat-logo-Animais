# CMTU Londrina — Vitrine de Adoção de Cães e Gatos com IA

Aplicação full-stack em **Next.js (App Router + TypeScript)** com identidade visual institucional da **CMTU Londrina (Companhia Municipal de Trânsito e Urbanização)**, integrada ao **Supabase** (PostgreSQL + Storage) e à **API do Google Gemini** para divulgação e gestão de **cães e gatos** disponíveis para adoção responsável.

## Funcionalidades

- **Vitrine Pública (`/`)**
  - Busca instantânea por nome, espécie ou localização e filtros horizontais por **Espécie** (`Todos`, `Cachorros`, `Gatos`), **Sexo**, **Porte** e **Local onde está** (populado dinamicamente com os locais cadastrados no banco).
  - Exibição padrão apenas de animais com `status = 'disponivel'`, com opção de alternar para visualizar cães já adotados com selo discreto.
  - Cards com foto quadrada (`1:1`), exibição suave de *"Aguardando um nome"* quando o campo `nome` está vazio, metadados com ícones minimalistas, modal de história completa e botão **"Quero Adotar"** com link direto para o WhatsApp e mensagem pré-preenchida.
- **Painel Administrativo (`/admin`)**
  - Autenticação simples por senha (`ADMIN_PASSWORD`) com sessão assinada em cookie `HttpOnly` (HMAC-SHA256).
  - **Upload Inteligente com IA (`/api/processar-animal`)**: ao enviar a foto, o backend executa **simultaneamente** no Gemini:
    1. **Tratamento Visual**: coloca o cão em um estúdio fotográfico claro e minimalista preservando fielmente anatomia, pelagem, manchas, cores e expressão originais.
    2. **Análise Biométrica Visual**: retorna JSON estruturado estimando o `peso_aproximado` (kg) e sugerindo o `porte` (`Pequeno`, `Médio` ou `Grande`).
  - Conferência lado a lado (foto original vs. tratada pela IA), botão para refazer o tratamento, cálculo automático do porte pelo peso (ajustável manualmente), sugestões rápidas de locais já cadastrados e botão **"Refinar texto com IA"** (`/api/refinar-historia`).
  - Gerenciamento completo abaixo do formulário: edição de dados, alteração rápida de localização, marcação como **Adotado** com um clique e exclusão (com limpeza da imagem no Supabase Storage).

---

## 1. Configurar o Supabase

1. Crie um projeto gratuito em [supabase.com](https://supabase.com).
2. No menu lateral, abra **SQL Editor** → **New query**.
3. Copie e execute todo o conteúdo do arquivo [`schema.sql`](./schema.sql).
   - Isso cria a tabela `public.caes`, os índices, a política de leitura pública (RLS) e o bucket público `fotos-caes` no Supabase Storage.
4. Em **Project Settings → API**, anote:
   - `Project URL` (`NEXT_PUBLIC_SUPABASE_URL`)
   - `anon public` (`NEXT_PUBLIC_SUPABASE_ANON_KEY`)
   - `service_role` (`SUPABASE_SERVICE_ROLE_KEY`)

---

## 2. Configurar Variáveis de Ambiente

Copie o arquivo de exemplo e preencha suas credenciais:

```bash
cp .env.example .env.local
```

Variáveis necessárias em `.env.local`:

| Variável | Descrição |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL do seu projeto Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Chave pública (`anon`) para leitura na vitrine |
| `SUPABASE_SERVICE_ROLE_KEY` | Chave privada (`service_role`) usada apenas no servidor para upload no Storage e escrita na tabela `caes` |
| `GEMINI_API_KEY` | Chave da API do Google Gemini (gere em [aistudio.google.com/apikey](https://aistudio.google.com/apikey)) |
| `ADMIN_PASSWORD` | Senha de acesso ao painel `/admin` |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | Número de WhatsApp apenas com dígitos, incluindo DDI + DDD (ex: `5511999999999`) |

> **Opcional:** caso queira sobrescrever os modelos padrão do Gemini (`gemini-2.5-flash-image` para tratamento visual e `gemini-2.5-flash` para análise biométrica e refino de texto), basta definir `GEMINI_IMAGE_MODEL` e/ou `GEMINI_TEXT_MODEL`.

---

## 3. Rodar Localmente

Requisitos: **Node.js 20+** e **npm**.

```bash
npm install
npm run dev
```

Acesse no navegador:

- Vitrine pública: `http://localhost:3000`
- Painel administrativo: `http://localhost:3000/admin`

---

## 4. Deploy na Vercel

1. Envie o repositório para o GitHub, GitLab ou Bitbucket.
2. Acesse [vercel.com/new](https://vercel.com/new) e importe o repositório.
3. Em **Environment Variables**, cadastre todas as variáveis listadas no `.env.example`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `GEMINI_API_KEY`
   - `ADMIN_PASSWORD`
   - `NEXT_PUBLIC_WHATSAPP_NUMBER`
4. Clique em **Deploy**.

> **Observações de produção na Vercel:**
> - O navegador redimensiona automaticamente fotos muito grandes antes do envio para respeitar o limite de payload das Serverless Functions da Vercel.
> - A rota `/api/processar-animal` define `maxDuration = 60` para comportar confortavelmente o processamento de imagem pela API do Gemini.
