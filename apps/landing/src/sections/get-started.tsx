import { buttonVariants } from "@dashboard/ui/components/button";
import { Check, Copy, Download, Terminal } from "lucide-react";
import { useState } from "react";
import { Section } from "../components/section";
import { BUILD_STEPS, DOWNLOAD_URL, REQUIREMENTS, VERSION } from "../content";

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
			className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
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
			title="Get it"
			lead="No account to create. Install it, open Integrations and connect your tools: a guided setup walks you through each one, and you sign in through your normal browser."
			className="border-t"
		>
			<div className="grid gap-6 lg:grid-cols-2 lg:items-start">
				<div className="rounded-xl border bg-card p-6 shadow-xs">
					<h3 className="text-lg font-semibold">Download for macOS</h3>
					<p className="mt-2 text-sm text-pretty text-muted-foreground">
						Version {VERSION}. Pick the <code>aarch64</code> DMG for Apple
						silicon or <code>x64</code> for an Intel Mac. Later versions are
						offered in the app.
					</p>
					<a
						href={DOWNLOAD_URL}
						className={`${buttonVariants({ size: "lg" })} mt-5`}
					>
						<Download />
						Download from GitHub
					</a>
					<p className="mt-5 border-t pt-4 text-xs text-pretty text-muted-foreground">
						The app isn't notarized by Apple, so macOS stops the first launch.
						Right-click the app and choose Open, once.
					</p>
				</div>

				<div className="overflow-hidden rounded-xl border bg-card shadow-xs">
					<div className="flex items-center gap-2 border-b px-4 py-2.5 text-sm font-medium">
						<Terminal className="size-4 text-muted-foreground" />
						Build it yourself
					</div>
					<ul className="divide-y">
						{BUILD_STEPS.map((step) => (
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
					</ul>
					<p className="border-t px-4 py-3 text-xs text-muted-foreground">
						{REQUIREMENTS}
					</p>
				</div>
			</div>
		</Section>
	);
}
