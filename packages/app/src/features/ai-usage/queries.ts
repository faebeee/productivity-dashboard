import type { AiUsageAccount } from "@dashboard/platform/repositories/ai-usage-account-repository";
import {
	queryOptions,
	useMutation,
	useQueryClient,
} from "@tanstack/react-query";
import {
	connectUsageAccount,
	listUsageAccounts,
	loadAccountUsage,
	removeUsageAccount,
	updateUsageAccount,
} from "./fetchers";

const keys = {
	all: ["ai-usage"] as const,
	accounts: ["ai-usage", "accounts"] as const,
	report: (id: string) => ["ai-usage", "report", id] as const,
};

export const aiUsageQueries = {
	accounts: () =>
		queryOptions({
			queryKey: keys.accounts,
			queryFn: listUsageAccounts,
			staleTime: Number.POSITIVE_INFINITY,
			refetchInterval: false,
		}),

	/**
	 * Usage changes slowly (Claude's arrives hours late) and Ollama allows 10
	 * usage requests a minute: refresh every 15 minutes while shown.
	 */
	report: (account: Pick<AiUsageAccount, "id" | "providerId">) =>
		queryOptions({
			queryKey: keys.report(account.id),
			queryFn: () => loadAccountUsage(account),
			staleTime: 5 * 60_000,
			refetchInterval: 15 * 60_000,
		}),
};

export function useConnectUsageAccount() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: connectUsageAccount,
		onSuccess: ({ account, report }) => {
			queryClient.setQueryData(keys.report(account.id), report);
			void queryClient.invalidateQueries({ queryKey: keys.accounts });
		},
	});
}

export function useUpdateUsageAccount() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: {
			account: AiUsageAccount;
			name?: string;
			secret?: Record<string, string>;
		}) => updateUsageAccount(input.account, input),
		onSuccess: (_, { account, secret }) => {
			void queryClient.invalidateQueries({ queryKey: keys.accounts });
			if (secret)
				void queryClient.invalidateQueries({
					queryKey: keys.report(account.id),
				});
		},
	});
}

export function useRemoveUsageAccount() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: removeUsageAccount,
		onSuccess: (_, id) => {
			queryClient.removeQueries({ queryKey: keys.report(id) });
			void queryClient.invalidateQueries({ queryKey: keys.accounts });
		},
	});
}
