import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const pingSchema = z.object({ message: z.string().optional() });

/** Example server function — replace with real handlers */
export const pingMyTool = createServerFn({ method: "GET" })
  .validator(pingSchema.optional())
  .handler(async ({ data }) => {
    return { ok: true, echo: data?.message ?? "pong" };
  });
