import { z } from 'zod';

const SERVER = 'http://127.0.0.1:11435';
const completion = z.object({ choices: z.array(z.object({
  finish_reason: z.string(),
  message: z.object({ content: z.string() }),
})).min(1) });

export async function localCompletion<T extends z.ZodType>(input: {
  system: string;
  text: string;
  image?: string;
  schema: T;
  signal: AbortSignal;
  maxTokens: number;
}): Promise<z.output<T>> {
  const { system, text, image, schema, signal, maxTokens } = input;
  let response: Response;
  try {
    response = await fetch(`${SERVER}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(10 * 60_000)]),
      body: JSON.stringify({
        model: 'wingwing',
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: image ? [{ type: 'text', text }, { type: 'image_url', image_url: { url: image } }] : text },
        ],
        response_format: { type: 'json_schema', json_schema: { name: 'wingwing', strict: true, schema: z.toJSONSchema(schema) } },
        chat_template_kwargs: { enable_thinking: false },
        max_tokens: maxTokens,
        temperature: 0.1,
      }),
    });
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof Error && error.name === 'TimeoutError') throw new Error('로컬 모델의 응답 시간이 초과됐어요.', { cause: error });
    throw new Error('이 PC의 생성 모델에 연결하지 못했어요. WingWing 로컬 모델을 실행하고 브라우저의 로컬 네트워크 접근을 허용해 주세요.', { cause: error });
  }
  if (!response.ok) throw new Error(`로컬 모델이 요청을 처리하지 못했어요. (${response.status})`);
  const first = completion.parse(await response.json()).choices[0]!;
  if (first.finish_reason === 'length') throw new Error('로컬 모델의 응답이 길어 잘렸어요.');
  return schema.parse(JSON.parse(first.message.content));
}
