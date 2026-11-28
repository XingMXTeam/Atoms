import { describe, expect, it } from "vitest";
import { draftCredentials, EMPTY_BYOK_DRAFT } from "./model-access-fields";

describe("draftCredentials", () => {
  it("accepts a Gemini key while unused OpenAI defaults remain on the draft", () => {
    expect(
      draftCredentials({
        ...EMPTY_BYOK_DRAFT,
        apiKey: "gemini-key-123456",
      }),
    ).toEqual({ kind: "gemini", apiKey: "gemini-key-123456" });
  });

  it("still requires base URL and model for an OpenAI-compatible key", () => {
    expect(
      draftCredentials({
        provider: "openai",
        apiKey: "openai-key-123456",
        baseUrl: "https://api.deepseek.com",
        model: "deepseek-chat",
      }),
    ).toEqual({
      kind: "openai",
      apiKey: "openai-key-123456",
      baseUrl: "https://api.deepseek.com",
      model: "deepseek-chat",
    });
    expect(
      draftCredentials({
        provider: "openai",
        apiKey: "openai-key-123456",
        baseUrl: "",
        model: "",
      }),
    ).toBeNull();
  });
});
