# Copy Studio (Vercel + Groq + Gemini)

Brief → estilo de parrilla → reglas → copies en el mismo formato. Sin dependencias ni build: HTML estático en `public/` y una función serverless en `api/ai.js`.

## Despliegue

1. Obtén dos llaves gratuitas: Groq en https://console.groq.com/keys y Gemini en https://aistudio.google.com/apikey
2. Sube esta carpeta a un repositorio de GitHub e impórtalo en https://vercel.com/new (o ejecuta `npx vercel` dentro de la carpeta).
3. En Vercel → Settings → Environment Variables agrega las variables de `.env.example`:
   - `GROQ_API_KEY` y `GEMINI_API_KEY` (con ambas hay respaldo automático si una llega a su límite)
   - `APP_PASSWORD` (evita que terceros consuman tu cuota)
4. Redespliega. Listo.

## Cómo reparte el trabajo

| Paso | Primero | Respaldo |
|---|---|---|
| Análisis del brief | Groq (rápido, entrada corta) | Gemini |
| Estilo de la parrilla | Gemini (contexto largo) | Groq |
| Generación de copies | Gemini | Groq |

La generación se hace por tandas de 3 líneas de piezas para no truncar respuestas ni exceder los límites por minuto. Los ejemplos se compactan antes de enviarse para gastar menos tokens.

## Cambiar modelos

Los modelos gratuitos y sus límites cambian con frecuencia. Si un modelo se retira o falla, cambia `GROQ_MODEL` o `GEMINI_MODEL` en Vercel sin tocar código; revisa los vigentes en las consolas de cada proveedor.

## Confidencialidad

En el nivel gratuito, los proveedores pueden usar los prompts para mejorar sus productos (confirma los términos vigentes de Google y Groq). Si trabajas con briefs confidenciales de clientes, considera pasar a un nivel de pago, que normalmente cambia estas condiciones.
