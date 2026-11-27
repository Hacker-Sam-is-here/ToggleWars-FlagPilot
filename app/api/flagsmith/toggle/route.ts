import { z } from "zod";

const toggleFlagSchema = z
  .object({
    feature_id: z.union([z.number(), z.string()]).optional(),
    feature_name: z.string().trim().min(1).optional(),
    enabled: z.boolean(),
  })
  .refine(
    (data) => data.feature_id !== undefined || Boolean(data.feature_name),
    { message: "Either feature_id or feature_name must be provided." }
  );

interface FlagsmithFeatureState {
  id: number;
  feature: number | { id?: number; name?: string };
  feature_name?: string;
  feature_state_value?: unknown;
  enabled: boolean;
}

interface FlagsmithFeature {
  id: number;
  name?: string;
}

function extractList<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) {
    return payload as T[];
  }
  if (
    payload &&
    typeof payload === "object" &&
    "results" in payload &&
    Array.isArray((payload as { results?: unknown }).results)
  ) {
    return (payload as { results: T[] }).results;
  }
  return [];
}

async function fetchFeatureStates(
  envId: string,
  apiKey: string
): Promise<FlagsmithFeatureState[]> {
  const allStates: FlagsmithFeatureState[] = [];
  let nextUrl: string | null =
    `https://api.flagsmith.com/api/v1/environments/${envId}/featurestates/?page_size=100`;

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
        `Failed to fetch Flagsmith feature states (${res.status}): ${errText || res.statusText}`
      );
    }

    const data: unknown = await res.json();
    allStates.push(...extractList<FlagsmithFeatureState>(data));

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

  return allStates;
}

async function resolveFeatureIdByName(
  projectId: string,
  apiKey: string,
  featureName: string
): Promise<number | null> {
  const targetLower = featureName.toLowerCase();
  let nextUrl: string | null =
    `https://api.flagsmith.com/api/v1/projects/${projectId}/features/?page_size=100`;

  while (nextUrl) {
    const res = await fetch(nextUrl, {
      method: "GET",
      headers: {
        Authorization: `Api-Key ${apiKey}`,
      },
    });

    if (!res.ok) {
      return null;
    }

    const data: unknown = await res.json();
    const features = extractList<FlagsmithFeature>(data);
    const match = features.find(
      (f) => f.name?.toLowerCase() === targetLower
    );
    if (match) {
      return match.id;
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

function findMatchingFeatureState(
  states: FlagsmithFeatureState[],
  featureId?: number | string,
  featureName?: string
): FlagsmithFeatureState | undefined {
  if (featureId !== undefined) {
    const numericId = Number(featureId);
    if (!Number.isNaN(numericId)) {
      const byStateOrFeatureId = states.find(
        (fs) =>
          fs.id === numericId ||
          fs.feature === numericId ||
          (typeof fs.feature === "object" && fs.feature?.id === numericId)
      );
      if (byStateOrFeatureId) {
        return byStateOrFeatureId;
      }
    }
  }

  if (featureName) {
    const targetLower = featureName.toLowerCase();
    return states.find(
      (fs) =>
        fs.feature_name?.toLowerCase() === targetLower ||
        (typeof fs.feature === "object" &&
          fs.feature?.name?.toLowerCase() === targetLower)
    );
  }

  return undefined;
}

export async function POST(req: Request) {
  const envId = process.env.FLAGSMITH_ENVIRONMENT_ID?.trim();
  const projectId = process.env.FLAGSMITH_PROJECT_ID?.trim();
  const apiKey = process.env.FLAGSMITH_MASTER_API_KEY?.trim();

  if (!envId || !apiKey) {
    return Response.json(
      {
        error:
          "FLAGSMITH_ENVIRONMENT_ID or FLAGSMITH_MASTER_API_KEY is missing in environment variables.",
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
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const { feature_id, feature_name, enabled } = parsed.data;
    const states = await fetchFeatureStates(envId, apiKey);

    let matchedState = findMatchingFeatureState(
      states,
      feature_id,
      feature_name
    );

    // Flagsmith's environment featurestates endpoint often returns `feature` as a numeric ID
    // without embedding the feature name; resolve feature_name -> feature.id via the project endpoint.
    if (!matchedState && feature_name && projectId) {
      const resolvedFeatureId = await resolveFeatureIdByName(
        projectId,
        apiKey,
        feature_name
      );
      if (resolvedFeatureId !== null) {
        matchedState = findMatchingFeatureState(states, resolvedFeatureId);
      }
    }

    if (!matchedState) {
      return Response.json(
        {
          error: `Could not find a feature state matching ${feature_name ?? feature_id} in environment ${envId}.`,
        },
        { status: 404 }
      );
    }

    const putRes = await fetch(
      `https://api.flagsmith.com/api/v1/environments/${envId}/featurestates/${matchedState.id}/`,
      {
        method: "PUT",
        headers: {
          Authorization: `Api-Key ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          feature_state_value: matchedState.feature_state_value ?? null,
          enabled,
        }),
      }
    );

    const responseText = await putRes.text();
    let responseData: unknown = null;
    try {
      responseData = responseText ? JSON.parse(responseText) : null;
    } catch {
      responseData = responseText;
    }

    if (!putRes.ok) {
      return Response.json(
        {
          error: `Flagsmith API error (${putRes.status})`,
          details: responseData,
        },
        { status: putRes.status }
      );
    }

    return Response.json({
      success: true,
      feature_state: responseData,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to toggle feature flag.";
    return Response.json({ error: message }, { status: 500 });
  }
}

