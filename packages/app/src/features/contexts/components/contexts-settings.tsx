import {
	type Context,
	isIntegrationEnabled,
	setIntegrationEnabled,
} from "@dashboard/core/context";
import {
	addContext,
	removeContext,
	updateContext,
} from "@dashboard/platform/preferences";
import { Badge } from "@dashboard/ui/components/badge";
import { Button } from "@dashboard/ui/components/button";
import { Input } from "@dashboard/ui/components/input";
import { Switch } from "@dashboard/ui/components/switch";
import { Plus, Trash2 } from "lucide-react";
import { type ComponentType, useId, useState } from "react";
import {
	useContexts,
	useResetContextData,
	useSwitchContext,
} from "../use-contexts";

export interface ContextIntegration {
	id: string;
	name: string;
	icon?: ComponentType<{ className?: string }>;
	connected: boolean;
}

/**
 * Preferences → Contexts: add, rename, remove contexts and choose which
 * integrations each one uses. Connections are shared by all of them.
 */
export function ContextsSettings({
	integrations,
}: {
	/** Every integration, injected by the app layer. */
	integrations: readonly ContextIntegration[];
}) {
	const { contexts, active } = useContexts();
	const switchTo = useSwitchContext();

	return (
		<div className="space-y-4">
			{contexts.map((context) => (
				<ContextCard
					key={context.id}
					context={context}
					isActive={context.id === active.id}
					canRemove={contexts.length > 1}
					integrations={integrations}
					onActivate={() => switchTo(context.id)}
				/>
			))}
			<AddContextForm contexts={contexts} defaultFrom={active.id} />
		</div>
	);
}

function ContextCard({
	context,
	isActive,
	canRemove,
	integrations,
	onActivate,
}: {
	context: Context;
	isActive: boolean;
	canRemove: boolean;
	integrations: readonly ContextIntegration[];
	onActivate: () => void;
}) {
	const nameId = useId();
	const [name, setName] = useState(context.name);
	const [confirmRemove, setConfirmRemove] = useState(false);
	const resetData = useResetContextData();
	const { showingAll } = useContexts();
	const allIds = integrations.map((i) => i.id);

	const commitName = () => {
		const next = name.trim();
		if (next && next !== context.name)
			updateContext({ name: next }, context.id);
		else setName(context.name);
	};

	const toggle = (integrationId: string, enabled: boolean) => {
		updateContext(
			(c) => setIntegrationEnabled(c, integrationId, enabled, allIds),
			context.id,
		);
		// What the app shows changed: reload it.
		if (isActive || showingAll) void resetData();
	};

	const remove = () => {
		if (!confirmRemove) {
			setConfirmRemove(true);
			return;
		}
		const affectsView = isActive || showingAll;
		if (removeContext(context.id) && affectsView) void resetData();
	};

	return (
		<section
			aria-label={context.name}
			className="rounded-xl border bg-card shadow-xs"
		>
			<header className="flex flex-wrap items-center gap-2 border-b p-4">
				<label htmlFor={nameId} className="sr-only">
					Name
				</label>
				<Input
					id={nameId}
					value={name}
					onChange={(e) => setName(e.target.value)}
					onBlur={commitName}
					onKeyDown={(e) => {
						if (e.key === "Enter") e.currentTarget.blur();
						if (e.key === "Escape") setName(context.name);
					}}
					className="h-8 max-w-56 font-medium"
				/>
				{isActive ? (
					<Badge variant="secondary">Active</Badge>
				) : (
					<Button size="sm" variant="outline" onClick={onActivate}>
						Switch to
					</Button>
				)}
				{canRemove && (
					<Button
						size="sm"
						variant={confirmRemove ? "destructive" : "ghost"}
						className="ml-auto"
						onClick={remove}
						onBlur={() => setConfirmRemove(false)}
					>
						<Trash2 /> {confirmRemove ? "Really delete?" : "Delete"}
					</Button>
				)}
			</header>
			<div className="divide-y">
				{integrations.map((integration) => {
					const Icon = integration.icon;
					const switchId = `${context.id}-${integration.id}`;
					return (
						<div
							key={integration.id}
							className="flex items-center gap-3 px-4 py-2.5"
						>
							{Icon && <Icon className="size-4 text-muted-foreground" />}
							<label htmlFor={switchId} className="flex-1 text-sm">
								{integration.name}
								{!integration.connected && (
									<span className="ml-2 text-xs text-muted-foreground">
										Not connected
									</span>
								)}
							</label>
							<Switch
								id={switchId}
								checked={isIntegrationEnabled(context, integration.id)}
								onCheckedChange={(on) => toggle(integration.id, on)}
							/>
						</div>
					);
				})}
			</div>
		</section>
	);
}

function AddContextForm({
	contexts,
	defaultFrom,
}: {
	contexts: readonly Context[];
	defaultFrom: string;
}) {
	const nameId = useId();
	const fromId = useId();
	const [name, setName] = useState("");
	const [from, setFrom] = useState<string>(defaultFrom);

	const add = () => {
		if (!name.trim()) return;
		addContext(name, from || undefined);
		setName("");
	};

	return (
		<form
			className="flex flex-wrap items-end gap-3 rounded-xl border border-dashed p-4"
			onSubmit={(e) => {
				e.preventDefault();
				add();
			}}
		>
			<div className="space-y-1">
				<label htmlFor={nameId} className="text-xs text-muted-foreground">
					New context
				</label>
				<Input
					id={nameId}
					placeholder="e.g. Business"
					value={name}
					onChange={(e) => setName(e.target.value)}
					className="h-8 w-48"
				/>
			</div>
			<div className="space-y-1">
				<label htmlFor={fromId} className="text-xs text-muted-foreground">
					Copy settings from
				</label>
				<select
					id={fromId}
					value={from}
					onChange={(e) => setFrom(e.target.value)}
					className="block h-8 rounded-md border bg-background px-2 text-sm"
				>
					<option value="">Nothing (defaults)</option>
					{contexts.map((c) => (
						<option key={c.id} value={c.id}>
							{c.name}
						</option>
					))}
				</select>
			</div>
			<Button type="submit" size="sm" disabled={!name.trim()}>
				<Plus /> Add
			</Button>
		</form>
	);
}
