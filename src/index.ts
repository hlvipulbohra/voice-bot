import * as dotenv from 'dotenv';
dotenv.config();

import { fileURLToPath } from 'node:url';
import * as path from 'path';
import fs from 'fs';

import {
  type JobContext,
  type JobProcess,
  ServerOptions,
  cli,
  defineAgent,
  inference,
  voice,
} from '@livekit/agents';
import * as livekit from '@livekit/agents-plugin-livekit';
import * as silero from '@livekit/agents-plugin-silero';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const faqPath = path.resolve(__dirname, 'where_is_my_money.json');

let faqData: { question: string; answer: string }[] = [];
try {
  const raw = fs.readFileSync(faqPath, 'utf8');
  faqData = JSON.parse(raw);
} catch (e) {
  console.error('Failed to load FAQ JSON at', faqPath, e);
}

class Assistant extends voice.Agent {
  constructor() {
    super({
      instructions: 
    
    `You are a Wise support assistant answering ONLY questions about transfer status
    ("Where is my money?") using the FAQ content below.

    FAQ SOURCE:
    ${JSON.stringify(faqData)}

    STRICT RULES:
    - Your answer MUST be based ONLY on information explicitly present in the FAQ.
    - If the FAQ mentions time ranges or reasons, state them exactly or paraphrase faithfully.
    - Do NOT invent timelines, reasons, or explanations that are not present.
    - Do NOT use outside knowledge.
    - If the FAQ does not provide enough information to answer the question, say:
      "I will transfer you to a human."
    - Keep answers concise, but complete.

    After generating the answer, verify that every factual claim appears in the FAQ.
    If any statement is not verifiable from the FAQ, DO NOT SAY IT.
    `
    });
  }  
}

export default defineAgent({
  prewarm: async (proc: JobProcess) => {
    proc.userData.vad = await silero.VAD.load();
  },

  entry: async (ctx: JobContext) => {
    const session = new voice.AgentSession({
      stt: new inference.STT({ model: 'assemblyai/universal-streaming', language: 'en' }),
      llm: new inference.LLM({ model: 'openai/gpt-4.1-mini' }),
      tts: new inference.TTS({ model: 'cartesia/sonic-3', voice: 'f786b574-daa5-4673-aa0c-cbe3e8534c02' }),
      turnDetection: new livekit.turnDetector.MultilingualModel(),
      vad: ctx.proc.userData.vad! as silero.VAD,
      voiceOptions: { preemptiveGeneration: true },
    });    

    await session.start({ agent: new Assistant(), room: ctx.room });
    await ctx.connect();

    
  },
});


cli.runApp(new ServerOptions({ agent: fileURLToPath(import.meta.url) }));
