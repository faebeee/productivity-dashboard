import { z } from "zod";

/** Only the fields we use; zod strips the rest. */

export const vercelUserResponseSchema = z.object({
	user: z.object({
		id: z.string(),
		username: z.string(),
		name: z.string().nullable().optional(),
		email: z.string().nullable().optional(),
	}),
});

export const vercelTeamListSchema = z.object({
	teams: z
		.array(z.object({ id: z.string(), slug: z.string(), name: z.string() }))
		.default([]),
});

export type VercelTeam = z.infer<typeof vercelTeamListSchema>["teams"][number];

const paginationSchema = z
	.object({ next: z.number().nullable().optional() })
	.nullable()
	.optional();

export const vercelProjectListSchema = z.object({
	projects: z
		.array(
			z.object({
				id: z.string(),
				name: z.string(),
				framework: z.string().nullable().optional(),
			}),
		)
		.default([]),
	pagination: paginationSchema,
});

export type VercelProject = z.infer<
	typeof vercelProjectListSchema
>["projects"][number];

/** BUILDING | ERROR | INITIALIZING | QUEUED | READY | CANCELED | DELETED. */
const deploymentStateSchema = z.string();

export const vercelDeploymentSchema = z.object({
	uid: z.string(),
	/** The project's name. */
	name: z.string(),
	/** Deployment host, without scheme (e.g. web-abc123.vercel.app). */
	url: z.string().nullable().optional(),
	/** Unix ms. */
	created: z.number(),
	state: deploymentStateSchema.optional(),
	readyState: deploymentStateSchema.optional(),
	/** "production", "staging", or null for previews. */
	target: z.string().nullable().optional(),
	projectId: z.string().optional(),
	/** Unix ms. */
	buildingAt: z.number().nullable().optional(),
	ready: z.number().nullable().optional(),
	inspectorUrl: z.string().nullable().optional(),
	creator: z
		.object({ username: z.string().nullable().optional() })
		.nullable()
		.optional(),
	/** Git metadata, keyed by provider (githubCommitRef, gitlabCommitMessage…). */
	meta: z.record(z.string(), z.unknown()).nullable().optional(),
});

export const vercelDeploymentListSchema = z.object({
	deployments: z.array(vercelDeploymentSchema).default([]),
});

export type VercelApiDeployment = z.infer<typeof vercelDeploymentSchema>;
