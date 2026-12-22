# Design do KIRA — índice

Este diretório tem **dois** arquivos. Não duplique conteúdo entre eles:

| Arquivo | O que tem |
| --- | --- |
| **este README** | o que está decidido, a ordem das telas e o que não se reabre |
| [**ux.md**](ux.md) | a especificação: navegação, colunas, card, corpos, estados e a **nomenclatura tela ↔ código** |

Marca (logo, mascote, tipografia, cor) vive em [`docs/marca/README.md`](../marca/README.md)
e em `web/src/styles/tokens.css`. **Este diretório não repete nenhum dos dois.**

O desenho está no canvas `kira-ux-2027`. Hoje só **um** nó é a tela:
“Feed — fechamento: 8 corpos com posts de fonte” (duas bandas: coluna 3 fechada e
coluna 3 aberta). O nó “Junção” é rascunho anterior, e o nó “Documento de design”
ficou velho no canvas: **vale este diretório**.

---

## 1. O que está decidido

| Decisão | Onde o detalhe vive |
| --- | --- |
| Três colunas: menu rotulado, feed, coluna de estado que abre e fecha | [ux.md §2](ux.md) |
| Um agrupamento por dia; pendência é filtro, não tela | ADR-0049 |
| Laranja é forma no creme e texto no escuro (dois tokens por estado) | ADR-0049 · `tokens.css` |
| Vocabulário congelado tela ↔ código (ADR-6 v2) | [ux.md §7](ux.md) |
| Card: moldura, barra de tom, rodapé com **fato + um verbo** | [ux.md §4](ux.md) |
| Oito corpos de card, um por tipo de evento | [ux.md §5](ux.md) |
| Marca: pato não muda de cor; olho sempre; duas famílias | [`docs/marca/README.md`](../marca/README.md) |

## 2. Ordem das telas

| # | Tela | Ação primária | Estado |
| --- | --- | --- | --- |
| 1 | **Feed** | copiar comando / abrir na fonte | **desenhado** |
| 2 | Dossiê (coluna 3) | copiar comando | desenhado no Feed |
| 3 | Diagnóstico | rodar de novo | a fazer |
| 4 | Projeto | sincronizar | a fazer |
| 5 | Wiki e casos | promover | a fazer |
| 6 | Fontes (RAG) | indexar | a fazer |
| 7 | Rotinas | agendar | a fazer |
| 8 | Conexões | conectar | a fazer |
| 9 | Configurações | salvar | a fazer |
| 10 | Vazios e primeiro uso | rodar o primeiro scan | a fazer |

## 3. Regras que valem em toda tela

- **Token, não HEX.** Cor, espaço, raio e duração saem de `tokens.css`.
- **Dois papéis por estado**: forma (≥ 3:1) e texto (≥ 4,5:1).
- **Dado ausente é `—` com a causa.** Nada inventado, em nenhuma tela.
- **Texto de tela é campo, copy fixa ou cálculo.** Frase que compara registros é
  conteúdo gerado e leva o selo `gerada`.
- **Leitura é livre, escrita pede humano**: card nenhum executa; ele copia comando.

## 4. O que saiu do desenho (não reintroduzir)

| Removido | Por quê |
| --- | --- |
| Rail de ícones sem rótulo | não se sabia qual item era qual |
| Ícone de tema no pé do menu | o tema não muda no feed |
| `···` em cada post | nada atrás dele |
| Nome do corpo em maiúsculas dentro do card | o conteúdo já identifica o corpo |
| Palavras `curtir` / `conversar` | viraram ícone; contagem só quando existe |
| Dossiê flutuante com véu e sombra | virou a coluna 3 |
| Card do livro RAG no feed | corpo repetido; o livro aparece como fonte ancorada |
| Nós de canvas “Feed F”, “DS 3” e “Feed escuro” | apagados em 22/dez/2026 |

## 5. Pendências

As que travam implementação estão em [ux.md §8](ux.md). As de produto seguem
abertas: teto de posts de fonte por rodada, expiração do card de aprovação (hoje
espera para sempre) e se claro/escuro são telas separadas ou um parâmetro.
