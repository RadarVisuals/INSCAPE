// While the sign-in modal is open the page behind it cannot be reached, and
// Escape closes it the way its own Close does. LUKSO's modal does neither.
export function holdSignInModal(modal, page = document.getElementById('root')) {
  if (!modal?.open || !page || page.inert) return;
  const returnTo = document.activeElement;
  const onKey = event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    modal.handleClose();
  };
  const observer = new MutationObserver(() => {
    if (modal.open) return;
    observer.disconnect();
    window.removeEventListener('keydown', onKey, true);
    page.inert = false;
    returnTo?.focus?.({ preventScroll: true });
  });
  observer.observe(modal, { attributes: true, attributeFilter: ['open'] });
  window.addEventListener('keydown', onKey, true);
  page.inert = true;
}
