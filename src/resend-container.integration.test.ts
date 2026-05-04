import { describe, expect, it } from "vitest";
import { ResendContainer } from "./resend-container";
import { MOCK_UUID } from "./spec";

interface RequestOptions {
  method: string;
  body?: string;
  expectedStatus: number;
}

async function jsonRequest(url: string, opts: RequestOptions): Promise<Record<string, unknown> | null> {
  const response = await fetch(url, {
    method: opts.method,
    headers: { "Content-Type": "application/json" },
    body: opts.body,
  });
  const text = await response.text();
  expect(response.status, `unexpected status; body: ${text}`).toBe(opts.expectedStatus);
  if (text.length === 0) return null;
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
}

describe("ResendContainer", () => {
  it("mocks the full Resend REST API surface", async () => {
    // runContainer {
    await using container = await new ResendContainer().start();
    const baseUrl = container.getBaseUrl();
    // }

    expect(baseUrl).toBeTruthy();
    expect(container.getServiceName()).toBe("Resend");
    expect(container.getServiceVersion()).toBeTruthy();

    // Emails
    const sendEmail = await jsonRequest(`${baseUrl}/emails`, {
      method: "POST",
      body: JSON.stringify({
        from: "Acme <onboarding@resend.dev>",
        to: ["delivered@resend.dev"],
        subject: "Hello World",
        html: "<p>Congrats on sending your first email!</p>",
      }),
      expectedStatus: 200,
    });
    expect(sendEmail).toHaveProperty("id");

    const listEmails = await jsonRequest(`${baseUrl}/emails`, { method: "GET", expectedStatus: 200 });
    expect(listEmails).toHaveProperty("data");

    const retrieveEmail = await jsonRequest(`${baseUrl}/emails/${MOCK_UUID}`, { method: "GET", expectedStatus: 200 });
    expect(retrieveEmail).not.toBeNull();

    const updateEmail = await jsonRequest(`${baseUrl}/emails/${MOCK_UUID}`, {
      method: "PATCH",
      body: JSON.stringify({ scheduled_at: "2024-01-01T00:00:00Z" }),
      expectedStatus: 200,
    });
    expect(updateEmail).not.toBeNull();

    const cancelEmail = await jsonRequest(`${baseUrl}/emails/${MOCK_UUID}/cancel`, {
      method: "POST",
      expectedStatus: 200,
    });
    expect(cancelEmail).not.toBeNull();

    const batchEmails = await jsonRequest(`${baseUrl}/emails/batch`, {
      method: "POST",
      body: JSON.stringify([
        {
          from: "Acme <onboarding@resend.dev>",
          to: ["delivered@resend.dev"],
          subject: "Hello 1",
          html: "<p>Email 1</p>",
        },
      ]),
      expectedStatus: 200,
    });
    expect(batchEmails).toHaveProperty("data");

    // Domains
    const createDomain = await jsonRequest(`${baseUrl}/domains`, {
      method: "POST",
      body: JSON.stringify({ name: "example.com" }),
      expectedStatus: 201,
    });
    expect(createDomain).toHaveProperty("id");

    const listDomains = await jsonRequest(`${baseUrl}/domains`, { method: "GET", expectedStatus: 200 });
    expect(listDomains).toHaveProperty("data");

    const verifyDomain = await jsonRequest(`${baseUrl}/domains/${MOCK_UUID}/verify`, {
      method: "POST",
      expectedStatus: 200,
    });
    expect(verifyDomain).not.toBeNull();

    // API Keys
    const createApiKey = await jsonRequest(`${baseUrl}/api-keys`, {
      method: "POST",
      body: JSON.stringify({ name: "test-key" }),
      expectedStatus: 201,
    });
    expect(createApiKey).toHaveProperty("id");

    // Contacts
    const createContact = await jsonRequest(`${baseUrl}/contacts`, {
      method: "POST",
      body: JSON.stringify({ email: "user@example.com", first_name: "John", last_name: "Doe" }),
      expectedStatus: 201,
    });
    expect(createContact).toHaveProperty("id");

    // Broadcasts
    const createBroadcast = await jsonRequest(`${baseUrl}/broadcasts`, {
      method: "POST",
      body: JSON.stringify({
        name: "Product Launch",
        from: "Acme <news@resend.dev>",
        subject: "New Product!",
      }),
      expectedStatus: 201,
    });
    expect(createBroadcast).toHaveProperty("id");

    // Webhooks
    const createWebhook = await jsonRequest(`${baseUrl}/webhooks`, {
      method: "POST",
      body: JSON.stringify({
        endpoint: "https://webhook.example.com/handler",
        events: ["email.sent", "email.delivered"],
      }),
      expectedStatus: 201,
    });
    expect(createWebhook).toHaveProperty("id");
  });

  it("falls back to the embedded spec when the URL is unreachable", async () => {
    // withSpecUrl {
    await using container = await new ResendContainer().withSpecUrl("https://invalid.invalid/spec.yaml").start();
    // }
    expect(container.getBaseUrl()).toBeTruthy();
    expect(container.getServiceName()).toBe("Resend");
  });
});
