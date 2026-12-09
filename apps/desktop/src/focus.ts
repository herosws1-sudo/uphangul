/** Return keyboard focus to the document input after a menu, panel or dialog action. */
export const focusEditor = (): void => {
  document.querySelector<HTMLTextAreaElement>('.kw-input-sink')?.focus();
};
