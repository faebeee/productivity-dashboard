import { createRoute } from "@tanstack/react-router";
import { CheckCheck, Hammer, ListChecks, Siren } from "lucide-react";
import type { ReactNode } from "react";
import { NextUpCard } from "#/app/next-up/next-up-card";
import { PageHeader } from "#/app/shell/app-shell";
import { DoneTodayList } from "#/app/today/done-today-list";
import { AttentionView } from "#/features/attention/components/attention-view";
import { useAttention } from "#/features/attention/queries";
import { BriefingView } from "#/features/today/components/briefing-view";
import { ClockStatusStrip } from "#/features/today/components/clock-status";
import {
	InProgressList,
	useHasInProgressSources,
} from "#/features/today/components/in-progress-list";
import { TodayList } from "#/features/today/components/today-list";
import { WrapUpBanner } from "#/features/today/components/wrap-up-banner";
import { rootRoute } from "./__root";

export const todayRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/today",
	component: TodayRoute,
});

const dateFormat = new Intl.DateTimeFormat(undefined, {
	weekday: "long",
	day: "numeric",
	month: "long",
});

function greeting(hour: number) {
	if (hour < 12) return "Good morning";
	if (hour < 18) return "Good afternoon";
	return "Good evening";
}

function TodayRoute() {
	const attention = useAttention();
	const hasInProgress = useHasInProgressSources();
	const now = new Date();
	return (
		<>
			<PageHeader
				title={greeting(now.getHours())}
				description={`${dateFormat.format(now)} · your day at a glance`}
			/>
			<div className="mb-4 space-y-3 empty:hidden">
				<WrapUpBanner />
				<ClockStatusStrip />
			</div>
			<BriefingView urgent={attention.data?.items}>
				<NextUpCard />
				{hasInProgress && (
					<Card title="Working on" icon={Hammer}>
						<InProgressList />
					</Card>
				)}
				<Card title="Your list" icon={ListChecks}>
					<TodayList />
				</Card>
				<Card title="Needs you" icon={Siren}>
					<AttentionView compact />
				</Card>
				<Card title="Done so far" icon={CheckCheck}>
					<DoneTodayList />
				</Card>
			</BriefingView>
		</>
	);
}

function Card({
	title,
	icon: Icon,
	children,
}: {
	title: string;
	icon: React.ComponentType<{ className?: string }>;
	children: ReactNode;
}) {
	return (
		<section
			className="min-w-0 rounded-xl border bg-card shadow-xs"
			aria-label={title}
		>
			<header className="flex items-center gap-2 border-b px-4 py-2.5">
				<Icon className="size-4 text-muted-foreground" />
				<h2 className="text-sm font-semibold">{title}</h2>
			</header>
			<div className="px-3 py-3">{children}</div>
		</section>
	);
}
