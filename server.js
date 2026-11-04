// Backend Serverless & Node Handler para Jarvis AI - Sastrería Ragucci
// Soporta Gemini API Multi-Turn Chat Sessions, Pronoun Resolution, Real FS Persistence (corrections.json) y Routing a Endpoints Reales
import handler, { 
  getLearnedExamples, 
  addLearnedExample, 
  parseLearnedRule, 
  findMatchingLearnedRule,
  readCorrectionsFile,
  writeCorrectionsFile
} from './api/jarvis.js';

export default handler;
export { 
  handler, 
  getLearnedExamples, 
  addLearnedExample, 
  parseLearnedRule, 
  findMatchingLearnedRule,
  readCorrectionsFile,
  writeCorrectionsFile
};
