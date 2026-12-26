import { useEffect, useRef } from 'react';
import { useLivePicture } from './livePictures.js';

// An <img> for a picture that may be stored on the blockchain.
export default function LiveImage({ src: address, onError, ...props }) {
  const { src, failed } = useLivePicture(address);
  const report = useRef(onError);
  report.current = onError;
  useEffect(() => { if (failed) report.current?.(); }, [failed]);
  return <img {...props} src={src || undefined} onError={onError} />;
}
