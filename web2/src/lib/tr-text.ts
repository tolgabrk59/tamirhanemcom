/**
 * Türkçe metin karşılaştırma yardımcıları.
 * Arama kutularında "ariza" yazan kullanıcı "Arıza" içeren sonucu da bulsun diye
 * iki tarafı da aynı biçime ("katlanmış") getirip karşılaştırın.
 */
const FOLD_MAP: Record<string, string> = {
  ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u',
  â: 'a', î: 'i', û: 'u',
}

/** Küçük harfe çevirir (Türkçe kurallarıyla) ve ç/ğ/ı/ö/ş/ü → c/g/i/o/s/u yapar. */
export function foldTr(input: string | null | undefined): string {
  if (!input) return ''
  return input
    .toLocaleLowerCase('tr-TR')
    .replace(/[çğıöşüâîû]/g, (ch) => FOLD_MAP[ch] ?? ch)
    // "İ".toLowerCase() bazı ortamlarda i + birleştirici nokta üretir
    .replace(/i̇/g, 'i')
}

/** `haystack` içinde `needle` aksan ve büyük/küçük harf duyarsız geçiyor mu? */
export function includesTr(haystack: string | null | undefined, needle: string | null | undefined): boolean {
  const n = foldTr(needle)
  return n === '' || foldTr(haystack).includes(n)
}
