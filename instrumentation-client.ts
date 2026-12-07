import * as Sentry from "@sentry/nextjs";

// Visit links carry a secret in the fragment; keep them out of browser telemetry.
if (process.env.NEXT_PUBLIC_SENTRY_DSN && !window.location.pathname.startsWith('/visita')) {
  Sentry.init({
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    tracesSampleRate: 0.1,
  });
}

export const onRouterTransitionStart = (...args: Parameters<typeof Sentry.captureRouterTransitionStart>) => {
  if (!window.location.pathname.startsWith('/visita') && !String(args[0]).includes('/visita')) Sentry.captureRouterTransitionStart(...args);
};
