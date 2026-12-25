/** After a failed submit, moves focus to the first invalid field once React has rendered the errors. */
export function focusFirstError(container: HTMLElement | null): void {
  requestAnimationFrame(() => {
    container?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  });
}
