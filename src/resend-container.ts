import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as yaml from "js-yaml";
import { MicrocksContainer, StartedMicrocksContainer } from "@microcks/microcks-testcontainers";
import { StartedTestContainer, Wait } from "testcontainers";
import { enrichSpec } from "./spec";

export const DEFAULT_IMAGE = "quay.io/microcks/microcks-uber:1.13.2";
export const DEFAULT_SPEC_URL = "https://raw.githubusercontent.com/resend/resend-openapi/refs/heads/main/resend.yaml";

const HTTP_PORT = 8080;
const EMBEDDED_SPEC_FILENAME = "resend.yaml";

interface PreparedSpec {
  filePath: string;
  serviceName: string;
  serviceVersion: string;
}

export class ResendContainer extends MicrocksContainer {
  private specUrl: string = DEFAULT_SPEC_URL;

  constructor(image: string = DEFAULT_IMAGE) {
    super(image);
    this.withWaitStrategy(Wait.forHttp("/api/health", HTTP_PORT).forStatusCode(200)).withStartupTimeout(120_000);
  }

  public withSpecUrl(url: string): this {
    this.specUrl = url;
    return this;
  }

  public override async start(): Promise<StartedResendContainer> {
    const prepared = await prepareSpec(this.specUrl);
    this.withMainArtifacts([prepared.filePath]);

    const startedMicrocks = await super.start();
    const underlying = (startedMicrocks as unknown as { startedTestContainer: StartedTestContainer })
      .startedTestContainer;
    return new StartedResendContainer(underlying, prepared.serviceName, prepared.serviceVersion);
  }
}

export class StartedResendContainer extends StartedMicrocksContainer {
  constructor(
    startedTestContainer: StartedTestContainer,
    private readonly serviceName: string,
    private readonly serviceVersion: string
  ) {
    super(startedTestContainer);
  }

  public getServiceName(): string {
    return this.serviceName;
  }

  public getServiceVersion(): string {
    return this.serviceVersion;
  }

  public getBaseUrl(): string {
    return this.getRestMockEndpoint(this.serviceName, this.serviceVersion);
  }
}

async function prepareSpec(specUrl: string): Promise<PreparedSpec> {
  let raw: string;
  try {
    raw = await downloadSpec(specUrl);
  } catch {
    raw = readEmbeddedSpec();
  }

  const spec = yaml.load(raw) as Record<string, unknown> | null;
  if (!spec || typeof spec !== "object") {
    throw new Error("resend: failed to parse OpenAPI spec");
  }

  const info = (spec as { info?: { title?: unknown; version?: unknown } }).info ?? {};
  const serviceName = typeof info.title === "string" ? info.title : "";
  const serviceVersion = typeof info.version === "string" ? info.version : "";
  if (!serviceName || !serviceVersion) {
    throw new Error("resend: spec is missing info.title or info.version");
  }

  enrichSpec(spec);

  const enriched = yaml.dump(spec, { noRefs: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "resend-openapi-"));
  const filePath = path.join(tmpDir, "resend.yaml");
  fs.writeFileSync(filePath, enriched, "utf8");

  return { filePath, serviceName, serviceVersion };
}

async function downloadSpec(specUrl: string): Promise<string> {
  const response = await fetch(specUrl);
  if (!response.ok) {
    throw new Error(`download spec: status ${response.status}`);
  }
  return await response.text();
}

function readEmbeddedSpec(): string {
  const candidates = [
    path.join(__dirname, EMBEDDED_SPEC_FILENAME),
    path.join(__dirname, "..", "assets", EMBEDDED_SPEC_FILENAME),
  ];
  for (const candidate of candidates) {
    try {
      return fs.readFileSync(candidate, "utf8");
    } catch {
      // try next
    }
  }
  throw new Error("resend: embedded spec not found");
}
