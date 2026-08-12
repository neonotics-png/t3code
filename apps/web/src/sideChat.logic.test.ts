import { describe, expect, it } from "vite-plus/test";

import {
  buildSideChatTitle,
  parseSideChatPrompt,
  resolveSideChatComposerPrompt,
} from "./sideChat.logic";

describe("parseSideChatPrompt", () => {
  it.each([
    ["/btw why is this slow?", "why is this slow?"],
    [" /SIDE   explain the current approach ", "explain the current approach"],
    ["/btw\nwhat changed?", "what changed?"],
  ])("parses %s", (input, expected) => {
    expect(parseSideChatPrompt(input)).toBe(expected);
  });

  it("returns an empty prompt for a bare side-chat command", () => {
    expect(parseSideChatPrompt("/btw")).toBe("");
  });

  it.each(["/between things", "hello /btw there", "/sidebar question", "/plan"])(
    "leaves %s on the normal send path",
    (input) => {
      expect(parseSideChatPrompt(input)).toBeNull();
    },
  );
});

describe("resolveSideChatComposerPrompt", () => {
  it("uses the visible pending-answer text instead of a stale fallback", () => {
    expect(
      resolveSideChatComposerPrompt({
        visiblePrompt: "/side explain this choice",
        fallbackPrompt: "approve",
      }),
    ).toEqual({ prompt: "/side explain this choice", sideChatPrompt: "explain this choice" });
  });

  it("falls back when the editor is unavailable", () => {
    expect(
      resolveSideChatComposerPrompt({
        visiblePrompt: null,
        fallbackPrompt: "/btw what changed?",
      }),
    ).toEqual({ prompt: "/btw what changed?", sideChatPrompt: "what changed?" });
  });
});

describe("buildSideChatTitle", () => {
  it("builds a sidechat title", () => {
    expect(buildSideChatTitle("Explain the test failure")).toBe("BTW: Explain the test failure");
  });
});
