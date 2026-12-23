import { lazy, Suspense } from 'react';

const ProfileDocumentPreview = lazy(() => import('./ProfileDocumentPreview.jsx'));

// `fallback` keeps the header in view while the page's code loads.
export default function PublishedProfileDocumentPreview(props) {
  return <Suspense fallback={props.fallback}>
    <ProfileDocumentPreview {...props} />
  </Suspense>;
}
