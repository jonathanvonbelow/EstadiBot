<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/fa5229a8-6eaa-4287-9d15-c7590b7fb1bd

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Copy `.env.example` to `.env.local` and set at least one free provider key (`GROQ_API_KEY`, `CEREBRAS_API_KEY`, `MISTRAL_API_KEY` or `OPENROUTER_API_KEY`)
3. Run the app with the API routes:
   `vercel dev` (plain `npm run dev` serves the UI only; AI will show "IA temporalmente no disponible")

## IA: proxy de servidor y variables de entorno

Las llamadas de IA ya no salen del navegador con una clave de Gemini. El front llama a `POST /api/llm`
(`api/llm.ts`, función Edge de Vercel), que agrega la clave del lado del servidor y prueba proveedores
gratuitos compatibles con OpenAI en cascada: **Groq → Cerebras → Mistral → OpenRouter (modelos `:free`)**.

Configurá en Vercel (Settings → Environment Variables, entornos Production y Preview) al menos una de:

| Variable | Dónde se obtiene |
|---|---|
| `GROQ_API_KEY` | https://console.groq.com/keys |
| `CEREBRAS_API_KEY` | https://cloud.cerebras.ai |
| `MISTRAL_API_KEY` | https://console.mistral.ai/api-keys |
| `OPENROUTER_API_KEY` | https://openrouter.ai/keys |

Opcionales: `LLM_CASCADE_ORDER`, `GROQ_MODEL`, `CEREBRAS_MODEL`, `MISTRAL_MODEL`, `OPENROUTER_MODEL`,
`ALLOWED_ORIGINS`, `LLM_RATE_LIMIT_PER_MIN`, `LLM_MAX_INPUT_CHARS`, `LLM_MAX_TOKENS_CAP` (ver `.env.example`).

**Nunca** pongas claves en variables `VITE_*` ni en el bloque `define` de `vite.config.ts`: quedan públicas en el JavaScript.
Si no hay ninguna clave configurada, la app sigue funcionando y la IA muestra "IA temporalmente no disponible".

Protección básica de `/api/llm`: lista de orígenes permitidos (https://estadi-bot.vercel.app + URLs de preview de Vercel + `ALLOWED_ORIGINS`),
límite por IP en memoria (por instancia, se reinicia en cold start: es un freno, no una cuota dura), tamaño máximo
de entrada y `max_tokens` acotado. El cliente no elige modelo ni proveedor.

Para probar la IA en local usá `vercel dev` (el `npm run dev` de Vite no sirve `/api/*`).
