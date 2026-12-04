import { lazy, Suspense } from 'react';

const ProfileDocumentPreview = lazy(() => import('./ProfileDocumentPreview.jsx'));

export default function PublishedProfileDocumentPreview(props) {
  return <Suspense fallback={<main className="public-shell" role="status">Opening publication…</main>}>
    <ProfileDocumentPreview {...props} />
  </Suspense>;
}
