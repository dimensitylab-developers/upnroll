import { beforeEach, describe, expect, it, vi } from "vitest";

const mockSend = vi.fn();
const mockEnqueue = vi.fn();
const mockDeleteMany = vi.fn();
const mockCreate = vi.fn();

vi.mock("@/server/db/connect", () => ({
  connectDB: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/server/models/EmailVerification", () => ({
  EmailVerification: {
    deleteMany: (...args: unknown[]) => mockDeleteMany(...args),
    create: (...args: unknown[]) => mockCreate(...args),
  },
}));
vi.mock("@/server/models/User", () => ({
  User: {},
}));
vi.mock("@/server/email/console", () => ({
  getEmailAdapter: () => ({ send: (...args: unknown[]) => mockSend(...args) }),
}));
vi.mock("./outboxService", () => ({
  enqueueOutboxJob: (...args: unknown[]) => mockEnqueue(...args),
}));

describe("verificationMail SMTP outage resilience", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDeleteMany.mockResolvedValue({ deletedCount: 0 });
    mockCreate.mockResolvedValue({});
    mockEnqueue.mockResolvedValue({ _id: "job1" });
  });

  it("returns delivered=true when SMTP succeeds", async () => {
    mockSend.mockResolvedValueOnce(undefined);
    const { sendVerificationCode } = await import("./verificationMail");
    const result = await sendVerificationCode("user123", "athlete@example.com");
    expect(result).toEqual({ delivered: true, queued: false });
    expect(mockEnqueue).not.toHaveBeenCalled();
  });

  it("does not throw when SMTP is down; queues an EMAIL_DISPATCH outbox retry instead", async () => {
    mockSend.mockRejectedValueOnce(new Error("SMTP ECONNREFUSED"));
    const { sendVerificationCode } = await import("./verificationMail");
    const result = await sendVerificationCode("user123", "athlete@example.com");
    expect(result).toEqual({ delivered: false, queued: true });
    expect(mockEnqueue).toHaveBeenCalledTimes(1);
    expect(mockEnqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "EMAIL_DISPATCH",
        payload: expect.objectContaining({ to: "athlete@example.com" }),
      })
    );
  });
});
