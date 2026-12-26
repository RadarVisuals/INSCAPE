import { useLivePicture } from './livePictures.js';

// An <img> for a picture that may be stored on the blockchain.
export default function LiveImage({ src: address, ...props }) {
  const { src } = useLivePicture(address);
  return <img {...props} src={src || undefined} />;
}
