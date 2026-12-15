import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { mailTransport } = await import("./mail");

describe("mailTransport", () => {
  it("demands TLS before the login, except on this machine", () => {
    expect(mailTransport("smtp://user:secret@mail.example.org:587").requireTLS).toBe(true);
    expect(mailTransport("smtp://127.0.0.1:2525").requireTLS).toBe(false);
    expect(mailTransport("smtps://mail.example.org:465").requireTLS).toBe(false); // encrypted from the start
  });
});
