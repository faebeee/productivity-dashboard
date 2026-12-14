import type { AiUsageProviderDefinition } from "@dashboard/core/ai-usage";
import type { AiUsageAccount } from "@dashboard/platform/repositories/ai-usage-account-repository";
import { Button } from "@dashboard/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@dashboard/ui/components/dialog";
import { Input } from "@dashboard/ui/components/input";
import { cn } from "@dashboard/ui/lib/utils";
import { ExternalLink, Loader2 } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { aiUsageProviders, getAiUsageProvider } from "#/ai-usage/registry";
import { useConnectUsageAccount, useUpdateUsageAccount } from "../queries";

/**
 * Connect a usage account, or (with `account`) rename it and replace its
 * key. The key is checked by reading the usage once before it's saved.
 */
export function AccountDialog({
	open,
	onOpenChange,
	account,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	account?: AiUsageAccount;
}) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-lg">
				{/* Remounted per opening, so the form starts empty. */}
				{open && (
					<AccountForm account={account} onDone={() => onOpenChange(false)} />
				)}
			</DialogContent>
		</Dialog>
	);
}

function AccountForm({
	account,
	onDone,
}: {
	account?: AiUsageAccount;
	onDone: () => void;
}) {
	const [providerId, setProviderId] = useState(
		account?.providerId ?? aiUsageProviders[0]?.id ?? "",
	);
	const provider = getAiUsageProvider(providerId);
	const [name, setName] = useState(account?.name ?? "");
	const [secret, setSecret] = useState<Record<string, string>>({});
	const connect = useConnectUsageAccount();
	const update = useUpdateUsageAccount();
	const mutation = account ? update : connect;
	const id = useId();

	const filled = provider?.fields.every((f) => secret[f.key]?.trim()) ?? false;
	// Editing: a name change alone is fine; a key, if entered, must be complete.
	const touchedKey = Object.values(secret).some((v) => v.trim());
	const canSubmit = account
		? (touchedKey ? filled : name.trim() !== account.name) && name.trim() !== ""
		: filled;

	function submit(event: FormEvent) {
		event.preventDefault();
		if (!provider || !canSubmit) return;
		if (account)
			update.mutate(
				{
					account,
					name: name.trim(),
					secret: touchedKey ? secret : undefined,
				},
				{ onSuccess: onDone },
			);
		else
			connect.mutate(
				{ providerId: provider.id, name: name.trim(), secret },
				{ onSuccess: onDone },
			);
	}

	return (
		<form onSubmit={submit} className="space-y-4">
			<div>
				<DialogTitle>
					{account ? `Edit ${account.name}` : "Connect an account"}
				</DialogTitle>
				<DialogDescription>
					{account
						? "Rename it, or enter a new key to replace the saved one."
						: "Its usage is read from the provider with a read-only key, separately from the AI provider in Preferences. You can connect several accounts, also of the same provider."}
				</DialogDescription>
			</div>

			{!account && (
				<fieldset className="grid gap-2" aria-label="Provider">
					{aiUsageProviders.map((p) => (
						<ProviderOption
							key={p.id}
							provider={p}
							selected={p.id === providerId}
							onSelect={() => {
								setProviderId(p.id);
								setSecret({});
								connect.reset();
							}}
						/>
					))}
				</fieldset>
			)}

			{provider && (
				<div className="space-y-3">
					<div className="space-y-1 text-sm">
						<label htmlFor={`${id}-name`} className="block font-medium">
							Name
						</label>
						<Input
							id={`${id}-name`}
							value={name}
							onChange={(e) => setName(e.target.value)}
							placeholder={provider.label}
						/>
					</div>
					{provider.fields.map((field) => (
						<div key={field.key} className="space-y-1 text-sm">
							<label
								htmlFor={`${id}-${field.key}`}
								className="block font-medium"
							>
								{account ? `New ${field.label.toLowerCase()}` : field.label}
							</label>
							<Input
								id={`${id}-${field.key}`}
								type="password"
								autoComplete="off"
								spellCheck={false}
								value={secret[field.key] ?? ""}
								onChange={(e) =>
									setSecret((s) => ({ ...s, [field.key]: e.target.value }))
								}
								placeholder={account ? "Unchanged" : field.placeholder}
								aria-describedby={`${id}-help`}
							/>
						</div>
					))}
					<a
						id={`${id}-help`}
						href={provider.help.url}
						target="_blank"
						rel="noreferrer"
						className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-2 hover:underline"
					>
						{provider.help.label} <ExternalLink className="size-3" />
					</a>
				</div>
			)}

			{mutation.isError && (
				<p role="alert" className="text-sm text-destructive">
					{mutation.error instanceof Error
						? mutation.error.message
						: "That didn't work."}
				</p>
			)}

			<div className="flex justify-end gap-2">
				<Button type="button" variant="ghost" onClick={onDone}>
					Cancel
				</Button>
				<Button type="submit" disabled={!canSubmit || mutation.isPending}>
					{mutation.isPending && <Loader2 className="animate-spin" />}
					{mutation.isPending ? "Checking…" : account ? "Save" : "Connect"}
				</Button>
			</div>
		</form>
	);
}

function ProviderOption({
	provider,
	selected,
	onSelect,
}: {
	provider: AiUsageProviderDefinition;
	selected: boolean;
	onSelect: () => void;
}) {
	return (
		<button
			type="button"
			aria-pressed={selected}
			onClick={onSelect}
			className={cn(
				"rounded-lg border p-3 text-left transition-colors",
				selected
					? "border-primary bg-primary/5 ring-1 ring-primary"
					: "hover:bg-muted/50",
			)}
		>
			<span className="block text-sm font-medium">{provider.label}</span>
			<span className="block text-xs text-muted-foreground">
				{provider.description}
			</span>
		</button>
	);
}
