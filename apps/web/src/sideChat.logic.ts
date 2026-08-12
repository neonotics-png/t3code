const SIDE_CHAT_COMMAND = /^\/(?:btw|side)(?=$|\s)([\s\S]*)$/i;

/**
 * Parse T3 Side's Codex-style side-chat aliases. A null result means the
 * composer should follow the normal send path; an empty string means the user
 * entered a side-chat command without a question yet.
 */
export function parseSideChatPrompt(value: string): string | null {
  const match = SIDE_CHAT_COMMAND.exec(value.trim());
  return match ? (match[1] ?? "").trim() : null;
}

export function resolveSideChatComposerPrompt(input: {
  visiblePrompt: string | null | undefined;
  fallbackPrompt: string;
}): { prompt: string; sideChatPrompt: string | null } {
  const prompt = input.visiblePrompt ?? input.fallbackPrompt;
  return { prompt, sideChatPrompt: parseSideChatPrompt(prompt) };
}

export function buildSideChatTitle(prompt: string): string {
  return `BTW: ${prompt}`;
}
