import { Check, Copy, Terminal } from "lucide-react";
import { useState } from "react";
import { Section } from "../components/section";
import { QUICK_START, REQUIREMENTS } from "../content";

function CopyButton({ text }: { text: string }) {
	const [copied, setCopied] = useState(false);
	return (
		<button
			type="button"
			onClick={() =>
				navigator.clipboard.writeText(text).then(() => {
					setCopied(true);
					setTimeout(() => setCopied(false), 1500);
				})
			}
			className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
			aria-label={copied ? "Copied" : `Copy ${text}`}
		>
			{copied ? <Check className="size-4" /> : <Copy className="size-4" />}
		</button>
	);
}

export function GetStarted() {
	return (
		<Section
			id="get-started"
			eyebrow="Get started"
			title="Up and running in three commands"
			lead="Build it from source, then open Integrations and connect your tools. There is no .env file and no account."
		>
			<div className="mx-auto max-w-2xl overflow-hidden rounded-xl border bg-card shadow-xs">
				<div className="flex items-center gap-2 border-b px-4 py-2.5 text-xs text-muted-foreground">
					<Terminal className="size-3.5" />
					Terminal
				</div>
				<ol className="divide-y">
					{QUICK_START.map((step) => (
						<li
							key={step.command}
							className="flex items-center gap-4 px-4 py-3"
						>
							<div className="min-w-0 flex-1">
								<p className="text-xs text-muted-foreground">{step.label}</p>
								<code className="mt-1 block truncate bg-transparent p-0 font-mono text-sm">
									<span className="text-primary select-none">$ </span>
									{step.command}
								</code>
							</div>
							<CopyButton text={step.command} />
						</li>
					))}
				</ol>
			</div>
			<p className="mx-auto mt-4 max-w-2xl text-center text-sm text-muted-foreground">
				{REQUIREMENTS}
			</p>
		</Section>
	);
}
