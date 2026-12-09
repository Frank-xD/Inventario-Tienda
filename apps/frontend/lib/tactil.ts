/**
 * true en celulares y tablets (pantalla táctil como puntero principal). Ahí
 * no se enfoca un campo al abrir un formulario, para que no salte el teclado
 * en pantalla: aparece recién cuando se toca el campo que se quiere editar.
 */
export const esTactil = () =>
  typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
