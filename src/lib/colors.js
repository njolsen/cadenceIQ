// A see-through version of any color, CSS variables included: tint('var(--color-good)', 10).
// Use it where code used to append hex alpha digits to a color (color + '18').
export function tint(color, percent) {
  return `color-mix(in srgb, ${color} ${percent}%, transparent)`
}
