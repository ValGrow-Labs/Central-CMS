import { NextRequest, NextResponse } from "next/server";
import { requireAuthorizedAdmin } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAuthorizedAdmin(undefined, ["admin", "editor", "reviewer"]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const websiteId = searchParams.get("website_id");

  let logsQuery = auth.supabase
    .from("publishing_logs")
    .select("*")
    .order("attempted_at", { ascending: false })
    .limit(50);

  if (websiteId) logsQuery = logsQuery.eq("website_id", websiteId);

  const [logsRes, approvalsRes] = await Promise.all([
    logsQuery,
    auth.supabase
      .from("approvals")
      .select("*")
      .order("reviewed_at", { ascending: false })
      .limit(50),
  ]);

  if (logsRes.error || approvalsRes.error) {
    return NextResponse.json(
      { error: logsRes.error?.message || approvalsRes.error?.message || "Failed to load logs." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    publishing_logs: logsRes.data ?? [],
    approvals: approvalsRes.data ?? [],
  });
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const articleId = typeof body.article_id === "string" ? body.article_id.trim() : "";
  const nextStatus = typeof body.next_status === "string" ? body.next_status.trim() : "";
  const comment = typeof body.comment === "string" ? body.comment.trim() || null : null;
  const scheduledAt =
    typeof body.scheduled_at === "string" && body.scheduled_at ? body.scheduled_at : null;

  if (!articleId || !nextStatus) {
    return NextResponse.json(
      { error: "article_id and next_status are required." },
      { status: 400 }
    );
  }

  const initialAuth = await requireAuthorizedAdmin(undefined, ["admin", "editor", "reviewer"]);
  if (!initialAuth.ok) return initialAuth.response;

  const { data: existing } = await initialAuth.supabase
    .from("articles")
    .select("id, website_id, status, published_at")
    .eq("id", articleId)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: "Article not found." }, { status: 404 });
  }

  const requiresApprovalRole = ["approved", "rejected", "changes_requested"].includes(nextStatus);
  const auth = await requireAuthorizedAdmin(
    existing.website_id as string,
    requiresApprovalRole ? ["admin", "reviewer"] : ["admin", "editor"]
  );
  if (!auth.ok) return auth.response;

  const now = new Date().toISOString();

  if (requiresApprovalRole) {
    const { data: latestApproval } = await auth.supabase
      .from("approvals")
      .select("id, decision")
      .eq("article_id", articleId)
      .order("reviewed_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existing.status === nextStatus && latestApproval?.decision === nextStatus) {
      return NextResponse.json(
        {
          error: `This article already has an active "${nextStatus.replace("_", " ")}" decision.`,
        },
        { status: 409 }
      );
    }

    const { error: approvalError } = await auth.supabase.from("approvals").insert({
      article_id: articleId,
      reviewer_id: auth.user.id,
      decision: nextStatus,
      comments: comment,
      reviewed_at: now,
    });

    if (approvalError) {
      return NextResponse.json({ error: approvalError.message }, { status: 403 });
    }
  }

  const updatePayload: Record<string, unknown> = {
    status: nextStatus,
    updated_at: now,
  };

  if (nextStatus === "published") {
    updatePayload.published_at = existing.published_at || now;
    updatePayload.scheduled_at = null;
  } else if (nextStatus === "scheduled") {
    if (!scheduledAt) {
      return NextResponse.json(
        { error: "scheduled_at is required when scheduling an article." },
        { status: 400 }
      );
    }
    updatePayload.scheduled_at = scheduledAt;
  }

  const { data: updated, error: updateError } = await auth.supabase
    .from("articles")
    .update(updatePayload)
    .eq("id", articleId)
    .select("*")
    .single();

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 400 });
  }

  if (nextStatus === "published" || nextStatus === "scheduled" || existing.status === "published") {
    const action =
      nextStatus === "published"
        ? "publish"
        : nextStatus === "scheduled"
        ? "schedule"
        : "unpublish";

    await auth.supabase.from("publishing_logs").insert({
      article_id: articleId,
      website_id: existing.website_id,
      action,
      status: "success",
      idempotency_key: `${articleId}:${action}:${Date.now()}`,
      response_details: { from_status: existing.status, to_status: nextStatus, comment },
      attempted_at: now,
      completed_at: now,
    });
  }

  return NextResponse.json({ article: updated });
}
