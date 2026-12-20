/** Adaptive assistance changes hint strength, never the canonical mystery solution. */
function initialDifficultyState() {
  return { mode: 'adaptive', hintLevel: 0, failedDeductions: 0, successfulActions: 0, lastHintAt: null };
}

function buildHint(state, caseDefinition) {
  const clues = new Set(state.clues || []);
  const available = caseDefinition.hints || [];
  const level = Math.min(available.length, Math.max(0, state.difficulty?.hintLevel || 0));
  const hint = available[level];
  if (!hint) return { hint: 'Review your evidence board and compare what each witness could actually know.', level };
  return { hint: hint.text, level };
}

function recordDeductionAttempt(state, correct) {
  state.difficulty ||= initialDifficultyState();
  if (correct) {
    state.difficulty.successfulActions += 1;
    state.difficulty.hintLevel = Math.max(0, state.difficulty.hintLevel - 1);
  } else {
    state.difficulty.failedDeductions += 1;
    // A hint becomes available after repeated unsuccessful reasoning, not immediately.
    if (state.difficulty.failedDeductions >= 2) {
      state.difficulty.hintLevel = Math.min(2, state.difficulty.hintLevel + 1);
      state.difficulty.failedDeductions = 0;
    }
  }
}

module.exports = { initialDifficultyState, buildHint, recordDeductionAttempt };
