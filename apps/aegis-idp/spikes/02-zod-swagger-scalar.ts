// Spike 2: Zod schema -> typed route -> OpenAPI (@fastify/swagger) -> Scalar page.
// Run: bun run spikes/02-zod-swagger-scalar.ts
import swagger from "@fastify/swagger";
import scalar from "@scalar/fastify-api-reference";
import Fastify from "fastify";
import { jsonSchemaTransform, serializerCompiler, validatorCompiler, type ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";

const app = Fastify().withTypeProvider<ZodTypeProvider>();
app.setValidatorCompiler(validatorCompiler);
app.setSerializerCompiler(serializerCompiler);
await app.register(swagger, { openapi: { info: { title: "spike", version: "0" } }, transform: jsonSchemaTransform });
await app.register(scalar, { routePrefix: "/docs" });
app.post(
  "/orgs",
  {
    schema: {
      body: z.object({ slug: z.string().regex(/^[a-z][a-z0-9_-]*$/) }),
      response: { 201: z.object({ id: z.string().uuid(), slug: z.string() }) },
    },
  },
  async (req, reply) => reply.status(201).send({ id: crypto.randomUUID(), slug: req.body.slug }),
);
await app.ready();

const spec = app.swagger() as any;
const bodySchema = spec.paths["/orgs"].post.requestBody.content["application/json"].schema;
const bad = await app.inject({ method: "POST", url: "/orgs", payload: { slug: "Bad Slug" } });
const good = await app.inject({ method: "POST", url: "/orgs", payload: { slug: "acme" } });
const docs = await app.inject({ method: "GET", url: "/docs/" });
console.log({
  specHasRegex: bodySchema.properties.slug.pattern,
  invalid: bad.statusCode,
  valid: good.statusCode,
  docsStatus: docs.statusCode,
  docsIsHtml: docs.headers["content-type"]?.toString().includes("html"),
});
if (bad.statusCode !== 400 || good.statusCode !== 201 || docs.statusCode !== 200 || !bodySchema.properties.slug.pattern) process.exit(1);
await app.close();
