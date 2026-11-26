/**
 * GET /api/admin/analytics — admin analytics queries with date range.
 * Query: ?range=7d|30d|90d
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminApi } from "@/lib/auth/guard";
import {
  getAnalyticsKpi,
  getAnalyticsDailyTrend,
  getAnalyticsTopProducts,
  getAnalyticsOutOfStockProducts,
  getAnalyticsContactChannelClicks,
  getAnalyticsDeviceOsBreakdown,
  getRecentAnalyticsEvents,
} from "@/services/db/analytics";

const querySchema = z.object({
  range: z.enum(["7d", "30d", "90d"] as const).default("30d"),
});

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const parsed = querySchema.safeParse({
      range: searchParams.get("range") ?? "30d",
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: "محدوده زمانی نامعتبر است" },
        { status: 400 },
      );
    }

    const range = parsed.data.range;

    const [kpi, trend, topProducts, outOfStock, channelClicks, deviceOs, recent] =
      await Promise.all([
        getAnalyticsKpi({ range }),
        getAnalyticsDailyTrend({ range }),
        getAnalyticsTopProducts({ range }, 10),
        getAnalyticsOutOfStockProducts(10),
        getAnalyticsContactChannelClicks({ range }, 10),
        getAnalyticsDeviceOsBreakdown({ range }),
        getRecentAnalyticsEvents(20),
      ]);

    return NextResponse.json({
      range,
      kpi,
      trend,
      topProducts,
      outOfStock,
      channelClicks,
      deviceOs,
      recent,
    });
  } catch (error) {
    console.error("[GET /api/admin/analytics]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}