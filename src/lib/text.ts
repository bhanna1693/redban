/** Recognizers write "a million dollars" as "$1 million"; this puts the word back. */
const DOLLARS = /\$\s?(\d+(?:\.\d+)?(?:\s+(?:hundred|thousand|million|billion|trillion)\b)?)/g

/** Lowercase words with punctuation and apostrophes removed. */
export function words(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f'’]/g, '')
    .replace(/(\d),(?=\d{3})/g, '$1')
    .replace(DOLLARS, '$1 dollars')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
}

/** Crude suffix stripping: enough to make "leaving"/"leaves" and "jokes"/"joke" agree. */
export function stem(word: string): string {
  if (word.length <= 3) return word
  let w = word
  if (w.endsWith('ing') && w.length > 5) w = w.slice(0, -3)
  else if (w.endsWith('ied') || w.endsWith('ies')) w = w.slice(0, -3) + 'y'
  else if (w.endsWith('ed') && w.length > 4) w = w.slice(0, -2)
  else if (w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1)
  if (w.length > 3 && w.endsWith('e')) w = w.slice(0, -1)
  // "stopped" -> "stopp" -> "stop"
  if (w.length > 3 && w.at(-1) === w.at(-2) && !/[sl]/.test(w.at(-1)!)) w = w.slice(0, -1)
  return w
}

/** Edit distance, giving up early once it must exceed `max`. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(
        prev[j] + 1,
        row[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      )
    }
    if (Math.min(...row) > max) return max + 1
    prev = row
  }
  return prev[b.length]
}

/**
 * How well a heard word matches a trigger word, 0 to 1. Short words must match exactly,
 * because one wrong letter in a short word is usually just a different word.
 */
export function wordSimilarity(heard: string, wanted: string): number {
  if (heard === wanted) return 1
  if (stem(heard) === stem(wanted)) return 0.95
  if (heard[0] !== wanted[0]) return 0
  const shortest = Math.min(heard.length, wanted.length)
  const allowed = shortest >= 8 ? 2 : shortest >= 5 ? 1 : 0
  if (allowed === 0) return 0
  const distance = editDistance(heard, wanted, allowed)
  return distance > allowed ? 0 : 0.85 - 0.15 * (distance - 1)
}
