/** Provider-independent adapter for OpenAI-compatible chat completion APIs.
 * Provider credentials are read only on the server and must never be sent to the client.
 */
function getAIConfig(env = process.env) {
  return {
    baseUrl: (env.AI_BASE_URL || env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, ''),
    apiKey: env.AI_API_KEY || env.OPENAI_API_KEY || '',
    model: env.AI_MODEL || env.OPENAI_MODEL || 'gpt-4o-mini',
    provider: env.AI_PROVIDER || 'openai-compatible'
  };
}

async function createChatCompletion({ messages, temperature = 0.55, maxTokens = 220, env = process.env, fetchImpl = fetch }) {
  const config = getAIConfig(env);
  if (!config.apiKey) return { ok: false, reason: 'not_configured' };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetchImpl(`${config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: config.model, messages, temperature, max_tokens: maxTokens }),
      signal: controller.signal
    });
    if (!response.ok) return { ok: false, reason: `provider_http_${response.status}` };
    const data = await response.json();
    const content = data.choices?.[0]?.message?.content?.trim();
    return content ? { ok: true, content, provider: config.provider } : { ok: false, reason: 'empty_response' };
  } catch (error) {
    return { ok: false, reason: error.name === 'AbortError' ? 'timeout' : 'provider_unavailable' };
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = { getAIConfig, createChatCompletion };
