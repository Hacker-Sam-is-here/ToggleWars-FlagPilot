import { createOpenAI } from "@ai-sdk/openai";
import {
  convertToModelMessages,
  stepCountIs,
  streamText,
  tool,
  type UIMessage,
} from "ai";
import { z } from "zod";

const customOpenAI = createOpenAI({
  baseURL: process.env.FREEELLM_BASE_URL,
  apiKey: process.env.FREEELLM_API_KEY || "dummy-key",
});

const tools = {
  createFeatureFlag: tool({
    description: "Creates a new feature flag in Flagsmith.",
    inputSchema: z.object({
      name: z
        .string()
        .describe(
          "Lowercase snake_case feature flag identifier (e.g. new_checkout_flow)."
        ),
      description: z
        .string()
        .describe("Clear description of what this feature flag controls."),
      default_enabled: z
        .boolean()
        .describe(
          "Whether the feature flag should be enabled by default in environments."
        ),
    }),
  }),
  listFeatureFlags: tool({
    description:
      "Fetches the list of all current feature flags from the Flagsmith project.",
    inputSchema: z.object({}),
    execute: async () => {
      const projectId = process.env.FLAGSMITH_PROJECT_ID?.trim();
      const apiKey = process.env.FLAGSMITH_MASTER_API_KEY?.trim();

      if (!projectId || !apiKey) {
        throw new Error(
          "FLAGSMITH_PROJECT_ID or FLAGSMITH_MASTER_API_KEY is missing in environment variables."
        );
      }

      const res = await fetch(
        `https://api.flagsmith.com/api/v1/projects/${projectId}/features/`,
        {
          method: "GET",
          headers: {
            Authorization: `Api-Key ${apiKey}`,
          },
        }
      );

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(
          `Flagsmith API error (${res.status}): ${errText || res.statusText}`
        );
      }

      const data = await res.json();
      const rawFlags = Array.isArray(data)
        ? data
        : Array.isArray(data?.results)
          ? data.results
          : [];

      const simplifiedFlags = rawFlags.map(
        (flag: {
          name?: string;
          description?: string | null;
          default_enabled?: boolean;
        }) => ({
          name: flag.name ?? "",
          description: flag.description ?? "",
          default_enabled: Boolean(flag.default_enabled),
        })
      );

      return simplifiedFlags;
    },
  }),
};

export async function POST(req: Request) {
  const modelName = process.env.FREEELLM_MODEL_NAME?.trim();

  if (!modelName) {
    return Response.json(
      {
        error:
          "FREEELLM_MODEL_NAME is not configured. Set it in .env.local and restart the dev server.",
      },
      { status: 500 }
    );
  }

  try {
    const { messages }: { messages: UIMessage[] } = await req.json();

    const result = streamText({
      model: customOpenAI.chat(modelName),
      system:
        "You are FlagPilot, a concise and knowledgeable AI assistant for software engineers managing feature flags in Flagsmith. Use listFeatureFlags when you need to inspect existing flags in the project. When the user asks to create a feature flag, call the createFeatureFlag tool using a lowercase snake_case name, a concise description, and an explicit default_enabled boolean.",
      messages: await convertToModelMessages(messages, { tools }),
      tools,
      stopWhen: stepCountIs(5),
    });

    return result.toUIMessageStreamResponse();
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to process chat request.";
    return Response.json({ error: message }, { status: 500 });
  }
}
