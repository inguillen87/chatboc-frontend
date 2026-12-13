import type React from "react";
import { Building2, GraduationCap, Landmark, Store } from "lucide-react";

export interface Paso { de: "persona" | "agente"; texto: string; ficha?: { titulo: string; detalle: string; estado: string } }
export interface Demo {
  id: string; nombre: string; resumen: string; icono: React.ComponentType<{ className?: string }>; color: string;
  agente: string; panel: string; cifras: [string, string][]; pasos: Paso[];
}

/** Invented examples only: no real organization, person or figure appears here. */
export const DEMOS: Demo[] = [
  { id: "gobierno", nombre: "Gobiernos y municipios", icono: Landmark, color: "#0d9488", agente: "Atención al vecino", panel: "Centro de reclamos",
    resumen: "El vecino reclama con una foto y sigue su caso; el área correcta lo recibe con la ubicación.",
    cifras: [["Reclamos de hoy", "128"], ["Resueltos a tiempo", "91 %"]],
    pasos: [
      { de: "persona", texto: "Hay una luminaria apagada en la esquina de mi casa 📷" },
      { de: "agente", texto: "Gracias por avisar. ¿Me compartís la ubicación?" },
      { de: "persona", texto: "📍 Ubicación enviada" },
      { de: "agente", texto: "Listo: reclamo n.º 4821, derivado a Alumbrado. Te aviso acá cuando lo resuelvan.",
        ficha: { titulo: "Luminaria apagada", detalle: "Alumbrado público · con foto y ubicación", estado: "Nuevo" } },
    ] },
  { id: "empresas", nombre: "Empresas", icono: Store, color: "#ea580c", agente: "Asesor de ventas", panel: "Pedidos y clientes",
    resumen: "El cliente consulta el catálogo, arma el pedido y paga sin salir del chat.",
    cifras: [["Pedidos de hoy", "46"], ["Ticket promedio", "$ 38.500"]],
    pasos: [
      { de: "persona", texto: "¿Tienen la campera térmica en talle M?" },
      { de: "agente", texto: "Sí, en negro y azul. ¿Te la sumo al carrito con envío a domicilio?" },
      { de: "persona", texto: "Dale, la negra" },
      { de: "agente", texto: "Pedido armado. Te dejo el link de pago y el comprobante llega a este chat.",
        ficha: { titulo: "Pedido n.º 2310", detalle: "1 campera térmica M · envío a domicilio", estado: "Esperando pago" } },
    ] },
  { id: "colegios", nombre: "Colegios", icono: GraduationCap, color: "#7c3aed", agente: "Secretaría virtual", panel: "Secretaría",
    resumen: "Las familias piden constancias, consultan cuotas y reciben avisos sin llamar a secretaría.",
    cifras: [["Trámites de la semana", "73"], ["Sin intervención", "84 %"]],
    pasos: [
      { de: "persona", texto: "Necesito el certificado de alumno regular para mañana" },
      { de: "agente", texto: "Lo preparo ahora. ¿Es para el alumno de 3.º B?" },
      { de: "persona", texto: "Sí" },
      { de: "agente", texto: "Listo, te lo envío en PDF por acá. Secretaría ya tiene el registro.",
        ficha: { titulo: "Constancia de alumno regular", detalle: "3.º B · entregada por el chat", estado: "Resuelto" } },
    ] },
  { id: "consorcios", nombre: "Consorcios", icono: Building2, color: "#2563eb", agente: "Asistente del edificio", panel: "Administración",
    resumen: "El vecino ve sus expensas, reclama con una foto, reserva el SUM y vota. La administración lo ve al instante.",
    cifras: [["Cobranza del mes", "82 %"], ["Reclamos abiertos", "3"]],
    pasos: [
      { de: "persona", texto: "¿Cuánto debo de expensas?" },
      { de: "agente", texto: "Hola, Marta. Tu unidad 4.º B tiene $ 155.595 para pagar, vence el 10. Subió 8 % por el arreglo del ascensor." },
      { de: "persona", texto: "Hay una pérdida en la cochera 📷" },
      { de: "agente", texto: "Registrado con tu foto en Filtraciones. Seguimiento 7f3a91c2. La administración ya lo tiene.",
        ficha: { titulo: "Pérdida en la cochera", detalle: "Unidad 4.º B · Filtraciones · con foto", estado: "Nuevo" } },
    ] },
];
