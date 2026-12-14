// Proxy único hacia Groq y Gemini. Las llaves viven solo en variables de entorno.
// Enruta por tarea y cae al otro proveedor si hay límite de cuota (429) o error del servidor.

const ORDER = {
  brief: ['groq', 'gemini'],     // entrada corta, respuesta rápida
  style: ['gemini', 'groq'],     // parrillas largas: mayor ventana de contexto
  generate: ['gemini', 'groq'],  // más salida y mejor redacción en español
};

const MAX_PROMPT = 90000; // caracteres

async function callGroq(prompt, json) {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw { skip: true, message: 'GROQ_API_KEY no configurada' };
  const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    body: JSON.stringify({
      model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
      messages: [{ role: 'user', content: prompt }],
      temperature: json ? 0.4 : 0.7,
      ...(json ? { response_format: { type: 'json_object' } } : {}),
    }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw { status: r.status, message: 'Groq: ' + (d.error?.message || r.status) };
  return d.choices?.[0]?.message?.content || '';
}

async function callGemini(prompt, json) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw { skip: true, message: 'GEMINI_API_KEY no configurada' };
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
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
