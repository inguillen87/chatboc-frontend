import { useMemo, useState } from 'react';
import { ArrowLeft, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import { SurveyEditor } from '@/components/surveys/SurveyEditor';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useSurveyAdmin } from '@/hooks/useSurveyAdmin';
import type { SurveyDraftPayload } from '@/types/encuestas';
import { toast } from '@/components/ui/use-toast';
import { ALL_SURVEY_TEMPLATES, buildDraftFromTemplate } from '@/config/surveys/templates';

const uniquenessLabels: Record<NonNullable<SurveyDraftPayload['politica_unicidad']>, string> = {
  libre: 'Sin restricciones',
  por_cookie: 'Una respuesta por navegador',
  por_ip: 'Una respuesta por IP',
  por_phone: 'Validación por teléfono',
  por_dni: 'Validación por documento',
  por_usuario: 'Una respuesta por cuenta verificada',
};

const typeLabels: Record<SurveyDraftPayload['tipo'], string> = {
  opinion: 'Opinión',
  votacion: 'Votación',
  sondeo: 'Sondeo',
  planificacion: 'Planificación',
};

const NewSurveyPage = () => {
  const navigate = useNavigate();
  const { createSurvey, isSaving } = useSurveyAdmin();
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [plantillasAbiertas, setPlantillasAbiertas] = useState(true);
  // The selector only goes back to empty when it is drawn again.
  const [limpiezas, setLimpiezas] = useState(0);
  const [municipality, setMunicipality] = useState('');
  const [appliedDraft, setAppliedDraft] = useState<SurveyDraftPayload | null>(null);
  const [editorKey, setEditorKey] = useState(() => `survey-editor-${Date.now()}`);

  const template = useMemo(
    () => ALL_SURVEY_TEMPLATES.find((item) => item.slug === selectedTemplate) ?? null,
    [selectedTemplate],
  );

  const handleApplyTemplate = () => {
    if (!template) {
      toast({ title: 'Elegí una plantilla', description: 'Seleccioná un ejemplo para cargarlo en el editor.' });
      return;
    }

    const draft = buildDraftFromTemplate(template, { municipality });
    setAppliedDraft(draft);
    setPlantillasAbiertas(false);
    setEditorKey(`template-${template.slug}-${Date.now()}`);
    toast({
      title: 'Plantilla aplicada',
      description: 'Actualizamos el editor con las preguntas sugeridas. Podés personalizarlas antes de guardar.',
    });
  };

  const handleResetTemplate = () => {
    setAppliedDraft(null);
    setSelectedTemplate('');
    setLimpiezas((veces) => veces + 1);
    setEditorKey(`survey-editor-${Date.now()}`);
  };

  const handleSave = async (payload: SurveyDraftPayload) => {
    try {
      const created = await createSurvey(payload);
      toast({ title: 'Encuesta creada', description: 'Ya podés continuar editando preguntas o publicarla.' });
      navigate(`/admin/encuestas/${created.id}`);
    } catch (error) {
      toast({ title: 'No pudimos crear la encuesta', description: String((error as Error)?.message ?? error), variant: 'destructive' });
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold tracking-tight">Nueva encuesta</h1>
        <Button variant="ghost" className="min-h-11" onClick={() => navigate('/admin/encuestas')}><ArrowLeft className="h-4 w-4" aria-hidden="true" />Encuestas</Button>
      </div>

      {!plantillasAbiertas ? (
        <p className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-2 text-sm">
          <span className="flex min-w-0 items-center gap-2"><Sparkles className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" /><span>Plantilla aplicada. Cambiá lo que quieras antes de guardar.</span></span>
          <Button variant="ghost" size="sm" className="min-h-11 sm:min-h-9" onClick={() => setPlantillasAbiertas(true)}>Elegir otra</Button>
        </p>
      ) : (
      <section aria-labelledby="plantillas-rapidas" className="rounded-2xl border border-primary/20 bg-primary/5 p-4">
        <h2 id="plantillas-rapidas" className="flex items-center gap-2 text-base font-semibold"><Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />Empezá con una plantilla</h2>
        <div className="mt-2 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto]">
          <div className="space-y-1.5">
            <Label htmlFor="template-select">Plantilla</Label>
            <Select key={limpiezas} value={selectedTemplate || undefined} onValueChange={setSelectedTemplate}>
              <SelectTrigger id="template-select" className="bg-background">
                <SelectValue placeholder="Elegí un ejemplo" />
              </SelectTrigger>
              <SelectContent>
                {ALL_SURVEY_TEMPLATES.map((item) => (
                  <SelectItem key={item.slug} value={item.slug}>
                    {item.titulo.replace('{{municipality}}', 'tu ciudad')}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="template-municipality">Tu localidad</Label>
            <Input
              id="template-municipality"
              value={municipality}
              onChange={(event) => setMunicipality(event.target.value)}
              placeholder="Ej.: Ciudad Ejemplo"
            />
          </div>
          <div className="flex gap-2">
            <Button onClick={handleApplyTemplate} disabled={!template} className="min-h-11 flex-1 sm:min-h-10">Usar esta plantilla</Button>
            {appliedDraft || template ? <Button variant="ghost" onClick={handleResetTemplate} className="min-h-11 sm:min-h-10">Limpiar</Button> : null}
          </div>
        </div>
        {template && !appliedDraft ? (
          <div className="mt-3 rounded-xl border border-border/70 bg-background p-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">{typeLabels[template.tipo] ?? template.tipo}</Badge>
              <Badge variant="outline">{uniquenessLabels[template.politica_unicidad] ?? 'Revisión manual'}</Badge>
              <span className="text-sm text-muted-foreground">{template.preguntas.length === 1 ? '1 pregunta' : `${template.preguntas.length} preguntas`}</span>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">{template.descripcion}</p>
            <ul className="mt-2 space-y-1 text-sm">
              {template.preguntas.slice(0, 3).map((pregunta) => (
                <li key={pregunta.orden} className="line-clamp-2">
                  {pregunta.orden}. {pregunta.texto.replace('{{municipality}}', municipality || 'tu ciudad')}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
      )}

      <SurveyEditor
        key={editorKey}
        onSave={handleSave}
        isSaving={isSaving}
        initialDraft={appliedDraft ?? undefined}
      />
    </div>
  );
};

export default NewSurveyPage;
