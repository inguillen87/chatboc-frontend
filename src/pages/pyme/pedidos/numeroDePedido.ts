/** The number people say on the phone: without the name of the table it came from. */
export const numeroDePedido = (id: string | number): string => {
  const limpio = String(id).replace(/^[a-z_]+:/i, '');
  return /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(limpio) ? limpio.slice(0, 8).toUpperCase() : limpio;
};
