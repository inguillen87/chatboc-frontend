export type Rubro = 'comida' | 'almacen' | 'ropa' | 'ferreteria';
export interface Producto { id: string; signo: string; nombre: string; precio: number; stock: number }
export type EstadoPedido = 'nuevo' | 'preparando' | 'entregado';
export interface Pedido { id: number; detalle: string; total: number; estado: EstadoPedido; propio: boolean }
export interface Comercio { nombre: string; rubro: Rubro; productos: Producto[]; carrito: Record<string, number>; pedidos: Pedido[]; vendido: number }

const p = (id: string, signo: string, nombre: string, precio: number, stock: number): Producto => ({ id, signo, nombre, precio, stock });
export const RUBROS: Record<Rubro, { titulo: string; ejemplo: string; productos: Producto[] }> = {
  comida: { titulo: 'Comida', ejemplo: 'Pizzería La Esquina', productos: [p('a', '🍕', 'Muzzarella', 12000, 9), p('b', '🥟', 'Docena de empanadas', 18000, 6), p('c', '🍔', 'Hamburguesa', 9500, 4), p('d', '🥤', 'Gaseosa', 3500, 20)] },
  almacen: { titulo: 'Almacén o kiosco', ejemplo: 'Almacén Don Luis', productos: [p('a', '🧉', 'Yerba 1 kg', 5200, 12), p('b', '🥛', 'Leche', 1900, 18), p('c', '🍞', 'Pan de molde', 3400, 4), p('d', '🧀', 'Queso cremoso', 7800, 7)] },
  ropa: { titulo: 'Ropa', ejemplo: 'Tienda Lunares', productos: [p('a', '👕', 'Remera', 16000, 10), p('b', '👖', 'Jean', 42000, 4), p('c', '🧥', 'Campera', 78000, 5), p('d', '👟', 'Zapatillas', 69000, 6)] },
  ferreteria: { titulo: 'Ferretería', ejemplo: 'Ferretería El Tornillo', productos: [p('a', '🔨', 'Martillo', 14500, 8), p('b', '💡', 'Lámpara led', 2800, 25), p('c', '🎨', 'Látex 4 litros', 31000, 4), p('d', '🔩', 'Caja de tornillos', 4600, 15)] },
};
export const ESTADOS: Record<EstadoPedido, string> = { nuevo: 'Nuevo', preparando: 'En preparación', entregado: 'Entregado' };
export const POCO = 3;
export const pesos = (valor: number) => valor.toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });

const linea = (x: Producto, cantidad: number) => cantidad === 1 ? x.nombre : `${x.nombre} x ${cantidad}`;

export function armarComercio(nombre: string, rubro: Rubro): Comercio {
  const productos = RUBROS[rubro].productos.map((x) => ({ ...x }));
  return { nombre: nombre || 'Tu comercio', rubro, productos, carrito: {}, vendido: productos[1].precio + productos[3].precio * 2,
    pedidos: [{ id: 1, detalle: linea(productos[1], 1), total: productos[1].precio, estado: 'entregado', propio: false }, { id: 2, detalle: linea(productos[3], 2), total: productos[3].precio * 2, estado: 'preparando', propio: false }] };
}
export const quedan = (c: Comercio, id: string) => (c.productos.find((x) => x.id === id)?.stock ?? 0) - (c.carrito[id] ?? 0);
export const totalCarrito = (c: Comercio) => c.productos.reduce((suma, x) => suma + x.precio * (c.carrito[x.id] ?? 0), 0);
export const sumar = (c: Comercio, id: string): Comercio => quedan(c, id) > 0 ? { ...c, carrito: { ...c.carrito, [id]: (c.carrito[id] ?? 0) + 1 } } : c;

/** Stock and sales move only when the order is confirmed, and by exactly what was ordered. */
export function confirmar(c: Comercio): Comercio {
  const total = totalCarrito(c);
  if (!total) return c;
  const lineas = c.productos.filter((x) => c.carrito[x.id]).map((x) => linea(x, c.carrito[x.id]));
  return { ...c, carrito: {}, vendido: c.vendido + total, productos: c.productos.map((x) => ({ ...x, stock: x.stock - (c.carrito[x.id] ?? 0) })),
    pedidos: [...c.pedidos, { id: Math.max(0, ...c.pedidos.map((x) => x.id)) + 1, detalle: lineas.join(', '), total, estado: 'nuevo', propio: true }] };
}
export const avanzar = (c: Comercio, id: number): Comercio =>
  ({ ...c, pedidos: c.pedidos.map((x) => x.id !== id || x.estado === 'entregado' ? x : { ...x, estado: x.estado === 'nuevo' ? 'preparando' : 'entregado' }) });
