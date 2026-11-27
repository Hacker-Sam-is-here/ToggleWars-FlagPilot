import { z } from "zod";

const createFlagSchema = z.object({
  name: z.string().trim().min(1, "Feature flag name is required."),
  description: z.string().optional().default(""),
  default_enabled: z.boolean().optional().default(false),
});

export async function POST(req: Request) {
  const projectId = process.env.FLAGSMITH_PROJECT_ID?.trim();
  const apiKey = process.env.FLAGSMITH_MASTER_API_KEY?.trim();

  if (!projectId || !apiKey) {
    return Response.json(
      {
        error:
          "FLAGSMITH_PROJECT_ID or FLAGSMITH_MASTER_API_KEY is missing in environment variables.",
      },
      { status: 500 }
    );
  }

  try {
    const json = await req.json();
    const parsed = createFlagSchema.safeParse(json);

    if (!parsed.success) {
      return Response.json(
        {
          error: "Invalid request payload.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { name, description, default_enabled } = parsed.data;

    const flagsmithRes = await fetch(
      `https://api.flagsmith.com/api/v1/projects/${projectId}/features/`,
      {
        method: "POST",
        headers: {
          Authorization: `Api-Key ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name,
          description,
          default_enabled,
        }),
      }
    );

    const responseText = await flagsmithRes.text();
    let responseData: unknown = null;
    try {
      responseData = responseText ? JSON.parse(responseText) : null;
    } catch {
      responseData = responseText;
    }

    if (!flagsmithRes.ok) {
      return Response.json(
        {
          error: `Flagsmith API error (${flagsmithRes.status})`,
          details: responseData,
        },
        { status: flagsmithRes.status }
      );
    }

    return Response.json(
      {
        success: true,
        feature: responseData,
      },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to create feature flag.";
    return Response.json({ error: message }, { status: 500 });
  }
}

