# Fidelização Médica · Casos Fora de Norma

> **Idealizado por:** Tania Ramchandani · **com colaboração de:** Letícia Rigueira


Sistema web da equipe para tratar casos fora de norma ao vivo. Tudo o que uma pessoa faz aparece na hora para as outras.

- **Fila de casos (Kanban):** colunas Nova → Em tratativa → Aguardando consulta → Em pauta → Deliberado. Arraste o card ou use o seletor "Mover para". Para mover para *Deliberado* o sistema pede a deliberação. Tem busca, filtro por pauta e botão para baixar a planilha (.csv).
- **Ficha do caso:** todos os dados editáveis e o **histórico de tratativas** (cada registro com autor, data e hora). Mudanças de etapa, pauta, deliberação e edições entram no histórico sozinhas. Mostra quem mais está com a ficha aberta e avisa se alguém alterou o mesmo campo que você.
- **Evidências:** na ficha (e na reunião de pauta), o botão **Anexar evidência** envia PDF, imagem, Word ou Excel (até 25 MB) para uma pasta privada do Supabase. Só a equipe autorizada abre; cada anexo e remoção entra no histórico.
- **Reunião de pauta:** escolha a pauta e clique em **Conduzir reunião**. Quem abrir a tela acompanha o condutor caso a caso. Registre a deliberação e o sistema vai para o próximo caso. Também dá para salvar e manter pendente ou levar o caso para outra pauta.

Feito com Next.js (hospedado na Vercel) e Supabase (banco, login e tempo real).

---

## Como colocar no ar (uma vez só, uns 20 minutos)

### 1. Criar o banco no Supabase
1. Entre em **supabase.com**, crie uma conta e clique em **New project**. Escolha a região **South America (São Paulo)** e anote a senha do banco.
2. No projeto, abra **SQL Editor → New query**, cole o conteúdo de `supabase/schema.sql` e clique em **Run**.
3. Ainda no SQL Editor, numa nova query, cole o conteúdo de **`seed_casos.sql`** (o arquivo com os 14 casos da planilha, que vai **separado** deste projeto) e clique em **Run**.
4. Vá em **Authentication → Sign In / Providers** e **desligue** "Allow new users to sign up". Assim, só entra quem você cadastrar.
5. Vá em **Project Settings → API** (ou **Data API**) e copie dois valores:
   - **Project URL** (ex.: `https://abcd.supabase.co`)
   - a chave **anon public** (ou **publishable**)

### 2. Cadastrar a equipe
Para cada pessoa:
1. **Authentication → Users → Add user → Create new user**: e-mail + senha, com **Auto Confirm User** marcado.
2. Autorize o e-mail. No **SQL Editor**:
   ```sql
   insert into public.emails_autorizados (email) values ('pessoa@empresa.com.br');
   ```
   Outra opção: **Table Editor → emails_autorizados → Insert row**.

Mesmo com login, quem não estiver em `emails_autorizados` **não vê nenhum caso**. Para tirar o acesso de alguém, apague o e-mail dessa tabela (ou o usuário).

### 3. Publicar na Vercel
1. Coloque esta pasta num repositório **privado** no GitHub. No site do GitHub: *New repository → Private → "uploading an existing file"* e arraste o conteúdo da pasta.
2. Na Vercel: **Add New → Project → Import** o repositório. O framework (Next.js) é detectado sozinho.
3. Antes de clicar em Deploy, abra **Environment Variables** e crie:
   - `NEXT_PUBLIC_SUPABASE_URL` = a Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = a chave anon/publishable
4. Clique em **Deploy**. Pronto: o link `https://….vercel.app` já é o sistema.

> Se preferir, a Vercel tem integração com o Supabase (**Storage → Supabase**), que cria o banco e as variáveis sozinha. Os passos 1.2 a 1.4 e o 2 continuam valendo.

### 4. Acessos pelo próprio sistema (administradora)
Quem é **administradora** vê o menu **Acessos**. Lá dá para liberar e remover pessoas, tornar alguém administradora e criar ou trocar a senha de cada uma, sem abrir o Supabase.

Para o sistema conseguir **criar senhas**, coloque uma chave a mais na Vercel (uma vez só):
1. No Supabase: **Project Settings → API Keys → aba "Legacy API Keys" → service_role → Reveal** e copie a chave.
2. Na Vercel: **Settings → Environment Variables → Add**
   - Key: `SUPABASE_SERVICE_ROLE_KEY` (sem `NEXT_PUBLIC_`; essa chave nunca vai para o navegador)
   - Value: a chave copiada
3. Em **Deployments**, abra o último, clique em **⋯ → Redeploy**.

**Pedidos de acesso:** na tela de login há o link *"Não tenho acesso – solicitar"*. A pessoa informa nome, e-mail e área; o pedido aparece em **Acessos → Pedidos pendentes** (com um número laranja no menu) para a administradora **Aprovar** (já gera a senha) ou **Recusar**. Quem pede não vê nada do sistema até ser aprovado.

Sem essa chave, a tela Acessos continua liberando e removendo e-mails, mas o login (e-mail e senha) tem que ser criado no Supabase em **Authentication → Users**.

---

## Segurança
- A chave `SUPABASE_SERVICE_ROLE_KEY` dá acesso total ao banco: fica só na Vercel, nunca no código nem no GitHub.
- Dados de pacientes ficam só no banco do Supabase, protegidos por login e por regras de acesso (Row Level Security) que liberam apenas os e-mails autorizados.
- **Nunca** coloque `seed_casos.sql` nem planilhas com dados de pacientes no GitHub (o `.gitignore` já bloqueia `seed*.sql` e `.xlsx`).
- O site pede para não ser indexado por buscadores.

## Rodar no próprio computador (opcional)
```bash
npm install
cp .env.example .env.local   # preencha com a URL e a chave
npm run dev                  # abre em http://localhost:3000
```

## Base do SIGO e sugestões de casos
- Quem tem o perfil **sobe a base** (hoje: só a Izabela; perfil definido pela coluna importa_base em emails_autorizados) em **Base SIGO**: exportação .xlsx da tabela *Análise de SLA, por Beneficiário* do Power BI (Visão Usuários → linha 18 - Fidelização Médica Credenciamento). Lembrete automático para subir 3x ao dia (manhã a partir das 6h, tarde a partir das 12h, noite a partir das 18h).
- Regras (em `lib/base.ts`): procedimento com imunobiológica, tumores, quimioterapia, antineoplásica ou oncológica; agrupado por carteira; ignora quem já está na Fila de casos.
  - **Gerentes:** pop-up "Casos sugeridos" a partir do **D9**, com **Adicionar caso** já preenchido.
  - **Administradoras:** pop-up "Possíveis casos pendentes de atuação" a partir do **D12**, com **Notificar usuário** (mensagem padrão + mensagem opcional).
- Avisos recebidos aparecem em pop-up ao entrar e no sininho do topo.

## Banco de dados
`supabase/schema.sql` cria a base inicial. As mudanças seguintes (perfil de administradora, pedidos de acesso, Qtd. vidas/Sinistralidade e evidências) foram aplicadas como migrações no próprio projeto do Supabase e podem ser vistas em **Database → Migrations**.

## Estrutura
- `supabase/schema.sql`: tabelas, regras de acesso, histórico automático e tempo real
- `app/(sistema)/page.tsx`: fila Kanban
- `app/(sistema)/caso/[id]/page.tsx`: ficha do caso + histórico
- `app/(sistema)/caso/novo/page.tsx`: novo caso
- `app/(sistema)/pauta/page.tsx`: reunião de pauta ao vivo
- `lib/dados.ts`: leitura ao vivo e ações no banco
