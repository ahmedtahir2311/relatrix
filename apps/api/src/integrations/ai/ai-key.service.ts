import { BadGatewayException, BadRequestException, Injectable } from '@nestjs/common';
import type { AiProvider } from '@relatrix/contracts';

const TIMEOUT_MS = 10_000;

/** Listing the models needs a working key and costs nothing. */
const PROVIDERS: Record<AiProvider, { name: string; url: string; headers: (key: string) => Record<string, string> }> = {
  anthropic: { name: 'Anthropic', url: 'https://api.anthropic.com/v1/models', headers: (key) => ({ 'x-api-key': key, 'anthropic-version': '2023-06-01' }) },
  openai: { name: 'OpenAI', url: 'https://api.openai.com/v1/models', headers: (key) => ({ Authorization: `Bearer ${key}` }) },
};

@Injectable()
export class AiKeyService {
  /** Throws, in words for the user, unless the provider takes the key. */
  async check(provider: AiProvider, key: string): Promise<void> {
    const { name, url, headers } = PROVIDERS[provider];
    let res: Response;
    try {
      res = await fetch(url, { headers: headers(key), redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) });
      await res.body?.cancel();
    } catch {
      throw new BadGatewayException(`${name} could not be reached, so the key was not saved. Try again in a moment.`);
    }
    if (res.status === 401 || res.status === 403) throw new BadRequestException(`${name} did not accept this key. Check that you copied all of it.`);
    if (!res.ok) throw new BadGatewayException(`${name} answered with an error (${res.status}), so the key was not saved. Try again in a moment.`);
  }
}
