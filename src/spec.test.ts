import { describe, expect, it } from "vitest";
import {
  buildExampleFromSchema,
  buildValueFromSchema,
  enrichOperation,
  enrichSpec,
  MOCK_DATE_TIME,
  MOCK_UUID,
  paramExampleValue,
  resolveRef,
  resolveSchemas,
  splitRef,
} from "./spec";

describe("splitRef", () => {
  it.each([
    { ref: "#/components/schemas/Foo", expected: ["#", "components", "schemas", "Foo"] },
    { ref: "", expected: [] },
    { ref: "#", expected: ["#"] },
    { ref: "#/components/schemas/Foo/", expected: ["#", "components", "schemas", "Foo"] },
  ])("splits $ref correctly", ({ ref, expected }) => {
    expect(splitRef(ref)).toEqual(expected);
  });
});

describe("resolveRef", () => {
  const schemas = {
    Email: { type: "object", properties: { id: { type: "string" } } },
  };

  it("resolves a valid local ref", () => {
    const result = resolveRef("#/components/schemas/Email", schemas);
    expect(result).toEqual(schemas.Email);
  });

  it("returns undefined for missing schema", () => {
    expect(resolveRef("#/components/schemas/Missing", schemas)).toBeUndefined();
  });

  it("returns undefined for external refs", () => {
    expect(resolveRef("https://example.com/spec.yaml#/Foo", schemas)).toBeUndefined();
  });

  it("returns undefined for wrong path depth", () => {
    expect(resolveRef("#/definitions/Foo", schemas)).toBeUndefined();
  });

  it("returns undefined for empty ref", () => {
    expect(resolveRef("", schemas)).toBeUndefined();
  });
});

describe("resolveSchemas", () => {
  it("extracts schemas from spec", () => {
    const spec = { components: { schemas: { Foo: { type: "object" } } } };
    expect(resolveSchemas(spec)).toEqual({ Foo: { type: "object" } });
  });

  it("returns undefined when no components", () => {
    expect(resolveSchemas({})).toBeUndefined();
  });

  it("returns undefined when no schemas", () => {
    expect(resolveSchemas({ components: {} })).toBeUndefined();
  });
});

describe("paramExampleValue", () => {
  it("uses existing example on the param", () => {
    expect(paramExampleValue("anything", { example: "my-value" })).toBe("my-value");
  });

  it("uses schema-level example", () => {
    expect(paramExampleValue("anything", { schema: { example: "schema-val" } })).toBe("schema-val");
  });

  it("generates UUID for id-bearing params", () => {
    expect(paramExampleValue("email_id", {})).toBe(MOCK_UUID);
    expect(paramExampleValue("id", {})).toBe(MOCK_UUID);
    expect(paramExampleValue("domain_id", {})).toBe(MOCK_UUID);
  });

  it("generates 10 for limit", () => {
    expect(paramExampleValue("limit", {})).toBe(10);
  });

  it("generates empty string for pagination cursors", () => {
    expect(paramExampleValue("after", {})).toBe("");
    expect(paramExampleValue("before", {})).toBe("");
  });

  it("generates fallback example for unknown params", () => {
    expect(paramExampleValue("foo", {})).toBe("example");
  });
});

describe("buildValueFromSchema", () => {
  const schemas = {
    Email: {
      type: "object",
      properties: {
        id: { type: "string", format: "uuid" },
        subject: { type: "string", example: "Hello World" },
      },
    },
  };

  it("returns 'example' for plain string", () => {
    expect(buildValueFromSchema({ type: "string" }, undefined, 0)).toBe("example");
  });

  it("returns mock UUID for uuid-format string", () => {
    expect(buildValueFromSchema({ type: "string", format: "uuid" }, undefined, 0)).toBe(MOCK_UUID);
  });

  it("returns mock date for date-time string", () => {
    expect(buildValueFromSchema({ type: "string", format: "date-time" }, undefined, 0)).toBe(MOCK_DATE_TIME);
  });

  it("respects schema-level string example", () => {
    expect(buildValueFromSchema({ type: "string", example: "custom" }, undefined, 0)).toBe("custom");
  });

  it("returns 1 for integer", () => {
    expect(buildValueFromSchema({ type: "integer" }, undefined, 0)).toBe(1);
  });

  it("respects integer example", () => {
    expect(buildValueFromSchema({ type: "integer", example: 42 }, undefined, 0)).toBe(42);
  });

  it("returns 1.0 for number", () => {
    expect(buildValueFromSchema({ type: "number" }, undefined, 0)).toBe(1.0);
  });

  it("returns false for boolean", () => {
    expect(buildValueFromSchema({ type: "boolean" }, undefined, 0)).toBe(false);
  });

  it("respects boolean example", () => {
    expect(buildValueFromSchema({ type: "boolean", example: true }, undefined, 0)).toBe(true);
  });

  it("builds object from properties", () => {
    const schema = {
      type: "object",
      properties: {
        name: { type: "string", example: "Alice" },
        count: { type: "integer" },
      },
    };
    expect(buildValueFromSchema(schema, undefined, 0)).toEqual({ name: "Alice", count: 1 });
  });

  it("returns empty object when no properties", () => {
    expect(buildValueFromSchema({ type: "object" }, undefined, 0)).toEqual({});
  });

  it("builds single-element array from items", () => {
    const schema = { type: "array", items: { type: "string", example: "item1" } };
    expect(buildValueFromSchema(schema, undefined, 0)).toEqual(["item1"]);
  });

  it("returns empty array when no items", () => {
    expect(buildValueFromSchema({ type: "array" }, undefined, 0)).toEqual([]);
  });

  it("resolves $ref", () => {
    const result = buildValueFromSchema({ $ref: "#/components/schemas/Email" }, schemas, 0);
    expect(result).toEqual({ id: MOCK_UUID, subject: "Hello World" });
  });

  it("returns null for unresolvable $ref", () => {
    expect(buildValueFromSchema({ $ref: "#/components/schemas/Missing" }, schemas, 0)).toBeNull();
  });

  it("stops at max depth", () => {
    expect(buildValueFromSchema({ type: "string" }, undefined, 6)).toBeNull();
  });

  it("respects schema-level example over properties", () => {
    const schema = {
      type: "object",
      example: { custom: true },
      properties: { name: { type: "string" } },
    };
    expect(buildValueFromSchema(schema, undefined, 0)).toEqual({ custom: true });
  });

  it("returns null for unknown type", () => {
    expect(buildValueFromSchema({ type: "binary" }, undefined, 0)).toBeNull();
  });
});

describe("buildExampleFromSchema", () => {
  it("builds example from media schema", () => {
    const media = {
      schema: { type: "object", properties: { id: { type: "string", format: "uuid" } } },
    };
    expect(buildExampleFromSchema(media, undefined)).toEqual({ id: MOCK_UUID });
  });

  it("returns null when no schema", () => {
    expect(buildExampleFromSchema({}, undefined)).toBeNull();
  });
});

describe("enrichOperation", () => {
  it("adds examples to path params", () => {
    const op = {
      parameters: [{ name: "id", in: "path", schema: { type: "string" } }],
      responses: {
        "200": { content: { "application/json": { schema: { type: "object" } } } },
      },
    };
    enrichOperation(op, undefined);
    const p = (op.parameters as any[])[0];
    expect(p.examples).toHaveProperty("default");
  });

  it("skips query params", () => {
    const op = {
      parameters: [{ name: "limit", in: "query", schema: { type: "integer" } }],
      responses: {},
    };
    enrichOperation(op, undefined);
    const p = (op.parameters as any[])[0];
    expect(p.examples).toBeUndefined();
  });

  it("skips $ref params", () => {
    const op = {
      parameters: [{ $ref: "#/components/parameters/PaginationLimit" }],
      responses: {},
    };
    enrichOperation(op, undefined);
    const p = (op.parameters as any[])[0];
    expect(p.examples).toBeUndefined();
  });

  it("does not overwrite existing param examples", () => {
    const existing = { custom: { value: "keep-me" } };
    const op = {
      parameters: [{ name: "id", in: "path", examples: existing }],
      responses: {},
    };
    enrichOperation(op, undefined);
    const p = (op.parameters as any[])[0];
    expect(p.examples).toBe(existing);
  });

  it("adds examples to response body", () => {
    const op: any = {
      responses: {
        "200": {
          content: {
            "application/json": {
              schema: { type: "object", properties: { id: { type: "string" } } },
            },
          },
        },
      },
    };
    enrichOperation(op, undefined);
    expect(op.responses["200"].content["application/json"].examples).toHaveProperty("default");
  });

  it("adds examples to request body", () => {
    const op: any = {
      requestBody: {
        content: {
          "application/json": {
            schema: { type: "object", properties: { name: { type: "string" } } },
          },
        },
      },
      responses: {},
    };
    enrichOperation(op, undefined);
    expect(op.requestBody.content["application/json"].examples).toHaveProperty("default");
  });
});

describe("enrichSpec", () => {
  it("enriches a minimal spec", () => {
    const spec: any = {
      paths: {
        "/items/{id}": {
          get: {
            parameters: [{ name: "id", in: "path", schema: { type: "string" } }],
            responses: {
              "200": { content: { "application/json": { schema: { type: "object" } } } },
            },
          },
        },
      },
    };
    enrichSpec(spec);
    const p = spec.paths["/items/{id}"].get.parameters[0];
    expect(p.examples).toHaveProperty("default");
  });

  it("skips non-operation keys", () => {
    const spec: any = {
      paths: {
        "/items": {
          summary: "Items endpoint",
          description: "CRUD",
          parameters: [],
          get: { responses: {} },
        },
      },
    };
    expect(() => enrichSpec(spec)).not.toThrow();
  });

  it("no-op on empty paths", () => {
    expect(() => enrichSpec({ paths: {} })).not.toThrow();
  });

  it("no-op on missing paths", () => {
    expect(() => enrichSpec({ info: { title: "Test" } })).not.toThrow();
  });
});
