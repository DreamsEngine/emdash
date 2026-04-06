import type { RouteContext } from "emdash";

export async function auditTriggerHandler(ctx: RouteContext): Promise<{ triggered: boolean }> {
	const inProgress = await ctx.kv.get<boolean>("state:auditInProgress");
	if (inProgress) {
		return { triggered: false };
	}

	// The audit runs in the cron handler. Triggering it manually
	// just marks it as needed — the next cron tick will pick it up.
	// For immediate execution, we invoke handleContentAudit directly.
	const { handleContentAudit } = await import("../handlers/cron.js");
	void handleContentAudit(ctx).catch((err) => {
		ctx.log.error("Manual audit failed", { error: err });
	});

	return { triggered: true };
}

export async function auditStatusHandler(ctx: RouteContext): Promise<{
	inProgress: boolean;
	lastAuditAt: string | null;
}> {
	const inProgress = (await ctx.kv.get<boolean>("state:auditInProgress")) ?? false;
	const lastAuditAt = (await ctx.kv.get<string>("state:lastAuditAt")) ?? null;

	return { inProgress, lastAuditAt };
}
