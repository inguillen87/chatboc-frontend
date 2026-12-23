import { expect, it } from 'vitest';
import { isClerkOriginCompatible } from './clerkRuntimeResolver';

const key = `pk_live_${btoa('clerk.chatboc.ar$')}`;

it('never starts the Chatboc sign-in provider on a domain that is not its own', () => {
  const on = (hostname: string) => isClerkOriginCompatible({ environment: 'production', hostname, publishableKey: key });
  expect(on('www.chatboc.ar')).toBe(true);
  expect(on('asistente.example.gob.ar')).toBe(false);
  expect(on('chatboc.ar.example.gob.ar')).toBe(false);
});
