// The extension's own answers (read from version 3.1.0.108) after which its button
// is still the way: declined, closed or left open too long; a question that is
// still open; and changing networks. Without a profile it answers -32001.
const DECLINED = 4001;
const STILL_ASKING = -32005;
const CHANGING_NETWORK = 4901;

// Wagmi wraps what the extension answers, so its code may lie deeper.
function answeredWith(error, code) {
  for (let cause = error; cause && typeof cause === 'object'; cause = cause.cause) {
    if (cause.code === code) return true;
  }
  return false;
}

export const isStillAsking = error => answeredWith(error, STILL_ASKING);
export const canTryAgain = error => [DECLINED, STILL_ASKING, CHANGING_NETWORK].some(code => answeredWith(error, code));
