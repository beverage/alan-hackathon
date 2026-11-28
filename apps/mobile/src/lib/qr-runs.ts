// Plain code for qr.tsx, apart so a test can import it without React Native.
/** [false, true, true, false, true] → [[1, 2], [4, 1]]: start and length of each dark run. */
export function runs(row: boolean[]): [number, number][] {
  const out: [number, number][] = [];
  for (let x = 0; x < row.length; x++) {
    if (!row[x]) continue;
    const start = x;
    while (row[x + 1]) x++;
    out.push([start, x - start + 1]);
  }
  return out;
}
