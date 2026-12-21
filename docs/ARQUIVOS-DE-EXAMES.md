# Meus exames: onde os arquivos ficam e como ligar

A página **Meus exames** guarda os PDFs e fotos de exames da pessoa e dos familiares. Ela só aparece quando o servidor tem um lugar permanente para os arquivos. Sem isso, "Exames" continua abrindo os resultados digitados, como antes.

## Por que não no Render nem no MongoDB

- O disco do Render grátis é apagado a cada atualização, reinício ou pausa do serviço.
- O MongoDB Atlas grátis tem 0,5 GB para todos os dados do app.

Por isso os arquivos vão para um bucket **privado** compatível com S3. O indicado é o Cloudflare R2, com 10 GB por mês grátis.

## Ligar com o Cloudflare R2

1. Entre em <https://dash.cloudflare.com> e abra **Storage & databases > R2 > Overview**. Conclua a assinatura do R2 (há uma cota grátis; o que passar dela é cobrado).
2. Crie um bucket chamado `medscan-exames`. Não ative acesso público nem domínio `r2.dev`.
3. Na página do R2, em **Account Details**, clique em **Manage** ao lado de **API Tokens** e crie um token com a permissão **Object Read & Write**, limitado ao bucket `medscan-exames`.
4. Copie o **Access Key ID** e o **Secret Access Key** (o segredo só aparece uma vez).
5. No Render, abra o serviço **medscan-api** (não o site) e, em **Environment**, adicione:

| Variável | Valor |
| --- | --- |
| `R2_ENDPOINT` | `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` |
| `R2_BUCKET` | `medscan-exames` |
| `R2_ACCESS_KEY_ID` | o Access Key ID |
| `R2_SECRET_ACCESS_KEY` | o Secret Access Key |

Nunca coloque essas chaves no site, no GitHub ou em variáveis `EXPO_PUBLIC`. Se uma chave vazar, apague o token no Cloudflare e crie outro.

`EXAM_QUOTA_MB` (opcional, padrão 300) é o espaço de cada conta.

## Regras de privacidade

- O bucket não é público. Todo arquivo passa pela API, que confere o dono antes de enviar.
- Antes do primeiro arquivo, a pessoa concorda com a guarda na nuvem, possivelmente fora do Brasil. A data fica no perfil.
- Os arquivos não vão para a IA.
- O médico só vê arquivos quando a pessoa marca "Arquivos de exames" no link temporário, e só depois de se identificar.
- Apagar o exame, o familiar ou a conta apaga também os arquivos. Em "Privacidade e dados" dá para baixar todos em um .zip.

## Limites

PDF de até 10 MB, ou até 10 fotos por exame (25 MB no total). As fotos são reduzidas no aparelho antes do envio.

## No computador de quem desenvolve

Use `EXAM_STORAGE=local` no `.env` da API: os arquivos ficam em `medscan-api/uploads/exames`. Não use em produção.
