/** Tecla para el juego, o null si es un atajo o si se está escribiendo en un campo (editor con vista previa). */
export function typedKey(event: KeyboardEvent): string | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  if (event.target instanceof Element && event.target.closest('input, textarea, select')) return null;
  return event.key;
}
