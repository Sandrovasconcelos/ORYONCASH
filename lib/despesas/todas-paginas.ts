/** Intervalos inclusivos e ordem por chave única no chamador.
 * Nunca apresente uma leitura parcial como a nota inteira. */
export async function todasPaginas<T>(
  consultar: (de: number, ate: number) => PromiseLike<{data: T[] | null; error: unknown}>,
  tamanho = 200,
): Promise<T[] | null> {
  const linhas: T[] = [];
  for (let de = 0; ; de += tamanho) {
    const { data, error } = await consultar(de, de + tamanho - 1);
    if (error || !data) return null;
    linhas.push(...data);
    if (data.length < tamanho) return linhas;
  }
}
