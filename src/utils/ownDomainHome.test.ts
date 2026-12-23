import { afterEach, expect, it } from 'vitest';
import { tenantHostFixture } from '@/test/fixtures/tenantHost';
import { isOwnDomainHome, publishTenantHostRuntime } from './tenantHostBinding';

afterEach(() => publishTenantHostRuntime(null));

it('treats «/» as the organization page only on its own verified domain', () => {
  const binding = tenantHostFixture();
  expect(isOwnDomainHome('/', binding.host)).toBe(false);
  publishTenantHostRuntime(binding);
  expect(isOwnDomainHome('/', binding.host)).toBe(true);
  expect(isOwnDomainHome('/', 'www.chatboc.ar')).toBe(false);
  expect(isOwnDomainHome('/encuestas', binding.host)).toBe(false);
});
