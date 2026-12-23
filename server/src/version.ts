/// Versão do server — fonte única do /api/health.
/// Por que const e não import do package.json: no spike de `bun --compile`
/// (ADR-0007) import de JSON muda de comportamento com assets embutidos; quando
/// o empacotamento fechar, esta const passa a ser gerada no build — uma fonte só.
export const VERSION = "0.1.0";
