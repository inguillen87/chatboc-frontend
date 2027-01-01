import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Award, History, Loader2, Wallet } from 'lucide-react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

import { apiClient } from '@/api/client';
import {
  buildVerifiedSessionScopeKey,
  useSessionAuthority,
} from '@/components/access/SessionAuthorityContext';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { useTenant } from '@/context/TenantContext';
import { usePortalContent } from '@/hooks/usePortalContent';
import { useUser } from '@/hooks/useUser';
import { PortalLoyaltySummary } from '@/types/unified';
import { buildTenantPath } from '@/utils/tenantPaths';

const UserBenefitsPage = () => {
  const { content } = usePortalContent();
  const { currentSlug } = useTenant();
  const { user } = useUser();
  const { hasVerifiedSession } = useSessionAuthority();
  const privateScopeKey = buildVerifiedSessionScopeKey({
    hasVerifiedSession,
    tenantSlug: currentSlug,
    user,
  });
  const activeScopeRef = useRef(privateScopeKey);
  activeScopeRef.current = privateScopeKey;
  const canUsePrivateLoyalty = Boolean(privateScopeKey);
  const loginPath = useMemo(() => buildTenantPath('/login', currentSlug ?? undefined), [currentSlug]);
  const registerPath = useMemo(() => buildTenantPath('/portal/dashboard', currentSlug ?? undefined), [currentSlug]);

  const [loyaltyState, setLoyaltyState] = useState<{
    scopeKey: string;
    data: PortalLoyaltySummary;
  } | null>(null);
  const [loadingScopeKey, setLoadingScopeKey] = useState<string | null>(null);
  const [redeemingState, setRedeemingState] = useState<{
    scopeKey: string;
    rewardId: string;
  } | null>(null);
  const [errorState, setErrorState] = useState<{
    scopeKey: string;
    message: string;
  } | null>(null);
  const loyaltyData = privateScopeKey && loyaltyState?.scopeKey === privateScopeKey
    ? loyaltyState.data
    : null;
  const loading = Boolean(privateScopeKey && loadingScopeKey === privateScopeKey);
  const redeeming = privateScopeKey && redeemingState?.scopeKey === privateScopeKey
    ? redeemingState.rewardId
    : null;
  const error = privateScopeKey && errorState?.scopeKey === privateScopeKey
    ? errorState.message
    : null;

  const summary = canUsePrivateLoyalty
    ? loyaltyData || content.loyaltySummary || null
    : null;
  const rewards = useMemo(() => {
    if (summary?.availableRewards?.length) return summary.availableRewards;
    return content.catalog
      .filter((item) => {
        const marker = `${item.priceLabel || ''} ${item.category || ''} ${item.status || ''}`.toLowerCase();
        return typeof item.price === 'number' && /(pt|punto|beneficio|canje|reward)/.test(marker);
      })
      .map((item) => ({
        id: item.id,
        title: item.title,
        cost: item.price ?? 0,
        type: item.status ?? item.category ?? '',
        description: item.description,
      }));
  }, [content.catalog, summary?.availableRewards]);
  const transactions = summary?.transactions ?? [];

  useEffect(() => {
    let active = true;
    const requestScopeKey = privateScopeKey;
    const requestTenantSlug = currentSlug;
    const isCurrentRequest = () =>
      active && activeScopeRef.current === requestScopeKey;

    const fetchLoyaltyDetails = async () => {
      if (!requestTenantSlug || !requestScopeKey) {
        setLoyaltyState(null);
        setLoadingScopeKey(null);
        return;
      }
      setLoadingScopeKey(requestScopeKey);
      setErrorState(null);
      try {
        const data = await apiClient.getLoyalty(requestTenantSlug);
        if (isCurrentRequest()) {
          setLoyaltyState({ scopeKey: requestScopeKey, data });
        }
      } catch (err) {
        console.error('Failed to fetch loyalty details', err);
        if (isCurrentRequest()) {
          setErrorState({
            scopeKey: requestScopeKey,
            message: 'No se pudieron cargar los beneficios reales de este usuario.',
          });
        }
      } finally {
        if (isCurrentRequest()) setLoadingScopeKey(null);
      }
    };

    void fetchLoyaltyDetails();
    return () => {
      active = false;
    };
  }, [currentSlug, privateScopeKey]);

  const handleRedeem = async (rewardId: string) => {
    const redemptionScopeKey = privateScopeKey;
    const redemptionTenantSlug = currentSlug;
    const isCurrentRedemption = () =>
      Boolean(redemptionScopeKey && activeScopeRef.current === redemptionScopeKey);
    if (!redemptionTenantSlug || !redemptionScopeKey) return;
    setRedeemingState({ scopeKey: redemptionScopeKey, rewardId });
    setErrorState(null);
    try {
      await apiClient.redeemBenefit(redemptionTenantSlug, rewardId);
      if (!isCurrentRedemption()) return;
      const data = await apiClient.getLoyalty(redemptionTenantSlug);
      if (!isCurrentRedemption()) return;
      setLoyaltyState({ scopeKey: redemptionScopeKey, data });
    } catch (err) {
      console.error('Redemption failed', err);
      if (isCurrentRedemption()) {
        setErrorState({
          scopeKey: redemptionScopeKey,
          message: 'No se pudo canjear el beneficio. Intenta nuevamente o verifica tu saldo.',
        });
      }
    } finally {
      if (isCurrentRedemption()) setRedeemingState(null);
    }
  };

  return (
    <div className="container mx-auto max-w-5xl px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold text-foreground">Beneficios y puntos</h1>
          <p className="text-muted-foreground text-sm md:text-base max-w-3xl">
            Consulta tu saldo, canjes disponibles y movimientos vinculados a este tenant.
          </p>
        </div>
        {!user && !content.loyaltySummary && (
          <Button asChild variant="outline">
            <a href={loginPath}>Iniciar sesión</a>
          </Button>
        )}
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {summary ? (
        <Card className="border border-muted/70 shadow-sm">
          <CardHeader>
            <CardTitle level={2}>Resumen de puntos</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Wallet className="h-5 w-5 text-primary" />
                <span className="text-sm text-muted-foreground">Saldo actual</span>
              </div>
              <p className="text-3xl font-semibold">{Number(summary.points ?? 0).toLocaleString('es-AR')} pts</p>
            </div>
            {summary.level ? (
              <div className="space-y-2 sm:col-span-2" data-testid="participation-level">
                <div className="flex items-center gap-2">
                  <Award className="h-5 w-5 text-primary" aria-hidden="true" />
                  <span className="text-sm text-muted-foreground">Tu nivel</span>
                </div>
                <p className="text-2xl font-semibold">{summary.level}</p>
                {summary.next_level ? (
                  <>
                    <div
                      className="h-2 w-full overflow-hidden rounded-full bg-muted"
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={summary.level_progress ?? 0}
                      aria-label={`Progreso hacia ${summary.next_level}`}
                    >
                      <div className="h-full rounded-full bg-primary transition-[width] duration-700"
                        style={{ width: `${summary.level_progress ?? 0}%` }} />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Te faltan {Number(summary.points_to_next_level ?? 0).toLocaleString('es-AR')} puntos para ser {summary.next_level}.
                      Participá en encuestas y votaciones para sumar.
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground">Llegaste al nivel más alto. ¡Gracias por participar!</p>
                )}
              </div>
            ) : null}
            {summary.hasParticipationMetrics ? (
              <>
                <div className="rounded-lg bg-muted/30 p-3">
                  <p className="text-xs text-muted-foreground">Encuestas</p>
                  <p className="text-2xl font-semibold">{summary.surveysCompleted}</p>
                </div>
                <div className="rounded-lg bg-muted/30 p-3">
                  <p className="text-xs text-muted-foreground">Reclamos</p>
                  <p className="text-2xl font-semibold">{summary.claimsFiled}</p>
                </div>
              </>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="bg-card/80 border border-muted/70 shadow-sm">
          <CardHeader>
            <CardTitle level={2}>Canjes disponibles</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {loading ? (
              <div className="flex items-center justify-center py-8 text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Cargando beneficios...
              </div>
            ) : rewards.length > 0 ? (
              rewards.map((reward) => (
                <div key={reward.id} className="p-3 rounded-lg border border-muted/70 bg-muted/40 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-foreground">{reward.title}</p>
                    <p className="text-xs text-muted-foreground">{reward.type}</p>
                    {reward.description && <p className="text-xs text-muted-foreground mt-1">{reward.description}</p>}
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-medium text-primary">{reward.cost} pts</p>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="mt-1"
                      disabled={!canUsePrivateLoyalty || !summary || summary.points < reward.cost || !!redeeming}
                      onClick={() => handleRedeem(reward.id)}
                    >
                      {redeeming === reward.id ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Canjear'}
                    </Button>
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-lg border border-dashed border-muted/70 bg-muted/20 p-6 text-center text-sm text-muted-foreground">
                Todavía no hay beneficios publicados para este usuario.
              </div>
            )}
          </CardContent>
          <CardFooter className="text-xs text-muted-foreground">
            {user ? 'Canjes sujetos a disponibilidad.' : (
              <a href={registerPath} className="text-primary hover:underline">
                Deja tus datos para vincular la sesión antes de canjear.
              </a>
            )}
          </CardFooter>
        </Card>

        <Card className="bg-card/80 border border-muted/70 shadow-sm">
          <CardHeader>
            <CardTitle level={2} className="flex items-center gap-2">
              <History className="h-5 w-5" />
              Historial de movimientos
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {transactions.length > 0 ? (
              <div className="space-y-3">
                {transactions.map((tx) => (
                  <div key={tx.id} className="flex justify-between items-center text-sm border-b pb-2 last:border-0 last:pb-0">
                    <div>
                      <p className="font-medium">{tx.description}</p>
                      <p className="text-xs text-muted-foreground capitalize">
                        {tx.date ? format(new Date(tx.date), 'd MMM yyyy', { locale: es }) : '-'}
                      </p>
                    </div>
                    <span className={`font-bold ${tx.type === 'earned' ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400'}`}>
                      {tx.type === 'earned' ? '+' : '-'}{tx.points}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-6 text-muted-foreground">
                <p>No hay movimientos recientes.</p>
              </div>
            )}
          </CardContent>

          {!loyaltyData && (
            <CardFooter>
              <div className="bg-muted/30 p-3 rounded text-xs text-muted-foreground w-full">
                Inicia sesión para ver tu historial de transacciones.
              </div>
            </CardFooter>
          )}
        </Card>
      </div>
    </div>
  );
};

export default UserBenefitsPage;
