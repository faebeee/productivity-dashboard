import { Button } from "@dashboard/ui/components/button";
import { cn } from "@dashboard/ui/lib/utils";

/** A row of mutually exclusive choices (period, format, view). */
export function Segmented<T extends string | number>({
	label,
	options,
	value,
	onChange,
}: {
	label: string;
	options: { value: T; label: string }[];
	value: T;
	onChange: (value: T) => void;
}) {
	return (
		<fieldset
			className="inline-flex rounded-lg border bg-muted/40 p-0.5"
			aria-label={label}
		>
			{options.map((option) => (
				<Button
					key={option.value}
					size="sm"
					variant={value === option.value ? "secondary" : "ghost"}
					aria-pressed={value === option.value}
					className={cn(
						"h-7",
						value === option.value
							? "bg-background shadow-xs"
							: "text-muted-foreground",
					)}
					onClick={() => onChange(option.value)}
				>
					{option.label}
				</Button>
			))}
		</fieldset>
	);
}
