/**
 * The cloud tasks, reachable only through privacyGate.sendToCloud(): the gate validates each
 * payload, re-scans it for personal data and records it in the receipt before this transport
 * runs. Nothing here ever sees document text.
 *
 * T4 · Match the procedure: PREFER_IN_CLOUD. Only procedure words and five MOH candidate codes;
 *   the cloud model is better at fuzzy wording, and nothing sent is personal.
 * T6 · Answer questions: ONLY_IN_CLOUD. A multi-turn chat on anonymous parameters; chat is not
 *   supported on-device, and the input is anonymous by construction.
 */
import { InferenceMode, type ChatSession } from 'firebase/ai';
import matchPrompt from '../../../../shared/prompts/t4-match-procedure.v1.md?raw';
import answerPrompt from '../../../../shared/prompts/t6-answer-question.v1.md?raw';
import { ruleFacts } from '../../ask/ruleFacts';
import type { CloudPayload } from '../../privacy/cloudPayloads';
import { createPrivacyGate } from '../../privacy/privacyGate';
import { privacyReceipt, sessionVault } from '../../privacy/session';
import { createHybridModel, generateText, type HybridAnswer } from '../hybridModel';
import { labelInference } from '../inferenceLabel';
import { extractPrompt, fillPrompt } from '../promptFile';

const MATCH_TEMPLATE = extractPrompt(matchPrompt);
const ANSWER_SYSTEM = fillPrompt(extractPrompt(answerPrompt), { RULES: ruleFacts() });
const ANSWER_TURN = extractPrompt(answerPrompt, 'turn');

const matchModel = createHybridModel(InferenceMode.PREFER_IN_CLOUD);
const answerModel = createHybridModel(InferenceMode.ONLY_IN_CLOUD, {
  systemInstruction: ANSWER_SYSTEM,
});

type AnswerPayload = Extract<CloudPayload, { task: 'answer-question' }>;

// One conversation per set of parameters: a changed estimate starts a fresh chat.
let chat: ChatSession | null = null;
let chatParameters = '';

function yesNo(value: boolean): string {
  return value ? 'yes' : 'no';
}

function turnText(payload: AnswerPayload): string {
  const { coverage, figures } = payload;
  return fillPrompt(ANSWER_TURN, {
    TOSP: payload.tospCode ?? 'not known',
    WARD: coverage.wardType,
    PLAN: yesNo(coverage.hasIntegratedShieldPlan),
    RIDER: coverage.riderDesign === 'none' ? 'none' : `${coverage.riderDesign} design`,
    PANEL: yesNo(coverage.panelDoctor),
    PREAUTH: yesNo(coverage.preAuthorised),
    FIGURES:
      figures === null
        ? 'not worked out yet'
        : Object.entries(figures)
            .map(([name, amount]) => `${name} S$${amount.toLocaleString('en-SG')}`)
            .join(', '),
    QUESTION: payload.question,
  });
}

async function answer(payload: AnswerPayload): Promise<HybridAnswer> {
  const key = JSON.stringify([payload.tospCode, payload.coverage, payload.figures]);
  if (chat === null || key !== chatParameters) {
    chat = answerModel.startChat();
    chatParameters = key;
  }
  const result = await chat.sendMessage(turnText(payload));
  return {
    text: result.response.text(),
    inference: labelInference(result.response.inferenceSource),
  };
}

async function transport(payload: CloudPayload): Promise<HybridAnswer> {
  switch (payload.task) {
    case 'match-procedure':
      return generateText(
        matchModel,
        fillPrompt(MATCH_TEMPLATE, {
          WORDS: payload.procedureWords,
          CANDIDATES: payload.candidates
            .map(
              (candidate) =>
                `${candidate.code}: ${candidate.description} (table ${candidate.table})`,
            )
            .join('\n'),
        }),
      );
    case 'answer-question':
      return answer(payload);
    case 'explain-line':
    case 'draft-letter':
      throw new Error(`The ${payload.task} task is not built yet.`);
  }
}

/** The app's one path to the cloud. */
export const cloudGate = createPrivacyGate<HybridAnswer>({
  receipt: privacyReceipt,
  vault: sessionVault,
  transport,
});
