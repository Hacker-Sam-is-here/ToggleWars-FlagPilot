import { z } from "zod";

const toggleFlagSchema = z.object({
  feature_name: z.string().trim().min(1, "feature_name is required."),
  enabled: z.boolean(),
});

interface FlagsmithFeature {
  id: number;
  name?: string;
}

function extractFeatures(payload: unknown): FlagsmithFeature[] {
  if (Array.isArray(payload)) {
    return payload as FlagsmithFeature[];
  }
  if (
    payload &&
    typeof payload === "object" &&
    "results" in payload &&
    Array.isArray((payload as { results?: unknown }).results)
  ) {
    return (payload as { results: FlagsmithFeature[] }).results;
  }
  return [];
}

async function findFeatureId(
  projectId: string,
  apiKey: string,
  featureName: string
): Promise<number | null> {
  const targetLower = featureName.toLowerCase();
  let nextUrl: string | null =
    `https://api.flagsmith.com/api/v1/projects/${projectId}/features/`;

  while (nextUrl) {
    const res = await fetch(nextUrl, {
      method: "GET",
      headers: {
        Authorization: `Api-Key ${apiKey}`,
      },
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(
        `Failed to fetch Flagsmith features (${res.status}): ${errText || res.statusText}`
      );
    }

    const data: unknown = await res.json();
    const features = extractFeatures(data);

    const exactMatch = features.find((f) => f.name === featureName);
    if (exactMatch) {
      return exactMatch.id;
    }

    const caseInsensitiveMatch = features.find(
      (f) => f.name?.toLowerCase() === targetLower
    );
    if (caseInsensitiveMatch) {
      return caseInsensitiveMatch.id;
    }

    if (
      data &&
      typeof data === "object" &&
      "next" in data &&
      typeof (data as { next?: unknown }).next === "string"
    ) {
      nextUrl = (data as { next: string }).next;
    } else {
      nextUrl = null;
    }
  }

  return null;
}

export async function POST(req: Request) {
  const projectId = process.env.FLAGSMITH_PROJECT_ID?.trim();
  const envId = process.env.FLAGSMITH_ENVIRONMENT_ID?.trim();
  const apiKey = process.env.FLAGSMITH_MASTER_API_KEY?.trim();

  if (!projectId || !envId || !apiKey) {
    return Response.json(
      {
        error:
          "FLAGSMITH_PROJECT_ID, FLAGSMITH_ENVIRONMENT_ID, or FLAGSMITH_MASTER_API_KEY is missing in environment variables.",
      },
      { status: 500 }
    );
  }

  try {
    const json = await req.json();
    const parsed = toggleFlagSchema.safeParse(json);

    if (!parsed.success) {
      return Response.json(
        {
          error: "Invalid request payload.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { feature_name, enabled } = parsed.data;

    // Step 1: Look up feature_id from the project features list
    const featureId = await findFeatureId(projectId, apiKey, feature_name);

    if (featureId === null) {
      return Response.json(
        {
          error: `Feature '${feature_name}' was not found in Flagsmith project ${projectId}.`,
        },
        { status: 404 }
      );
    }

    // Step 2: Update the flag via Flagsmith v2-compatible __future__ endpoint
    const patchRes = await fetch(
      `https://api.flagsmith.com/api/__future__/environments/${envId}/features/${featureId}/`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Api-Key ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          environment_default: {
            enabled,
          },
        }),
      }
    );

    const responseText = await patchRes.text();
    let responseData: unknown = null;
    try {
      responseData = responseText ? JSON.parse(responseText) : null;
    } catch {
      responseData = responseText;
    }

    if (!patchRes.ok) {
      return Response.json(
        {
          error: `Flagsmith API error (${patchRes.status})`,
          details: responseData,
        },
        { status: patchRes.status }
      );
    }

    return Response.json({
      success: true,
      feature_id: featureId,
      data: responseData,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to toggle feature flag.";
    return Response.json({ error: message }, { status: 500 });
  }
}
