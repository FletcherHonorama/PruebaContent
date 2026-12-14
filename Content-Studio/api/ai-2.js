// Proxy único hacia Groq y Gemini. Las llaves viven solo en variables de entorno.
// Enruta por tarea y cae al otro proveedor si hay límite de cuota (429) o error del servidor.

const ORDER = {
  brief: ['groq', 'gemini'],     // entrada corta, respuesta rápida
  style: ['gemini', 'groq'],     // parrillas largas: mayor ventana de contexto
  generate: ['gemini', 'groq'],  // más salida y mejor redacción en español
};

const MAX_PROMPT = 90000; // caracteres

// Groq retira modelos con frecuencia: si GROQ_MODEL no está definida (o ya no existe),
// se consulta la lista de modelos activos de la cuenta y se elige uno de chat adecuado.
let groqAuto = null;
async function discoverGroq(key) {
  if (groqAuto) return groqAuto;
  const r = await fetch('https://api.groq.com/openai/v1/models', { headers: { Authorization: 'Bearer ' + key } });
  const d = await r.json().catch(() => ({}));
  const ids = (d.data || []).filter(m => m.active !== false).map(m => m.id)
    .filter(id => !/whisper|guard|tts|playai|orpheus|embed|vision-preview|safeguard/i.test(id));
  const prefs = [/llama.*70b/i, /gpt-oss.*120b/i, /qwen.*(32b|3)/i, /llama.*(scout|maverick)/i, /gpt-oss/i, /llama/i];
  for (const re of prefs) { const hit = ids.find(id => re.test(id)); if (hit) return (groqAuto = hit); }
  if (ids[0]) return (groqAuto = ids[0]);
  throw { status: 502, message: 'Groq: no hay modelos de chat disponibles para esta llave' };
}

async function groqRequest(key, model, prompt, json) {
  const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: prompt }],
      temperature: json ? 0.4 : 0.7,
      ...(json ? { response_format: { type: 'json_object' } } : {}),
    }),
  });
  const d = await r.json().catch(() => ({}));
  return { r, d };
}

async function callGroq(prompt, json) {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw { skip: true, message: 'GROQ_API_KEY no configurada' };
  let model = process.env.GROQ_MODEL || (await discoverGroq(key));
  let { r, d } = await groqRequest(key, model, prompt, json);
  const gone = !r.ok && (r.status === 404 || /does not exist|decommissioned|no longer supported/i.test(d.error?.message || ''));
  if (gone && process.env.GROQ_MODEL) {
    groqAuto = null; // el modelo fijado ya no sirve: reintenta con uno descubierto
    model = await discoverGroq(key);
    ({ r, d } = await groqRequest(key, model, prompt, json));
  }
  if (!r.ok) throw { status: r.status, message: 'Groq (' + model + '): ' + (d.error?.message || r.status) };
  return d.choices?.[0]?.message?.content || '';
}

async function callGemini(prompt, json) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw { skip: true, message: 'GEMINI_API_KEY no configurada' };
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const r = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: json ? 0.4 : 0.7,
          ...(json ? { responseMimeType: 'application/json' } : {}),
        },
      }),
    }
  );
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw { status: r.status, message: 'Gemini: ' + (d.error?.message || r.status) };
  const text = (d.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
  if (!text) throw { status: 502, message: 'Gemini: respuesta vacía (posible filtro de seguridad)' };
  return text;
}

const PROVIDERS = { groq: callGroq, gemini: callGemini };

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });

  const pass = process.env.APP_PASSWORD;
  if (pass && req.headers['x-app-key'] !== pass) {
    return res.status(401).json({ error: 'Clave de acceso incorrecta' });
  }

  const { task, prompt, json } = req.body || {};
  if (!ORDER[task] || typeof prompt !== 'string' || !prompt.trim()) {
    return res.status(400).json({ error: 'Solicitud inválida' });
  }
  if (prompt.length > MAX_PROMPT) {
    return res.status(413).json({ error: 'El contenido es demasiado largo. Reduce el brief o la parrilla.' });
  }

  const errors = [];
  let rateLimited = false;
  for (const name of ORDER[task]) {
    try {
      const text = await PROVIDERS[name](prompt, !!json);
      return res.status(200).json({ text, provider: name });
    } catch (e) {
      errors.push(e.message || String(e));
      if (e.status === 429) rateLimited = true;
    }
  }
  return res
    .status(rateLimited ? 429 : 502)
    .json({ error: rateLimited ? 'Límite gratuito alcanzado en los proveedores. Espera un minuto.' : errors.join(' | ') });
}
