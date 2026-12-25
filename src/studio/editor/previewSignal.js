// Asks the open editor to show its page as visitors see it, from outside it.
const listeners = new Set();
export const onPreviewAsked = listener => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const askPreview = () => listeners.forEach(listener => listener());
