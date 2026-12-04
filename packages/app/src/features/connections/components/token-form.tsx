import type { TokenAuth } from "@dashboard/core/integration";
import { Button } from "@dashboard/ui/components/button";
import { Input } from "@dashboard/ui/components/input";
import { ExternalLink, Loader2 } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { describeConnectError } from "../connect-errors";
import { useConnectWithToken } from "../queries";

interface TokenFormProps {
	integrationId: string;
	tokenAuth: TokenAuth;
	/** Called once the account is connected. */
	onConnected?: () => void;
	/** Shows a Cancel button when given. */
	onCancel?: () => void;
}

/**
 * Paste an API token to connect. It goes straight to the token vault and
 * is never shown again; the field is cleared afterwards.
 */
export function TokenForm({
	integrationId,
	tokenAuth,
	onConnected,
	onCancel,
}: TokenFormProps) {
	const id = useId();
	const [token, setToken] = useState("");
	const connect = useConnectWithToken(integrationId);

	const submit = (event: FormEvent) => {
		event.preventDefault();
		connect.mutate(token, {
			onSuccess: () => {
				setToken("");
				onConnected?.();
			},
		});
	};

	return (
		<form onSubmit={submit} className="mt-3 space-y-2">
			<label
				htmlFor={`${id}-token`}
				className="block text-xs font-medium text-foreground"
			>
				{tokenAuth.label}
			</label>
			<Input
				id={`${id}-token`}
				type="password"
				placeholder="Paste the token"
				autoComplete="off"
				spellCheck={false}
				value={token}
				onChange={(e) => setToken(e.target.value)}
			/>
			<p className="text-xs">
				{tokenAuth.hint}{" "}
				<a
					href={tokenAuth.createUrl}
					target="_blank"
					rel="noreferrer"
					className="inline-flex items-center gap-1 underline underline-offset-2"
				>
					Create one <ExternalLink className="size-3" />
				</a>
			</p>
			<p className="text-xs">
				It's stored encrypted on this computer and only used to read data.
			</p>
			{connect.error && (
				<p className="text-xs text-destructive">
					{describeConnectError(connect.error)}
				</p>
			)}
			<div className="flex gap-2">
				<Button
					type="submit"
					size="sm"
					disabled={connect.isPending || !token.trim()}
				>
					{connect.isPending && <Loader2 className="animate-spin" />}
					Connect
				</Button>
				{onCancel && (
					<Button type="button" size="sm" variant="ghost" onClick={onCancel}>
						Cancel
					</Button>
				)}
			</div>
		</form>
	);
}
