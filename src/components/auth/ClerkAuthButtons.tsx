import React from 'react';
import {
  SignedIn,
  SignedOut,
  SignInButton,
  SignUpButton,
  useClerk,
  useSignIn,
  useSignUp,
} from '@clerk/clerk-react';
import { Link, useNavigate } from 'react-router-dom';
import { Facebook, Linkedin, Loader2, LogOut, Mail, ShieldCheck } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { useClerkRuntime, type ClerkRuntimeValue } from '@/components/auth/ClerkRuntimeContext';
import { isGuestPublicHomeRuntime } from '@/components/auth/clerkRuntimeResolver';
import GoogleIcon from '@/components/auth/GoogleIcon';
import { cn } from '@/lib/utils';
import { logoutChatbocSession } from '@/utils/sessionLogout';
import {captureChatbocSessionRevision,isChatbocSessionRevisionCurrent,subscribeChatbocSessionRevision} from '@/utils/chatbocSessionRevision';
import {isActiveClerkSessionRetired,readActiveClerkSessionId} from '@/utils/sessionRetirement';
import {
  persistClerkAuthContext,
  sanitizeClerkReturnPath,
  type ClerkAuthIntent,
} from '@/utils/clerkAuthContext';
import { getSafeAuthNextPath } from '@/utils/authRedirect';

interface ClerkAuthButtonsProps {
  mode?: 'login' | 'register';
  className?: string;
  disabled?: boolean;
  authIntent?: ClerkAuthIntent;
  tenantSlug?: string | null;
  returnTo?: string | null;
  /** Offer the secondary «create account» action. Off on an organization's own domain. */
  allowSignUp?: boolean;
}

const SOCIAL_PROVIDER_LABELS: Record<string, string> = {
  google: 'Google',
  facebook: 'Facebook',
  linkedin: 'LinkedIn',
};

const SOCIAL_PROVIDER_ORDER = ['google', 'facebook', 'linkedin'];
const OAUTH_STRATEGY_BY_PROVIDER = {
  google: 'oauth_google',
  facebook: 'oauth_facebook',
  linkedin: 'oauth_linkedin_oidc',
} as const;
type ClerkOAuthProvider = keyof typeof OAUTH_STRATEGY_BY_PROVIDER;

const PROVIDER_ICON: Record<string, React.ReactNode> = {
  google: <GoogleIcon className="h-4 w-4" aria-hidden="true" />,
  facebook: <Facebook className="h-4 w-4" aria-hidden="true" />,
  linkedin: <Linkedin className="h-4 w-4" aria-hidden="true" />,
};

const normalizeSocialProviders = (providers: string[]) => {
  const normalized = Array.from(
    new Set(
      providers
        .map((provider) => provider.trim().toLowerCase().replace(/^oauth_/, '').replace(/_oidc$/, ''))
        .filter(Boolean),
    ),
  );
  return [
    ...SOCIAL_PROVIDER_ORDER.filter((provider) => normalized.includes(provider)),
    ...normalized.filter((provider) => !SOCIAL_PROVIDER_ORDER.includes(provider)),
  ];
};

const isSupportedOAuthProvider = (provider: string): provider is ClerkOAuthProvider =>
  provider in OAUTH_STRATEGY_BY_PROVIDER;

const socialProviderLabel = (providers: string[]) => {
  const sorted = normalizeSocialProviders(providers);
  const labels = sorted.map((provider) => SOCIAL_PROVIDER_LABELS[provider] || provider);

  if (labels.length === 0) return 'Email seguro';
  if (labels.length === 1) return `${labels[0]} o email`;
  return `${labels.join(', ')} o email`;
};

const ClerkAuthButtonsInner: React.FC<ClerkAuthButtonsProps & { clerkRuntime: ClerkRuntimeValue }> = ({
  mode = 'login',
  className,
  disabled = false,
  authIntent = 'tenant_owner',
  tenantSlug,
  returnTo,
  allowSignUp = true,
  clerkRuntime,
}) => {
  const signInApi = useSignIn();
  const signUpApi = useSignUp();
  const clerk = useClerk();
  React.useSyncExternalStore(subscribeChatbocSessionRevision,captureChatbocSessionRevision,captureChatbocSessionRevision);
  const retiredClerkSession=isActiveClerkSessionRetired();
  const SignedOutBoundary=retiredClerkSession?React.Fragment:SignedOut;
  const navigate = useNavigate();
  const [loadingProvider, setLoadingProvider] = React.useState<string | null>(null);
  const [loggingOut, setLoggingOut] = React.useState(false);
  const [oauthError, setOauthError] = React.useState<string | null>(null);
  const oauthPending = React.useRef(false);
  const mounted = React.useRef(true);
  React.useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const currentIntent = React.useRef('');
  currentIntent.current = JSON.stringify([mode, authIntent, tenantSlug, returnTo, disabled]);

  const providerLabel = socialProviderLabel(clerkRuntime.socialProviders);
  const emailFallbackLabel = mode === 'register' ? 'Crear con email' : 'Ingresar con email';
  const secondaryLabel = mode === 'register' ? 'Ya tengo cuenta' : 'Crear cuenta nueva';
  // Without sign-up the Clerk modal must not offer it either: no combined sign-in-or-up flow and
  // no «create account» footer link inside the modal.
  const signInModalOptions = allowSignUp
    ? {}
    : { withSignUp: false, appearance: { elements: { footerAction: { display: 'none' } } } };
  const socialProviders = normalizeSocialProviders(clerkRuntime.socialProviders).filter(isSupportedOAuthProvider);

  const rememberAuthContext = React.useCallback(() => {
    const requestedNext = getSafeAuthNextPath(window.location.search);
    const normalizedIntent: ClerkAuthIntent = authIntent === 'tenant_portal' ? 'tenant_portal' : 'tenant_owner';
    return persistClerkAuthContext({
      intent: normalizedIntent,
      tenantSlug,
      returnTo: sanitizeClerkReturnPath(returnTo) || requestedNext,
    });
  }, [authIntent, returnTo, tenantSlug]);

  // An emailed invitation lands here with its ticket: open the sign-up so the person only
  // chooses a password. The ticket stays in the address for Clerk to read; we never touch it.
  const invitationOpened = React.useRef(false);
  React.useEffect(() => {
    if (invitationOpened.current || disabled || !allowSignUp || !clerk.loaded || clerk.session) return;
    if (!new URLSearchParams(window.location.search).has('__clerk_ticket')) return;
    invitationOpened.current = true;
    rememberAuthContext();
    clerk.openSignUp();
  }, [allowSignUp, clerk, clerk.loaded, clerk.session, disabled, rememberAuthContext]);

  const runOAuthRedirect = async (provider: ClerkOAuthProvider) => {
    if (disabled || oauthPending.current) return;
    const strategy = OAUTH_STRATEGY_BY_PROVIDER[provider];
    if (!strategy) return;
    const authResource = mode === 'register' ? signUpApi.signUp : signInApi.signIn;
    const isLoaded = mode === 'register' ? signUpApi.isLoaded : signInApi.isLoaded;
    if (!isLoaded || !authResource) return;

    const revision = captureChatbocSessionRevision();
    const retiringSdk = isActiveClerkSessionRetired();
    const intent = currentIntent.current;
    const isCurrent = () => mounted.current && isChatbocSessionRevisionCurrent(revision)
      && currentIntent.current === intent;
    oauthPending.current = true;
    setOauthError(null);
    setLoadingProvider(provider);
    try {
      if (retiringSdk) {
        // Retire only the SDK session captured by the earlier explicit logout.
        // Never sign out another session or re-authorize the retired identity.
        const sessionId = readActiveClerkSessionId();
        if (!sessionId || clerk.session?.id !== sessionId) {
          throw new Error('retired_sdk_identity_changed');
        }
        let deadline: ReturnType<typeof setTimeout> | undefined;
        try {
          await Promise.race([
            clerk.signOut(() => {}, { sessionId }),
            new Promise<never>((_, reject) => {
              deadline = setTimeout(() => reject(new Error('sdk_signout_unconfirmed')), 10_000);
            }),
          ]);
        } finally {
          if (deadline !== undefined) clearTimeout(deadline);
        }
        if (!isCurrent()) return;
        if (clerk.session) throw new Error('sdk_signout_unconfirmed');
      }
      if (!isCurrent()) return;
      rememberAuthContext();
      const origin = window.location.origin;
      const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}` || '/perfil';
      const callbackPath = clerkRuntime.oauthCallbackPath || '/sso-callback';
      const currentResource = mode === 'register' ? clerk.client?.signUp : clerk.client?.signIn;
      if (retiringSdk && !currentResource) throw new Error('fresh_auth_resource_unavailable');
      await (currentResource || authResource).authenticateWithRedirect({
        strategy,
        redirectUrl: `${origin}${callbackPath.startsWith('/') ? callbackPath : `/${callbackPath}`}`,
        redirectUrlComplete: `${origin}${currentPath}`,
      });
    } catch (error) {
      if (!isCurrent()) return;
      console.error('[ClerkAuthButtons] No se pudo iniciar OAuth');
      const label = SOCIAL_PROVIDER_LABELS[provider] || provider;
      setOauthError(`No se pudo abrir ${label}. Probá con email o intentá nuevamente.`);
    } finally {
      oauthPending.current = false;
      if (mounted.current) setLoadingProvider(null);
    }
  };

  const handleLogout = () => {
    if (loggingOut) return;
    setLoggingOut(true);
    void logoutChatbocSession();
    navigate('/login', { replace: true });
  };

  return (
    <div className={cn('space-y-3', className)}>
      <SignedOutBoundary>
        <div className="grid gap-2">
          {socialProviders.length ? (
            <div className="grid gap-2" aria-label={`Acceso social: ${providerLabel}`}>
              {socialProviders.map((provider) => {
                const label = SOCIAL_PROVIDER_LABELS[provider] || provider;
                const isLoading = loadingProvider === provider;
                return (
                  <Button
                    key={provider}
                    type="button"
                    className="h-11 w-full justify-center gap-2"
                    variant={provider === 'google' ? 'default' : 'outline'}
                    disabled={disabled || Boolean(loadingProvider)}
                    onClick={() => {
                      void runOAuthRedirect(provider);
                    }}
                  >
                    {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : PROVIDER_ICON[provider] || <ShieldCheck className="h-4 w-4" />}
                    {mode === 'register' ? `Crear con ${label}` : `Ingresar con ${label}`}
                  </Button>
                );
              })}
            </div>
          ) : null}

          {mode === 'register' ? (
            <SignUpButton mode="modal">
              <Button type="button" variant={socialProviders.length ? 'secondary' : 'default'} className="h-11 w-full justify-center gap-2" disabled={disabled} onClick={rememberAuthContext}>
                <Mail className="h-4 w-4" />
                {emailFallbackLabel}
              </Button>
            </SignUpButton>
          ) : (
            <SignInButton mode="modal" {...signInModalOptions}>
              <Button type="button" variant={socialProviders.length ? 'secondary' : 'default'} className="h-11 w-full justify-center gap-2" disabled={disabled} onClick={rememberAuthContext}>
                <Mail className="h-4 w-4" />
                {emailFallbackLabel}
              </Button>
            </SignInButton>
          )}

          {mode === 'register' ? (
            <SignInButton mode="modal">
              <Button type="button" variant="ghost" className="h-10 w-full justify-center gap-2 text-muted-foreground" disabled={disabled} onClick={rememberAuthContext}>
                <ShieldCheck className="h-4 w-4" />
                {secondaryLabel}
              </Button>
            </SignInButton>
          ) : allowSignUp ? (
            <SignUpButton mode="modal">
              <Button type="button" variant="ghost" className="h-10 w-full justify-center gap-2 text-muted-foreground" disabled={disabled} onClick={rememberAuthContext}>
                <ShieldCheck className="h-4 w-4" />
                {secondaryLabel}
              </Button>
            </SignUpButton>
          ) : null}
          {oauthError ? (
            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-500/10 dark:border-red-400/30 dark:text-red-200">
              {oauthError}
            </p>
          ) : null}
        </div>
      </SignedOutBoundary>
      {!retiredClerkSession&&<SignedIn>
        <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2">
          <span className="text-sm font-medium text-foreground">Cuenta conectada</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-2"
            disabled={loggingOut}
            onClick={() => {
              void handleLogout();
            }}
          >
            {loggingOut ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <LogOut className="h-4 w-4" aria-hidden="true" />
            )}
            {loggingOut ? 'Cerrando...' : 'Cerrar sesión'}
          </Button>
        </div>
      </SignedIn>}
    </div>
  );
};

// An organization's public home opens for anonymous visitors without the
// sign-in runtime. Its chat still shows where to sign in with an existing
// account: the organization's own page, which loads that runtime.
const GuestHomeSignInLink: React.FC<ClerkAuthButtonsProps> = ({ mode = 'login', className, tenantSlug }) => {
  const slug = String(tenantSlug || '').trim();
  if (!slug) return null;

  return (
    <Button asChild variant="outline" className={cn('w-full', className)}>
      <Link to={`/t/${encodeURIComponent(slug)}/${mode === 'register' ? 'register' : 'login'}`}>
        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
        {mode === 'register' ? 'Crear la cuenta con Google u otra cuenta' : 'Ingresar con Google u otra cuenta'}
      </Link>
    </Button>
  );
};

const ClerkAuthButtons: React.FC<ClerkAuthButtonsProps> = (props) => {
  const clerkRuntime = useClerkRuntime();

  if (!clerkRuntime.enabled) {
    return isGuestPublicHomeRuntime(clerkRuntime) ? <GuestHomeSignInLink {...props} /> : null;
  }

  return <ClerkAuthButtonsInner {...props} clerkRuntime={clerkRuntime} />;
};

export default ClerkAuthButtons;
