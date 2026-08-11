import { describe, expect, it } from "vite-plus/test";

import { buildSideChatTitle, parseSideChatPrompt } from "./sideChat.logic";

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

describe("buildSideChatTitle", () => {
  it("marks the child thread as a BTW conversation", () => {
    expect(buildSideChatTitle("Explain the test failure")).toBe("BTW: Explain the test failure");
  });
});
