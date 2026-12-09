import type { AiKeyStatus, AiProvider, AiRequest, AiResponse } from '@kword/app';
import { ok, type Result } from '@kword/shared';

/** Test double for the Claude provider: records requests and answers with a scripted result. */
export interface FakeAi extends AiProvider {
  readonly requests: AiRequest[];
  answer: (request: AiRequest) => Result<AiResponse>;
  key: AiKeyStatus['source'];
}

export const fakeResponse = (text: string): AiResponse => ({
  text,
  model: 'claude-opus-5-5',
  truncated: false,
  fallbackUsed: false,
  inputTokens: 12,
  outputTokens: 34,
});

export const createFakeAi = (options: { available?: boolean; key?: AiKeyStatus['source'] } = {}): FakeAi => {
  const fake: FakeAi = {
    available: options.available ?? true,
    requests: [],
    key: options.key ?? 'keychain',
    answer: () => ok(fakeResponse('제안 문장')),
    complete: (request) => {
      fake.requests.push(request);
      return Promise.resolve(fake.answer(request));
    },
    keyStatus: () => Promise.resolve(ok({ source: fake.key, keychainAvailable: true })),
    setKey: () => {
      fake.key = 'keychain';
      return Promise.resolve(ok(undefined));
    },
    clearKey: () => {
      fake.key = 'none';
      return Promise.resolve(ok(undefined));
    },
  };
  return fake;
};
