# Publicar no Static Site medscan-app existente

No projeto **medscan**, abra o Static Site **MEDSCAN** (frontend medscan-app). Em Settings, configure:

| Campo | Valor |
| --- | --- |
| Root Directory | `medscan-app` |
| Build Command | `npm ci && npm run build:web` |
| Publish Directory | `dist` |

Em Environment, configure somente a URL pública do backend:

```dotenv
EXPO_PUBLIC_API_URL=https://medscan-api-f658.onrender.com/api
```

As chaves das IAs, MongoDB e JWT pertencem ao Environment do **medscan-api**, no projeto **My Project**. Nunca coloque esses segredos no Static Site ou em variáveis EXPO_PUBLIC.

Configure `JWT_SECRET` com um valor aleatório forte e igual em todas as instâncias: a API não inicia sem ele. O limite de autenticação usa contadores compartilhados no MongoDB, que precisa permitir criar um índice TTL na coleção `auth_rate_limits`; se o contador estiver indisponível, login e cadastro retornam 503. Se a API só receber conexões através de exatamente um proxy confiável, defina `TRUST_PROXY=1` para limitar por endereço do cliente; não ative essa opção se conexões diretas forem possíveis. O limite usa janelas fixas e depende dos relógios das instâncias estarem sincronizados.

Para ativar sessões web com cookie `HttpOnly`, configure na API `SESSION_ALLOWED_ORIGINS` com as origens HTTPS exatas do site (separadas por vírgula e sem barra final) e, no build do site, `EXPO_PUBLIC_COOKIE_AUTH=true`. API e site precisam usar HTTPS. A API aceita cookies apenas nas origens configuradas e exige cabeçalho próprio e origem autorizada em operações de escrita. Teste login, atualização da página, envio de formulário, visualização de anexo e saída em cada navegador: com site e API em domínios diferentes, bloqueio de cookies de terceiros pode impedir a sessão. Com a opção desligada (padrão), o site guarda a sessão no próprio navegador quando a pessoa marca "Manter conectado neste aparelho" (sem marcar, ela termina ao fechar o app). A sessão é renovada a cada abertura e expira após `JWT_EXPIRES_IN` sem uso (padrão 7d); "Sair em todos os aparelhos" no Perfil invalida todas as sessões salvas. Aplicativos nativos continuam usando token em memória.

Anexos criados antes da proteção de propriedade não têm a nova marca de autorização e deixam de estar acessíveis após a atualização. Para recuperá-los, primeiro confirme a origem e o proprietário de cada arquivo e prepare uma migração controlada; não atribua propriedade automaticamente a URLs antigas fornecidas por clientes.

Na API, `npm run audit:legacy-uploads` lista referências antigas, conflitos de proprietário e presença dos arquivos no disco local, sem modificar o banco nem os arquivos. Execute no ambiente que contém os uploads; o relatório contém identificadores de contas e deve ser tratado como dado privado. Mesmo uma referência sem conflito não comprova propriedade.

Em Redirects/Rewrites, adicione uma regra:

| Source | Destination | Action |
| --- | --- | --- |
| `/*` | `/index.html` | Rewrite |

A regra permite abrir ou atualizar `/login`, `/monitoramento` e outras páginas diretamente. Os arquivos existentes continuam sendo servidos normalmente pelo Render.

Em Headers, configure o tipo do manifesto de instalação:

| Request Path | Header Name | Header Value |
| --- | --- | --- |
| `/manifest.webmanifest` | `Content-Type` | `application/manifest+json` |

Após enviar o código ao GitHub e concluir o deploy, abra https://medscan-h9jq.onrender.com. Teste a página inicial, login, recarregamento de uma rota e envio de uma imagem de teste em um computador e em um celular.

O site possui manifesto e ícones para instalação pelo navegador. No Chrome/Edge, use a opção de instalar; no Safari do iPhone, Compartilhar → Adicionar à Tela de Início. Login, consultas ao banco e análises continuam exigindo internet. Nenhum dado de saúde ou resposta da API é armazenado por um service worker.

## Testar o build no notebook

Na pasta medscan-app, no PowerShell:

```powershell
$env:EXPO_PUBLIC_API_URL = 'https://medscan-api-f658.onrender.com/api'
npm run build:web
npm run preview:web
```

Essa variável vale somente no terminal atual e não altera o `.env` local. O build recusa URLs HTTP/localhost para impedir que o site público aponte para o computador de cada visitante.

O preview local serve os arquivos exportados; a regra de fallback das rotas diretas deve ser verificada no Render.

## Feira de ciências: manter a API pronta

O Static Site fica sempre disponível. A API `medscan-api` no plano gratuito do Render entra em pausa depois de 15 minutos sem requisições e pode levar cerca de um minuto para voltar. Nos dias da feira, use um monitor externo, como UptimeRobot, para fazer uma requisição a cada 10 minutos para uma rota simples de saúde da API:

```text
https://medscan-api-f658.onrender.com/health
```

Ative o monitor na véspera ou pouco antes de a feira começar e desative-o quando terminar. Manter a API acordada o mês inteiro consome quase todas as 750 horas gratuitas mensais do Render; por isso o monitor deve ficar ativo somente nos dias do evento.

Antes de criar o monitor, confirme que a rota `/health` responde `200 OK`. Não use `/robots.txt`, pois o Render trata esse caminho de forma especial quando uma instância gratuita está pausada.

## Lembretes no celular (Web Push)

Os lembretes de remédio e de consulta ficam desligados até a **API** (medscan-api) ter estas três variáveis em Environment. O Static Site não precisa de nenhuma mudança: o site busca a chave pública na própria API.

```dotenv
VAPID_PUBLIC_KEY=<chave pública>
VAPID_PRIVATE_KEY=<chave privada>
VAPID_SUBJECT=mailto:<e-mail de contato>
```

Para gerar um par novo: na pasta `medscan-api`, rode `npx web-push generate-vapid-keys`. Guarde a chave privada só no Render. Trocar as chaves desconecta todos os aparelhos, que precisam ativar os lembretes de novo em Perfil › Notificações.

Sem essas variáveis o app funciona como antes e o painel mostra "Indisponível no momento". Para desligar só o agendador (sem tirar as chaves), defina `PUSH_SCHEDULER=off`. Os horários são calculados no fuso `America/Sao_Paulo`. O `public/sw.js` só recebe notificações e não guarda cache de páginas.
