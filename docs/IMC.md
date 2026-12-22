# IMC: faixas e fontes

Regras em `medscan-app/src/utils/bmi.js`. O valor é arredondado para uma casa antes de classificar, para a faixa bater com o número da tela. É triagem, não diagnóstico. **Textos e faixas ainda precisam da revisão de um profissional de saúde.**

| Quem | Faixa adequada | Fonte |
| --- | --- | --- |
| 20 a 59 anos | 18,5 a 24,9 (sobrepeso 25; obesidade 30, 35 e 40) | Guia de Vigilância Alimentar e Nutricional na APS, Ministério da Saúde, quadro 26 |
| 60 anos ou mais | acima de 22 e abaixo de 27 | Mesmo guia, quadro 30 |
| 5 a 19 anos | escore-z de -2 a +1, por mês de idade e sexo | OMS 2007 (`bmiForAge.js`, gerado do arquivo oficial `bfawho2007`); classificação dos quadros 20 e 24 do guia |
| Gestante | sem IMC; ganho de peso até 13, 27 e 40 semanas pelo IMC de antes | Mesmo guia, quadros 8 e 9 |
| Menores de 5 anos | não calcula; indica a Caderneta da Criança | decisão do projeto |

- Guia: https://bvsms.saude.gov.br/bvs/publicacoes/guia_organizacao_vigilancia_alimentar_nutricional.pdf
- OMS: https://www.who.int/tools/growth-reference-data-for-5to19-years/indicators/bmi-for-age
- Cintura abaixo da metade da altura (só adultos, IMC abaixo de 35): NICE NG246, https://www.nice.org.uk/guidance/ng246

Decisões do projeto, sem número oficial por trás: a altura de criança vale por 6 meses e a medida da cintura também. Gêmeos e gestantes com menos de 20 anos não recebem comparação, porque a meta é individual.
