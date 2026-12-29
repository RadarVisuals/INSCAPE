import { useEffect, useState } from 'react';
import { PUBLICATION_ACCESS_PATH } from './domain/uploadAuthorization.js';

// Says early that this profile cannot publish yet. Without a clear answer it
// says nothing: the upload itself decides.
export default function PublishingInvitation({ profileAddress, className }) {
  const [waiting, setWaiting] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`${PUBLICATION_ACCESS_PATH}?profile=${profileAddress}`, { signal: controller.signal })
      .then(response => response.json())
      .then(({ invited }) => { if (invited === false) setWaiting(profileAddress); })
      .catch(() => {});
    return () => controller.abort();
  }, [profileAddress]);
  return waiting === profileAddress && <p role="status" className={className}>
    This profile is not invited to publish yet. You can make and save everything here. Ask for an invitation under Help & feedback.
  </p>;
}
