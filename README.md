# Ponto Fiscal

Controle de ponto e jornada do **Setor Fiscal**. Cada colaborador registra as próprias batidas pelo celular ou computador, e o administrador acompanha horas, escalas, atestados, tarefas, avisos e o desempenho da equipe.

> **Controle interno do setor.** O app serve para a equipe ter noção das próprias horas, do banco de horas e da escala, e para a gestão se comunicar com o setor. **Não é o ponto oficial:** os valores que valem para a folha são os do RH. O aviso aparece na tela de login, no espelho e nos arquivos PDF e Excel exportados.

O app usa o horário de **Manaus (UTC−4)** em todas as datas e batidas. O dia do app é o de Manaus, mesmo que o aparelho esteja em outro fuso.

- **App publicado:** https://horastrabalhas.lovable.app
- **Editor no Lovable:** https://lovable.dev/projects/46d6cc22-6086-4e9d-b073-54c0a3c453d4

---

## Sumário

1. [Quem usa e o que cada um vê](#quem-usa-e-o-que-cada-um-vê)
2. [Cadastro e acesso](#cadastro-e-acesso)
3. [Registro de ponto](#registro-de-ponto)
4. [Jornada, escalas e plantões](#jornada-escalas-e-plantões)
5. [Espelho de ponto e exportações](#espelho-de-ponto-e-exportações)
6. [Cálculo das horas](#cálculo-das-horas)
7. [Início (painel)](#início-painel)
8. [Ranking](#ranking)
9. [Tarefas e premiações](#tarefas-e-premiações)
10. [Mural de avisos](#mural-de-avisos)
11. [Atestados](#atestados)
12. [Painel do administrador](#painel-do-administrador)
13. [Aparência: tema e cores](#aparência-tema-e-cores)
14. [Segurança: o que o banco garante](#segurança-o-que-o-banco-garante)
15. [Tecnologia](#tecnologia)
16. [Rodar no computador](#rodar-no-computador)
17. [Testes](#testes)
18. [Banco de dados e migrations](#banco-de-dados-e-migrations)
19. [Estrutura de pastas](#estrutura-de-pastas)

---

## Quem usa e o que cada um vê

O app tem dois papéis:

| Papel | Abas |
|---|---|
| **Colaborador** | Início, Registrar, Espelho de Ponto, Tarefas, Ranking |
| **Administrador** | As mesmas abas, mais **Administração** |

Cada pessoa também tem uma **função** (setor): *Assistente Administrativo*, *Analista Fiscal* ou *Gestor(a) / Supervisor(a)*.
Quem tem a função **Gestor(a) / Supervisor(a)**, com cadastro aprovado e acesso ativo, recebe **automaticamente todos os acessos do administrador**. Se a pessoa trocar de função, for desativada ou recusada, perde esses acessos.

A aba aberta fica no endereço da página (por exemplo `?aba=ranking`). Assim ela continua aberta depois de recarregar a página ou trocar de janela, e dá para mandar o link de uma aba específica.

Toda conta nova entra como **colaborador**. Só um administrador dá acesso de administrador a outra pessoa: pelo botão de escudo em Colaboradores ou colocando a pessoa na função Gestor(a) / Supervisor(a).

## Cadastro e acesso

- **Login** com e-mail e senha.
- **Cadastro** com nome, e-mail, senha (mínimo de 6 caracteres) e setor: *Assistente Administrativo* ou *Analista Fiscal*. A função Gestor(a) / Supervisor(a) não aparece no cadastro: só um administrador a atribui.
- **Aprovação:** quem se cadastra fica **pendente** e não acessa nada, nem os avisos do mural, até o administrador aprovar a conta. O administrador também pode recusar uma conta.
- **Desativar:** bloqueia o acesso e **mantém o histórico**. É o caminho indicado quando alguém sai da empresa.
- **Apagar:** remove de vez o login e todos os dados da pessoa (veja [Painel do administrador](#painel-do-administrador)).
- **Esqueci minha senha:** envia um link de redefinição por e-mail.

## Registro de ponto

Fica na aba **Registrar**.

### Batidas progressivas
- **Dia útil:** 4 batidas, nesta ordem: Entrada 1 → Saída 1 (almoço) → Entrada 2 → Saída 2.
- **Sábado:** também 4 batidas (escala 5x2), com o intervalo descontado como nos dias úteis. Quem tem escala segue o número de batidas do modelo do dia.
- O botão **"Registrar agora"** grava a próxima batida com o horário atual de Manaus.
- As batidas precisam seguir a ordem: não dá para pular a Saída 1 e registrar a Entrada 2.
- O **horário de cada batida vem do servidor**. Mudar o relógio do celular não altera o ponto.

### Correção de batidas
- O colaborador pode corrigir uma batida por alguns minutos depois de salvá-la. O padrão é **15 minutos**, e o administrador ajusta esse prazo em Configurações.
- Depois desse prazo, só o administrador corrige.
- O colaborador só registra o **dia de hoje**. Dias passados e futuros são lançados pelo administrador.
- **Pedido de ajuste:** num dia que o colaborador não pode mais alterar, o botão **Pedir ajuste deste dia** envia os horários corretos e o motivo. A gestão aprova (o ponto é corrigido na hora) ou recusa com uma resposta, na aba **Ajustes**. O colaborador acompanha o andamento no próprio dia e pode cancelar enquanto está pendente.
- **Histórico:** o botão de relógio no dia mostra quem criou, alterou ou apagou o registro, quando, e o que mudou (ex.: "Saída 1: 12:00 → 12:30"). O histórico é gravado pelo banco e ninguém consegue editá-lo.

### Lembretes e app instalado
- Em **Registrar Ponto**, **Ativar lembretes** avisa 5 minutos depois do horário da escala se a batida ainda não foi registrada.
- Os lembretes funcionam com o app aberto ou em segundo plano. Com o app totalmente fechado, os lembretes de batida não chegam.
- **Notificações da gestão** (botão **Ligar**, no Registrar) chegam mesmo com o app fechado: aviso novo no mural, mudança na sua escala e resposta aos seus pedidos de folga ou troca. A gestão recebe os pedidos novos. No iPhone, só funciona com o app instalado na tela inicial (iOS 16.4 ou mais novo).
  - Quem envia é a função `enviar-push` (em `supabase/functions/`). As chaves de envio são criadas por ela mesma no primeiro uso e ficam numa tabela que só o servidor lê: não é preciso configurar nada.
  - A notificação é um extra. O registro oficial da comunicação continua sendo o aviso no mural.
- O app pode ser **instalado** na tela inicial (botão **Instalar app** no Android/Chrome; no iPhone, Compartilhar → Adicionar à Tela de Início).
- Sem internet, aparece um aviso: o ponto precisa de conexão para registrar as batidas.

### Tipo do dia
| Tipo | Quem lança |
|---|---|
| Dia útil / Sábado | Automático, pela data |
| Feriado, Feriado trabalhado (adicional de 100%), Atestado, Férias, Compensação | **Só o administrador** |

O colaborador vê o tipo do dia, mas não pode mudá-lo. O banco também recusa a mudança, mesmo que alguém tente gravar direto pela API.

### O que aparece na tela
- Horas trabalhadas no dia, a meta do dia e o saldo, positivo (extras) ou negativo.
- O **saldo parcial** conta só os períodos já encerrados, sem o tempo em andamento.
- **Jornada semanal:** barra de progresso com quanto falta para a meta da semana. Para quem tem escala, a meta vem da escala.
- **Minha escala:** os próximos 14 dias da escala do colaborador, com folgas, plantões e ajustes. Só aparece para quem tem escala cadastrada.
- **Registros do período:** lista dos dias do período de folha, com total, dias trabalhados, média diária e feriados/atestados.
- **Folga pela escala:** se o colaborador abrir um dia de folga, o app avisa que as horas desse dia contam como extra.
- No **domingo** o registro fica bloqueado, a menos que a escala diga que a pessoa trabalha nesse dia.

## Jornada, escalas e plantões

### Regra geral (sem escala)
Quem não tem escala segue a jornada configurada pelo administrador. Com a migração 0028, ela acompanha o **fim da escala 6x1**:
- **Até 15/12/2026:** 44h por semana, com 4h no sábado. Dia útil: (44h − 4h) ÷ 5 = 8h.
- **A partir de 16/12/2026:** **42h por semana, de segunda a sexta (8h24 por dia), sábado de folga**. A nova regra garante dois dias de descanso, e no primeiro ano as 42h podem ser distribuídas em cinco dias de 8h24.
- Cada dia usa a jornada que valia **naquela data**: os meses antigos e o banco de horas deles não mudam.
- **Compensação de sábado:** o colaborador não trabalha no sábado e cumpre a jornada da semana de segunda a sexta (44h ÷ 5 = 8h48 até 15/12/2026; 42h ÷ 5 = 8h24 depois). O administrador liga e desliga isso por colaborador.
- Em **Configurações → Jornada da regra geral**, o administrador muda as horas e escolhe **a partir de quando** valem. Exemplo: 40h a partir de 16/12/2027, próxima etapa prevista. Pode cadastrar antes da data: a meta da semana e o DSR só mudam quando ela chegar. A tela lista as jornadas anteriores.

### Escalas (modelos)
O administrador cria **modelos de escala**: para cada dia da semana, se a pessoa trabalha e em quais horários. Já vêm dois modelos prontos:

| Modelo | Dias | Horários | Semana |
|---|---|---|---|
| **Opção 1** · Segunda a sexta | seg–sex | 08:00–12:00 / 13:36–18:00 (8h24) | 42h |
| **Opção 2** · Terça a sábado | ter–sáb, folga na segunda | 08:00–12:00 / 13:36–18:00 (8h24) | 42h |

Cada modelo pode ter dias com 4 batidas (com almoço) ou 2 batidas (sem almoço).

### De onde vem a jornada de um dia
Para cada colaborador e cada data, o app escolhe a jornada nesta ordem de prioridade:

1. **Ajuste do dia:** uma exceção pontual, como uma folga extra ou um horário diferente.
2. **Plantão da semana:** a semana inteira (segunda a domingo) segue o modelo de plantão.
3. **Escala padrão** do colaborador (por exemplo, a Opção 1).
4. **Regra geral** (42h desde 16/12/2026; 44h antes), para quem não tem escala.

### Plantão de sábado
Funciona como a planilha "Escala de plantão (sábado)":
- Uma grade com os colaboradores nas linhas e os sábados do mês nas colunas.
- Marcar **SIM** faz a semana inteira seguir o modelo de plantão (padrão: Opção 2). A pessoa trabalha no sábado e folga na segunda da mesma semana.
- **NÃO** volta para a escala padrão do colaborador.
- **ESCALA** aparece para quem já trabalha aos sábados pela escala padrão.

Trabalhar num dia de folga não é bloqueado: as horas contam como **extra**.

### Minha escala
No Registrar, o quadro **Minha escala** mostra os próximos 14 dias. Ele aparece sempre: sem escala cadastrada, avisa que vale a jornada geral; se a busca falhar, mostra o erro em vez de sumir.

### Pedidos de folga e troca
- No Registrar, **Pedir folga ou troca**:
  - **Folga:** escolhe o dia e o motivo.
  - **Troca com colega:** escolhe o seu dia que o colega assume e, se combinado, o dia do colega que você assume em troca.
- O colega da troca vê o pedido no Registrar. A gestão recebe na aba **Escalas** (com um número na aba) e aprova ou recusa, com uma resposta opcional.
- **Ao aprovar, a escala muda sozinha:** o banco grava os ajustes dos dias (folga para um, o mesmo horário para o outro) e o aviso automático avisa os dois no mural.
- Só dá para pedir dias de hoje em diante. Um pedido aberto por dia; para mudar, cancele e peça de novo.

### Escala da equipe
No **Início**, logo abaixo dos números do período, **Escala da equipe** mostra para todos um sábado por vez: botões com as datas das próximas 6 semanas, o próximo sábado já aberto, quantas pessoas estão escaladas e os nomes (o seu em destaque). Conta só quem foi escalado de verdade: quem não tem escala cadastrada e só trabalharia pela regra geral fica de fora. Com a migração 0027 aplicada aparece o filtro **Todos / Analistas / Assistentes / Gestão**: o quadro abre na função de quem está vendo (assistente vê os assistentes, analista vê os analistas; a gestão abre em Todos), e **Todos** fica a um toque para combinar trocas. Embaixo, as folgas e trocas dos próximos 7 dias (até 5 linhas, com **ver todas**). Mostra só o nome e se a pessoa trabalha: nada de horários de batida ou saldo.

## Espelho de ponto e exportações

A aba **Espelho de Ponto** mostra, dia a dia do período de folha:
- data, tipo do dia, as 4 batidas, horas trabalhadas, saldo do dia e justificativa ou observação;
- "Folga" nos dias de folga pela escala e "Sem registro" nos dias em que faltou ponto;
- os totais do período: trabalhado, esperado, saldo, hora normal, DSR previsto, hora extra 50%, feriado trabalhado e hora compensada;
- o **banco de horas** como no espelho do RH: **saldo anterior** (acumulado desde o início da contagem), **saldo do período** e **saldo atual**.

### Início da contagem
- As horas contam a partir da **criação da conta**. Os dias anteriores aparecem como "Antes do início" e não entram em saldo, banco de horas nem ranking.
- O administrador pode mudar essa data em **Colaboradores → Editar → Início da contagem das horas**.
- No mesmo lugar fica o **saldo inicial do banco de horas** (ex.: -25:29), para quem já tinha saldo no RH antes de usar o app.

### Banco de horas de um mês para o outro
- O **saldo do período** zera a cada folha. O **banco de horas** acumula: saldo anterior + saldo do período = saldo atual, que vira o saldo anterior do mês seguinte.
- O banco é recalculado no servidor desde o início da contagem, então uma correção num dia antigo já aparece nos meses seguintes.
- **Acertos do banco** (Colaboradores → Editar): quando o RH paga horas extras ou zera o banco, o administrador lança:
  - **Lançar horas**: soma ou tira horas numa data (ex.: -12:30, extras pagas);
  - **Definir saldo**: no fim daquele dia o saldo passa a ser exatamente o valor (ex.: 00:00 para zerar); o que veio antes deixa de contar.
- O colaborador vê os acertos do período no espelho, com o motivo. Só a gestão lança ou apaga, e acerto não se edita: apaga e lança de novo.

### Conferir com o espelho do RH
- Em **Espelho de Ponto → Conferir com o RH**, o colaborador tira uma **foto do espelho** que o RH entrega. A IA do Lovable Cloud lê as datas, batidas, totais e o banco de horas.
- Antes de salvar, a pessoa **confere e corrige** o que foi lido. Também dá para **digitar à mão**, sem foto.
- A foto **não fica guardada**: só os números revisados.
- O app mostra quantos dias conferem, os que estão **diferentes**, os que só existem no app ou só no RH, e compara saldo anterior, saldo atual, hora normal, extra e compensada. Diferenças de até 5 minutos são ignoradas (arredondamento do relógio).
- A leitura por IA tem custo de uso no Lovable Cloud e precisa da função `ler-espelho` publicada (fica em `supabase/functions/`).

**Downloads:**
- **PDF** do espelho, com campos para a assinatura do colaborador e do responsável.
- **Excel (.xlsx)** do espelho.

O administrador também gera, em **Relatórios**:
- o **relatório geral em PDF**, com um resumo de todos os colaboradores;
- o **espelho de todos**, em PDF ou Excel, com uma aba por colaborador e incluindo ranking, tarefas e premiações.

As bibliotecas de PDF e Excel só são baixadas quando alguém exporta, para o app abrir mais rápido.

### Período de folha
O período segue o **fechamento** configurado pelo administrador em **Configurações → Fechamento da folha**:
- **padrão**: num dia fixo (de 1 a 28), por exemplo de 21/11 a 20/12, ou no último dia do mês (em fevereiro, no dia 28);
- **mês específico**: quando o RH fecha a folha de um mês numa data diferente, o administrador define a data só daquele mês (ex.: folha de novembro fecha em 20/11). O mês seguinte começa no dia depois, então nenhum dia fica de fora nem conta duas vezes. O app não deixa salvar uma data que inverta um período.

## Cálculo das horas

- **Horas trabalhadas:** (Saída 1 − Entrada 1) + (Saída 2 − Entrada 2).
  - Com as 4 batidas, o intervalo de almoço é de no mínimo **1h**. Se o almoço registrado for menor, o app desconta 1h mesmo assim.
- **Saldo:** trabalhado − esperado. O esperado vem da escala ou da regra geral.
- **Horas normais e extras:** o que passa da jornada prevista é extra.
- **DSR previsto:** a carga da semana (segunda a sábado) ÷ 6, lançado no domingo. O ÷ 6 continua certo na semana de 5 dias: é a mesma conta do divisor da hora (42h ÷ 6 × 30 = 210). Com 42h o DSR é de 7h; com 44h era 7h20. Cada semana usa a jornada que valia nela. É uma **estimativa pela escala**, não um cálculo de folha.
- **Feriado trabalhado:** as horas ficam separadas, para o adicional de 100%.
- **Atestado, férias e feriado** não geram falta.

O app **não calcula valores em dinheiro**, reflexos de extras nem descontos legais. Ele organiza as horas para conferência.

## Início (painel)

- Resumo do mês: horas trabalhadas, esperadas e saldo.
- **Escala da equipe:** um sábado por vez, com quantos e quais estão escalados, filtro por função e as folgas e trocas dos próximos 7 dias. A escala pessoal e os pedidos de folga ficam no Registrar.
- Mural de avisos (quando houver avisos).
- Tarefas por situação: pendentes, em andamento, concluídas e aprovadas. Também mostra as tarefas atrasadas.
- **Seus pontos em tarefas**, que contam só tarefas aprovadas.
- Dicas personalizadas sobre a nota no ranking, por exemplo atrasos, dias sem registro ou excesso de horas.
- O administrador vê os números da equipe inteira.
- Com o módulo de Ranking ou de Tarefas desligado (em Configurações), os quadros dele somem do Início.

## Ranking

> Módulo opcional: a gestão liga e desliga em **Configurações → Módulos do app**. Desligado, a aba some para todos e nada é apagado.

A aba **Ranking** mostra a classificação de **todos os colaboradores ativos** no período de folha. Cada colaborador vê a própria nota em destaque e a lista de todos.

### Como a nota é calculada (0 a 100)
- **70% horas:** perde pontos quem fica abaixo da carga esperada. Horas extras em excesso também tiram pontos, pela metade do peso.
- **30% pontualidade:** perde pontos por **dia sem registro** e por **atraso**.
  - Atraso é a entrada mais de **10 minutos** depois do horário previsto na escala (08:00 na regra geral).
- **Atrasos repetidos:** a partir do 3º atraso no período, cada atraso tira mais 5 pontos da nota final.
- Dias **justificados** pelo administrador não contam como atraso nem como falta.

| Nota | Faixa |
|---|---|
| **S** · Excelente | 90 ou mais |
| **A** · Ótimo | 80 a 89 |
| **B** · Bom | 70 a 79 |
| **C** · Atenção | 55 a 69 |
| **D** · Péssimo | abaixo de 55 |

Os pontos de premiação aparecem ao lado do nome.

**Privacidade:** o ranking usa uma função do banco que entrega só o necessário para a nota: minutos trabalhados, se houve atraso e se foi justificado. O colaborador **não vê os horários de batida dos colegas**.

## Tarefas e premiações

> Módulo opcional, como o Ranking. Desligado, somem as abas Tarefas e Premiações.

### Tarefas
- O administrador cria a tarefa com título, descrição, responsável, prazo e pontos.
- O responsável muda o andamento: **Pendente → Em andamento → Concluída**.
- Uma tarefa concluída fica **"Aguardando aprovação"**. Só o administrador aprova.
- **Os pontos só contam quando a tarefa é aprovada.**
- O colaborador não altera título, prazo ou pontos e não aprova a própria tarefa. O banco também bloqueia isso.

### Premiações
- O administrador dá premiações (título, descrição e pontos) a um colaborador, com o mês de referência.
- A aba Tarefas mostra um ranking de pontos, somando tarefas aprovadas e premiações.

## Mural de avisos

- Aparece no **Início** e no **Registrar**, e fica escondido quando não há avisos.
- **Tipos:** Aviso, Comunicado, Aniversário, Folga e Urgente.
- **Para quem:** todos, um setor ou uma pessoa.
- **Período de exibição:** data de início e, se quiser, data de término.
- **Anexo:** uma imagem (JPG, JPEG ou PNG) ou um PDF, de até **10 MB**.
  - As imagens aparecem no aviso e podem ser ampliadas.
  - O PDF **abre dentro do app** (botão **Ver PDF**), página por página, com zoom; **Baixar** é opcional. O leitor é o pdf.js, o mesmo do Firefox, e funciona igual no celular e no computador (no Android, abrir o PDF numa aba costuma só baixar o arquivo).
  - Os anexos ficam num armazenamento **privado**: só quem pode ver o aviso consegue abrir o arquivo. O link de cada anexo vale 2 minutos e é renovado sozinho enquanto a tela está aberta.
- Só colaboradores **aprovados e ativos** veem os avisos, e só entre a data de início e a de término.
- Ao excluir um aviso, o anexo também é apagado.
- **Confirmação de leitura:** cada aviso tem o botão **Li**. Em Mensagens, a gestão vê "Lido por 3 de 5" e, ao tocar, quem leu e quem ainda não leu.
- Aviso publicado para hoje também vai como notificação para o celular de quem ligou as notificações.
- **Aviso automático de escala:** quando a gestão muda a escala da semana, o plantão ou o horário de um dia (inclusive folga), a pessoa recebe um aviso individual no mural, do tipo Folga, que some depois da data. Se a mudança for refeita, o aviso anterior é substituído (não acumula). Mudanças em dias que já passaram não geram aviso. Cada aviso pessoal aparece só no mural de quem ele é.

## Atestados

O app **não guarda o documento** do atestado: é dado de saúde, e quem precisa dele é o RH. Aqui ficam só as datas, para o ponto não contar falta.

**Colaborador** (em *Meus atestados*, na aba Registrar):
- clica em **Avisar atestado** com o período (de/até) e, se quiser, uma observação. O documento continua sendo entregue ao RH, como de costume;
- acompanha a situação: aguardando a gestão, aprovado ou recusado.

**Administrador** (aba Atestados):
- **aprova** ou **recusa**;
- ao aprovar, o app lança os dias do período como **Atestado** no ponto, sem falta e sem atraso;
- o administrador também pode lançar um atestado direto, que já entra aprovado.

**Arquivos antigos:** atestados enviados antes desta mudança ainda podem ter o arquivo guardado. A gestão vê um aviso na aba Atestados com o botão **Apagar arquivos antigos**, que apaga os arquivos e mantém as datas. Até lá, só a gestão consegue abrir esses arquivos.

## Painel do administrador

A aba **Administração** tem estas seções:

| Seção | O que faz |
|---|---|
| **Hoje** | Situação de cada colaborador agora: aguardando, atrasado, sem entrada, trabalhando, no intervalo, encerrou, folga ou ausência. Atualiza a cada minuto. |
| **Colaboradores** | Aprovar ou recusar cadastros, editar nome e função (incluindo Gestor(a) / Supervisor(a)), dar ou tirar acesso de administrador, ativar ou desativar, ligar a compensação de sábado e **apagar** colaborador. |
| **Ponto** | Ver, corrigir e excluir os pontos de qualquer colaborador. Lançar feriado, férias, atestado e compensação. Escrever justificativas. Ver o histórico de cada dia. |
| **Ajustes** | Pedidos de ajuste dos colaboradores, com o ponto atual ao lado do pedido. Aprovar corrige o ponto; recusar guarda a resposta. |
| **Premiações** | Dar e remover premiações (some com o módulo de Tarefas desligado). |
| **Mensagens** | Criar e excluir avisos do mural, com anexo, e ver quem já leu cada um. |
| **Relatórios** | Totais da equipe no período e exportações em PDF ou Excel. |
| **Atestados** | Aprovar ou recusar os atestados avisados e apagar arquivos antigos. |
| **Escalas** | Pedidos de folga e troca (aprovar ou recusar), plantão do mês (grade SIM/NÃO), escala padrão de cada colaborador, ajustes de um dia e editor de modelos. |
| **Configurações** | Fechamento da folha (padrão e de meses específicos), jornada da regra geral (horas por semana, horas no sábado e a partir de quando valem), prazo de correção das batidas, **módulos do app** (Ranking, Tarefas e premiações), **cópia de segurança** e **Status do banco**. |

### Cópia de segurança
Em **Configurações**, **Baixar cópia de segurança** gera uma planilha Excel com todos os dados do app, uma aba por assunto (colaboradores, pontos, escalas, avisos, pedidos, configurações...). Serve para guardar fora do Lovable Cloud. Ela tem dados de todos os colaboradores: guarde num lugar seguro. Anexos não entram.

### Status do banco
Em **Configurações**, a gestão vê quais migrações já estão aplicadas no banco real. Para cada uma que falta, o botão **Ver SQL** mostra o comando pronto para copiar e colar no SQL editor do Lovable Cloud (já com a linha que atualiza a API). A verificação vem na 0025: enquanto ela não for aplicada, a tela avisa que é ela que falta.

### Apagar colaborador
- O botão de lixeira fica na lista de colaboradores e nos cadastros pendentes. Ele não aparece na sua própria conta.
- Para confirmar, é preciso **digitar o nome** da pessoa.
- Apaga **de vez** o login e todos os dados: registros de ponto e o histórico deles, atestados (e arquivos antigos, se houver), tarefas, premiações, escalas, espelhos do RH e pedidos de ajuste. Não dá para desfazer.
- Registros de ponto costumam ter que ser guardados por anos. Se a pessoa só saiu da empresa, prefira **Desativar** ou exporte o espelho antes.

### Limites do próprio administrador
O administrador não desativa nem muda a aprovação da própria conta, não apaga a própria conta e não tira a própria função de gestor. Isso evita que alguém se tranque fora do app por engano.

## Aparência: tema e cores

- **Tema claro e escuro**, pelo botão da lua ou do sol no cabeçalho.
- **Cores da marca:** cabeçalho preto, **amarelo MA** nos botões e destaques, neutros em cinza e alertas em laranja, para não confundir com o amarelo.
- **Paleta por colaborador:** o botão de paleta no cabeçalho oferece Amarelo MA (padrão), Azul, Verde, Roxo, Rosa e Grafite.
  - A escolha fica salva **na conta** de cada pessoa e vale em qualquer aparelho.
  - Quando outra pessoa entra no mesmo aparelho, as cores dela são aplicadas.
- As cores foram escolhidas para manter o texto legível, com contraste mínimo de 4,5:1. Um teste automático confere isso.

## Segurança: o que o banco garante

As regras importantes ficam **no banco** (Supabase/Postgres), não só na tela. Assim, mesmo quem tentar gravar direto pela API é barrado.

- **Acesso aos dados:** cada colaborador lê só os próprios pontos, atestados e tarefas. O administrador lê tudo.
- **Batidas:**
  - a ordem é obrigatória;
  - o horário vem do servidor;
  - o prazo de correção vale também na API;
  - o total de horas é recalculado no banco.
- **Tipo do dia:** o colaborador só cria registros de dia útil ou sábado.
- **Perfil:** o colaborador não muda o próprio setor, aprovação, situação (ativo ou inativo), compensação de sábado nem escala.
- **Tarefas:** o responsável só avança o andamento e não aprova a própria tarefa.
- **Escalas:** só o administrador cria ou altera escalas, plantões e ajustes.
- **Arquivos:** os armazenamentos de atestados e de anexos de avisos são privados, e os links temporários duram pouco (60 s para atestados, 2 min para anexos de aviso).
- **Ranking:** a função do ranking não devolve os horários das batidas.
- **Administradores:** ninguém vira administrador por ser o primeiro a se cadastrar. Um administrador desativado perde o acesso de administrador.
- **Gestor(a):** o acesso de administrador vem da função e é mantido por um gatilho no banco. No cadastro não dá para escolher essa função.
- **Avisos:** só quem está aprovado e ativo lê, dentro do período do aviso.
- **Consultas sobre outras pessoas:** as funções que respondem "é administrador?" e "está aprovado?" só respondem sobre a própria pessoa (ou para um administrador). As verificações internas, usadas pelo ranking, ficam no schema `private`, fora do alcance da API.
- **Apagar colaborador:** feito por uma função do banco que só o administrador pode chamar, nunca na própria conta, e que apaga tudo numa única transação.

## Tecnologia

- **Front-end:** React 18, TypeScript e Vite.
- **Interface:** Tailwind CSS e shadcn/ui (Radix), com ícones lucide-react.
- **Dados:** TanStack React Query.
- **Back-end:** Supabase (Lovable Cloud): autenticação, Postgres com RLS, funções SQL e armazenamento de arquivos.
- **Exportação:** jsPDF e jspdf-autotable (PDF) e ExcelJS (Excel).
- **Testes:** Vitest e Testing Library, mais testes de banco em Postgres.

## Rodar no computador

Você precisa do Node.js e do npm ([instalar com nvm](https://github.com/nvm-sh/nvm#installing-and-updating)).

```sh
git clone <url-deste-repositório>
cd horastrabalhas
npm ci
npm run dev
```

O app abre em `http://localhost:8080`. O arquivo `.env` aponta para o banco do Lovable Cloud.

### Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Gera a versão de produção em `dist/` |
| `npm run preview` | Abre a versão de produção localmente |
| `npm test` | Roda os testes uma vez |
| `npm run test:watch` | Roda os testes a cada alteração |
| `npm run lint` | Verifica o código |

## Testes

### Testes do app (`npm test`)
Cobrem, entre outros pontos:
- cálculo de horas, saldo, DSR e feriado trabalhado;
- período de folha e fechamento no fim do mês;
- escalas: 8h24 por dia, 42h por semana, plantão, folga, ajuste e equivalência com a regra de 44h. Também rodam com o computador em outro fuso;
- ranking: nota, atrasos pela escala, dias justificados e folgas;
- regras de batida progressiva;
- pontos de tarefa só quando aprovada;
- mural de avisos e anexos;
- exportação para Excel, abrindo o arquivo gerado;
- tela de escalas do administrador;
- paleta de cores e contraste;
- registro de ponto: continuar na aba ao salvar, buscar mais de 1000 registros e bloquear tipos de dia para o colaborador;
- lista de colaboradores mesmo sem a migration 0011, e a confirmação para apagar colaborador;
- início da contagem, banco de horas e hora compensada;
- leitura do espelho do RH (validação do que a IA devolve) e a conferência dia a dia;
- histórico do ponto, pedidos de ajuste, painel Hoje e lembretes de batida.

Os testes rodam sozinhos a cada pull request (GitHub Actions, `.github/workflows/testes.yml`): tipos, lint, testes do app, build, `bun.lock` e testes do banco.

### Testes do banco (`scripts/db-test/`)
Aplicam todas as migrations num Postgres local descartável, que imita o mínimo do Supabase, e conferem as regras de segurança.

```sh
PGHOST=... PGPORT=... PGUSER=... scripts/db-test/run.sh
```

- `permissoes.test.sql`: tentativas de burlar as regras devem ser **BLOQUEADAS**, e o uso normal deve ser **PERMITIDO**.
- `escalas.test.sql`: resolução das escalas, plantões e ajustes.
- `ranking.test.sql`: o ranking visível para todos, sem os horários das batidas.
- `gestor.test.sql`: a função Gestor(a) dá e tira o acesso de administrador, e ninguém se promove sozinho.
- `apagar.test.sql`: só o administrador apaga, nunca a si mesmo, e todos os dados da pessoa saem.
- `seguranca.test.sql`: correções dos avisos de segurança do Lovable (primeiro cadastro, avisos, consultas sobre outras pessoas, desativados).
- `banco.test.sql`: banco de horas desde o início da contagem e saldo inicial.
- `rh.test.sql`: cada um grava e vê só o próprio espelho do RH.
- `historico.test.sql`: o histórico registra quem fez cada alteração, ninguém o edita, e some ao apagar o colaborador.
- `ajuste.test.sql`: pedidos de ajuste, aprovação pela gestão e correção do ponto.
- `fechamento.test.sql`: só o administrador define o fechamento de um mês.
- `comunicacao.test.sql`: pedidos de folga e troca (só para dia futuro, só em nome próprio, colega ativo, só a gestão aprova, a escala muda sozinha), leitura dos avisos, escala da equipe sem desativados e inscrições de notificação.
- `jornada.test.sql`: regra geral com 44h até 15/12/2026 e 42h (8h24, sábado de folga) depois, semana da virada, quem compensa o sábado, só a gestão muda a jornada, e uma mudança futura (40h) sem alterar o passado.
- `controle.test.sql`: punições fora, atestado sem arquivo, módulos só pela gestão, status do banco e aviso automático de escala (só para a pessoa, substituído ao refazer, nada para dias passados).
- `banco.test.sql` também confere os acertos: lançamento a partir da data, "definir saldo" recomeçando o banco e só a gestão lançando.

O banco de produção nunca é usado nesses testes.

## Banco de dados e migrations

As migrations ficam em duas pastas e são aplicadas nesta ordem:

1. `supabase/migrations/`: as tabelas base (perfis, papéis, pontos, tarefas, premiações, avisos).
2. `drizzle/migrations/`, numeradas:

| Migration | Conteúdo |
|---|---|
| 0000 | Configurações de folha, justificativa e compensação de sábado |
| 0001 | Punições e atestados |
| 0002 | Horas por semana e no sábado configuráveis |
| 0003 | Aprovação de novos cadastros |
| 0004 | Leitura restrita de tarefas, premiações e configurações |
| 0005 | Fechamento no último dia do mês |
| 0006 | Batidas progressivas, horário do servidor e prazo de correção |
| 0007 | Anexos privados nos avisos |
| 0008 | JPEG nos anexos |
| 0009 | Colaborador não lança tipos especiais de dia nem altera tarefas ou o próprio perfil |
| 0010 | Armazenamentos de atestados e avisos privados |
| 0011 | Escalas de trabalho, plantões e ajustes |
| 0012 | Ranking visível para todos |
| 0013 | Função Gestor(a) / Supervisor(a) |
| 0014 | Gestor(a) recebe os acessos do administrador |
| 0015 | Apagar colaborador (só administrador) |
| 0016 | Correções dos avisos de segurança do Lovable |
| 0017 | Sábado com 4 batidas também na regra geral |
| 0018 | Início da contagem das horas (padrão: criação da conta) |
| 0019 | Banco de horas: saldo inicial e cálculo acumulado |
| 0020 | Espelho do RH importado |
| 0021 | Histórico de alterações do ponto |
| 0022 | Pedidos de ajuste do ponto |
| 0023 | Fechamento da folha por mês |
| 0024 | Acertos do banco de horas (extras pagas, banco zerado) |
| 0025 | Controle interno: punições removidas, atestado sem arquivo, módulos opcionais, aviso automático de escala e status do banco |
| 0026 | Pedidos de folga e troca, confirmação de leitura dos avisos, escala da equipe e notificações no celular |
| 0027 | Escala da equipe traz a função de cada pessoa (para o filtro Analistas / Assistentes) |
| 0028 | Jornada de 42h (fim da escala 6x1) a partir de 16/12/2026, com histórico: os dias anteriores continuam com 44h |
| 0029 | Férias: tabela `vacations`, botão **Lançar férias** (marca os dias, tira da escala e manda o aviso “Boas férias!” à pessoa) e **cancelar férias** |
| 0030 | Feriados automáticos: nacionais, de Rondônia (04/01 e 18/06) e de Porto Velho (24/01 e 02/10), de 2025 a 2035. Feriado vira folga na escala; pontos facultativos vêm desligados; a gestão ajusta em **Administração → Feriados** |
| 0031 | Aniversários: data de nascimento no cadastro (e pedida uma vez a quem já tem conta), felicitação para o aniversariante, aviso à equipe no dia (só se a pessoa deixar), lembrete à gestão 3 dias antes e lista de aniversariantes do mês. Colegas veem só dia e mês |
| 0032 | Ponto livre: a gestão desliga o controle de jornada de quem não bate ponto (gestão, cargos de confiança). A pessoa fica sem batida, saldo, atrasos, lembretes e ranking; o banco de horas dela fica zerado. Religando, a contagem volta |
| 0033 | Pedido de ajuste no meio do dia: horário em branco no pedido mantém o que está no ponto, então aprovar não apaga a batida feita depois do pedido |
| 0034 | Funções criadas pela gestão (aba Funções), gestor de uma função (a Administração abre filtrada na equipe dele) e e-mail de login na lista de colaboradores |
| 0035 | Abrangência da gestão: quadro geral, várias funções e/ou pessoas específicas (a "Minha equipe" de cada gestor) |
| 0036 | Segurança: batida só com a hora de agora; quem foi desativado não lê nem mexe nos próprios dados; atestado chega sem revisão |

**Ao publicar mudanças no Lovable Cloud, aplique as migrations novas no banco**, na ordem. Sem elas, as telas que dependem delas mostram erro ou ficam escondidas.

Para aplicar de uma vez: abra **Lovable Cloud → Database → SQL editor**, cole o conteúdo de `aplicar_migracoes_0018_a_0022.sql` e rode. O script confere se as anteriores (até 0017) já estão aplicadas, roda tudo numa transação só e termina com uma linha de conferência em que todas as colunas devem vir `true`. Da 0023 à 0036, cada uma tem arquivo próprio: `aplicar_migracao_0023.sql` até `aplicar_migracao_0036.sql`. **A 0025 apaga a tabela de punições**: se quiser guardar alguma, exporte antes.

## Estrutura de pastas

```
src/
  pages/          Telas: Index (abas), Auth (login/cadastro), NotFound
  components/     Componentes das abas (registro, espelho, ranking, tarefas, mural…)
    admin/        Seções do painel do administrador
    ui/           Componentes base (shadcn/ui)
  hooks/          Dados e estado: autenticação, pontos, escalas, avisos, paleta…
  utils/          Regras puras e testadas: horas, folha, escalas, ranking, exportação
  integrations/   Cliente e tipos do Supabase
  assets/         Logo
drizzle/migrations/   Migrations numeradas do banco
supabase/migrations/  Migrations base
supabase/functions/   Funções do servidor: ler-espelho (lê a foto do espelho do RH com IA) e enviar-push (notificações no celular)
scripts/db-test/      Testes das regras do banco em Postgres local
public/               Favicon, ícones e logo
```

---

Projeto criado com [Lovable](https://lovable.dev). Tudo o que entra na branch `main` do GitHub é sincronizado com o Lovable, e vice-versa.
