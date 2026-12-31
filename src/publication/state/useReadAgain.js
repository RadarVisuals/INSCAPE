import { useEffect, useRef } from 'react';
import { PUBLISHED_PROFILE_STATUS } from '../storage/luksoPublishedProfileRepository.js';
import { publishedProfileResolutionStore } from './publishedProfileResolutionStore.js';

const FAILED = [PUBLISHED_PROFILE_STATUS.ERROR, PUBLISHED_PROFILE_STATUS.STALE];

// Publishing needs what is online now. When reading that failed earlier, a
// window that publishes tries once more as it opens.
export function useReadAgain(resolution, profileAddress) {
  // Only as the window opens: a failure after that is told, not repeated.
  const atOpening = useRef(resolution);
  useEffect(() => {
    const { status, busy, errorCode } = atOpening.current || {};
    const unverified = status === PUBLISHED_PROFILE_STATUS.INVALID && errorCode !== 'INVALID_DOCUMENT';
    if (!busy && (unverified || FAILED.includes(status))) publishedProfileResolutionStore.resolve(profileAddress).catch(() => {});
  }, [profileAddress]);
}
