import { useSources } from "#/components/source-kit/source-context";
import type { ReviewProject } from "../daily-review/build-review";

/** Projects listed; the rest are summed up. */
const PROJECT_LIMIT = 8;

/** A week's projects, busiest first, with a bar each (Weekly review, reports). */
export function ProjectList({
	projects,
}: {
	projects: readonly ReviewProject[];
}) {
	const sources = useSources();
	if (projects.length === 0)
		return (
			<p className="text-sm text-muted-foreground">
				No project activity in this week.
			</p>
		);
	const shown = projects.slice(0, PROJECT_LIMIT);
	const rest = projects.slice(PROJECT_LIMIT);
	const max = Math.max(...shown.map((p) => p.count));
	return (
		<ul className="space-y-1.5">
			{shown.map((project) => (
				<li key={project.name} className="text-sm">
					<div className="flex items-center gap-2">
						{project.sources.map((id) => {
							const Icon = sources[id]?.icon;
							return Icon ? (
								<Icon
									key={id}
									aria-label={sources[id]?.name}
									className="size-3.5 text-muted-foreground"
								/>
							) : null;
						})}
						<span className="min-w-0 flex-1 truncate">{project.name}</span>
						<span className="text-xs text-muted-foreground tabular-nums">
							{project.count}
						</span>
					</div>
					<div className="mt-0.5 h-1 rounded-full bg-muted">
						<div
							className="h-1 rounded-full bg-primary/80"
							style={{ width: `${(project.count / max) * 100}%` }}
						/>
					</div>
				</li>
			))}
			{rest.length > 0 && (
				<li className="text-xs text-muted-foreground">
					and {rest.length} more ({rest.reduce((s, p) => s + p.count, 0)}{" "}
					things)
				</li>
			)}
		</ul>
	);
}
