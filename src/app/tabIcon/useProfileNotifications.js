import { useEffect } from 'react';
import { http } from 'viem';
import { lukso } from 'viem/chains';
import { createChainReader } from '../../library/chainReader.js';
import { LUKSO_RPC_URL } from '../../library/config.js';
import { createNotificationWatcher } from './profileNotifications.js';
import { alertTabIcon } from './tabIcon.js';

const CHECK_MS = 30_000;

// While you are signed in, the eye in the browser tab reacts when something
// reaches your Universal Profile. It only reads the chain.
export default function useProfileNotifications(profile) {
  useEffect(() => {
    if (!profile) return undefined;
    const client = createChainReader({ chain: lukso, transport: http(LUKSO_RPC_URL, { timeout: 12_000, retryCount: 0 }) });
    const check = createNotificationWatcher({ client, profile });
    let active = true;
    let timer;
    const next = async () => {
      // Without a connection the next check covers the same blocks again.
      const arrived = await check().catch(() => false);
      if (!active) return;
      if (arrived) alertTabIcon();
      timer = setTimeout(next, CHECK_MS);
    };
    next();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [profile]);
}
