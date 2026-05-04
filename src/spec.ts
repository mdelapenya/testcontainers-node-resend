export const MOCK_UUID = "479e3145-dd38-476b-932c-529ceb705947";
export const MOCK_DATE_TIME = "2023-10-06T23:47:56.678Z";

const EXAMPLE_NAME = "default";
const MAX_DEPTH = 5;

type AnyRecord = Record<string, unknown>;

function isRecord(value: unknown): value is AnyRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function enrichSpec(spec: AnyRecord): void {
  const paths = spec.paths;
  if (!isRecord(paths)) return;

  const schemas = resolveSchemas(spec);

  for (const pathItem of Object.values(paths)) {
    if (!isRecord(pathItem)) continue;

    for (const [method, op] of Object.entries(pathItem)) {
      if (method === "parameters" || method === "summary" || method === "description") continue;
      if (!isRecord(op)) continue;
      enrichOperation(op, schemas);
    }
  }
}

export function enrichOperation(op: AnyRecord, schemas: AnyRecord | undefined): void {
  // Path parameters only — query params would trigger Microcks' URI_PARAMS dispatcher,
  // which requires exact query-parameter matching in requests.
  const params = op.parameters;
  if (Array.isArray(params)) {
    for (const p of params) {
      if (!isRecord(p)) continue;
      if ("$ref" in p) continue;
      if (p.in !== "path") continue;
      if ("examples" in p) continue;

      const name = typeof p.name === "string" ? p.name : "";
      p.examples = {
        [EXAMPLE_NAME]: { value: paramExampleValue(name, p) },
      };
    }
  }

  const reqBody = op.requestBody;
  if (isRecord(reqBody) && isRecord(reqBody.content)) {
    addExamplesToContent(reqBody.content, schemas);
  }

  const responses = op.responses;
  if (!isRecord(responses)) return;
  for (const resp of Object.values(responses)) {
    if (!isRecord(resp)) continue;
    if (!isRecord(resp.content)) continue;
    addExamplesToContent(resp.content, schemas);
  }
}

function addExamplesToContent(content: AnyRecord, schemas: AnyRecord | undefined): void {
  for (const media of Object.values(content)) {
    if (!isRecord(media)) continue;
    if ("examples" in media) continue;
    const value = buildExampleFromSchema(media, schemas);
    if (value !== undefined && value !== null) {
      media.examples = { [EXAMPLE_NAME]: { value } };
    }
  }
}

export function paramExampleValue(name: string, p: AnyRecord): unknown {
  if ("example" in p) return p.example;

  const schema = p.schema;
  if (isRecord(schema) && "example" in schema) return schema.example;

  if (name.includes("id")) return MOCK_UUID;
  if (name === "limit") return 10;
  if (name === "after" || name === "before") return "";
  return "example";
}

export function buildExampleFromSchema(media: AnyRecord, schemas: AnyRecord | undefined): unknown {
  const schema = media.schema;
  if (!isRecord(schema)) return null;
  return buildValueFromSchema(schema, schemas, 0);
}

export function buildValueFromSchema(schema: AnyRecord, schemas: AnyRecord | undefined, depth: number): unknown {
  if (depth > MAX_DEPTH) return null;

  if (typeof schema.$ref === "string") {
    const resolved = resolveRef(schema.$ref, schemas);
    if (!resolved) return null;
    return buildValueFromSchema(resolved, schemas, depth + 1);
  }

  if ("example" in schema) return schema.example;

  const typ = typeof schema.type === "string" ? schema.type : "";

  switch (typ) {
    case "object":
    case "": {
      const props = schema.properties;
      if (!isRecord(props)) return {};
      const obj: AnyRecord = {};
      for (const [propName, propSchema] of Object.entries(props)) {
        if (!isRecord(propSchema)) continue;
        obj[propName] = buildValueFromSchema(propSchema, schemas, depth + 1);
      }
      return obj;
    }
    case "array": {
      const items = schema.items;
      if (!isRecord(items)) return [];
      const item = buildValueFromSchema(items, schemas, depth + 1);
      return item !== null && item !== undefined ? [item] : [];
    }
    case "string": {
      const format = typeof schema.format === "string" ? schema.format : "";
      if (format === "uuid") return MOCK_UUID;
      if (format === "date-time") return MOCK_DATE_TIME;
      return "example";
    }
    case "integer":
      return 1;
    case "number":
      return 1.0;
    case "boolean":
      return false;
    default:
      return null;
  }
}

export function resolveSchemas(spec: AnyRecord): AnyRecord | undefined {
  const components = spec.components;
  if (!isRecord(components)) return undefined;
  const schemas = components.schemas;
  return isRecord(schemas) ? schemas : undefined;
}

export function resolveRef(ref: string, schemas: AnyRecord | undefined): AnyRecord | undefined {
  if (!schemas) return undefined;
  if (ref.length < 2 || ref[0] !== "#") return undefined;

  const parts = splitRef(ref);
  if (parts.length !== 4 || parts[1] !== "components" || parts[2] !== "schemas") return undefined;

  const schema = schemas[parts[3]];
  return isRecord(schema) ? schema : undefined;
}

export function splitRef(ref: string): string[] {
  const parts: string[] = [];
  let current = "";
  for (const c of ref) {
    if (c === "/") {
      if (current !== "") parts.push(current);
      current = "";
    } else {
      current += c;
    }
  }
  if (current !== "") parts.push(current);
  return parts;
}
