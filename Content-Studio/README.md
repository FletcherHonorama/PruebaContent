# Copy Studio (Vercel + Groq + Gemini)

Brief → estilo de parrilla → reglas → copies en el mismo formato. Sin dependencias ni build: HTML estático en `public/` y una función serverless en `api/ai.js`.

## Despliegue

1. Obtén dos llaves gratuitas: Groq en https://console.groq.com/keys y Gemini en https://aistudio.google.com/apikey
2. Sube esta carpeta a un repositorio de GitHub e impórtalo en https://vercel.com/new (o ejecuta `npx vercel` dentro de la carpeta).
3. En Vercel → Settings → Environment Variables agrega las variables de `.env.example`:
   - `GROQ_API_KEY` y `GEMINI_API_KEY` (con ambas hay respaldo automático si una llega a su límite)
   - `APP_PASSWORD` (evita que terceros consuman tu cuota)
4. Redespliega. Listo.

## Cómo funciona

1. Subes el **brief** (la parrilla de la semana con las columnas del cliente llenas y las de copy vacías) y la **parrilla de referencia** (semana anterior ya redactada).
2. La herramienta compara ambos archivos hoja por hoja: detecta la fila de encabezados, y toma como columnas a redactar las que están llenas en la referencia y vacías en el brief (por ejemplo "Copy in" y "Legal"). Omite filas con "PENDIENTE" y respeta las celdas que ya tienen contenido (puedes marcar "reescribir").
3. La IA recibe ejemplos reales de la referencia (entrada → salida) para replicar tono y estructura línea por línea. No inventa cifras: si falta un dato escribe `[FALTA: dato]` y avisa.
4. Obtienes los copies listos para copiar y un **archivo nuevo** (.xlsx) con una fila por pieza. Tu brief nunca se modifica. Opcionalmente puedes descargar una copia de la parrilla con el formato del brief y los copies escritos; la escritura se hace directo sobre el XML, así que formato, imágenes y comentarios quedan intactos.

Groq se usa como respaldo; Gemini es el principal para generar. La redacción va por tandas de 3 filas para cuidar la cuota gratuita.

## Cambiar modelos

Los modelos gratuitos cambian con frecuencia. Groq se autoconfigura: si no defines `GROQ_MODEL`, el código elige un modelo activo de tu cuenta. Gemini usa `gemini-3.5-flash-lite` por defecto; si se retira, el error de Google indica el reemplazo y lo cambias con `GEMINI_MODEL` en Vercel, sin tocar código.

## Confidencialidad

En el nivel gratuito, los proveedores pueden usar los prompts para mejorar sus productos (confirma los términos vigentes de Google y Groq). Si trabajas con briefs confidenciales de clientes, considera pasar a un nivel de pago, que normalmente cambia estas condiciones.
