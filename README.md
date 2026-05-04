# @mdelapenya/testcontainers-resend

A [Testcontainers for Node.js](https://node.testcontainers.org/) module that provides a mock [Resend](https://resend.com) API for integration testing.

It uses [Microcks](https://microcks.io/) under the hood to serve mock responses based on the official [Resend OpenAPI spec](https://github.com/resend/resend-openapi).

## Install

```bash
npm install --save-dev @mdelapenya/testcontainers-resend
```

## Usage

```ts
import { ResendContainer } from "@mdelapenya/testcontainers-resend";

const container = await new ResendContainer().start();
try {
  const baseUrl = container.getBaseUrl();
  console.log("Resend mock API available at:", baseUrl);
} finally {
  await container.stop();
}
```

Or with explicit resource management:

```ts
import { ResendContainer } from "@mdelapenya/testcontainers-resend";

await using container = await new ResendContainer().start();
const baseUrl = container.getBaseUrl();
```

Configure your Resend client to use `baseUrl` as the API base URL.

## Custom OpenAPI spec URL

By default the module fetches the latest Resend OpenAPI spec from GitHub. If the download fails, it falls back to an embedded copy.

You can point to a different spec URL:

```ts
const container = await new ResendContainer()
  .withSpecUrl("https://example.com/my-resend-spec.yaml")
  .start();
```

## Custom image

```ts
const container = await new ResendContainer("quay.io/microcks/microcks-uber:1.13.2").start();
```

## API

### `ResendContainer`

Extends [`MicrocksContainer`](https://github.com/microcks/microcks-testcontainers-node), so all Microcks builder methods (`withSecret`, `withDebugLogLevel`, etc.) are available.

- `new ResendContainer(image?)` — defaults to `quay.io/microcks/microcks-uber:1.13.2`.
- `.withSpecUrl(url)` — override the OpenAPI spec source.
- `.start()` — returns a `StartedResendContainer`.

### `StartedResendContainer`

- `.getBaseUrl()` — REST mock endpoint to point your Resend client at.
- `.getHttpEndpoint()` — Microcks management API endpoint.
- `.getServiceName()` / `.getServiceVersion()` — extracted from the OpenAPI spec.
- Plus everything from [`StartedMicrocksContainer`](https://github.com/microcks/microcks-testcontainers-node) (`getHttpEndpoint`, `getRestMockEndpoint`, `verify`, `testEndpoint`, …) and `AbstractStartedContainer` (`stop`, `restart`, `getHost`, `getMappedPort`, `exec`, `logs`, `Symbol.asyncDispose`).

## Supported endpoints

The mock covers all Resend API resources: emails, domains, API keys, templates, audiences, contacts, broadcasts, webhooks, segments, topics, contact properties, contact segments, and contact topics.

## License

[MIT](LICENSE)
