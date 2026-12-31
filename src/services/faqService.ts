import { FAQ } from "@/types/chat";

const faqs: FAQ[] = [
  {
    question: "Que es Chatboc?",
    answer:
      "Chatboc combina consultoria, agente IA y panel operativo para atender consultas, vender, crear casos, medir resultados y derivar a personas cuando hace falta.",
  },
  {
    question: "Para que organizaciones sirve?",
    answer:
      "Sirve para empresas, comercios, gobiernos, municipios y colegios que necesitan ordenar conversaciones, reclamos, pedidos, encuestas, votaciones y seguimiento.",
  },
  {
    question: "Que puede entender el agente?",
    answer:
      "Puede trabajar con texto, notas de voz, imágenes, archivos, ubicaciones y llamadas cuando el canal está habilitado por la organización.",
  },
  {
    question: "Que pasa después de una conversación?",
    answer:
      "La conversación puede dejar un lead, pedido, reclamo, caso escolar, respuesta de encuesta, comentario o derivación humana con contexto para el equipo.",
  },
  {
    question: "Necesito conocimientos técnicos?",
    answer:
      "No. El equipo de Chatboc acompaña la configuración para que la experiencia quede clara para usuarios, operadores y administradores.",
  },
];

export const findBestMatch = (text: string): string => {
  const normalizedText = text.toLowerCase();
  let bestMatch: FAQ | null = null;
  let highestScore = 0;

  for (const faq of faqs) {
    const score = faq.question
      .toLowerCase()
      .split(" ")
      .reduce((acc, word) => acc + (normalizedText.includes(word) ? 1 : 0), 0);

    if (score > highestScore) {
      highestScore = score;
      bestMatch = faq;
    }
  }

  return highestScore > 0 && bestMatch
    ? bestMatch.answer
    : "Puedo ayudarte a entender como Chatboc atiende, vende, mide y ordena operaciones reales.";
};
