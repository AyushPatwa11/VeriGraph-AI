import { NextRequest, NextResponse } from "next/server";

export const maxDuration = 60; // 60 seconds duration on Vercel
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const primaryUrl =
      process.env.BACKEND_URL ||
      process.env.NEXT_PUBLIC_BACKEND_URL ||
      (process.env.NODE_ENV === "development"
        ? "http://localhost:8000"
        : "https://verigraph-ai.onrender.com");

    const cleanHost = primaryUrl.replace(/\/$/, "");
    const targetUrl = `${cleanHost}/api/propagation/analyze-spread`;

    let lastErrorDetail = "";
    let lastStatus = 503;

    // Attempt request to backend (retry once on transient wakeup/proxy errors)
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const response = await fetch(targetUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          cache: "no-store",
        });

        if (response.ok) {
          const data = await response.json();
          return NextResponse.json(data);
        }

        lastStatus = response.status;
        const errorText = await response.text().catch(() => "");
        lastErrorDetail = `Backend HTTP ${response.status}: ${errorText || response.statusText}`;

        if (response.status < 500) {
          return NextResponse.json({ error: lastErrorDetail }, { status: response.status });
        }

        if (attempt < 2 && [502, 503, 504].includes(response.status)) {
          await new Promise((resolve) => setTimeout(resolve, 2500));
        } else {
          break;
        }
      } catch (err) {
        lastStatus = 503;
        lastErrorDetail = err instanceof Error ? err.message : String(err);
        if (attempt < 2) {
          await new Promise((resolve) => setTimeout(resolve, 2500));
        }
      }
    }

    console.error(`Propagation analyze-spread API proxy failed (${targetUrl}):`, lastErrorDetail);
    const message =
      lastStatus === 502 || lastStatus === 503 || lastStatus === 504
        ? `Backend service is temporarily unavailable (${lastStatus}). Please try again in a few seconds.`
        : lastErrorDetail || "Backend propagation analysis request failed.";

    return NextResponse.json(
      { error: message, detail: lastErrorDetail },
      { status: lastStatus }
    );
  } catch (error) {
    console.error("Propagation analyze-spread API error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    );
  }
}
