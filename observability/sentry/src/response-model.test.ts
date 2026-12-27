import { SpanType } from '@mastra/core/observability';
import { DefaultObservabilityInstance } from '@mastra/observability';
import { expect, it } from 'vitest';
import { SentryExporter } from './tracing';

it('reports the model that answered on the agent span, falling back to the requested model', async () => {
  const models: unknown[] = [];
  const exporter = new SentryExporter({
    dsn: 'https://test@example.invalid/1',
    options: {
      defaultIntegrations: false,
      transport: () => ({ send: async () => ({}), flush: async () => true }),
      beforeSendSpan(span) {
        if (span.attributes['sentry.op'] === 'gen_ai.invoke_agent') {
          models.push(span.attributes['gen_ai.response.model']);
        }
        return span;
      },
    },
  });
  const tracing = new DefaultObservabilityInstance({ name: 'test', serviceName: 'test', exporters: [exporter] });
  for (const responseModel of ['served-model', undefined]) {
    const agent = tracing.startSpan({ type: SpanType.AGENT_RUN, name: 'planner' });
    const generation = agent.createChildSpan({
      type: SpanType.MODEL_GENERATION,
      name: 'chat',
      attributes: { model: 'requested-model', provider: 'openai' },
    });
    generation.end({ attributes: { responseModel } });
    agent.end();
  }
  await tracing.shutdown();

  expect(models).toEqual(['served-model', 'requested-model']);
});
