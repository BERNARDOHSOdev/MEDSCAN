# MEDSCAN

> **Saúde mais clara, cuidado mais organizado.**

![Prêmio](https://img.shields.io/badge/1%C2%BA%20LUGAR-CATEGORIA%20APP-F59E0B?style=flat-square)
![Mostra](https://img.shields.io/badge/13%C2%AA%20MOSTRA%20DE%20TECNOLOGIA-FUNEC%20RIACHO%20%7C%202026-1E40AF?style=flat-square)
![Status](https://img.shields.io/badge/STATUS-PROT%C3%93TIPO%20FUNCIONAL-2563EB?style=flat-square)

**🏆 1º lugar na Categoria APP da 13ª Mostra de Tecnologia da FUNEC Riacho — 24 de novembro de 2026**

O MEDSCAN é uma plataforma web responsiva para organizar informações de saúde, registrar cuidados do dia a dia e oferecer orientações iniciais por inteligência artificial. O projeto nasceu para a Mostra de Tecnologia de 2026 e continua em desenvolvimento.

**Acesse a demonstração:** [medscan-h9jq.onrender.com](https://medscan-h9jq.onrender.com)

> ⚠️ O MEDSCAN não realiza diagnóstico e não substitui consulta, exame ou conduta de profissionais de saúde. As orientações por IA são informativas e indicam quando procurar atendimento.

## 🏆 Reconhecimento

O MEDSCAN conquistou o **1º lugar na Categoria de Aplicativos (APP)** da **13ª Mostra de Tecnologia da FUNEC Riacho**, realizada em 24 de novembro de 2026 em Contagem (MG), com o tema *"Inovação e Conhecimento em Movimento"*.

<p align="center">
  <img src="output/premio/certificado-1o-lugar-mostra-tecnologia-2026.jpg" width="640" alt="Certificado de campeão: 1º lugar na Categoria APP da 13ª Mostra de Tecnologia da FUNEC Riacho, concedido ao projeto MedScan">
</p>

## 📌 Informações Gerais

| Informação | Detalhes |
| --- | --- |
| **Nome do projeto** | MEDSCAN |
| **Equipe** | MEDTECH |
| **Curso** | Técnico em Informática |
| **Instituição** | FUNEC Riacho |
| **Ano/Semestre** | 2026 |
| **Professor orientador** | Rangel |
| **Setor de aplicação** | Saúde, prevenção e organização do cuidado pessoal |
| **Resultado** | 🏆 1º lugar na Categoria APP da 13ª Mostra de Tecnologia (24/11/2026) |

## 🎯 Objetivo do Projeto

Desenvolver uma plataforma acessível pelo celular e computador que ajude pessoas a registrar sintomas, exames, medicamentos, consultas, vacinas, alergias, ciclo menstrual e medições de saúde em um só lugar. O sistema organiza esses dados para facilitar o acompanhamento pessoal e a preparação para conversas com profissionais de saúde.

## 👥 Público-Alvo

- Pessoas que desejam manter seu histórico de saúde organizado.
- Familiares e cuidadores que acompanham mais de uma pessoa.
- Usuários que precisam reunir sintomas, medicamentos, consultas e documentos antes de procurar atendimento.
- Estudantes e visitantes interessados em conhecer uma aplicação responsável de IA no contexto da saúde.

## 🧩 Problema a Ser Resolvido

Informações como sintomas, resultados de exames, horários de medicamentos, vacinas e consultas costumam ficar espalhadas entre papéis, mensagens e aplicativos diferentes. Na hora de buscar atendimento, pode ser difícil lembrar a ordem dos acontecimentos, explicar o que mudou ou encontrar um documento importante.

Além disso, muitas pessoas têm dúvidas ao ler termos de saúde e não sabem quais informações são importantes para relatar ao profissional. O MEDSCAN foi pensado para organizar esse percurso, sem substituir a avaliação clínica.

## 💡 Solução Proposta

O MEDSCAN reúne registros pessoais de saúde em uma interface simples e adaptada para celular e computador. A pessoa pode relatar o que sente, receber uma orientação inicial estruturada por IA, guardar esse conteúdo no prontuário, acompanhar a rotina de cuidados e levar tudo organizado para a consulta, em um resumo ou em um link temporário para o médico.

A ideia central é apoiar quatro etapas: **relatar, entender, organizar e consultar**.

```text
Pessoa registra informações
           ↓
MEDSCAN organiza o histórico e a rotina
           ↓
IA apresenta uma orientação inicial com limites claros
           ↓
Usuário revisa as informações antes de falar com um profissional
```

## 🌿 Funcionalidades do Sistema

### Início e conta

- Início com o próximo remédio e um painel de cartões que a pessoa escolhe e organiza.
- Cadastro em etapas e login; no site/PWA a sessão pode ficar salva no aparelho ("Manter conectado"), renovada a cada uso e encerrada após 7 dias sem uso, ao sair ou em "Sair em todos os aparelhos".
- Cadastro de familiares ou pessoas acompanhadas, cada uma com seus próprios registros.
- Instalação na tela inicial do celular (PWA), tema claro e escuro e layout adaptado para celular e computador.

### Orientação por IA

- Conversa com o assistente para relatar sintomas, com duração, intensidade e contexto adicional.
- Envio de imagem de exame ou documento para análise orientativa.
- Resposta em um cartão na própria conversa, com perguntas de acompanhamento feitas uma por vez, que atualizam a orientação.
- Página completa com a resposta principal, possíveis causas, o que fazer para aliviar, prevenção, sinais de atenção e quando buscar avaliação.
- Checagem de sinais de emergência na primeira mensagem, antes da IA, com indicação do SAMU (192).
- Uso da IA somente com o consentimento da pessoa e com limite diário de análises por conta.

### Medições e acompanhamento

- Registro manual de pressão arterial, frequência cardíaca, saturação de oxigênio, temperatura, peso, circunferência abdominal e glicemia, com histórico e gráficos.
- IMC com a faixa adequada para adultos, pessoas com 60 anos ou mais e crianças e adolescentes de 5 a 19 anos. Para gestantes, acompanha o ganho de peso. As fontes estão em [docs/IMC.md](docs/IMC.md).
- Ciclo menstrual e diário de sintomas.
- Resultados de exames com comparação entre datas.

### Rotina de cuidados

- Medicamentos por dia e horário, com confirmação de tomada.
- Calendário de consultas, com perguntas, documentos e orientações para o encontro.
- Alergias e carteira de vacinação com situação das doses.
- Central de notificações.

### Consulta e compartilhamento

- Prontuário digital com linha do tempo, filtros e busca.
- Modo consulta e resumo para salvar ou imprimir em PDF.
- Link temporário para o médico, de 1 hora a 7 dias, com escolha do que será mostrado, registro de acessos e opção de encerrar antes.
- Cartão de emergência que, quando ativado, pode ser aberto sem login.

### Privacidade

- Exportação dos dados, exclusão por categoria e exclusão da conta.

### Recursos que dependem de configuração no servidor

- **Meus exames:** galeria de PDFs e fotos, que exige um armazenamento privado. Veja [docs/ARQUIVOS-DE-EXAMES.md](docs/ARQUIVOS-DE-EXAMES.md).
- **Lembretes no aparelho:** notificações push, que exigem chaves VAPID.
- **Recuperação de senha:** exige um serviço de envio de e-mail.

## ✅ Requisitos Funcionais

- **RF01:** permitir cadastro, login e edição de perfil do usuário.
- **RF02:** permitir selecionar e cadastrar pessoas acompanhadas na mesma conta.
- **RF03:** permitir registrar e consultar informações de saúde, como sintomas, medicamentos, consultas, alergias, vacinas e medições.
- **RF04:** permitir enviar relatos em texto e imagens para receber orientação inicial por IA.
- **RF05:** salvar as análises e complementos no prontuário, organizados em uma linha do tempo.
- **RF06:** permitir buscar e filtrar registros no prontuário.
- **RF07:** permitir organizar medicamentos por dia e horário, registrando tomadas realizadas.
- **RF08:** permitir organizar consultas em calendário e registrar preparação para o atendimento.
- **RF09:** gerar um resumo de informações para consulta.
- **RF10:** calcular o IMC e compará-lo com a faixa adequada para a idade da pessoa.
- **RF11:** permitir compartilhar partes do prontuário por um link temporário e revogável.
- **RF12:** permitir exibir um cartão de emergência sem login, quando ativado pela pessoa.
- **RF13:** permitir exportar e excluir os próprios dados.

## 🛡️ Requisitos Não Funcionais

- O sistema deve funcionar em navegadores de computadores e celulares conectados à internet.
- A interface deve ser responsiva, legível e simples de utilizar.
- Áreas privadas devem exigir autenticação.
- Senhas devem ser armazenadas de forma protegida.
- Chaves de serviços externos devem ficar apenas no servidor, fora do código público.
- O sistema deve deixar claro que a IA oferece orientação, e não diagnóstico médico.
- Dados usados em demonstrações devem ser fictícios ou autorizados pelo usuário.

## 🛠️ Tecnologias Utilizadas

- **Linguagens:** JavaScript, HTML e CSS gerados pela plataforma web.
- **Interface:** React Native, Expo e React Native Web.
- **Back-end:** Node.js e Express.
- **Banco de dados:** MongoDB Atlas e Mongoose.
- **Autenticação:** JSON Web Token (JWT) e bcryptjs.
- **Recursos adicionais:** integração com provedores de IA, upload de imagens, geração de PDF, gráficos e notificações push.
- **Hospedagem:** Render.
- **Versionamento:** Git e GitHub.

## 📁 Estrutura do Projeto

```text
MEDSCAN/
├── medscan-app/          # Interface web responsiva construída com Expo
│   ├── src/
│   ├── assets/
│   └── package.json
├── medscan-api/          # API, autenticação, banco de dados e integração com IA
│   ├── src/
│   ├── scripts/
│   └── package.json
├── docs/                 # Faixas do IMC e armazenamento de exames
├── output/               # Materiais e documentação do projeto
├── README.md             # Apresentação do projeto
└── FEIRA.md              # Preparação da demonstração
```

## 🖥️ Protótipos e Telas

O protótipo funcional pode ser explorado no link abaixo, em computador ou celular:

- [Abrir MEDSCAN](https://medscan-h9jq.onrender.com)

Principais telas: boas-vindas e login, início, assistente por IA, prontuário, medicamentos, consultas, vacinação, alergias, exames, monitoramento, IMC, ciclo, diário de sintomas, modo consulta, link para o médico, cartão de emergência, notificações, privacidade e perfil.

## 🔐 Controle de Acesso

| Perfil | Permissões |
| --- | --- |
| **Usuário autenticado** | Gerencia seu perfil, pessoas acompanhadas e os registros vinculados à própria conta. |
| **Quem recebe um link do prontuário** | Vê somente as partes escolhidas pela pessoa, enquanto o link estiver válido. |
| **Visitante** | Pode acessar as telas públicas, criar uma conta e abrir um cartão de emergência ativado, se tiver o link. |

O protótipo não possui um painel administrativo clínico. O acompanhamento de familiares ocorre dentro da conta responsável e não representa compartilhamento automático com médicos ou outras contas. O link para o médico só existe quando a pessoa o cria.

## 📅 Cronograma do Projeto

| Etapa | Descrição | Responsável | Situação |
| --- | --- | --- | --- |
| 1 | Levantamento do problema e pesquisa sobre saúde e IA | Equipe MEDTECH | Concluída |
| 2 | Modelagem das funções e do fluxo de navegação | Equipe MEDTECH | Concluída |
| 3 | Desenvolvimento da interface, API e banco de dados | Equipe MEDTECH | Concluída |
| 4 | Testes de navegação, responsividade e integração | Equipe MEDTECH | Em andamento |
| 5 | Preparação e apresentação na Mostra de Tecnologia | Equipe MEDTECH | Concluída |
| 6 | Melhorias depois da Mostra | Equipe MEDTECH | Em andamento |

## 👨‍💻 Integrantes da Equipe

| Nome | Função | Responsabilidade |
| --- | --- | --- |
| Arthur Felipe | Equipe MEDTECH | Pesquisa, testes e apresentação do projeto. |
| Bernardo Henrique | Equipe MEDTECH | Desenvolvimento, integração e apresentação do projeto. |
| Guilherme Saymon | Equipe MEDTECH | Pesquisa, testes e apresentação do projeto. |
| Henrique Xavier | Equipe MEDTECH | Pesquisa, testes e apresentação do projeto. |
| Laura Massula | Equipe MEDTECH | Pesquisa e apresentação do projeto. |
| Pedro Henrique | Equipe MEDTECH | Desenvolvimento e documentação do projeto. |

> As responsabilidades são colaborativas e podem ser atualizadas pela equipe.

## ▶️ Como Executar o Projeto Localmente

O sistema possui duas partes: a interface e a API.

### 1. Preparar a API

```bash
cd medscan-api
npm install
```

Crie um arquivo `.env` com base em `.env.example` e configure as variáveis necessárias, como conexão com MongoDB, JWT e chaves de IA. **Nunca publique esse arquivo.**

```bash
npm run dev
```

Por padrão, a API fica disponível em `http://localhost:3000`.

### 2. Preparar a interface

```bash
cd medscan-app
npm install
```

Crie o arquivo `medscan-app/.env` com base em `.env.example`, apontando a interface para a API local:

```env
EXPO_PUBLIC_API_URL=http://localhost:3000/api
```

Depois, execute:

```bash
npm run web
```

### 3. Rodar os testes

Execute dentro de `medscan-api` e de `medscan-app`:

```bash
npm test
```

Para usar o MEDSCAN sem instalar nada, acesse a versão publicada no Render: [medscan-h9jq.onrender.com](https://medscan-h9jq.onrender.com).

## ⚠️ Limites e Cuidados

- O MEDSCAN é um protótipo educacional e não substitui profissionais de saúde.
- As respostas da IA podem estar incompletas ou incorretas e devem ser avaliadas com senso crítico.
- As faixas do IMC e os textos de orientação ainda precisam da revisão de um profissional de saúde.
- O IMC é uma triagem e não avalia sozinho a saúde de uma pessoa.
- O sistema ainda não realiza medição automática por sensores ou dispositivos vestíveis.
- Glicose e pressão arterial exigem instrumentos próprios de medição; não podem ser obtidas apenas pela interface ou por um sensor de frequência cardíaca.
- Para a demonstração, devem ser utilizados dados fictícios e sem informações pessoais de visitantes.

## 🚀 Próximos Passos

- Realizar testes de usabilidade com usuários.
- Revisar a clareza das orientações com profissionais da área da saúde.
- Ampliar recursos de privacidade e proteção de dados.
- Estudar a integração futura com sensores e dispositivos vestíveis.

## 📚 Referências

- Organização Mundial da Saúde. [Ethics and governance of AI for health](https://www.who.int/publications/i/item/9789240084759).
- Ministério da Saúde. [Guia para a organização da Vigilância Alimentar e Nutricional](https://bvsms.saude.gov.br/bvs/publicacoes/guia_organizacao_vigilancia_alimentar_nutricional.pdf).
- Organização Mundial da Saúde. [BMI-for-age (5-19 years)](https://www.who.int/tools/growth-reference-data-for-5to19-years/indicators/bmi-for-age).
- Brasil. [Lei Geral de Proteção de Dados Pessoais — LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm).

---

Desenvolvido pela **Equipe MEDTECH** para a Mostra de Tecnologia de 2026.
