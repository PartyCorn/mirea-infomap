/** Склейка текста для поиска: транслитерация кириллицы и визуальных двойников,
 * чтобы «самсунг» находило Samsung, «логином» — Loginom, а «А10» — и A10, и А10. */

const CYR: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
  х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

/** латинские буквы-двойники кириллических (B≈В, C≈С, P≈Р, X≈Х) */
const LAT: Record<string, string> = { b: 'v', c: 's', p: 'r', x: 'h' };

/** привести строку к «поисковому» виду: нижний регистр + транслит */
export function fold(s: string): string {
  let out = '';
  for (const ch of s.toLowerCase()) out += CYR[ch] ?? LAT[ch] ?? ch;
  return out;
}
