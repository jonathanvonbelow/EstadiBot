import { callLlm, isLlmUnavailable, AI_UNAVAILABLE_MESSAGE, type LlmMessage } from './llmClient';
import { SYSTEM_INSTRUCTION } from '../constants';
import { Dataset, DescriptiveStats } from '../types';

// AI calls go through the server proxy (api/llm.ts): no API key in the browser bundle.
// The chat "session" is now just the message list kept here (system prompt + turns).
let chatSession: LlmMessage[] | null = null;

export const initChat = async (unitContext: string): Promise<void> => {
  chatSession = [{
    role: 'system',
    content: `${SYSTEM_INSTRUCTION}\n\nContexto actual: El estudiante está consultando sobre: ${unitContext}`,
  }];
};

export const sendMessageToGemini = async (message: string, context?: string): Promise<string> => {
  try {
    if (!chatSession) {
      await initChat(context || "General");
    }

    if (!chatSession) {
        throw new Error("Failed to initialize chat session.");
    }
    
    const turn: LlmMessage = { role: 'user', content: message };
    const result = await callLlm({ messages: [...chatSession, turn], temperature: 0.7 });
    chatSession.push(turn, { role: 'assistant', content: result.text });
    // Keep the system prompt plus the last 20 turns so long chats stay under the proxy's input cap.
    if (chatSession.length > 21) chatSession = [chatSession[0], ...chatSession.slice(-20)];

    return result.text || "Lo siento, no pude generar una respuesta en este momento.";
  } catch (error) {
    console.error("Error sending message to the AI proxy:", error);
    if (isLlmUnavailable(error)) return `${AI_UNAVAILABLE_MESSAGE.es}. Intentá de nuevo más tarde.`;
    return "Ocurrió un error al comunicarse con el servicio de IA. Por favor verifica tu conexión o intenta más tarde.";
  }
};

export const generateCodeSnippet = async (prompt: string, language: 'python' | 'r'): Promise<string> => {
    const result = await callLlm({ messages: [{ role: 'user', content: `Genera un snippet de código en ${language} para: ${prompt}. 
        Asegúrate de incluir comentarios explicativos. 
        Usa librerías estándar como pandas/numpy para Python o base/tidyverse para R.
        Solo devuelve el código dentro de bloques markdown.` }] });
    return result.text || "";
}

export const analyzeDataWithGemini = async (
  userQuery: string, 
  dataset: Dataset, 
  stats: DescriptiveStats[],
  history: {role: 'user' | 'model', content: string}[]
): Promise<string> => {
    // Construct a context summary of the dataset
    const dataContext = `
    DATASET INFO:
    Nombre: ${dataset.name}
    Filas: ${dataset.rowCount}
    Columnas: ${dataset.columns.map(c => c.name + " (" + c.type + ")").join(", ")}
    
    RESUMEN ESTADÍSTICO (Primeras 10 variables):
    ${stats.slice(0, 10).map(s => 
      `- ${s.column}: Media=${s.mean?.toFixed(2)}, Mediana=${s.median?.toFixed(2)}, Nulos=${s.missing}`
    ).join("\n")}
    `;

    const systemInstruction = `${SYSTEM_INSTRUCTION}
        
        ROL ESPECÍFICO: Eres un consultor experto en análisis de datos biológicos y ecorregionales.
        TU TAREA: Ayudar al estudiante a elegir la prueba estadística correcta (Inferencial, Comparativa, Regresión) basada en SUS datos.
        
        Instrucciones:
        1. Analiza la estructura de los datos provistos en el contexto.
        2. Si el usuario pide un análisis, verifica si los datos cumplen los requisitos (ej. tipos de variable).
        3. Propone una metodología paso a paso (ej. "Primero verifica normalidad con Shapiro-Wilk, luego usa T-Student").
        4. Si es pertinente, genera el código en R o Python para ejecutar ese análisis.
        
        ${dataContext}`;

    try {
      const result = await callLlm({
        messages: [
          { role: 'system', content: systemInstruction },
          ...history.slice(-20).map((h): LlmMessage => ({ role: h.role === 'model' ? 'assistant' : 'user', content: h.content })),
          { role: 'user', content: userQuery },
        ],
      });
      return result.text || "No pude generar un análisis.";
    } catch (error) {
      if (isLlmUnavailable(error)) return `${AI_UNAVAILABLE_MESSAGE.es}. Intentá de nuevo más tarde.`;
      throw error;
    }
};