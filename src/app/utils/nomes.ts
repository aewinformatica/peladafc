// O nome identifica o jogador no app todo (times, ações e ranking), então não
// pode se repetir. Maiúsculas e espaços a mais não diferenciam um nome do outro.
const normalizar = (nome: string): string => nome.trim().replace(/\s+/g, ' ').toLowerCase();

export function mesmoNome(a: string, b: string): boolean {
  return normalizar(a) === normalizar(b);
}

// Cada nome que aparece mais de uma vez, listado uma única vez
export function nomesRepetidos(nomes: string[]): string[] {
  return nomes.filter((nome, i) =>
    nomes.findIndex(n => mesmoNome(n, nome)) === i
    && nomes.some((n, j) => j > i && mesmoNome(n, nome))
  );
}
