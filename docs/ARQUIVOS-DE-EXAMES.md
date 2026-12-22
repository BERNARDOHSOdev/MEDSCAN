# Meus exames: onde os arquivos ficam e como ligar

A página **Meus exames** guarda os PDFs e fotos de exames da pessoa e dos familiares. Ela só aparece quando o servidor tem um lugar permanente para os arquivos. Sem isso, "Exames" continua abrindo os resultados digitados, como antes.

## Por que não no Render nem no MongoDB

- O disco do Render grátis é apagado a cada atualização, reinício ou pausa do serviço.
- O MongoDB Atlas grátis tem 0,5 GB para todos os dados do app.

Por isso os arquivos vão para um bucket **privado** compatível com S3. O indicado é o Backblaze B2: os primeiros 10 GB são grátis e o cadastro não pede cartão. O Cloudflare R2 também tem 10 GB grátis, mas exige uma forma de pagamento para ativar.

## Ligar com o Backblaze B2

1. Crie a conta em <https://www.backblaze.com/sign-up/cloud-storage-v2>. Se aparecer a escolha de região, use **US East**. A região não pode ser trocada depois. Confirme o e-mail.
2. Em **B2 Cloud Storage > Buckets**, clique em **Create a Bucket**. O nome precisa ser único no mundo, por exemplo `medscan-exames-` seguido de alguns números. Deixe como **Private** e com **Object Lock** desligado, senão os exames não podem ser apagados.
3. Copie o **Endpoint** que aparece no bucket, parecido com `s3.us-east-005.backblazeb2.com`.
4. Em **Application Keys**, clique em **Add a New Application Key**, escolha só esse bucket e a permissão **Read and Write**. A chave principal (master) não funciona aqui.
5. Copie o **keyID** e o **applicationKey** (o segundo só aparece uma vez).
6. No Render, abra o serviço **medscan-api** (não o site) e, em **Environment**, adicione:

| Variável | Valor |
| --- | --- |
| `EXAM_S3_ENDPOINT` | o Endpoint do bucket |
| `EXAM_S3_BUCKET` | o nome do bucket |
| `EXAM_S3_KEY_ID` | o keyID |
| `EXAM_S3_KEY` | o applicationKey |

Nunca coloque essas chaves no site, no GitHub ou em variáveis `EXPO_PUBLIC`. Se uma chave vazar, apague a chave no Backblaze e crie outro.

`EXAM_QUOTA_MB` (opcional, padrão 300) é o espaço de cada conta.

## Regras de privacidade

- O bucket não é público. Todo arquivo passa pela API, que confere o dono antes de enviar.
- Antes do primeiro arquivo, a pessoa concorda com a guarda na nuvem, fora do Brasil. A data fica no perfil.
- Os arquivos não vão para a IA.
- O médico só vê arquivos quando a pessoa marca "Arquivos de exames" no link temporário, e só depois de se identificar.
- Apagar o exame, o familiar ou a conta apaga também os arquivos, de forma definitiva (o Backblaze guarda versões, e a API apaga cada uma). Em "Privacidade e dados" dá para baixar todos em um .zip.

## Escanear papel

Em **Adicionar exame > Escanear papel**, a foto vira uma página de PDF. O próprio aparelho acha a folha, corrige o ângulo, tira as sombras e junta até 10 páginas. Nenhuma foto sai do aparelho antes de **Guardar exame**, não há IA nem serviço externo, e o servidor recebe um PDF comum. Se a folha não aparece bem (papel branco em mesa branca, por exemplo), a pessoa arrasta os quatro cantos. O texto fica como imagem: não dá para copiar nem buscar dentro do PDF.

Código: `medscan-app/src/utils/scanImage.js` (imagem), `imagePdf.js` (PDF) e `src/components/ExamScanner.js` (tela).

## Limites

PDF de até 10 MB, ou até 10 fotos por exame (25 MB no total). As fotos são reduzidas no aparelho antes do envio.

## No computador de quem desenvolve

Use `EXAM_STORAGE=local` no `.env` da API: os arquivos ficam em `medscan-api/uploads/exames`. Não use em produção.
