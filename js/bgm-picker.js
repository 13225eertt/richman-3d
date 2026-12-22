/** Android-safe local BGM file picking. Keep the File handle alive until the next pick. */

export function safeResetFileInput(input) {
  if (!input) return;
  try {
    input.value = "";
  } catch {
    /* Some Android WebViews throw if the picker is mid-flight. */
  }
}

export function selectedAudioFile(input) {
  return input?.files?.[0] || null;
}

export function bindBgmFileLabel(label, input, onBeforePick) {
  if (!label || !input) return;
  label.addEventListener("click", () => {
    safeResetFileInput(input);
    onBeforePick?.();
  });
}

export function bindBgmFileInput(input, onFile) {
  if (!input) return;
  input.addEventListener("click", () => {
    safeResetFileInput(input);
  });
  input.addEventListener("change", async () => {
    const file = selectedAudioFile(input);
    if (!file) return;
    // Do not clear input.value here. Android Custom Tabs revoke the content://
    // File handle as soon as the input is reset, which surfaces as NotFoundError.
    await onFile?.(file, input);
  });
}
