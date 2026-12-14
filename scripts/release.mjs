#!/usr/bin/env node
/**
 * Release: bumps the app version everywhere it lives, runs the checks and
 * tests, then commits everything as "<version>" and tags it "v<version>".
 * Never pushes.
 *
 *   npm run release -- <major|minor|patch|X.Y.Z> [--notes <file>] [--dry-run] [--no-checks]
 *
 * --notes    commit message body (the changelog) from a file
 * --dry-run  print what would change, touch nothing
 * --no-checks skip `npm run check` and `npm test`
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const at = (path) => join(root, path);

/** The versioned files and how to find the app's version in each. */
const FILES = {
	"package.json": "json",
	"apps/desktop/package.json": "json",
	"apps/desktop/src-tauri/tauri.conf.json": "json",
	"apps/desktop/src-tauri/Cargo.toml": "cargo-toml",
	"apps/desktop/src-tauri/Cargo.lock": "cargo-lock",
	"package-lock.json": "package-lock",
};

const SEMVER = /^\d+\.\d+\.\d+$/;

/** Pure: the next version from the current one and a bump or version. */
export function nextVersion(current, bump) {
	if (SEMVER.test(bump)) return bump;
	const [major, minor, patch] = current.split(".").map(Number);
	switch (bump) {
		case "major":
			return `${major + 1}.0.0`;
		case "minor":
			return `${major}.${minor + 1}.0`;
		case "patch":
			return `${major}.${minor}.${patch + 1}`;
		default:
			throw new Error(`Not a version or bump: ${bump}`);
	}
}

/** Replaces exactly one occurrence, or fails loudly. */
function replaceOnce(text, pattern, replacement, file) {
	const matches = text.match(new RegExp(pattern.source, `${pattern.flags.replace("g", "")}g`));
	if (!matches || matches.length !== 1)
		throw new Error(`${file}: expected one version entry, found ${matches?.length ?? 0}`);
	return text.replace(pattern, replacement);
}

/** Pure: a file's text with the app's version changed from `from` to `to`. */
export function bumpFile(kind, text, from, to, file = kind) {
	const v = from.replaceAll(".", "\\.");
	switch (kind) {
		case "json":
			return replaceOnce(text, new RegExp(`^(\\t|\\s+)"version": "${v}"`, "m"), `$1"version": "${to}"`, file);
		case "cargo-toml":
			return replaceOnce(text, new RegExp(`^version = "${v}"`, "m"), `version = "${to}"`, file);
		case "cargo-lock": {
			const name = readFileSync(at("apps/desktop/src-tauri/Cargo.toml"), "utf8").match(/^name = "(.+)"/m)?.[1];
			return replaceOnce(
				text,
				new RegExp(`(\\[\\[package\\]\\]\\nname = "${name}"\\nversion = )"${v}"`),
				`$1"${to}"`,
				file,
			);
		}
		case "package-lock": {
			// The root, the root package entry and the desktop workspace.
			const lock = JSON.parse(text);
			const entries = [lock, lock.packages[""], lock.packages["apps/desktop"]];
			for (const entry of entries) {
				if (entry?.version !== from)
					throw new Error(`${file}: expected version ${from}, found ${entry?.version}`);
				entry.version = to;
			}
			return `${JSON.stringify(lock, null, "\t")}\n`;
		}
	}
	throw new Error(`Unknown file kind ${kind}`);
}

function git(...args) {
	return execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
}

function run(command, args) {
	execFileSync(command, args, { cwd: root, stdio: "inherit" });
}

function main(argv) {
	const args = [...argv];
	const flag = (name) => {
		const i = args.indexOf(name);
		if (i === -1) return false;
		args.splice(i, 1);
		return true;
	};
	const option = (name) => {
		const i = args.indexOf(name);
		if (i === -1) return undefined;
		const [, value] = args.splice(i, 2);
		if (!value) throw new Error(`${name} needs a value`);
		return value;
	};
	const dryRun = flag("--dry-run");
	const checks = !flag("--no-checks");
	const notesFile = option("--notes");
	const [bump] = args;
	if (!bump) throw new Error("Usage: npm run release -- <major|minor|patch|X.Y.Z> [--notes <file>] [--dry-run] [--no-checks]");

	const current = JSON.parse(readFileSync(at("package.json"), "utf8")).version;
	const version = nextVersion(current, bump);
	const tag = `v${version}`;
	if (git("tag", "--list", tag)) throw new Error(`Tag ${tag} already exists.`);
	if (notesFile && !existsSync(notesFile)) throw new Error(`No such file: ${notesFile}`);

	const changed = Object.entries(FILES).map(([file, kind]) => [
		file,
		bumpFile(kind, readFileSync(at(file), "utf8"), current, version, file),
	]);
	console.log(`${current} → ${version}`);
	for (const [file] of changed) console.log(`  ${file}`);
	if (dryRun) {
		console.log("Dry run: nothing changed.");
		return;
	}

	for (const [file, text] of changed) writeFileSync(at(file), text);
	if (checks) {
		run("npm", ["run", "check"]);
		run("npm", ["test"]);
	}
	const notes = notesFile ? readFileSync(notesFile, "utf8").trim() : "";
	git("add", "-A");
	git("commit", "-q", "-m", notes ? `${version}\n\n${notes}` : version);
	git("tag", "-a", tag, "-m", version);
	console.log(`Committed and tagged ${tag}. Push with: git push origin main ${tag}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	try {
		main(process.argv.slice(2));
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);
		process.exit(1);
	}
}
