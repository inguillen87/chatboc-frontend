import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Reorder } from 'framer-motion';
import { CalendarDays, ChevronDown, ChevronUp, Copy, FlaskConical, GripVertical, ListChecks, MessageCircle, Plus, Settings2, Share2, Trash2, UploadCloud } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SolapasPanel, idSolapa } from '@/components/ui/solapas-panel';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/use-toast';
import { SurveyPreviewTester } from '@/components/surveys/SurveyPreviewTester';
import { SurveyLogicMap } from '@/components/surveys/SurveyLogicMap';
import type {
  PreguntaTipo,
  SurveyAdmin,
  SurveyConditionalLogic,
  SurveyConditionalLogicV1,
  SurveyConditionalLogicV2,
  SurveyConditionalNodeV2,
  SurveyConditionalOptionSelectedV2,
  SurveyDraftPayload,
  SurveyOptionId,
  SurveyTipo,
} from '@/types/encuestas';
import { cn } from '@/lib/utils';
import { getErrorMessage } from '@/utils/api';
import {
  getPublicSurveyQrUrlFromRecord,
  getPublicSurveyUrlFromRecord,
  getPublicSurveyWhatsAppShareUrl,
} from '@/utils/publicSurveyUrl';
import { parseSurveyConditionalLogic } from '@/utils/surveyConditionalLogic';

interface SurveyEditorProps {
  survey?: SurveyAdmin;
  tenantSlug?: string | null;
  initialDraft?: SurveyDraftPayload;
  onSave: (payload: SurveyDraftPayload) => Promise<void>;
  onPublish?: () => Promise<void>;
  isSaving?: boolean;
  isPublishing?: boolean;
  structureLocked?: boolean;
}

interface LocalOption {
  localId: string;
  id?: SurveyOptionId;
  option_ref?: string | null;
  orden: number;
  texto: string;
  valor?: string;
}

interface LocalConditionalRule {
  sourceLocalId: string;
  sourceOptionLocalId: string;
}

interface LocalQuestion {
  localId: string;
  id?: number;
  question_ref?: string | null;
  logicalRefConflict?: boolean;
  orden: number;
  tipo: PreguntaTipo;
  texto: string;
  obligatoria: boolean;
  min_selecciones?: number | null;
  max_selecciones?: number | null;
  opciones?: LocalOption[];
  conditionalRule?: LocalConditionalRule;
  conditionalLogicV2?: SurveyConditionalLogicV2;
  conditionalLogicInvalid?: boolean;
}

type DemographicQuestionRole = 'general' | 'city' | 'province';

const DEMOGRAPHIC_QUESTION_REFS = {
  city: 'demographic:city',
  province: 'demographic:province',
} as const satisfies Record<Exclude<DemographicQuestionRole, 'general'>, string>;

const demographicRoleOptions: Array<{
  value: DemographicQuestionRole;
  label: string;
  description: string;
}> = [
  {
    value: 'general',
    label: 'Pregunta general',
    description: 'La respuesta se guarda solo dentro de la encuesta.',
  },
  {
    value: 'city',
    label: 'Ciudad o localidad',
    description: 'Habilita filtros, comparaciones y mapas agregados por ciudad.',
  },
  {
    value: 'province',
    label: 'Provincia',
    description: 'Habilita filtros y comparaciones agregadas por provincia.',
  },
];

const resolveQuestionRef = (question: {
  question_ref?: string | null;
  logical_ref?: string | null;
}) => {
  if (question.question_ref !== undefined && question.question_ref !== null && question.question_ref !== '') {
    return question.question_ref;
  }
  if (question.logical_ref !== undefined && question.logical_ref !== null && question.logical_ref !== '') {
    return question.logical_ref;
  }
  return question.question_ref ?? question.logical_ref ?? null;
};

const getDemographicQuestionRole = (
  questionRef?: string | null,
): DemographicQuestionRole => {
  if (questionRef === DEMOGRAPHIC_QUESTION_REFS.city) return 'city';
  if (questionRef === DEMOGRAPHIC_QUESTION_REFS.province) return 'province';
  return 'general';
};

const normalizeDemographicOptionValue = (value?: string) =>
  value?.trim().replace(/\s+/g, ' ') ?? '';

const generateId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);

const createLocalOption = (index: number, partial?: Partial<LocalOption>): LocalOption => {
  const localId = generateId();
  return {
    localId,
    option_ref: `option:${localId}`,
    orden: index,
    texto: '',
    ...partial,
  };
};

const createLocalQuestion = (index: number, partial?: Partial<LocalQuestion>): LocalQuestion => {
  const localId = generateId();
  return {
    localId,
    question_ref: `question:${localId}`,
    orden: index,
    tipo: 'opcion_unica',
    texto: 'Nueva pregunta',
    obligatoria: true,
    opciones: [createLocalOption(1), createLocalOption(2)],
    ...partial,
  };
};

const mapQuestionsToLocal = (
  preguntas?: SurveyDraftPayload['preguntas'] | SurveyAdmin['preguntas'],
): LocalQuestion[] => {
  const sourceQuestions = preguntas ?? [];
  const localQuestions = sourceQuestions.map((pregunta) => {
    const questionRef = resolveQuestionRef(pregunta);
    const logicalRefConflict = Boolean(
      pregunta.question_ref !== undefined
      && pregunta.question_ref !== null
      && pregunta.question_ref !== ''
      && pregunta.logical_ref !== undefined
      && pregunta.logical_ref !== null
      && pregunta.logical_ref !== ''
      && pregunta.question_ref !== pregunta.logical_ref,
    );

    return {
      localId: generateId(),
      id: 'id' in pregunta ? pregunta.id : undefined,
      question_ref: questionRef,
      logicalRefConflict,
      orden: pregunta.orden,
      tipo: pregunta.tipo,
      texto: pregunta.texto,
      obligatoria: pregunta.obligatoria,
      min_selecciones: pregunta.min_selecciones ?? null,
      max_selecciones: pregunta.max_selecciones ?? null,
      opciones: pregunta.opciones?.map((opcion) => ({
        localId: generateId(),
        id: 'id' in opcion ? opcion.id : undefined,
        option_ref: opcion.option_ref,
        orden: opcion.orden,
        texto: opcion.texto,
        valor: opcion.valor,
      })),
    };
  });

  return localQuestions.map((question, questionIndex) => {
    const rawLogic = sourceQuestions[questionIndex]?.conditional_logic;
    const logic = parseSurveyConditionalLogic(rawLogic);
    if (!logic) {
      return rawLogic === undefined || rawLogic === null
        ? question
        : { ...question, conditionalLogicInvalid: true };
    }
    if (logic.version === 2) {
      return {
        ...question,
        conditionalLogicV2: logic,
        conditionalLogicInvalid: !isLocalV2ConditionalRuleValid(logic, localQuestions, questionIndex),
      };
    }

    const sourceIndexes = sourceQuestions.reduce<number[]>((matches, sourceQuestion, sourceIndex) => {
      if (sourceQuestion.orden === logic.show_if.question_order) matches.push(sourceIndex);
      return matches;
    }, []);
    if (sourceIndexes.length !== 1 || sourceIndexes[0] >= questionIndex) {
      return { ...question, conditionalLogicInvalid: true };
    }

    const sourceIndex = sourceIndexes[0];
    if (!['opcion_unica', 'multiple'].includes(sourceQuestions[sourceIndex].tipo)) {
      return { ...question, conditionalLogicInvalid: true };
    }
    const sourceOptionIndexes = (sourceQuestions[sourceIndex].opciones ?? []).reduce<number[]>(
      (matches, sourceOption, optionIndex) => {
        if (sourceOption.orden === logic.show_if.option_order) matches.push(optionIndex);
        return matches;
      },
      [],
    );
    if (sourceOptionIndexes.length !== 1) return { ...question, conditionalLogicInvalid: true };

    const sourceQuestion = localQuestions[sourceIndex];
    const sourceOption = sourceQuestion.opciones?.[sourceOptionIndexes[0]];
    if (!sourceOption) return { ...question, conditionalLogicInvalid: true };

    return {
      ...question,
      conditionalRule: {
        sourceLocalId: sourceQuestion.localId,
        sourceOptionLocalId: sourceOption.localId,
      },
    };
  });
};

const cloneConditionalLogic = (
  value: SurveyConditionalLogic | null | undefined,
): SurveyConditionalLogic | null | undefined => {
  if (value === undefined || value === null) return value;
  const parsed = parseSurveyConditionalLogic(value);
  if (!parsed) throw new Error('La encuesta contiene conditional_logic invalida.');
  return parsed;
};

const cloneDraft = (draft: SurveyDraftPayload): SurveyDraftPayload => ({
  ...draft,
  preguntas: draft.preguntas.map((pregunta) => ({
    ...pregunta,
    conditional_logic: cloneConditionalLogic(pregunta.conditional_logic),
    opciones: pregunta.opciones?.map((opcion) => ({ ...opcion })),
  })),
});

const buildDraftFromSurvey = (survey?: SurveyAdmin): SurveyDraftPayload => ({
  document_ref: survey?.document_ref,
  titulo: survey?.titulo ?? '',
  slug: survey?.slug ?? '',
  descripcion: survey?.descripcion ?? '',
  tipo: survey?.tipo ?? 'opinion',
  inicio_at: survey?.inicio_at ?? null,
  fin_at: survey?.fin_at ?? null,
  politica_unicidad: survey?.politica_unicidad ?? 'libre',
  anonimato: survey?.anonimato ?? false,
  requiere_datos_contacto:
    typeof survey?.requiere_datos_contacto === 'boolean'
      ? survey.requiere_datos_contacto
      : !(survey?.anonimato ?? false),
  es_votacion_envivo: survey?.es_votacion_envivo ?? false,
  mostrar_resultados_envivo: survey?.mostrar_resultados_envivo ?? false,
  permitir_comentarios: survey?.permitir_comentarios ?? false,
  puntos_recompensa: survey?.puntos_recompensa ?? undefined,
  preguntas:
    survey?.preguntas?.map((pregunta, index) => ({
      id: pregunta.id,
      question_ref: resolveQuestionRef(pregunta),
      logical_ref: resolveQuestionRef(pregunta),
      orden: typeof pregunta.orden === 'number' ? pregunta.orden : index + 1,
      tipo: pregunta.tipo,
      texto: pregunta.texto,
      obligatoria: pregunta.obligatoria,
      min_selecciones: pregunta.min_selecciones ?? null,
      max_selecciones: pregunta.max_selecciones ?? null,
      conditional_logic: cloneConditionalLogic(pregunta.conditional_logic),
      opciones: pregunta.opciones?.map((opcion, optIndex) => ({
        id: opcion.id,
        option_ref: opcion.option_ref,
        orden: typeof opcion.orden === 'number' ? opcion.orden : optIndex + 1,
        texto: opcion.texto,
        valor: opcion.valor,
      })),
    })) ?? [],
});

const tipoOptions: Array<{ value: SurveyTipo; label: string }> = [
  { value: 'opinion', label: 'Encuesta Clásica (Opinión)' },
  { value: 'votacion', label: 'Votación Pública (Elección única)' },
  { value: 'sondeo', label: 'Sondeo Rápido' },
  { value: 'planificacion', label: 'Planificación' },
];

const preguntaTipoOptions: Array<{ value: PreguntaTipo; label: string }> = [
  { value: 'opcion_unica', label: 'Opción única' },
  { value: 'multiple', label: 'Selección múltiple' },
  { value: 'abierta', label: 'Respuesta abierta' },
  { value: 'rating_emoji', label: 'Rating con emojis' },
];

const unicidadOptions = [
  { value: 'libre', label: 'Sin restricciones' },
  { value: 'por_cookie', label: 'Una respuesta por navegador' },
  { value: 'por_ip', label: 'Una respuesta por IP' },
  { value: 'por_phone', label: 'Validar por teléfono' },
  { value: 'por_dni', label: 'Validar por documento' },
];

const fallbackDraft: SurveyDraftPayload = {
  titulo: '',
  slug: '',
  descripcion: '',
  tipo: 'opinion',
  inicio_at: null,
  fin_at: null,
  politica_unicidad: 'libre',
  anonimato: false,
  requiere_datos_contacto: false,
  es_votacion_envivo: false,
  mostrar_resultados_envivo: false,
  permitir_comentarios: false,
  puntos_recompensa: undefined,
  preguntas: [],
};

const buildInitialDraft = (survey?: SurveyAdmin, initialDraft?: SurveyDraftPayload) => {
  if (survey) {
    return buildDraftFromSurvey(survey);
  }
  if (initialDraft) {
    return cloneDraft(initialDraft);
  }
  return { ...fallbackDraft };
};

const buildInitialQuestions = (survey?: SurveyAdmin, initialDraft?: SurveyDraftPayload) => {
  if (survey) {
    const mapped = mapQuestionsToLocal(survey.preguntas);
    return mapped.length ? mapped : [createLocalQuestion(1)];
  }
  if (initialDraft) {
    const mapped = mapQuestionsToLocal(initialDraft.preguntas);
    return mapped.length ? mapped : [createLocalQuestion(1)];
  }
  return [createLocalQuestion(1)];
};

const isCompatibleConditionalSource = (question: LocalQuestion) =>
  (question.tipo === 'opcion_unica' || question.tipo === 'multiple') && Boolean(question.opciones?.length);

const v2ConditionalLeaves = (node: SurveyConditionalNodeV2): SurveyConditionalOptionSelectedV2[] =>
  node.kind === 'option_selected' ? [node] : node.children.flatMap(v2ConditionalLeaves);

const v2MandatoryConditionalLeaves = (node: SurveyConditionalNodeV2): SurveyConditionalOptionSelectedV2[] => {
  if (node.kind === 'option_selected') return [node];
  return node.operator === 'and' ? node.children.flatMap(v2MandatoryConditionalLeaves) : [];
};

const ensureStableLocalRefs = (questions: LocalQuestion[]): LocalQuestion[] =>
  questions.map((question) => ({
    ...question,
    question_ref: question.question_ref || `question:${question.localId}`,
    opciones: question.opciones?.map((option) => ({
      ...option,
      option_ref: option.option_ref || `option:${option.localId}`,
    })),
  }));

const replaceV2ConditionalLeaf = (
  node: SurveyConditionalNodeV2,
  currentQuestionRef: string,
  currentOptionRef: string,
  replacement: Extract<SurveyConditionalNodeV2, { kind: 'option_selected' }>,
): SurveyConditionalNodeV2 => {
  if (node.kind === 'option_selected') {
    return node.question_ref === currentQuestionRef && node.option_ref === currentOptionRef
      ? replacement
      : node;
  }
  return {
    ...node,
    children: node.children.map((child) => replaceV2ConditionalLeaf(
      child,
      currentQuestionRef,
      currentOptionRef,
      replacement,
    )),
  };
};

const replaceQuestionRefInConditionalNode = (
  node: SurveyConditionalNodeV2,
  currentQuestionRef: string,
  nextQuestionRef: string,
): SurveyConditionalNodeV2 => {
  if (node.kind === 'option_selected') {
    return node.question_ref === currentQuestionRef
      ? { ...node, question_ref: nextQuestionRef }
      : node;
  }
  return {
    ...node,
    children: node.children.map((child) => replaceQuestionRefInConditionalNode(
      child,
      currentQuestionRef,
      nextQuestionRef,
    )),
  };
};

const getDemographicContractError = (questions: LocalQuestion[]): string | null => {
  const usedRefs = new Set<string>();

  for (const [questionIndex, question] of questions.entries()) {
    if (question.logicalRefConflict) {
      return `La pregunta ${questionIndex + 1} tiene referencias internas incompatibles.`;
    }

    const questionRef = question.question_ref ?? null;
    const role = getDemographicQuestionRole(questionRef);
    if (role === 'general' || !questionRef) continue;

    if (usedRefs.has(questionRef)) {
      const roleLabel = role === 'city' ? 'Ciudad o localidad' : 'Provincia';
      return `El uso “${roleLabel}” solo puede asignarse a una pregunta.`;
    }
    usedRefs.add(questionRef);

    if (question.tipo !== 'opcion_unica') {
      return `La pregunta ${questionIndex + 1} debe ser de opción única para segmentar por ubicación.`;
    }

    const options = question.opciones ?? [];
    if (options.some((option) => /[\u0000-\u001F\u007F]/.test(option.valor ?? ''))) {
      return `Los valores para informes de la pregunta ${questionIndex + 1} contienen caracteres no permitidos.`;
    }
    const normalizedValues = options.map((option) => normalizeDemographicOptionValue(option.valor));
    if (!options.length || normalizedValues.some((value) => !value)) {
      return `Completá el valor para informes de todas las opciones de la pregunta ${questionIndex + 1}.`;
    }
    if (normalizedValues.some((value) => value.length > 120)) {
      return `Los valores para informes de la pregunta ${questionIndex + 1} pueden tener hasta 120 caracteres.`;
    }
    const uniqueValues = new Set(normalizedValues.map((value) => value.toLocaleLowerCase('es-AR')));
    if (uniqueValues.size !== normalizedValues.length) {
      return `Los valores para informes de la pregunta ${questionIndex + 1} no pueden repetirse.`;
    }
  }

  return null;
};

const isLocalV2ConditionalRuleValid = (
  rule: SurveyConditionalLogicV2,
  questions: LocalQuestion[],
  targetIndex: number,
) => {
  const parsed = parseSurveyConditionalLogic(rule);
  if (!parsed || parsed.version !== 2) return false;
  const referencesAreValid = v2ConditionalLeaves(parsed.show_if).every((node) => {
  const sourceIndexes = questions.reduce<number[]>((indexes, candidate, index) => {
    if (candidate.question_ref === node.question_ref) indexes.push(index);
    return indexes;
  }, []);
  if (sourceIndexes.length !== 1 || sourceIndexes[0] >= targetIndex) return false;
  const source = questions[sourceIndexes[0]];
  return isCompatibleConditionalSource(source)
    && (Array.isArray(source?.opciones) ? source.opciones : []).filter((option) => option.option_ref === node.option_ref).length === 1;
  });
  if (!referencesAreValid) return false;

  const mandatorySingleChoiceOptions = new Map<string, string>();
  for (const leaf of v2MandatoryConditionalLeaves(parsed.show_if)) {
    const source = questions.find((question) => question.question_ref === leaf.question_ref);
    if (source?.tipo !== 'opcion_unica') continue;
    const previousOptionRef = mandatorySingleChoiceOptions.get(leaf.question_ref);
    if (previousOptionRef !== undefined && previousOptionRef !== leaf.option_ref) return false;
    mandatorySingleChoiceOptions.set(leaf.question_ref, leaf.option_ref);
  }
  return true;
};

const sanitizeLocalConditionalRules = (questions: LocalQuestion[]): LocalQuestion[] =>
  questions.map((question, questionIndex) => {
    if (question.conditionalLogicV2) {
      return {
        ...question,
        conditionalLogicInvalid: !isLocalV2ConditionalRuleValid(
          question.conditionalLogicV2,
          questions,
          questionIndex,
        ),
      };
    }
    const rule = question.conditionalRule;
    if (!rule) return question;

    const sourceIndex = questions.findIndex((candidate) => candidate.localId === rule.sourceLocalId);
    const sourceQuestion = sourceIndex >= 0 ? questions[sourceIndex] : undefined;
    const sourceOptionExists = sourceQuestion?.opciones?.some(
      (option) => option.localId === rule.sourceOptionLocalId,
    );
    if (
      sourceIndex < 0 ||
      sourceIndex >= questionIndex ||
      !sourceQuestion ||
      !isCompatibleConditionalSource(sourceQuestion) ||
      !sourceOptionExists
    ) {
      return { ...question, conditionalRule: undefined };
    }
    return question;
  });

const serializeConditionalRule = (
  question: LocalQuestion,
  questionIndex: number,
  questions: LocalQuestion[],
): SurveyConditionalLogic | null => {
  if (question.conditionalLogicV2) return question.conditionalLogicV2;
  const rule = question.conditionalRule;
  if (!rule) return null;

  const sourceIndex = questions.findIndex((candidate) => candidate.localId === rule.sourceLocalId);
  if (sourceIndex < 0 || sourceIndex >= questionIndex) return null;
  const sourceQuestion = questions[sourceIndex];
  if (!isCompatibleConditionalSource(sourceQuestion)) return null;
  const sourceOptionIndex = (sourceQuestion.opciones ?? []).findIndex(
    (option) => option.localId === rule.sourceOptionLocalId,
  );
  if (sourceOptionIndex < 0) return null;

  return {
    version: 1,
    show_if: {
      question_order: sourceIndex + 1,
      option_order: sourceOptionIndex + 1,
    },
  };
};

// Accessible names for icon-only actions. They keep the visible words of the option or question;
// the position only fills in while that text is still empty.
const visibleOrPosition = (texto: string | undefined, index: number) => {
  const visible = (texto ?? '').trim();
  return visible ? `«${visible}»` : String(index + 1);
};

const removeOptionLabel = (optionText: string | undefined, optionIndex: number, questionText: string | undefined, questionIndex: number) =>
  `Eliminar opción ${visibleOrPosition(optionText, optionIndex)} de la pregunta ${visibleOrPosition(questionText, questionIndex)}`;

const removeQuestionLabel = (questionText: string | undefined, questionIndex: number) =>
  `Eliminar pregunta ${visibleOrPosition(questionText, questionIndex)}`;

export const SurveyEditor = ({
  survey,
  tenantSlug,
  initialDraft,
  onSave,
  onPublish,
  isSaving,
  isPublishing,
  structureLocked = false,
}: SurveyEditorProps) => {
  // Ids that tie each control to the visible title and hint next to it.
  const fieldIds = useId();
  const panelId = useId();
  const [formValues, setFormValues] = useState<SurveyDraftPayload>(() => buildInitialDraft(survey, initialDraft));
  const [questions, setQuestions] = useState<LocalQuestion[]>(() => buildInitialQuestions(survey, initialDraft));
  const [submissionAction, setSubmissionAction] = useState<'save' | 'publish' | null>(null);
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [parte, setParte] = useState<'preguntas' | 'reglas' | 'probar' | 'compartir'>('preguntas');
  // A long questionnaire opens folded: each question is a line, and only the one being written takes room.
  const [plegadas, setPlegadas] = useState<Set<string>>(() => new Set(questions.length > 2 ? questions.slice(1).map((question) => question.localId) : []));
  const ultimas = useRef({ preguntas: questions, cargadas: false });
  ultimas.current.preguntas = questions;
  /** After saving, the questions come back from the service with new ids: what was open stays open. */
  const cargarPreguntas = (preguntas: Parameters<typeof mapQuestionsToLocal>[0]) => {
    const recibidas = mapQuestionsToLocal(preguntas);
    const next = recibidas.length ? recibidas : [createLocalQuestion(1)];
    const { preguntas: antes, cargadas } = ultimas.current;
    const mismas = cargadas && antes.length === next.length;
    setPlegadas((prev) => new Set(next
      .filter((_, index) => (mismas ? prev.has(antes[index].localId) : next.length > 2 && index > 0))
      .map((question) => question.localId)));
    ultimas.current = { preguntas: next, cargadas: true };
    setQuestions(next);
  };
  const [conMasOpciones, setConMasOpciones] = useState<Set<string>>(new Set());
  const submissionLockRef = useRef(false);

  useEffect(() => {
    if (survey) {
      setFormValues(buildDraftFromSurvey(survey));
      cargarPreguntas(survey.preguntas);
      return;
    }

    if (initialDraft) {
      setFormValues(cloneDraft(initialDraft));
      cargarPreguntas(initialDraft.preguntas);
      return;
    }

    setFormValues({ ...fallbackDraft });
    setQuestions((prev) => (prev.length ? prev : [createLocalQuestion(1)]));
  }, [survey, initialDraft]);

  useEffect(() => {
    if (!questions.length) {
      setQuestions([createLocalQuestion(1)]);
    }
  }, [questions.length]);

  const handleQuestionChange = (localId: string, partial: Partial<LocalQuestion>) => {
    setQuestions((prev) =>
      sanitizeLocalConditionalRules(
        prev.map((question) => (question.localId === localId ? { ...question, ...partial } : question)),
      ),
    );
  };

  const handleDemographicRoleChange = (
    localId: string,
    role: DemographicQuestionRole,
  ) => {
    const target = questions.find((question) => question.localId === localId);
    if (!target || target.id !== undefined || structureLocked) return;

    const currentQuestionRef = target.question_ref || `question:${target.localId}`;
    const nextQuestionRef = role === 'general'
      ? `question:${target.localId}`
      : DEMOGRAPHIC_QUESTION_REFS[role];

    const conflictingQuestion = questions.find(
      (question) => question.localId !== localId && question.question_ref === nextQuestionRef,
    );
    if (conflictingQuestion) {
      setSubmissionError('Ese uso de segmentación ya está asignado a otra pregunta.');
      toast({
        title: 'Uso de segmentación duplicado',
        description: 'Cada encuesta puede tener una sola pregunta de ciudad y una sola de provincia.',
        variant: 'destructive',
      });
      return;
    }

    setSubmissionError(null);
    setQuestions((previous) => sanitizeLocalConditionalRules(previous.map((question) => {
      const conditionalLogicV2 = question.conditionalLogicV2
        ? {
            ...question.conditionalLogicV2,
            show_if: replaceQuestionRefInConditionalNode(
              question.conditionalLogicV2.show_if,
              currentQuestionRef,
              nextQuestionRef,
            ) as SurveyConditionalLogicV2['show_if'],
          }
        : undefined;

      if (question.localId !== localId) {
        return conditionalLogicV2 ? { ...question, conditionalLogicV2 } : question;
      }

      const needsChoiceOptions = role !== 'general' && !(question.opciones?.length);
      return {
        ...question,
        question_ref: nextQuestionRef,
        logicalRefConflict: false,
        tipo: role === 'general' ? question.tipo : 'opcion_unica',
        opciones: needsChoiceOptions
          ? [createLocalOption(1), createLocalOption(2)]
          : question.opciones,
        conditionalLogicV2,
      };
    })));
  };

  const handleUpgradeConditionalRule = (localId: string) => {
    setQuestions((previous) => {
      const withRefs = ensureStableLocalRefs(previous);
      const targetIndex = withRefs.findIndex((question) => question.localId === localId);
      const target = withRefs[targetIndex];
      const simpleRule = target?.conditionalRule;
      if (!target || targetIndex <= 0 || !simpleRule) return previous;
      const source = withRefs.find((question) => question.localId === simpleRule.sourceLocalId);
      const option = source?.opciones?.find((candidate) => candidate.localId === simpleRule.sourceOptionLocalId);
      if (!source?.question_ref || !option?.option_ref) return previous;

      return sanitizeLocalConditionalRules(withRefs.map((question) => (
        question.localId === localId
          ? {
              ...question,
              conditionalRule: undefined,
              conditionalLogicInvalid: false,
              conditionalLogicV2: {
                version: 2,
                show_if: {
                  kind: 'group',
                  operator: 'and',
                  children: [{
                    kind: 'option_selected',
                    question_ref: source.question_ref,
                    option_ref: option.option_ref,
                  }],
                },
              },
            }
          : question
      )));
    });
  };

  const handleV2OperatorChange = (localId: string, operator: 'and' | 'or') => {
    setQuestions((previous) => sanitizeLocalConditionalRules(previous.map((question) => {
      if (question.localId !== localId || !question.conditionalLogicV2) return question;
      return {
        ...question,
        conditionalLogicV2: {
          ...question.conditionalLogicV2,
          show_if: { ...question.conditionalLogicV2.show_if, operator },
        },
      };
    })));
  };

  const handleAddV2Condition = (localId: string) => {
    const withRefs = ensureStableLocalRefs(questions);
    const targetIndex = withRefs.findIndex((question) => question.localId === localId);
    const target = withRefs[targetIndex];
    if (!target?.conditionalLogicV2 || target.conditionalLogicV2.show_if.children.length >= 16) return;

    const leaves = v2ConditionalLeaves(target.conditionalLogicV2.show_if);
    const existing = new Set(leaves.map((node) => `${node.question_ref}\u0000${node.option_ref}`));
    const usedQuestionRefs = new Set(leaves.map((node) => node.question_ref));
    let nextLeaf: SurveyConditionalOptionSelectedV2 | undefined;
    const compatibleSources = withRefs.slice(0, targetIndex).filter(isCompatibleConditionalSource);
    const orderedSources = [
      ...compatibleSources.filter((source) => !source.question_ref || !usedQuestionRefs.has(source.question_ref)),
      ...compatibleSources.filter((source) => source.question_ref && usedQuestionRefs.has(source.question_ref)),
    ];
    for (const source of orderedSources) {
      if (!source.question_ref) continue;
      if (
        target.conditionalLogicV2.show_if.operator === 'and'
        && source.tipo === 'opcion_unica'
        && usedQuestionRefs.has(source.question_ref)
      ) continue;
      for (const option of source.opciones ?? []) {
        if (!option.option_ref || existing.has(`${source.question_ref}\u0000${option.option_ref}`)) continue;
        nextLeaf = {
          kind: 'option_selected',
          question_ref: source.question_ref,
          option_ref: option.option_ref,
        };
        break;
      }
      if (nextLeaf) break;
    }
    if (!nextLeaf) {
      setSubmissionError('No hay otra respuesta anterior para sumar como condición.');
      return;
    }
    setSubmissionError(null);
    setQuestions(sanitizeLocalConditionalRules(withRefs.map((question) => (
      question.localId === localId
        ? {
            ...question,
            conditionalLogicV2: {
              ...question.conditionalLogicV2!,
              show_if: {
                ...question.conditionalLogicV2!.show_if,
                children: [...question.conditionalLogicV2!.show_if.children, nextLeaf!],
              },
            },
          }
        : question
    ))));
  };

  const handleReplaceV2Leaf = (
    localId: string,
    currentQuestionRef: string,
    currentOptionRef: string,
    replacement: Extract<SurveyConditionalNodeV2, { kind: 'option_selected' }>,
  ) => {
    const target = questions.find((question) => question.localId === localId);
    const otherLeaves = target?.conditionalLogicV2
      ? v2ConditionalLeaves(target.conditionalLogicV2.show_if).filter(
          (leaf) => leaf.question_ref !== currentQuestionRef || leaf.option_ref !== currentOptionRef,
        )
      : [];
    if (otherLeaves.some(
      (leaf) => leaf.question_ref === replacement.question_ref && leaf.option_ref === replacement.option_ref,
    )) {
      setSubmissionError('Esa condición ya está. Elegí otra.');
      return;
    }
    const replacementSource = questions.find((question) => question.question_ref === replacement.question_ref);
    if (
      target?.conditionalLogicV2?.show_if.operator === 'and'
      && replacementSource?.tipo === 'opcion_unica'
      && otherLeaves.some((leaf) => leaf.question_ref === replacement.question_ref)
    ) {
      setSubmissionError('Con «Todas» no se pueden pedir dos respuestas distintas de una pregunta de opción única.');
      return;
    }
    setSubmissionError(null);
    setQuestions((previous) => sanitizeLocalConditionalRules(previous.map((question) => {
      if (question.localId !== localId || !question.conditionalLogicV2) return question;
      return {
        ...question,
        conditionalLogicV2: {
          ...question.conditionalLogicV2,
          show_if: replaceV2ConditionalLeaf(
            question.conditionalLogicV2.show_if,
            currentQuestionRef,
            currentOptionRef,
            replacement,
          ) as SurveyConditionalLogicV2['show_if'],
        },
      };
    })));
  };

  const handleOptionChange = (questionId: string, optionId: string, partial: Partial<LocalOption>) => {
    setQuestions((prev) =>
      prev.map((question) => {
        if (question.localId !== questionId) return question;
        return {
          ...question,
          opciones: (Array.isArray(question.opciones) ? question.opciones : []).map((option) =>
            option.localId === optionId ? { ...option, ...partial } : option,
          ),
        };
      }),
    );
  };

  const handleAddQuestion = () => {
    const nueva = createLocalQuestion(questions.length + 1);
    if (questions.length >= 2) setPlegadas(new Set(questions.map((question) => question.localId)));
    setQuestions((prev) => [...prev, nueva]);
  };

  /** Same as dragging, for whoever cannot drag (keyboard, switch, a shaky hand). */
  const handleMoveQuestion = (index: number, step: -1 | 1) => {
    const next = [...questions];
    const [moved] = next.splice(index, 1);
    next.splice(index + step, 0, moved);
    handleQuestionsReorder(next);
  };

  const alternar = (localId: string) => setPlegadas((prev) => {
    const next = new Set(prev);
    if (!next.delete(localId)) next.add(localId);
    return next;
  });

  const handleRemoveQuestion = (localId: string) => {
    setQuestions((prev) => sanitizeLocalConditionalRules(prev.filter((question) => question.localId !== localId)));
  };

  const handleAddOption = (questionId: string) => {
    setQuestions((prev) =>
      prev.map((question) => {
        if (question.localId !== questionId) return question;
        const next = [...(question.opciones ?? []), createLocalOption((question.opciones?.length ?? 0) + 1)];
        return { ...question, opciones: next };
      }),
    );
  };

  const handleRemoveOption = (questionId: string, optionId: string) => {
    setQuestions((prev) =>
      sanitizeLocalConditionalRules(
        prev.map((question) => {
          if (question.localId !== questionId) return question;
          return { ...question, opciones: (Array.isArray(question.opciones) ? question.opciones : []).filter((option) => option.localId !== optionId) };
        }),
      ),
    );
  };

  const handleQuestionsReorder = (nextQuestions: LocalQuestion[]) => {
    if (structureLocked) return;
    const sanitized = sanitizeLocalConditionalRules(nextQuestions);
    const wouldDropAdaptiveRule = nextQuestions.some(
      (question, index) => Boolean(question.conditionalRule) && !sanitized[index]?.conditionalRule,
    );
    const wouldInvalidateV2Rule = nextQuestions.some(
      (question, index) => Boolean(question.conditionalLogicV2) && sanitized[index]?.conditionalLogicInvalid,
    );
    if (wouldDropAdaptiveRule || wouldInvalidateV2Rule) {
      setSubmissionError(
        'Esta pregunta depende de otra: no puede quedar antes.',
      );
      return;
    }
    setSubmissionError(null);
    setQuestions(sanitized);
  };

  const normalizeDateValue = (value?: string | null) => {
    if (!value) return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) {
      return trimmed;
    }
    return parsed.toISOString();
  };

  const formatDateInputValue = (value?: string | null) => {
    if (!value) return '';
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      return '';
    }
    const year = parsed.getFullYear();
    const month = String(parsed.getMonth() + 1).padStart(2, '0');
    const day = String(parsed.getDate()).padStart(2, '0');
    const hours = String(parsed.getHours()).padStart(2, '0');
    const minutes = String(parsed.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  };

  const handleDateChange = (key: 'inicio_at' | 'fin_at') => (event: ChangeEvent<HTMLInputElement>) => {
    const { value } = event.target;
    setFormValues((prev) => ({
      ...prev,
      [key]: value ? new Date(value).toISOString() : null,
    }));
  };

  const preparedPayload = useMemo<SurveyDraftPayload>(() => ({
    ...formValues,
    slug: formValues.slug?.trim() || undefined,
    inicio_at: normalizeDateValue(formValues.inicio_at),
    fin_at: normalizeDateValue(formValues.fin_at),
    preguntas: questions.map((question, index) => ({
      id: question.id,
      question_ref: question.question_ref,
      logical_ref: question.question_ref,
      orden: index + 1,
      tipo: question.tipo,
      texto: question.texto.trim(),
      obligatoria: question.obligatoria,
      min_selecciones: question.tipo === 'multiple' ? question.min_selecciones ?? null : null,
      max_selecciones: question.tipo === 'multiple' ? question.max_selecciones ?? null : null,
      conditional_logic: serializeConditionalRule(question, index, questions),
      opciones:
        question.tipo === 'abierta'
          ? undefined
          : (Array.isArray(question.opciones) ? question.opciones : []).map((option, optIndex) => ({
              id: option.id,
              option_ref: option.option_ref,
              orden: optIndex + 1,
              texto: option.texto,
              valor: getDemographicQuestionRole(question.question_ref) === 'general'
                ? option.valor
                : normalizeDemographicOptionValue(option.valor),
            })),
    })),
  }), [formValues, questions]);

  const runSubmission = async (
    action: 'save' | 'publish',
    submit: () => Promise<void>,
    fallbackError: string,
  ) => {
    if (submissionLockRef.current || isSaving || isPublishing) return;

    submissionLockRef.current = true;
    setSubmissionAction(action);
    setSubmissionError(null);

    try {
      await submit();
    } catch (error) {
      setSubmissionError(getErrorMessage(error, fallbackError));
    } finally {
      submissionLockRef.current = false;
      setSubmissionAction(null);
    }
  };

  const validatePayload = () => {
    if (!formValues.titulo.trim()) {
      setSubmissionError('El título es obligatorio.');
      toast({ title: 'El título es obligatorio', variant: 'destructive' });
      return false;
    }
    if (!preparedPayload.preguntas.length) {
      setSubmissionError('Agregá al menos una pregunta.');
      toast({ title: 'Agregá al menos una pregunta', variant: 'destructive' });
      return false;
    }
    if (questions.some((question) => question.conditionalLogicInvalid)) {
      setSubmissionError('Hay una pregunta que depende de otra que ya no está. Corregila o desactivá esa condición antes de guardar.');
      toast({ title: 'Revisá de qué depende cada pregunta', variant: 'destructive' });
      return false;
    }
    const demographicContractError = getDemographicContractError(questions);
    if (demographicContractError) {
      setSubmissionError(demographicContractError);
      toast({ title: 'Revisá la segmentación geográfica', variant: 'destructive' });
      return false;
    }

    return true;
  };

  const handleSave = async () => {
    if (!validatePayload()) return;

    await runSubmission('save', () => onSave(preparedPayload), 'No pudimos guardar la encuesta.');
  };

  const handlePublish = async () => {
    if (!onPublish || !validatePayload()) return;

    await runSubmission(
      'publish',
      async () => {
        await onSave(preparedPayload);
        await onPublish();
      },
      'No pudimos guardar y publicar la encuesta.',
    );
  };

  const isSubmissionPending = submissionAction !== null || Boolean(isSaving) || Boolean(isPublishing);

  const publicUrl = useMemo(
    () => getPublicSurveyUrlFromRecord(survey, { tenantSlug }),
    [survey, tenantSlug],
  );

  const whatsappShareUrl = useMemo(
    () => getPublicSurveyWhatsAppShareUrl(
      publicUrl,
      survey?.titulo
        ? `Participá de la encuesta “${survey.titulo}” y sumá tu voz a la toma de decisiones.`
        : 'Participá de esta encuesta y sumá tu voz a la toma de decisiones.',
    ),
    [publicUrl, survey?.titulo],
  );

  const qrUrl = getPublicSurveyQrUrlFromRecord(survey, { size: 512, tenantSlug });

  return (
    <fieldset
      className="min-w-0 space-y-4 border-0 p-0 [&_:is(input,textarea,button)]:scroll-mb-24"
      disabled={isSubmissionPending}
      aria-busy={isSubmissionPending}
    >
      {structureLocked && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-foreground">
          Esta encuesta ya está publicada. Podés corregir textos, fechas y configuración, pero para agregar o quitar
          preguntas/opciones tenés que crear una nueva versión editable.
        </div>
      )}
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="space-y-1.5">
          <Label htmlFor="survey-title">Título</Label>
          <Input
            id="survey-title"
            value={formValues.titulo}
            onChange={(event) => setFormValues((prev) => ({ ...prev, titulo: event.target.value }))}
            placeholder="Lo primero que lee quien participa"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="survey-description">Descripción</Label>
          <Textarea
            id="survey-description"
            value={formValues.descripcion ?? ''}
            onChange={(event) => setFormValues((prev) => ({ ...prev, descripcion: event.target.value }))}
            placeholder="Para qué es y qué van a hacer con las respuestas"
            rows={2}
            className="min-h-[2.75rem]"
          />
        </div>
      </div>

      <SolapasPanel nombre="Partes de la encuesta" panelId={panelId} activa={parte} onCambiar={(id) => setParte(id as typeof parte)}
        solapas={[
          { id: 'preguntas', label: 'Preguntas', icon: ListChecks, aviso: String(questions.length) },
          { id: 'reglas', label: 'Reglas y fechas', icon: Settings2 },
          { id: 'probar', label: 'Probar', icon: FlaskConical },
          ...(survey?.estado === 'publicada' ? [{ id: 'compartir', label: 'Compartir', icon: Share2 }] : []),
        ]} />

      <div id={panelId} role="tabpanel" aria-labelledby={idSolapa(panelId, parte)}>
      <div hidden={parte !== 'reglas'} className="space-y-4">
      <section aria-labelledby={`${fieldIds}-reglas`} className="rounded-2xl border border-border/70 bg-card p-4">
        <h3 id={`${fieldIds}-reglas`} className="flex flex-wrap items-center gap-2 text-base font-semibold">Quién participa y hasta cuándo
          {formValues.tipo === 'votacion' && <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-900 dark:bg-blue-500/20 dark:text-blue-100">Votación pública</span>}</h3>
        {formValues.tipo === 'votacion' && (
          <p className="mt-2 rounded-xl bg-blue-500/10 px-3 py-2 text-sm text-foreground">En una votación conviene pedir documento o teléfono, para que cada persona vote una sola vez.</p>
        )}
        <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor={`${fieldIds}-tipo`}>Tipo</Label>
            <Select
              value={formValues.tipo}
              onValueChange={(value: SurveyTipo) => setFormValues((prev) => ({ ...prev, tipo: value }))}
            >
              <SelectTrigger id={`${fieldIds}-tipo`}>
                <SelectValue placeholder="Seleccioná un tipo" />
              </SelectTrigger>
              <SelectContent>
                {tipoOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${fieldIds}-politica-unicidad`}>Respuestas por persona</Label>
            <Select
              value={formValues.politica_unicidad}
              onValueChange={(value: SurveyDraftPayload['politica_unicidad']) =>
                setFormValues((prev) => ({ ...prev, politica_unicidad: value }))
              }
            >
              <SelectTrigger id={`${fieldIds}-politica-unicidad`}>
                <SelectValue placeholder="Seleccioná una opción" />
              </SelectTrigger>
              <SelectContent>
                {unicidadOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="inicio-at">Inicio</Label>
            <Input
              id="inicio-at"
              type="datetime-local"
              value={formatDateInputValue(formValues.inicio_at)}
              onChange={handleDateChange('inicio_at')}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="fin-at">Fin</Label>
            <Input
              id="fin-at"
              type="datetime-local"
              value={formatDateInputValue(formValues.fin_at)}
              onChange={handleDateChange('fin_at')}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="survey-slug">Dirección web</Label>
            <Input
              id="survey-slug"
              value={formValues.slug ?? ''}
              onChange={(event) => setFormValues((prev) => ({ ...prev, slug: event.target.value }))}
              placeholder="Opcional. Ej.: plan-ambiental"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="survey-reward-points">Puntos por participar</Label>
            <Input
              id="survey-reward-points"
              type="number"
              inputMode="numeric"
              min={0}
              value={formValues.puntos_recompensa ?? ''}
              onChange={(event) =>
                setFormValues((prev) => ({
                  ...prev,
                  puntos_recompensa: event.target.value ? Number(event.target.value) : undefined,
                }))
              }
              placeholder="Opcional. Ej.: 50"
            />
          </div>
        </div>
      </section>
      <section aria-labelledby={`${fieldIds}-datos`} className="rounded-2xl border border-border/70 bg-card p-4">
        <h3 id={`${fieldIds}-datos`} className="text-base font-semibold">Datos y resultados</h3>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 px-3 py-2.5">
              <div className="min-w-0">
                <p id={`${fieldIds}-anonimato-title`} className="text-sm font-semibold">Encuesta anónima</p>
                <p id={`${fieldIds}-anonimato-hint`} className="text-sm text-muted-foreground">No se piden datos personales.</p>
              </div>
              <Switch
                aria-labelledby={`${fieldIds}-anonimato-title`}
                aria-describedby={`${fieldIds}-anonimato-hint`}
                checked={formValues.anonimato}
                onCheckedChange={(checked) => setFormValues((prev) => ({ ...prev, anonimato: checked, requiere_datos_contacto: !checked }))}
              />
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 px-3 py-2.5">
              <div className="min-w-0">
                <p id={`${fieldIds}-contacto-title`} className="text-sm font-semibold">Solicitar datos de contacto</p>
                <p id={`${fieldIds}-contacto-hint`} className="text-sm text-muted-foreground">Documento o teléfono, para que nadie responda dos veces.</p>
              </div>
              <Switch
                aria-labelledby={`${fieldIds}-contacto-title`}
                aria-describedby={`${fieldIds}-contacto-hint`}
                checked={formValues.requiere_datos_contacto}
                onCheckedChange={(checked) => setFormValues((prev) => ({ ...prev, requiere_datos_contacto: checked }))}
              />
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 px-3 py-2.5">
              <div className="min-w-0">
                <p id={`${fieldIds}-envivo-title`} className="text-sm font-semibold">Activar votación en vivo</p>
                <p id={`${fieldIds}-envivo-hint`} className="text-sm text-muted-foreground">Las respuestas se ven mientras van llegando.</p>
              </div>
              <Switch
                aria-labelledby={`${fieldIds}-envivo-title`}
                aria-describedby={`${fieldIds}-envivo-hint`}
                checked={Boolean(formValues.es_votacion_envivo)}
                onCheckedChange={(checked) => setFormValues((prev) => ({ ...prev, es_votacion_envivo: checked }))}
              />
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 px-3 py-2.5">
              <div className="min-w-0">
                <p id={`${fieldIds}-resultados-title`} className="text-sm font-semibold">Mostrar resultados en vivo</p>
                <p id={`${fieldIds}-resultados-hint`} className="text-sm text-muted-foreground">Quien participa ve las barras y los porcentajes.</p>
              </div>
              <Switch
                aria-labelledby={`${fieldIds}-resultados-title`}
                aria-describedby={`${fieldIds}-resultados-hint`}
                checked={Boolean(formValues.mostrar_resultados_envivo)}
                onCheckedChange={(checked) => setFormValues((prev) => ({ ...prev, mostrar_resultados_envivo: checked }))}
              />
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 px-3 py-2.5">
              <div className="min-w-0">
                <p id={`${fieldIds}-comentarios-title`} className="text-sm font-semibold">Permitir comentarios</p>
                <p id={`${fieldIds}-comentarios-hint`} className="text-sm text-muted-foreground">Cada persona puede agregar lo que piensa.</p>
              </div>
              <Switch
                aria-labelledby={`${fieldIds}-comentarios-title`}
                aria-describedby={`${fieldIds}-comentarios-hint`}
                checked={Boolean(formValues.permitir_comentarios)}
                onCheckedChange={(checked) => setFormValues((prev) => ({ ...prev, permitir_comentarios: checked }))}
              />
            </div>
        </div>
      </section>
      </div>

      <div hidden={parte !== 'preguntas'} className="space-y-3">
          <Reorder.Group axis="y" values={questions} onReorder={handleQuestionsReorder} className="max-w-none space-y-3">
            {questions.map((question, questionIndex) => {
              const compatibleSources = questions
                .slice(0, questionIndex)
                .filter(isCompatibleConditionalSource);
              const selectedSource = compatibleSources.find(
                (sourceQuestion) => sourceQuestion.localId === question.conditionalRule?.sourceLocalId,
              );
              const v2Leaves = question.conditionalLogicV2
                ? v2ConditionalLeaves(question.conditionalLogicV2.show_if)
                : [];
              const demographicRole = getDemographicQuestionRole(question.question_ref);
              const demographicRoleDescription = demographicRoleOptions.find(
                (option) => option.value === demographicRole,
              )?.description;
              const demographicRoleLocked = structureLocked || question.id !== undefined;
              const cityRoleUsedByAnotherQuestion = questions.some(
                (candidate) => candidate.localId !== question.localId
                  && candidate.question_ref === DEMOGRAPHIC_QUESTION_REFS.city,
              );
              const provinceRoleUsedByAnotherQuestion = questions.some(
                (candidate) => candidate.localId !== question.localId
                  && candidate.question_ref === DEMOGRAPHIC_QUESTION_REFS.province,
              );

              const plegada = plegadas.has(question.localId);
              const masOpciones = conMasOpciones.has(question.localId) || demographicRole !== 'general'
                || Boolean(question.conditionalRule || question.conditionalLogicV2 || question.conditionalLogicInvalid);

              return (
              <Reorder.Item
                key={question.localId}
                value={question}
                dragListener={!structureLocked}
                className="flex w-full flex-col rounded-2xl border border-border/70 bg-card p-3 shadow-sm sm:p-4"
              >
                <div className="flex items-center gap-2">
                  <GripVertical className={cn('h-5 w-5 shrink-0 text-muted-foreground', structureLocked ? 'opacity-40' : 'cursor-grab')} aria-hidden="true" />
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-sm font-bold text-primary" aria-hidden="true">{questionIndex + 1}</span>
                  {plegada ? (
                    <button type="button" onClick={() => alternar(question.localId)} aria-expanded={false} className="flex min-h-11 min-w-0 flex-1 flex-col items-start justify-center rounded-lg px-2 text-left transition-colors hover:bg-muted/60">
                      <span className="line-clamp-2 text-sm font-semibold text-foreground">{question.texto || 'Pregunta sin título'}</span>
                      <span className="text-sm text-muted-foreground">{preguntaTipoOptions.find((option) => option.value === question.tipo)?.label}{question.tipo !== 'abierta' ? ` · ${question.opciones?.length ?? 0} opciones` : ''}{question.obligatoria ? '' : ' · opcional'}</span>
                    </button>
                  ) : (
                    <Textarea
                      id={`${fieldIds}-question-${question.localId}-text`}
                      aria-label={`Pregunta ${questionIndex + 1}`}
                      value={question.texto}
                      rows={question.texto.length > 30 ? 2 : 1}
                      onChange={(event) => handleQuestionChange(question.localId, { texto: event.target.value.replace(/\n/g, ' ') })}
                      onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }}
                      placeholder="Escribí la pregunta"
                      className="min-h-11 min-w-0 flex-1 resize-none py-2.5 font-semibold sm:[field-sizing:content]"
                    />
                  )}
                  <div className="flex shrink-0 items-center">
                    {questions.length > 1 ? <>
                      <Button type="button" variant="ghost" size="icon" className="max-sm:hidden" disabled={structureLocked || questionIndex === 0} onClick={() => handleMoveQuestion(questionIndex, -1)} aria-label={`Subir la pregunta ${questionIndex + 1}`}><ChevronUp className="h-4 w-4" aria-hidden="true" /></Button>
                      <Button type="button" variant="ghost" size="icon" className="max-sm:hidden" disabled={structureLocked || questionIndex === questions.length - 1} onClick={() => handleMoveQuestion(questionIndex, 1)} aria-label={`Bajar la pregunta ${questionIndex + 1}`}><ChevronDown className="h-4 w-4" aria-hidden="true" /></Button>
                    </> : null}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={removeQuestionLabel(question.texto, questionIndex)}
                      disabled={structureLocked}
                      onClick={() => handleRemoveQuestion(question.localId)}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-5 w-5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
                <div hidden={plegada} className="mt-3">
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor={`${fieldIds}-question-${question.localId}-tipo`}>Tipo de pregunta</Label>
                        <Select
                          value={question.tipo}
                          disabled={structureLocked || demographicRole !== 'general'}
                          onValueChange={(value: PreguntaTipo) => {
                            handleQuestionChange(question.localId, {
                              tipo: value,
                              opciones:
                                value === 'abierta'
                                  ? []
                                  : question.opciones?.length
                                    ? question.opciones
                                    : [createLocalOption(1), createLocalOption(2)],
                            });
                          }}
                        >
                          <SelectTrigger id={`${fieldIds}-question-${question.localId}-tipo`}>
                            <SelectValue placeholder="Seleccioná un tipo" />
                          </SelectTrigger>
                          <SelectContent>
                            {preguntaTipoOptions.map((option) => (
                              <SelectItem key={option.value} value={option.value}>
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {demographicRole !== 'general' && (
                          <p className="text-xs text-muted-foreground">
                            La segmentación geográfica usa una sola opción por respuesta.
                          </p>
                        )}
                      </div>
                      <div className="space-y-2">
                        <Label id={`${fieldIds}-question-${question.localId}-required`}>Obligatoria</Label>
                        <div className="flex items-center justify-between rounded-md border border-border px-3 py-2">
                          <span id={`${fieldIds}-question-${question.localId}-required-hint`} className="text-sm text-muted-foreground">Requerir respuesta</span>
                          <Switch
                            aria-label={`Obligatoria ${question.texto || `pregunta ${questionIndex + 1}`}`}
                            aria-describedby={`${fieldIds}-question-${question.localId}-required-hint`}
                            checked={question.obligatoria}
                            onCheckedChange={(checked) => handleQuestionChange(question.localId, { obligatoria: checked })}
                          />
                        </div>
                      </div>
                      {question.tipo === 'multiple' && (
                        <>
                          <div className="space-y-2">
                            <Label htmlFor={`${fieldIds}-question-${question.localId}-min`}>Mínimo de selecciones</Label>
                            <Input
                              id={`${fieldIds}-question-${question.localId}-min`}
                              type="number"
                              min={0}
                              value={question.min_selecciones ?? 0}
                              onChange={(event) =>
                                handleQuestionChange(question.localId, {
                                  min_selecciones: Number(event.target.value),
                                })
                              }
                            />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor={`${fieldIds}-question-${question.localId}-max`}>Máximo de selecciones</Label>
                            <Input
                              id={`${fieldIds}-question-${question.localId}-max`}
                              type="number"
                              min={0}
                              value={question.max_selecciones ?? 0}
                              onChange={(event) =>
                                handleQuestionChange(question.localId, {
                                  max_selecciones: Number(event.target.value),
                                })
                              }
                            />
                          </div>
                        </>
                      )}
                    </div>
                    {question.tipo !== 'abierta' && (
                      <div className="space-y-2">
                        <Label>Opciones</Label>
                        {demographicRole !== 'general' && (
                          <p className="text-xs text-muted-foreground">
                            El valor para informes es obligatorio y debe ser único. Ejemplos: ushuaia, rio-grande.
                          </p>
                        )}
                        <div className="flex flex-col gap-2">
                          {(Array.isArray(question.opciones) ? question.opciones : []).map((option, optionIndex) => (
                            <div key={option.localId} className="flex items-center gap-2">
                              <Input aria-label={`Texto de la opción ${optionIndex + 1}`}
                                value={option.texto}
                                onChange={(event) =>
                                  handleOptionChange(question.localId, option.localId, { texto: event.target.value })
                                }
                                placeholder="Texto visible"
                              />
                              {masOpciones || option.valor ? (
                              <Input
                                value={option.valor ?? ''}
                                maxLength={demographicRole === 'general' ? undefined : 120}
                                aria-label={
                                  demographicRole === 'general'
                                    ? `Valor interno de la opción ${optionIndex + 1} de la pregunta ${questionIndex + 1}`
                                    : `Valor para informes de la opción ${optionIndex + 1} de la pregunta ${questionIndex + 1}`
                                }
                                aria-required={demographicRole !== 'general'}
                                onChange={(event) =>
                                  handleOptionChange(question.localId, option.localId, { valor: event.target.value })
                                }
                                placeholder={
                                  demographicRole === 'general'
                                    ? 'Valor interno (opcional)'
                                    : 'Valor para informes (obligatorio)'
                                }
                              />
                              ) : null}
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={removeOptionLabel(option.texto, optionIndex, question.texto, questionIndex)}
                                disabled={structureLocked}
                                onClick={() => handleRemoveOption(question.localId, option.localId)}
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </Button>
                            </div>
                          ))}
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="inline-flex items-center gap-2 self-start"
                            disabled={structureLocked}
                            onClick={() => handleAddOption(question.localId)}
                          >
                            <Plus className="h-4 w-4" /> Agregar opción
                          </Button>
                        </div>
                      </div>
                    )}
                    <details open={masOpciones} className="rounded-xl border border-border/70 px-3"
                      onToggle={(event) => { const abierta = event.currentTarget.open; setConMasOpciones((prev) => { if (prev.has(question.localId) === abierta) return prev; const next = new Set(prev); if (abierta) next.add(question.localId); else next.delete(question.localId); return next; }); }}>
                      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-sm font-semibold">Más opciones<span className="text-sm font-normal text-muted-foreground">Informes{questionIndex > 0 ? ' y cuándo aparece' : ''}</span></summary>
                      <div className="space-y-3 pb-3">
                      <div className="space-y-2">
                        <Label htmlFor={`demographic-role-${question.localId}`}>
                          Uso en segmentación e informes
                        </Label>
                        <Select
                          value={demographicRole}
                          disabled={demographicRoleLocked}
                          onValueChange={(value: DemographicQuestionRole) => {
                            handleDemographicRoleChange(question.localId, value);
                          }}
                        >
                          <SelectTrigger
                            id={`demographic-role-${question.localId}`}
                            aria-label={`Uso en segmentación de la pregunta ${questionIndex + 1}`}
                            aria-describedby={`demographic-role-help-${question.localId}`}
                          >
                            <SelectValue placeholder="Elegí cómo se usará la respuesta" />
                          </SelectTrigger>
                          <SelectContent>
                            {demographicRoleOptions.map((option) => (
                              <SelectItem
                                key={option.value}
                                value={option.value}
                                disabled={
                                  (option.value === 'city' && cityRoleUsedByAnotherQuestion)
                                  || (option.value === 'province' && provinceRoleUsedByAnotherQuestion)
                                }
                              >
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <p
                          id={`demographic-role-help-${question.localId}`}
                          className="text-xs text-muted-foreground"
                        >
                          {demographicRoleDescription}
                          {demographicRoleLocked && question.id !== undefined
                            ? ' Para conservar el historial, el uso de una pregunta ya guardada no puede cambiarse; creá una nueva pregunta si necesitás otro.'
                            : ' Se elige acá: no se deduce del enunciado.'}
                        </p>
                      </div>
                    {questionIndex > 0 ? (
                      <div className="space-y-3 rounded-md border border-dashed border-primary/30 bg-primary/5 p-3">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <Label htmlFor={`conditional-rule-${question.localId}`}>Mostrar solo según otra respuesta</Label>
                            <p className="text-xs text-muted-foreground">
                              Aparece únicamente a quien haya elegido lo que indiques.
                            </p>
                          </div>
                          <Switch
                            id={`conditional-rule-${question.localId}`}
                            aria-label={`Mostrar la pregunta ${questionIndex + 1} solo según otra respuesta`}
                            checked={Boolean(
                              question.conditionalRule || question.conditionalLogicV2 || question.conditionalLogicInvalid,
                            )}
                            disabled={
                              structureLocked
                              || (
                                compatibleSources.length === 0
                                && !question.conditionalRule
                                && !question.conditionalLogicV2
                                && !question.conditionalLogicInvalid
                              )
                            }
                            onCheckedChange={(checked) => {
                              if (!checked) {
                                handleQuestionChange(question.localId, {
                                  conditionalRule: undefined,
                                  conditionalLogicV2: undefined,
                                  conditionalLogicInvalid: false,
                                });
                                return;
                              }
                              if (question.conditionalLogicV2) return;
                              const firstSource = compatibleSources[0];
                              const firstOption = firstSource?.opciones?.[0];
                              if (!firstSource || !firstOption) return;
                              handleQuestionChange(question.localId, {
                                conditionalRule: {
                                  sourceLocalId: firstSource.localId,
                                  sourceOptionLocalId: firstOption.localId,
                                },
                              });
                            }}
                          />
                        </div>

                        {question.conditionalLogicV2 ? (
                          <div className="space-y-3 rounded-md border border-primary/20 bg-background p-3 text-sm">
                            <div className="flex flex-wrap items-end justify-between gap-3">
                              <div className="space-y-1">
                                <Label htmlFor={`conditional-operator-${question.localId}`}>Combinar condiciones</Label>
                                <p className="text-xs text-muted-foreground">
                                  «Todas»: se cumplen juntas. «Alguna»: alcanza con una.
                                </p>
                              </div>
                              <Select
                                value={question.conditionalLogicV2.show_if.operator}
                                disabled={structureLocked}
                                onValueChange={(value: 'and' | 'or') => handleV2OperatorChange(question.localId, value)}
                              >
                                <SelectTrigger id={`conditional-operator-${question.localId}`} className="w-28">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="and">Todas</SelectItem>
                                  <SelectItem value="or">Alguna</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>

                            <div className="space-y-3">
                              {v2Leaves.map((leaf, leafIndex) => {
                                const leafSource = compatibleSources.find(
                                  (candidate) => candidate.question_ref === leaf.question_ref,
                                );
                                return (
                                  <div
                                    key={`${leaf.question_ref}:${leaf.option_ref}`}
                                    className="grid gap-3 rounded-md border border-border/70 bg-muted/20 p-3 md:grid-cols-2"
                                  >
                                    <div className="space-y-2">
                                      <Label htmlFor={`conditional-v2-source-${question.localId}-${leafIndex}`}>
                                        Condición {leafIndex + 1}: pregunta
                                      </Label>
                                      <Select
                                        value={leaf.question_ref}
                                        disabled={structureLocked}
                                        onValueChange={(questionRef) => {
                                          const source = compatibleSources.find(
                                            (candidate) => candidate.question_ref === questionRef,
                                          );
                                          const firstOption = source?.opciones?.find((option) => Boolean(option.option_ref));
                                          if (!source?.question_ref || !firstOption?.option_ref) return;
                                          handleReplaceV2Leaf(
                                            question.localId,
                                            leaf.question_ref,
                                            leaf.option_ref,
                                            {
                                              kind: 'option_selected',
                                              question_ref: source.question_ref,
                                              option_ref: firstOption.option_ref,
                                            },
                                          );
                                        }}
                                      >
                                        <SelectTrigger id={`conditional-v2-source-${question.localId}-${leafIndex}`}>
                                          <SelectValue placeholder="Elegir pregunta previa" />
                                        </SelectTrigger>
                                        <SelectContent>
                                          {compatibleSources.filter((source) => Boolean(source.question_ref)).map((source) => (
                                            <SelectItem key={source.localId} value={source.question_ref!}>
                                              {questions.findIndex((candidate) => candidate.localId === source.localId) + 1}.{' '}
                                              {source.texto || 'Pregunta sin título'}
                                            </SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                    </div>
                                    <div className="space-y-2">
                                      <Label htmlFor={`conditional-v2-option-${question.localId}-${leafIndex}`}>
                                        Respuesta
                                      </Label>
                                      <Select
                                        value={leaf.option_ref}
                                        disabled={structureLocked || !leafSource}
                                        onValueChange={(optionRef) => handleReplaceV2Leaf(
                                          question.localId,
                                          leaf.question_ref,
                                          leaf.option_ref,
                                          { ...leaf, option_ref: optionRef },
                                        )}
                                      >
                                        <SelectTrigger id={`conditional-v2-option-${question.localId}-${leafIndex}`}>
                                          <SelectValue placeholder="Elegir respuesta" />
                                        </SelectTrigger>
                                        <SelectContent>
                                          {(Array.isArray(leafSource?.opciones) ? leafSource.opciones : []).filter((option) => Boolean(option.option_ref)).map((option, optionIndex) => (
                                            <SelectItem key={option.localId} value={option.option_ref!}>
                                              {option.texto || `Opción ${optionIndex + 1}`}
                                            </SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>

                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={
                                structureLocked
                                || v2Leaves.length >= 32
                                || question.conditionalLogicV2.show_if.children.length >= 16
                              }
                              onClick={() => handleAddV2Condition(question.localId)}
                            >
                              <Plus className="h-4 w-4" /> Agregar condición
                            </Button>
                          </div>
                        ) : question.conditionalRule && selectedSource ? (
                          <div className="space-y-3">
                            <div className="grid gap-3 md:grid-cols-2">
                            <div className="space-y-2">
                              <Label htmlFor={`conditional-source-${question.localId}`}>Pregunta previa</Label>
                              <Select
                                value={selectedSource.localId}
                                disabled={structureLocked}
                                onValueChange={(sourceLocalId) => {
                                  const sourceQuestion = compatibleSources.find(
                                    (candidate) => candidate.localId === sourceLocalId,
                                  );
                                  const firstOption = sourceQuestion?.opciones?.[0];
                                  if (!sourceQuestion || !firstOption) return;
                                  handleQuestionChange(question.localId, {
                                    conditionalRule: {
                                      sourceLocalId: sourceQuestion.localId,
                                      sourceOptionLocalId: firstOption.localId,
                                    },
                                  });
                                }}
                              >
                                <SelectTrigger id={`conditional-source-${question.localId}`}>
                                  <SelectValue placeholder="Elegir pregunta previa" />
                                </SelectTrigger>
                                <SelectContent>
                                  {compatibleSources.map((sourceQuestion) => (
                                    <SelectItem key={sourceQuestion.localId} value={sourceQuestion.localId}>
                                      {questions.findIndex((candidate) => candidate.localId === sourceQuestion.localId) + 1}.{' '}
                                      {sourceQuestion.texto || 'Pregunta sin título'}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            <div className="space-y-2">
                              <Label htmlFor={`conditional-option-${question.localId}`}>Respuesta que la activa</Label>
                              <Select
                                value={question.conditionalRule.sourceOptionLocalId}
                                disabled={structureLocked}
                                onValueChange={(sourceOptionLocalId) =>
                                  handleQuestionChange(question.localId, {
                                    conditionalRule: {
                                      sourceLocalId: selectedSource.localId,
                                      sourceOptionLocalId,
                                    },
                                  })
                                }
                              >
                                <SelectTrigger id={`conditional-option-${question.localId}`}>
                                  <SelectValue placeholder="Elegir respuesta" />
                                </SelectTrigger>
                                <SelectContent>
                                  {(Array.isArray(selectedSource.opciones) ? selectedSource.opciones : []).map((sourceOption, optionIndex) => (
                                    <SelectItem key={sourceOption.localId} value={sourceOption.localId}>
                                      {sourceOption.texto || `Opción ${optionIndex + 1}`}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={structureLocked}
                              onClick={() => handleUpgradeConditionalRule(question.localId)}
                            >
                              <Plus className="h-4 w-4" /> Sumar otra condición
                            </Button>
                          </div>
                        ) : compatibleSources.length === 0 ? (
                          <p className="text-xs text-muted-foreground">
                            Primero agregá antes una pregunta con opciones.
                          </p>
                        ) : null}
                        {question.conditionalLogicInvalid ? (
                          <p className="text-xs font-medium text-destructive" role="alert">
                            La pregunta o la respuesta de la que depende ya no está, o quedó después.
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                      </div>
                    </details>
                  </div>
                  {questions.length > 1 ? <Button type="button" variant="ghost" size="sm" className="mt-2 min-h-11 sm:min-h-9" aria-expanded onClick={() => alternar(question.localId)}><ChevronUp className="h-4 w-4" aria-hidden="true" />Listo, cerrar</Button> : null}
                </div>
              </Reorder.Item>
              );
            })}
          </Reorder.Group>
          <Button type="button" variant="outline" onClick={handleAddQuestion} disabled={structureLocked} className="min-h-12 w-full border-dashed">
            <Plus className="h-4 w-4" aria-hidden="true" /> Agregar pregunta
          </Button>
      </div>

      <div hidden={parte !== 'probar'} className={cn('grid items-start gap-4 lg:grid-cols-2', parte !== 'probar' && 'hidden')}>
        <SurveyPreviewTester draft={preparedPayload} />
        <SurveyLogicMap questions={preparedPayload.preguntas} />
      </div>

      {survey?.estado === 'publicada' && (
        <section hidden={parte !== 'compartir'} aria-label="Compartir encuesta" className="rounded-2xl border border-border/70 bg-card p-4">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                <CalendarDays className="h-4 w-4" />
                <span>
                  {survey.fin_at
                    ? `Vigente hasta ${new Date(survey.fin_at).toLocaleString()}`
                    : 'Sin fecha de cierre'}
                </span>
              </div>
              {publicUrl && (
                <div className="flex flex-wrap items-center gap-2">
                  <code className="max-w-full break-all rounded bg-muted px-3 py-1 text-sm">{publicUrl}</code>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label="Copiar enlace público"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(publicUrl);
                        toast({ title: 'Link copiado' });
                      } catch (error) {
                        toast({
                          title: 'No se pudo copiar',
                          description: String((error as Error)?.message ?? error),
                          variant: 'destructive',
                        });
                      }
                    }}
                  >
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  {whatsappShareUrl && (
                    <Button variant="outline" asChild>
                      <a href={whatsappShareUrl} target="_blank" rel="noopener noreferrer">
                        <MessageCircle className="mr-2 h-4 w-4" /> Compartir por WhatsApp
                      </a>
                    </Button>
                  )}
                </div>
              )}
            </div>
            {qrUrl && (
              <img src={qrUrl} alt="Código QR de la encuesta" className="h-48 w-48 rounded-md border border-border" />
            )}
          </div>
        </section>
      )}
      </div>

      {/* Always within reach: nobody has to go to the end of the questionnaire to save it. */}
      <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-t-2xl border-t border-border/70 bg-card/95 px-1 py-3 backdrop-blur">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" onClick={handleSave} disabled={isSubmissionPending} className="inline-flex min-h-[44px] items-center gap-2">
          <UploadCloud className="h-4 w-4" aria-hidden="true" />{' '}
          {submissionAction === 'save' || (isSaving && submissionAction !== 'publish')
            ? 'Guardando...'
            : 'Guardar cambios'}
        </Button>
        {onPublish && (
          <Button type="button" variant="secondary" onClick={handlePublish} disabled={isSubmissionPending} className="min-h-[44px]">
            {submissionAction === 'publish'
              ? 'Guardando y publicando...'
              : isPublishing
                ? 'Publicando...'
                : 'Publicar'}
          </Button>
        )}
      </div>

      {submissionError && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {submissionError}
        </p>
      )}

      </div>
    </fieldset>
  );
};
