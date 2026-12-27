import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { BadGatewayException, BadRequestException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import type { AiProvider } from '@relatrix/contracts';
import { z } from 'zod';

/** A design of forty tables takes a while to write. */
const TIMEOUT_MS = 180_000;
/** Thinking counts towards it too. */
const MAX_TOKENS = 32_000;

const MODELS: Record<AiProvider, string> = { anthropic: 'claude-opus-5-6', openai: 'gpt-6.3-astra' };
const NAMES: Record<AiProvider, string> = { anthropic: 'Anthropic', openai: 'OpenAI' };

export interface AiKey {
  provider: AiProvider;
  key: string;
}

export interface AiQuestion<T> {
  /** What it is asked to be and do. Fixed text: nothing a user wrote. */
  instructions: string;
  /** What the user wrote or designed. */
  input: string;
  /** The shape of the answer. */
  answer: z.ZodType<T>;
}

/** Why there is no answer, before it is put into words for the user. */
type Failure = 'refused' | 'too_long' | 'unreadable' | { status: number } | 'unreachable';

class NoAnswer extends Error {
  constructor(readonly failure: Failure) {
    super('no answer');
  }
}

/** Asks an AI service one question, on the user's own key. */
@Injectable()
export class AiClientService {
  async ask<T>({ provider, key }: AiKey, question: AiQuestion<T>): Promise<T> {
    try {
      const text = provider === 'anthropic' ? await askAnthropic(key, question) : await askOpenAi(key, question);
      return read(text, question.answer);
    } catch (err) {
      // The provider's own words can hold the request, so none of them go on
      throw explain(NAMES[provider], err instanceof NoAnswer ? err.failure : 'unreachable');
    }
  }
}

function read<T>(text: string, answer: z.ZodType<T>): T {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new NoAnswer('unreadable');
  }
  const result = answer.safeParse(value);
  if (!result.success) throw new NoAnswer('unreadable');
  return result.data;
}

async function askAnthropic<T>(key: string, { instructions, input, answer }: AiQuestion<T>): Promise<string> {
  const client = new Anthropic({
    apiKey: key,
    // Fixed, so that nothing in this server's own environment redirects or replaces the user's key
    baseURL: 'https://api.anthropic.com',
    authToken: null,
    // A redirect would take the key elsewhere
    fetchOptions: { redirect: 'error' },
    maxRetries: 1,
    logLevel: 'off',
  });
  const { type, schema } = betaZodOutputFormat(answer);
  try {
    const message = await client.beta.messages
      .stream(
        {
          model: MODELS.anthropic,
          max_tokens: MAX_TOKENS,
          // When its safety check stops a request by mistake, another model answers it
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
          output_config: { effort: 'medium', format: { type, schema } },
          system: instructions,
          messages: [{ role: 'user', content: input }],
        },
        { signal: AbortSignal.timeout(TIMEOUT_MS) },
      )
      .finalMessage();
    if (message.stop_reason === 'refusal') throw new NoAnswer('refused');
    if (message.stop_reason === 'max_tokens') throw new NoAnswer('too_long');
    if (message.stop_reason !== 'end_turn') throw new NoAnswer('unreadable');
    return message.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).at(-1) ?? '';
  } catch (err) {
    if (err instanceof Anthropic.APIError && typeof err.status === 'number') throw new NoAnswer({ status: err.status });
    throw err;
  }
}

/** The parts of an answer from POST /v1/responses that are read here. */
const openAiReply = z.object({
  status: z.string(),
  output: z.array(z.object({ type: z.string(), content: z.array(z.object({ type: z.string(), text: z.string().optional() })).nullish() })),
});

async function askOpenAi<T>(key: string, { instructions, input, answer }: AiQuestion<T>): Promise<string> {
  const schema = z.toJSONSchema(answer);
  delete schema.$schema;
  const res = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    body: JSON.stringify({
      model: MODELS.openai,
      store: false,
      max_output_tokens: MAX_TOKENS,
      input: [
        { role: 'system', content: instructions },
        { role: 'user', content: input },
      ],
      text: { format: { type: 'json_schema', name: 'answer', strict: true, schema } },
    }),
  });
  if (!res.ok) {
    await res.body?.cancel();
    throw new NoAnswer({ status: res.status });
  }
  const reply = openAiReply.safeParse(await res.json());
  if (!reply.success) throw new NoAnswer('unreadable');
  const parts = reply.data.output.flatMap((item) => (item.type === 'message' ? (item.content ?? []) : []));
  if (parts.some((p) => p.type === 'refusal')) throw new NoAnswer('refused');
  if (reply.data.status === 'incomplete') throw new NoAnswer('too_long');
  return parts.flatMap((p) => (p.type === 'output_text' && p.text ? [p.text] : [])).join('');
}

function explain(name: string, failure: Failure): HttpException {
  switch (failure) {
    case 'refused':
      return new BadRequestException(`${name} declined to answer this. Try describing it in other words.`);
    case 'too_long':
      return new BadRequestException('The answer got too long to finish. Ask for something smaller.');
    case 'unreadable':
      return new BadGatewayException(`${name} gave an answer that can’t be used. Try again.`);
    case 'unreachable':
      return new BadGatewayException(`${name} could not be reached, or took too long. Try again in a moment.`);
  }
  const { status } = failure;
  if (status === 401) return new BadRequestException(`${name} no longer accepts your key. Save a new one under Integrations.`);
  if (status === 402) return new BadRequestException(`Your ${name} account is out of credit. Add some on its website.`);
  if (status === 403 || status === 404) return new BadRequestException(`Your ${name} key may not use the model Relatrix needs (${status}). Check what it allows on its website.`);
  if (status === 429) return new HttpException(`${name} says your account has reached its limit, or is out of credit. Wait a minute, or check the account on its website.`, HttpStatus.TOO_MANY_REQUESTS);
  if (status === 400) return new BadGatewayException(`${name} did not take the request (400). Your account may be out of credit, or not allow this model.`);
  return new BadGatewayException(`${name} answered with an error (${status}). Try again in a moment.`);
}
