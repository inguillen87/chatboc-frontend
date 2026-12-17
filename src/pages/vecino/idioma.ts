import { createContext, useContext } from 'react';

/** Portal del vecino in Spanish, Portuguese and English. What people write is never translated. */
export type Idioma = 'es' | 'pt' | 'en';
export const IDIOMAS: { clave: Idioma; texto: string }[] = [{ clave: 'es', texto: 'ES' }, { clave: 'pt', texto: 'PT' }, { clave: 'en', texto: 'EN' }];
const LOCALE: Record<Idioma, string> = { es: 'es-AR', pt: 'pt-BR', en: 'en-US' };
const CLAVE_GUARDADA = 'chatboc.vecino.idioma';

const T = {
  // Portal
  abriendo: ['Abriendo tu portal…', 'Abrindo o seu portal…', 'Opening your portal…'],
  vencido: ['Este enlace ya venció', 'Este link expirou', 'This link has expired'],
  noAbre: ['No pudimos abrir tu portal', 'Não conseguimos abrir o seu portal', "We couldn't open your portal"],
  pedirOtro: ['Escribile «mi portal» al WhatsApp de tu administración y te llega uno nuevo al instante.',
    'Escreva «mi portal» no WhatsApp da sua administradora e receba um novo na hora.',
    'Send «mi portal» to your property manager on WhatsApp and you get a new one right away.'],
  tuAdministracion: ['Tu administración', 'Sua administradora', 'Your property manager'],
  hola: ['Hola, {n} 👋', 'Olá, {n} 👋', 'Hi, {n} 👋'],
  misLugares: ['Mis lugares', 'Meus lugares', 'My places'],
  paraPagar: ['Para pagar', 'A pagar', 'To pay'],
  alDia: ['Estás al día', 'Você está em dia', "You're up to date"],
  aFavor: ['Tenés saldo a favor', 'Você tem saldo a favor', 'You have credit'],
  planCuotas: ['Plan de {c} cuotas de {i}', 'Parcelamento em {c} vezes de {i}', 'Plan of {c} instalments of {i}'],
  pagas: ['{n} pagas', '{n} pagas', '{n} paid'],
  proximaVence: [' · la próxima vence el {f}', ' · a próxima vence em {f}', ' · next one due {f}'],
  comoPagar: ['Cómo pagar', 'Como pagar', 'How to pay'],
  enQueSeGasto: ['¿En qué se gastó?', 'Onde foi gasto?', 'Where did it go?'],
  explicada: ['Tu cuenta explicada', 'Sua conta explicada', 'Your bill explained'],
  misPuntos: ['Mis puntos', 'Meus pontos', 'My points'],
  votar: ['Votar', 'Votar', 'Vote'],
  avisos: ['Avisos', 'Avisos', 'Notices'],
  obras: ['Obras', 'Obras', 'Works'],
  presupuestosComparados: ['Presupuestos comparados', 'Orçamentos comparados', 'Quotes compared'],
  masBarato: ['Más barato', 'Mais barato', 'Cheapest'],
  masRapido: ['Más rápido', 'Mais rápido', 'Fastest'],
  masGarantia: ['Más garantía', 'Mais garantia', 'Longest warranty'],
  elegido: ['Elegido', 'Escolhido', 'Chosen'],
  plazoDias: ['{n} días', '{n} dias', '{n} days'],
  garantiaMeses: ['{n} meses de garantía', '{n} meses de garantia', '{n}-month warranty'],
  sobreElMenor: ['+{p} %', '+{p} %', '+{p}%'],
  oficios: ['Oficios', 'Profissionais', 'Trades'],
  mercado: ['Mercado', 'Mercado', 'Market'],
  telefonos: ['Teléfonos', 'Telefones', 'Phones'],
  miCuenta: ['Mi cuenta', 'Minha conta', 'My account'],
  atajos: ['Atajos', 'Atalhos', 'Shortcuts'],
  votoOk: ['¡Tu voto quedó registrado! Podés cambiarlo mientras la votación siga abierta.',
    'Seu voto foi registrado! Você pode mudá-lo enquanto a votação estiver aberta.', 'Your vote is in! You can change it while voting is open.'],
  votoMal: ['No pudimos registrar el voto. Puede que la votación ya haya cerrado.',
    'Não conseguimos registrar o voto. A votação pode ter sido encerrada.', "We couldn't record your vote. Voting may have closed."],
  votaDesdeAca: ['Votá desde acá', 'Vote por aqui', 'Vote here'],
  sinVotaciones: ['No hay votaciones abiertas ahora. Cuando haya una, votás con un toque y sumás 20 puntos.',
    'Não há votações abertas agora. Quando houver, você vota com um toque e ganha 20 pontos.', 'No open votes right now. When there is one, vote with one tap and earn 20 points.'],
  noVotaste: ['Todavía no votaste. Tu voto suma 20 puntos.', 'Você ainda não votou. Seu voto vale 20 pontos.', "You haven't voted yet. Your vote earns 20 points."],
  yaVotaste: ['Ya votaste: podés cambiarlo mientras siga abierta.', 'Você já votou: pode mudar enquanto estiver aberta.', 'You voted: you can change it while it is open.'],
  participo: [' Participó el {p} % de la comunidad.', ' Participou {p} % da comunidade.', ' {p} % of the community took part.'],
  avanceDe: ['Avance de {n}', 'Andamento de {n}', 'Progress of {n}'],
  presupuesto: ['Presupuesto {m}', 'Orçamento {m}', 'Budget {m}'],
  seVoto: ['Se votó: «{p}»', 'Votado: «{p}»', 'Voted: «{p}»'],
  terminadaEl: ['Terminada el {f}', 'Concluída em {f}', 'Finished {f}'],
  finEstimado: ['Fin estimado {f}', 'Previsão {f}', 'Expected {f}'],
  foto: ['Foto {m}', 'Foto {m}', 'Photo {m}'],
  sinAvisos: ['No hay avisos vigentes.', 'Não há avisos.', 'No notices.'],
  nuevo: ['Nuevo', 'Novo', 'New'],
  misReclamos: ['Mis reclamos', 'Minhas reclamações', 'My requests'],
  sinReclamos: ['No hiciste reclamos. Si algo no anda, escribilo al WhatsApp de la administración con una foto.',
    'Você não fez reclamações. Se algo não funciona, escreva no WhatsApp da administradora com uma foto.', 'No requests yet. If something is broken, message your property manager on WhatsApp with a photo.'],
  numero: ['N.º {n}', 'N.º {n}', 'No. {n}'],
  enCurso: ['En curso', 'Em andamento', 'In progress'],
  resuelto: ['Resuelto', 'Resolvido', 'Solved'],
  misReservas: ['Mis reservas', 'Minhas reservas', 'My bookings'],
  sinReservas: ['No tenés reservas. Pedí «reservar» por WhatsApp y elegís día y turno.',
    'Você não tem reservas. Peça «reservar» pelo WhatsApp e escolha dia e horário.', 'No bookings. Send «reservar» on WhatsApp to pick a day and slot.'],
  telefonosUtiles: ['Teléfonos útiles', 'Telefones úteis', 'Useful phones'],
  enlacePersonal: ['Este enlace es personal y se renueva cada vez que lo abrís: guardalo en la pantalla de inicio de tu teléfono.',
    'Este link é pessoal e se renova cada vez que você abre: salve na tela inicial do celular.', 'This link is personal and renews every time you open it: add it to your phone home screen.'],
  irAMiPortal: ['Abrir mi portal', 'Abrir meu portal', 'Open my portal'],
  sinEnlace: ['Para entrar a tu portal, escribí «mi portal» al WhatsApp de tu administración.', 'Para entrar no seu portal, escreva «mi portal» no WhatsApp da sua administradora.', 'To open your portal, send «mi portal» to your property manager on WhatsApp.'],
  agenda: ['Agenda', 'Agenda', 'Calendar'],
  sinAgenda: ['Nada agendado por ahora.', 'Nada agendado por enquanto.', 'Nothing scheduled yet.'],
  suscribirme: ['Sumar a mi calendario', 'Adicionar ao meu calendário', 'Add to my calendar'],
  guardarEvento: ['Guardar', 'Salvar', 'Save'],
  documentos: ['Documentos', 'Documentos', 'Documents'],
  sinDocumentos: ['La administración todavía no subió documentos.', 'A administradora ainda não enviou documentos.', 'No documents yet.'],
  paquetes: ['Paquetes en la entrada', 'Encomendas na portaria', 'Parcels at the entrance'],
  codigoRetiro: ['Mostrá este código al retirarlo', 'Mostre este código ao retirar', 'Show this code to pick it up'],
  vehiculosMascotas: ['Mis vehículos y mascotas', 'Meus veículos e pets', 'My vehicles and pets'],
  beneficios: ['Beneficios del barrio', 'Benefícios do bairro', 'Neighbourhood perks'],
  beneficiosLead: ['Tus puntos por participar se canjean en comercios cercanos. Tenés {p} ⭐ para usar.', 'Seus pontos por participar valem em lojas próximas. Você tem {p} ⭐ para usar.', 'Your participation points are worth something at local shops. You have {p} ⭐ to spend.'],
  canjear: ['Canjear', 'Trocar', 'Redeem'],
  teFaltan: ['Te faltan {n} ⭐', 'Faltam {n} ⭐', '{n} ⭐ to go'],
  quedanCupos: ['Quedan {n}', 'Restam {n}', '{n} left'],
  canjeListo: ['¡Canjeado! Mostrá este código en el comercio', 'Trocado! Mostre este código na loja', 'Redeemed! Show this code at the shop'],
  misCanjes: ['Mis canjes', 'Minhas trocas', 'My redemptions'],
  canjeUsado: ['Usado', 'Usado', 'Used'],
  puntosCosto: ['{n} ⭐', '{n} ⭐', '{n} ⭐'],
  sinPuntosAun: ['Todavía no te alcanza para este.', 'Ainda não dá para este.', 'Not enough points for this one yet.'],
  propuestas: ['Ideas para la comunidad', 'Ideias para a comunidade', 'Ideas for the community'],
  propuestasLead: ['Proponé una mejora o apoyá la de otro vecino. Con {p} apoyos, se lleva a la asamblea.', 'Proponha uma melhoria ou apoie a de outro vizinho. Com {p} apoios, vai para a assembleia.', 'Suggest an improvement or back a neighbour’s. With {p} backers it goes to the meeting.'],
  proponer: ['Proponer una idea', 'Propor uma ideia', 'Suggest an idea'],
  tituloPropuesta: ['Tu idea, en pocas palabras', 'Sua ideia, em poucas palavras', 'Your idea, in a few words'],
  detallePropuesta: ['Contá un poco más (opcional)', 'Conte um pouco mais (opcional)', 'Tell us a bit more (optional)'],
  apoyar: ['Apoyar', 'Apoiar', 'Back it'],
  apoyada: ['La apoyás', 'Você apoia', 'You back it'],
  tuPropuesta: ['Tu propuesta', 'Sua proposta', 'Your idea'],
  apoyosDe: ['{n} de {m} apoyos', '{n} de {m} apoios', '{n} of {m} backers'],
  paraAsamblea: ['Lista para la asamblea', 'Pronta para a assembleia', 'Ready for the meeting'],
  respuestaAdmin: ['Respuesta de la administración', 'Resposta da administração', 'Reply from the management'],
  sinPropuestas: ['Todavía no hay ideas. ¡La primera puede ser la tuya!', 'Ainda não há ideias. A primeira pode ser a sua!', 'No ideas yet. The first one could be yours!'],
  propuestasLimite: ['Ya tenés 3 ideas abiertas: esperá la respuesta de alguna.', 'Você já tem 3 ideias abertas: aguarde a resposta de alguma.', 'You already have 3 open ideas: wait for a reply first.'],
  visitas: ['Mis visitas', 'Minhas visitas', 'My visitors'],
  visitasLead: ['Autorizá a quien viene y pasale el código: en la entrada lo dicen y pasan.', 'Autorize quem vem e mande o código: na portaria é só dizer e entrar.', 'Let someone in and send them the code: they say it at the gate and walk in.'],
  autorizarVisita: ['Autorizar una visita', 'Autorizar uma visita', 'Let someone in'],
  nombreVisita: ['¿Quién viene?', 'Quem vem?', 'Who is coming?'],
  notaVisita: ['Detalle (opcional): en auto, con mascota…', 'Detalhe (opcional): de carro, com pet…', 'Detail (optional): by car, with a pet…'],
  hoy: ['Hoy', 'Hoje', 'Today'],
  manana: ['Mañana', 'Amanhã', 'Tomorrow'],
  otroDia: ['Otro día', 'Outro dia', 'Another day'],
  codigoIngreso: ['Código de ingreso', 'Código de entrada', 'Entry code'],
  compartirPase: ['Mandar por WhatsApp', 'Enviar pelo WhatsApp', 'Send on WhatsApp'],
  copiarCodigo: ['Copiar código', 'Copiar código', 'Copy code'],
  copiado: ['¡Copiado!', 'Copiado!', 'Copied!'],
  ingresoVisita: ['Ya entró', 'Já entrou', 'Came in'],
  paseListo: ['¡Listo! Pasale este código', 'Pronto! Mande este código', 'Done! Send them this code'],
  autorizar: ['Autorizar', 'Autorizar', 'Let in'],
  mensajePase: ['Hola {nombre}, ya te autoricé para entrar {cuando} a {lugar}. En la entrada decí el código {codigo}.', 'Oi {nombre}, já autorizei sua entrada {cuando} em {lugar}. Na portaria diga o código {codigo}.', 'Hi {nombre}, you are cleared to come in {cuando} at {lugar}. At the gate say the code {codigo}.'],
  vehiculosLead: ['Para que la guardia te reconozca y, si se pierde tu mascota, todos la busquen.', 'Para a portaria te reconhecer e, se seu pet se perder, todos ajudarem a procurar.', 'So the gate knows you and, if your pet gets lost, everyone can help.'],
  agregarVehiculo: ['Vehículo', 'Veículo', 'Vehicle'],
  agregarMascota: ['Mascota', 'Pet', 'Pet'],
  patente: ['Patente', 'Placa', 'Plate'],
  nombreMascota: ['Nombre de la mascota', 'Nome do pet', "Pet's name"],
  detalleRegistro: ['Detalle (opcional)', 'Detalhe (opcional)', 'Details (optional)'],
  ejemploVehiculo: ['Marca, modelo y color', 'Marca, modelo e cor', 'Make, model and colour'],
  ejemploMascota: ['Perro, caniche blanco', 'Cachorro, poodle branco', 'Dog, white poodle'],
  patenteInvalida: ['Revisá la patente: entre 5 y 10 letras y números.', 'Confira a placa: de 5 a 10 letras e números.', 'Check the plate: 5 to 10 letters and numbers.'],
  quitar: ['Quitar', 'Remover', 'Remove'],
  // Points
  avanceNivel: ['Avance al próximo nivel', 'Progresso até o próximo nível', 'Progress to next level'],
  faltan: ['Te faltan {n} puntos para ser «{s}».', 'Faltam {n} pontos para ser «{s}».', '{n} points to become «{s}».'],
  maximo: ['¡Llegaste al nivel más alto!', 'Você chegou ao nível mais alto!', 'You reached the top level!'],
  sinPuntos: ['Todavía no sumaste puntos: tu primer voto vale 20.', 'Você ainda não tem pontos: seu primeiro voto vale 20.', 'No points yet: your first vote is worth 20.'],
  arriba: ['Estás entre el {p} % más participativo de tu comunidad.', 'Você está entre os {p} % mais participativos da sua comunidade.', "You're in the top {p} % most active in your community."],
  sumando: ['Vas sumando: votar y leer los avisos te acerca a los más participativos.', 'Você está somando: votar e ler os avisos te aproxima dos mais participativos.', "You're on your way: voting and reading notices gets you closer to the most active."],
  medallas: ['Medallas', 'Medalhas', 'Badges'],
  comoSume: ['¿Cómo sumé?', 'Como ganhei?', 'How did I earn them?'],
  comoSeSuman: ['Cómo se suman (últimos 12 meses)', 'Como se ganham (últimos 12 meses)', 'How points work (last 12 months)'],
  loUltimo: ['Lo último que sumaste', 'O que você ganhou por último', 'Your latest points'],
  todaviaNada: ['Todavía nada. Votá en la próxima decisión y sumás 20.', 'Ainda nada. Vote na próxima decisão e ganhe 20.', 'Nothing yet. Vote on the next decision and earn 20.'],
  nadieACarga: ['Los puntos salen de lo que hiciste en tu comunidad: nadie los carga a mano.',
    'Os pontos vêm do que você fez na sua comunidade: ninguém os lança à mão.', 'Points come from what you did in your community: nobody types them in.'],
  // Market
  mercadoVecinal: ['Mercado vecinal', 'Mercado entre vizinhos', 'Neighbours market'],
  mercadoLead: ['Comprá, vendé, regalá, canjeá o prestá entre vecinos de confianza, y encontrá lo que se perdió.', 'Compre, venda, doe, troque ou empreste entre vizinhos de confiança, e ache o que se perdeu.', 'Buy, sell, give away, swap or lend between trusted neighbours, and find what was lost.'],
  publicar: ['Publicar', 'Publicar', 'Post'],
  publicando: ['Publicando…', 'Publicando…', 'Posting…'],
  queQueres: ['¿Qué querés hacer?', 'O que você quer fazer?', 'What do you want to do?'],
  cancelar: ['Cancelar', 'Cancelar', 'Cancel'],
  titulo: ['Título', 'Título', 'Title'],
  detalleOpcional: ['Estado, medidas, horario para retirar…', 'Estado, medidas, horário para retirar…', 'Condition, size, pick-up time…'],
  precioEj: ['Precio, ej. 45.000', 'Preço, ex. 450', 'Price, e.g. 450'],
  categoria: ['Categoría', 'Categoria', 'Category'],
  quienLoVe: ['¿Quién lo ve?', 'Quem vê?', 'Who sees it?'],
  agregarFotos: ['Agregar fotos (hasta 4)', 'Adicionar fotos (até 4)', 'Add photos (up to 4)'],
  nFotos: ['{n} foto(s)', '{n} foto(s)', '{n} photo(s)'],
  consentimiento: ['Acepto que mis vecinos vean mi nombre y me escriban a mi WhatsApp por esta publicación. Vence en 30 días.',
    'Aceito que meus vizinhos vejam meu nome e me escrevam no WhatsApp por este anúncio. Vence em 30 dias.', 'I agree that my neighbours see my name and message me on WhatsApp about this post. It expires in 30 days.'],
  todo: ['Todo', 'Tudo', 'All'],
  sinPublicaciones: ['Todavía no hay publicaciones. ¡Sé el primero en ofrecer algo a tus vecinos!', 'Ainda não há anúncios. Seja o primeiro a oferecer algo aos vizinhos!', 'No posts yet. Be the first to offer something to your neighbours!'],
  escribir: ['Escribir', 'Escrever', 'Message'],
  perdidosEncontrados: ['Perdidos y encontrados', 'Achados e perdidos', 'Lost & found'],
  esMio: ['Es mío', 'É meu', "It's mine"],
  loTengo: ['Lo encontré', 'Achei', 'I found it'],
  aparecio: ['Ya apareció', 'Já apareceu', "It's back"],
  consejoPerdido: ['Contá dónde y cuándo lo perdiste. Si es un documento, no publiques sus números.', 'Conte onde e quando perdeu. Se for um documento, não publique os números.', "Say where and when you lost it. If it's a document, don't post its numbers."],
  consejoEncontrado: ['Contá dónde lo encontraste y guardá un detalle para que el dueño lo describa. En la foto, tapá números de documentos.', 'Conte onde achou e guarde um detalhe para o dono descrever. Na foto, cubra números de documentos.', 'Say where you found it and keep one detail back for the owner to describe. Cover document numbers in photos.'],
  mensajePerdido: ['Hola, vi en el portal «{t}». Creo que lo tengo yo.', 'Olá, vi no portal «{t}». Acho que está comigo.', 'Hi, I saw «{t}» on the portal. I think I have it.'],
  mensajeEncontrado: ['Hola, vi en el portal «{t}». Creo que es mío.', 'Olá, vi no portal «{t}». Acho que é meu.', 'Hi, I saw «{t}» on the portal. I think it\'s mine.'],
  reservada: ['Reservada', 'Reservado', 'Reserved'],
  denunciar: ['Denunciar', 'Denunciar', 'Report'],
  misPublicaciones: ['Mis publicaciones', 'Meus anúncios', 'My posts'],
  interesados: ['{n} interesados', '{n} interessados', '{n} interested'],
  disponible: ['Disponible', 'Disponível', 'Available'],
  renovar: ['Renovar', 'Renovar', 'Renew'],
  cerrar: ['Cerrar', 'Encerrar', 'Close'],
  acordar: ['Acordá siempre en un lugar común del edificio o barrio. Si algo no está bien, tocá «Denunciar».',
    'Combine sempre num lugar comum do prédio ou condomínio. Se algo não estiver certo, toque em «Denunciar».', 'Always meet in a shared space. If something looks wrong, tap «Report».'],
  publicado: ['¡Publicado! Tus vecinos ya lo ven y te escriben por WhatsApp.', 'Publicado! Seus vizinhos já veem e podem te escrever no WhatsApp.', 'Posted! Your neighbours can see it and message you on WhatsApp.'],
  graciasAviso: ['Gracias por avisar: la administración lo va a revisar.', 'Obrigado por avisar: a administradora vai revisar.', 'Thanks: your property manager will review it.'],
  noSePudo: ['No pudimos hacerlo. Probá de nuevo en un momento.', 'Não foi possível. Tente de novo em instantes.', "That didn't work. Please try again shortly."],
  // Trades
  oficiosConfianza: ['Oficios de confianza', 'Profissionais de confiança', 'Trusted trades'],
  oficiosLead: ['Plomeros, electricistas, gasistas… los que tus vecinos ya probaron.', 'Encanadores, eletricistas… os que seus vizinhos já aprovaram.', 'Plumbers, electricians… the ones your neighbours already tried.'],
  recomendar: ['Recomendar', 'Recomendar', 'Recommend'],
  aQuien: ['¿A quién recomendás?', 'Quem você recomenda?', 'Who do you recommend?'],
  recomendarA: ['Recomendar a {n}', 'Recomendar {n}', 'Recommend {n}'],
  nombreONegocio: ['Nombre o negocio', 'Nome ou empresa', 'Name or business'],
  telefonoEj: ['Teléfono, ej. 11 5555-0610', 'Telefone com DDD', 'Phone number'],
  zona: ['Zona (opcional)', 'Região (opcional)', 'Area (optional)'],
  comoTeFue: ['¿Cómo te fue?', 'Como foi?', 'How did it go?'],
  comentarioEj: ['Ej.: vino en el día, cobró lo que dijo.', 'Ex.: veio no mesmo dia e cobrou o combinado.', 'E.g. came the same day, charged what was agreed.'],
  confirmoComercial: ['Es un contacto que esta persona ofrece para trabajar, y lo comparto con los vecinos de mi administración.',
    'É um contato que a pessoa oferece para trabalhar, e compartilho com os vizinhos da minha administradora.', "It's a contact this person offers for work, and I share it with my property manager's neighbours."],
  guardando: ['Guardando…', 'Salvando…', 'Saving…'],
  todos: ['Todos', 'Todos', 'All'],
  sinOficios: ['Todavía no hay recomendados. ¿Tenés un plomero o electricista de confianza? Recomendalo y ayudás a todos.',
    'Ainda não há recomendados. Tem um encanador ou eletricista de confiança? Recomende e ajude todos.', 'No recommendations yet. Know a trusted plumber or electrician? Recommend them and help everyone.'],
  trabajaConAdmin: ['Trabaja con tu administración', 'Trabalha com sua administradora', 'Works with your property manager'],
  trabajos: [' · {n} trabajos registrados', ' · {n} trabalhos registrados', ' · {n} jobs on record'],
  sinRecomendaciones: ['Sin recomendaciones todavía', 'Sem recomendações ainda', 'No recommendations yet'],
  recomiendan: ['{e} ★ · {n} vecinos lo recomiendan', '{e} ★ · {n} vizinhos recomendam', '{e} ★ · {n} neighbours recommend'],
  recomiendaUno: ['{e} ★ · 1 vecino lo recomienda', '{e} ★ · 1 vizinho recomenda', '{e} ★ · 1 neighbour recommends'],
  yoTambien: ['Yo también lo recomiendo', 'Eu também recomendo', 'I recommend them too'],
  cambiarOpinion: ['Cambiar mi opinión', 'Mudar minha opinião', 'Change my review'],
  verOpiniones: ['Ver opiniones ({n})', 'Ver opiniões ({n})', 'See reviews ({n})'],
  ocultarOpiniones: ['Ocultar opiniones', 'Ocultar opiniões', 'Hide reviews'],
  graciasRecomendar: ['¡Gracias! Tu recomendación ya ayuda a tus vecinos (y sumaste 10 puntos).', 'Obrigado! Sua recomendação já ajuda seus vizinhos (e você ganhou 10 pontos).', 'Thanks! Your recommendation already helps your neighbours (and you earned 10 points).'],
  mensajeOficio: ['¡Hola! Me pasaron tu contacto mis vecinos. ¿Podrías venir a ver un trabajo?', 'Olá! Meus vizinhos me passaram seu contato. Pode vir ver um serviço?', 'Hi! My neighbours gave me your number. Could you come and look at a job?'],
  mensajeMercado: ['¡Hola! Vi tu publicación «{t}» en el portal de vecinos. ¿Sigue disponible?', 'Olá! Vi seu anúncio «{t}» no portal dos vizinhos. Ainda está disponível?', 'Hi! I saw your post «{t}» on the neighbours portal. Is it still available?'],
} satisfies Record<string, [string, string, string]>;

export type Clave = keyof typeof T;
const INDICE: Record<Idioma, number> = { es: 0, pt: 1, en: 2 };

/** One phrase in a language, with {placeholders} filled in. */
export const traducir = (idioma: Idioma, clave: Clave, vars: Record<string, string | number> = {}) =>
  T[clave][INDICE[idioma]].replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));

export const IdiomaContext = createContext<Idioma>('es');
export const useT = () => {
  const idioma = useContext(IdiomaContext);
  return { idioma, t: (clave: Clave, vars?: Record<string, string | number>) => traducir(idioma, clave, vars), locale: LOCALE[idioma] };
};

export const fechaCorta = (iso: string | null, idioma: Idioma = 'es') =>
  (iso ? new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString(LOCALE[idioma], { day: 'numeric', month: 'short' }) : '');

/** ?lang= in the link wins, then what the neighbour chose before, then the browser, then the community's country. */
export function idiomaInicial(sugerido?: string | null): Idioma {
  const valido = (v: unknown): v is Idioma => v === 'es' || v === 'pt' || v === 'en';
  try {
    const url = new URLSearchParams(window.location.search).get('lang');
    if (valido(url)) return url;
    const guardado = window.localStorage.getItem(CLAVE_GUARDADA);
    if (valido(guardado)) return guardado;
  } catch { /* storage may be unavailable */ }
  if (valido(sugerido) && sugerido !== 'es') return sugerido;
  const navegador = typeof navigator !== 'undefined' ? navigator.language?.slice(0, 2) : 'es';
  return valido(navegador) ? navegador : 'es';
}
export function guardarIdioma(idioma: Idioma) {
  try { window.localStorage.setItem(CLAVE_GUARDADA, idioma); } catch { /* ignore */ }
}

/** Unit and bill words per kind of community, beyond Spanish. */
export const VOCABULARIO: Record<Exclude<Idioma, 'es'>, Record<string, { Unidad: string; expensas: string }>> = {
  pt: { consorcio: { Unidad: 'Unidade', expensas: 'condomínio' }, barrio_cerrado: { Unidad: 'Lote', expensas: 'taxas' }, club: { Unidad: 'Sócio', expensas: 'mensalidades' } },
  en: { consorcio: { Unidad: 'Unit', expensas: 'dues' }, barrio_cerrado: { Unidad: 'Lot', expensas: 'dues' }, club: { Unidad: 'Member', expensas: 'fees' } },
};
