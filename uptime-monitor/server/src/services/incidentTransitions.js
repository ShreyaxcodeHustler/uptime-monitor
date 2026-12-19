const AppError = require('../utils/AppError');

// The incident state machine in one place. resolved is terminal:
// a returning outage gets a NEW incident, never a re-opened one.
const TRANSITIONS = {
  open: ['acknowledged', 'resolved'],
  acknowledged: ['resolved'],
  resolved: [],
};

function canTransition(from, to) {
  return (TRANSITIONS[from] || []).includes(to);
}

function assertTransition(from, to) {
  if (!canTransition(from, to)) {
    throw new AppError(409, `Invalid incident transition: ${from} -> ${to}`, 'INVALID_TRANSITION');
  }
}

module.exports = { TRANSITIONS, canTransition, assertTransition };
