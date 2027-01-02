import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChevronDown, Loader2 } from 'lucide-react';

import { SurveyEditor } from '@/components/surveys/SurveyEditor';
import { SurveyGovernancePanel } from '@/components/surveys/SurveyGovernancePanel';
import { SurveyEligibilityAdminPanel } from '@/components/surveys/SurveyEligibilityAdminPanel';
import { SeedButton } from '@/components/surveys/SeedButton';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useSurveyAdmin } from '@/hooks/useSurveyAdmin';
import type { SurveyDraftPayload } from '@/types/encuestas';
import { toast } from '@/components/ui/use-toast';
import { ApiError, getErrorMessage } from '@/utils/api';
import { isSurveySyntheticSeedQaEnabled } from '@/utils/surveySyntheticSeedGate';
import { resolveSurveyPublicationEvidenceGate } from '@/utils/surveyPublicationEvidenceGate';
import {
  getSurveyGovernanceWorkspacePath,
  isGovernedSurvey,
} from '@/utils/surveyPublicationLifecycle';
import {
  SURVEY_RESPONSE_DUPLICATE_ADMIN_MESSAGE,
  SURVEY_RESPONSE_DUPLICATE_ADMIN_TITLE,
  isSurveyResponseDuplicateError,
} from '@/utils/surveySubmissionErrors';

const isStructureLockedError = (error: unknown) =>
  error instanceof ApiError &&
  error.status === 409 &&
  typeof error.body === 'object' &&
  error.body !== null &&
  (error.body as Record<string, unknown>).reason_code === 'survey_structure_locked';

const SurveyDetailPage = () => {
  const params = useParams();
  const navigate = useNavigate();
  const surveyId = useMemo(() => (params.id ? Number(params.id) : null), [params.id]);
  const {
    survey,
    isLoadingSurvey,
    surveyError,
    saveSurvey,
    duplicateSurvey,
    publishSurvey,
    seedSurvey,
    isSaving,
    isPublishing,
    isDuplicating,
    isSeeding,
    refetchSurvey,
    tenantSlug,
  } = useSurveyAdmin({ id: surveyId ?? undefined });
  const [lockedEditMessage, setLockedEditMessage] = useState<string | null>(null);
  const syntheticSeedQaEnabled = isSurveySyntheticSeedQaEnabled({ tenantId: survey?.tenant_id });
  const publicationGate = survey ? resolveSurveyPublicationEvidenceGate(survey) : null;

  const handleSave = async (payload: SurveyDraftPayload) => {
    try {
      await saveSurvey(payload);
      setLockedEditMessage(null);
      toast({ title: 'Encuesta actualizada', description: 'Los cambios se guardaron correctamente.' });
      await refetchSurvey();
    } catch (error) {
      const description = getErrorMessage(error, 'No pudimos guardar la encuesta.');
      if (isStructureLockedError(error)) {
        setLockedEditMessage(description);
      }
      toast({ title: 'Error al guardar', description, variant: 'destructive' });
      throw error;
    }
  };

  const handlePublish = async () => {
    if (survey && isGovernedSurvey(survey)) {
      navigate(getSurveyGovernanceWorkspacePath(survey.id));
      return;
    }
    if (!publicationGate?.ready) {
      toast({
        title: 'Publicación institucional pendiente',
        description: publicationGate?.nextAction || 'Actualizá la evidencia institucional antes de publicar.',
        variant: 'destructive',
      });
      return;
    }
    try {
      await publishSurvey();
      toast({ title: 'Encuesta publicada', description: 'Compartí el enlace o descargá el QR para difundirla.' });
      await refetchSurvey();
    } catch (error) {
      toast({ title: 'No se pudo publicar', description: String((error as Error)?.message ?? error), variant: 'destructive' });
      throw error;
    }
  };

  const handleDuplicate = async () => {
    if (!surveyId || !survey) return;
    try {
      const duplicated = await duplicateSurvey(surveyId);
      toast({
        title: 'Nueva versión creada',
        description: 'Abrimos una copia editable para cambiar preguntas sin romper respuestas históricas.',
      });
      navigate(`/admin/encuestas/${duplicated.id}`);
    } catch (error) {
      toast({ title: 'No pudimos crear la nueva versión', description: getErrorMessage(error), variant: 'destructive' });
    }
  };

  const seedSyntheticTestData = async () => {
    if (!surveyId) return;
    try {
      const result = await seedSurvey(surveyId, { cantidad: 100, reset: true });
      const resetInfo = result.reset
        ? ` (${result.reset.respuestas ?? 0} respuestas, ${result.reset.comentarios ?? 0} comentarios)`
        : '';
      toast({
        title: 'Datos sintéticos actualizados',
        description: `Se generaron ${result.creadas} respuestas sintéticas.${resetInfo}`,
      });
    } catch (error) {
      if (isSurveyResponseDuplicateError(error)) {
        toast({
          title: SURVEY_RESPONSE_DUPLICATE_ADMIN_TITLE,
          description: SURVEY_RESPONSE_DUPLICATE_ADMIN_MESSAGE,
        });
        return;
      }
      toast({
        title: 'Error al generar datos sintéticos',
        description: getErrorMessage(error, 'Intentá nuevamente en unos minutos.'),
        variant: 'destructive',
      });
    }
  };

  if (isLoadingSurvey) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!survey || surveyError) {
    return <p className="text-sm text-destructive">{surveyError || 'No encontramos esta encuesta.'}</p>;
  }

  const structureLocked = survey.structure_guard
    ? survey.structure_guard.locked
    : survey.estado === 'publicada';
  const lockMessage =
    lockedEditMessage ||
    'Podés corregir textos, fechas y configuración. Para cambiar preguntas u opciones, creá una nueva versión editable.';
  const isDraft = survey.admin_lifecycle?.phase === 'draft' ||
    (!survey.admin_lifecycle && survey.estado === 'borrador');
  const governedSurvey = isGovernedSurvey(survey);
  const governanceWorkspace = (
    <section
      id="survey-governance"
      aria-label="Revisión y release de publicación"
      className="scroll-mt-6"
    >
      <SurveyGovernancePanel surveyId={survey.id} tenantSlug={tenantSlug} />
    </section>
  );

  return (
    <div className="space-y-6">
      {governedSurvey ? governanceWorkspace : null}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <div className="space-y-1">
            <h1 className="text-xl font-semibold tracking-tight">Editar encuesta</h1>
          </div>
          {syntheticSeedQaEnabled ? (
            <SeedButton
              onSeed={seedSyntheticTestData}
              loading={isSeeding}
              surveyTitle={survey.titulo}
              labels={{
                button: 'Reemplazar por 100 respuestas sintéticas',
                buttonTitle: 'Herramienta de QA con datos sintéticos',
                dialogTitle: '¿Reemplazar las respuestas por datos sintéticos?',
                dialogDescription:
                  'Esta acción elimina las respuestas y comentarios actuales de “{title}” y los reemplaza por 100 respuestas sintéticas de prueba.',
                confirmLabel: 'Sí, reemplazar con datos sintéticos',
                loadingLabel: 'Generando datos sintéticos...',
                cancelLabel: 'Cancelar',
              }}
            />
          ) : null}
        </CardHeader>
        <CardContent>
          {isDraft && publicationGate?.required && !publicationGate.ready ? (
            <div
              role="status"
              aria-live="polite"
              aria-label={`Publicación bloqueada para ${survey.titulo}`}
              className="mb-4 flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-950 dark:text-amber-100"
            >
              <p>
                <span className="font-semibold">Publicación institucional pendiente.</span>{' '}
                {publicationGate?.nextAction}
              </p>
            </div>
          ) : null}
          {structureLocked || lockedEditMessage ? (
            <div className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-foreground">
              <p className="font-semibold text-foreground">Esta encuesta ya tiene respuestas y su estructura está bloqueada.</p>
              <p className="mt-1 text-foreground/85">{lockMessage}</p>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="mt-3 min-h-[36px]"
                onClick={handleDuplicate}
                disabled={isDuplicating}
              >
                {isDuplicating ? 'Creando versión...' : 'Crear nueva versión editable'}
              </Button>
            </div>
          ) : null}
          <SurveyEditor
            survey={survey}
            tenantSlug={tenantSlug}
            onSave={handleSave}
            onPublish={
              !governedSurvey && survey.admin_lifecycle?.capabilities.can_publish && publicationGate?.ready
                ? handlePublish
                : undefined
            }
            isSaving={isSaving}
            isPublishing={isPublishing}
            structureLocked={structureLocked}
          />
        </CardContent>
      </Card>
      {governedSurvey ? <SurveyEligibilityAdminPanel surveyId={survey.id} tenantSlug={tenantSlug} /> : (
        // Needed only for a consultation with approved rules: for the rest it was two more screens of terms nobody had asked for.
        <details className="group rounded-2xl border border-border/70 bg-card shadow-sm" open={window.location.hash === '#survey-governance' || undefined}>
          <summary className="flex min-h-14 cursor-pointer items-center justify-between gap-3 px-4 py-2">
            <span><span className="block text-sm font-semibold">Controles para consultas formales</span>
              <span className="block text-sm text-muted-foreground">Reglas aprobadas, texto de consentimiento y quién puede participar.</span></span>
            <ChevronDown className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
          </summary>
          <div className="space-y-4 p-3 sm:p-4">{governanceWorkspace}<SurveyEligibilityAdminPanel surveyId={survey.id} tenantSlug={tenantSlug} /></div>
        </details>
      )}
      <div className="text-sm text-muted-foreground">
        <button
          type="button"
          className="inline-flex min-h-[36px] items-center rounded-sm px-1 underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          onClick={() => navigate('/admin/encuestas')}
        >
          Volver al listado
        </button>
      </div>
    </div>
  );
};

export default SurveyDetailPage;
