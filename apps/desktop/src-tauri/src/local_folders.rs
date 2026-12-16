//! Local folders: git repositories on this computer (branch, changes,
//! diffs). Parsing and everything shown is TypeScript; Rust keeps the list
//! of folders and runs a fixed set of read-only git commands in them.
//!
//! The webview never names a folder to add: folders come only from the
//! native folder picker, and git only runs in repositories inside them. So
//! injected script can't read repositories the user didn't choose.

use serde::{Deserialize, Serialize};
use std::path::{Component, Path, PathBuf};
use std::process::Stdio;
use std::time::Duration;
use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_dialog::DialogExt;
use tokio::io::AsyncReadExt;
use tokio::sync::{oneshot, Mutex};

const FOLDERS_FILE: &str = "local-folders.json";
/// Repositories this deep below a folder are found (~/Work/client/app).
const SCAN_DEPTH: usize = 2;
const MAX_REPOS_PER_FOLDER: usize = 100;
const GIT_TIMEOUT: Duration = Duration::from_secs(15);
/// Output beyond this is cut (a huge diff); the UI says it's truncated.
const MAX_OUTPUT: usize = 2 * 1024 * 1024;
/// Folders not worth scanning for repositories.
const SKIP_DIRS: &[&str] = &["node_modules", "target", "vendor", "dist", "build"];

#[derive(Default)]
pub struct LocalFoldersState {
    /// Serializes changes to the folders file.
    lock: Mutex<()>,
}

#[derive(Default, Serialize, Deserialize)]
struct FoldersFile {
    folders: Vec<PathBuf>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalRepo {
    path: String,
    /// Path below the folder ("app", "client/app"); the folder's name when
    /// the folder is the repository itself.
    name: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalFolder {
    path: String,
    /// False when it was moved or deleted since it was added.
    exists: bool,
    repos: Vec<LocalRepo>,
}

/// The git commands the app may run. Each maps to fixed arguments.
#[derive(Deserialize, Debug, PartialEq)]
#[serde(tag = "kind", rename_all = "kebab-case")]
pub enum GitQuery {
    /// Branch, upstream, ahead/behind, stashes and changed files.
    Status,
    /// Lines added and removed per file against HEAD (staged + unstaged).
    DiffStat,
    LastCommit,
    /// Commits not on the upstream yet.
    Unpushed,
    /// Local branches, most recently committed first.
    RecentBranches,
    /// Your git identity (`user.email`), to tell your commits apart.
    UserEmail,
    /// Commits on any branch in the last `days` days (author email, time).
    RecentCommits { days: u32 },
    /// Commits on local branches that are on no remote branch: work only
    /// this computer has.
    LocalOnlyCommits,
    /// The diff of one changed file (relative path inside the repository).
    FileDiff {
        file: String,
        untracked: bool,
    },
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitOutput {
    /// Exit code 0 (or 1 for a diff with changes).
    ok: bool,
    stdout: String,
    stderr: String,
    truncated: bool,
}

#[derive(Deserialize, Debug, PartialEq)]
#[serde(rename_all = "kebab-case")]
pub enum OpenTarget {
    Finder,
    Terminal,
}

fn folders_path<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join(FOLDERS_FILE))
}

fn read_folders<R: Runtime>(app: &AppHandle<R>) -> Result<FoldersFile, String> {
    match std::fs::read(folders_path(app)?) {
        Ok(bytes) => Ok(serde_json::from_slice(&bytes).unwrap_or_default()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(FoldersFile::default()),
        Err(e) => Err(e.to_string()),
    }
}

fn write_folders<R: Runtime>(app: &AppHandle<R>, file: &FoldersFile) -> Result<(), String> {
    let json = serde_json::to_vec_pretty(file).map_err(|e| e.to_string())?;
    std::fs::write(folders_path(app)?, json).map_err(|e| e.to_string())
}

fn is_repo(dir: &Path) -> bool {
    // A directory (normal clone) or a file (worktree, submodule).
    dir.join(".git").exists()
}

/// Pure-ish: the repositories in `folder` (itself, or below it).
fn find_repos(folder: &Path) -> Vec<PathBuf> {
    if is_repo(folder) {
        return vec![folder.to_path_buf()];
    }
    let mut found = Vec::new();
    let mut level = vec![folder.to_path_buf()];
    for _ in 0..SCAN_DEPTH {
        let mut next = Vec::new();
        for dir in level {
            let Ok(entries) = std::fs::read_dir(&dir) else {
                continue;
            };
            let mut children: Vec<PathBuf> = entries
                .flatten()
                .filter(|e| e.file_type().map(|t| t.is_dir()).unwrap_or(false))
                .map(|e| e.path())
                .filter(|p| {
                    let name = p.file_name().and_then(|n| n.to_str()).unwrap_or("");
                    !name.starts_with('.') && !SKIP_DIRS.contains(&name)
                })
                .collect();
            children.sort();
            for child in children {
                if is_repo(&child) {
                    found.push(child);
                    if found.len() >= MAX_REPOS_PER_FOLDER {
                        return found;
                    }
                } else {
                    next.push(child);
                }
            }
        }
        level = next;
    }
    found
}

fn describe(folder: &Path) -> LocalFolder {
    let exists = folder.is_dir();
    let repos = if exists {
        find_repos(folder)
    } else {
        Vec::new()
    };
    LocalFolder {
        path: folder.to_string_lossy().into_owned(),
        exists,
        repos: repos
            .into_iter()
            .map(|repo| {
                let name = match repo.strip_prefix(folder) {
                    Ok(rel) if !rel.as_os_str().is_empty() => rel.to_string_lossy().into_owned(),
                    _ => folder
                        .file_name()
                        .map(|n| n.to_string_lossy().into_owned())
                        .unwrap_or_else(|| folder.to_string_lossy().into_owned()),
                };
                LocalRepo {
                    path: repo.to_string_lossy().into_owned(),
                    name,
                }
            })
            .collect(),
    }
}

/// The added folders and the repositories in them.
#[tauri::command]
pub async fn local_folders_list(app: AppHandle) -> Result<Vec<LocalFolder>, String> {
    let file = read_folders(&app)?;
    tokio::task::spawn_blocking(move || file.folders.iter().map(|f| describe(f)).collect())
        .await
        .map_err(|e| e.to_string())
}

/// Asks for a folder with the native picker and adds it. None: cancelled.
#[tauri::command]
pub async fn local_folders_add(
    app: AppHandle,
    state: tauri::State<'_, LocalFoldersState>,
) -> Result<Option<String>, String> {
    let (tx, rx) = oneshot::channel();
    app.dialog()
        .file()
        .set_title("Add a folder with git repositories")
        .pick_folder(move |picked| {
            let _ = tx.send(picked);
        });
    let Some(picked) = rx.await.map_err(|e| e.to_string())? else {
        return Ok(None);
    };
    let path = picked.into_path().map_err(|e| e.to_string())?;
    let path = std::fs::canonicalize(&path).map_err(|e| e.to_string())?;
    let _guard = state.lock.lock().await;
    let mut file = read_folders(&app)?;
    if !file.folders.contains(&path) {
        file.folders.push(path.clone());
        write_folders(&app, &file)?;
    }
    Ok(Some(path.to_string_lossy().into_owned()))
}

#[tauri::command]
pub async fn local_folders_remove(
    app: AppHandle,
    state: tauri::State<'_, LocalFoldersState>,
    folder: String,
) -> Result<(), String> {
    let _guard = state.lock.lock().await;
    let mut file = read_folders(&app)?;
    let target = PathBuf::from(folder);
    file.folders.retain(|f| f != &target);
    write_folders(&app, &file)
}

/// The repository, if it is inside one of the added folders.
fn allowed_repo(folders: &[PathBuf], repo: &str) -> Result<PathBuf, String> {
    let path = std::fs::canonicalize(repo).map_err(|_| "Folder not found.".to_string())?;
    if !folders.iter().any(|f| path.starts_with(f)) || !is_repo(&path) {
        return Err("Not a repository in your local folders.".into());
    }
    Ok(path)
}

/// A file path git gets: relative, inside the repository.
fn safe_relative(file: &str) -> Result<&str, String> {
    let path = Path::new(file);
    let plain = !file.is_empty()
        && path
            .components()
            .all(|c| matches!(c, Component::Normal(_) | Component::CurDir));
    if plain {
        Ok(file)
    } else {
        Err("Invalid file path.".into())
    }
}

/// Pure: the arguments for a query (after the common safety options).
fn git_args(query: &GitQuery) -> Result<Vec<String>, String> {
    let args: Vec<&str> = match query {
        GitQuery::Status => vec![
            "status",
            "--porcelain=v2",
            "--branch",
            "--show-stash",
            "--untracked-files=all",
            "-z",
        ],
        GitQuery::DiffStat => vec![
            "diff",
            "HEAD",
            "--numstat",
            "-z",
            "--no-ext-diff",
            "--no-textconv",
        ],
        GitQuery::LastCommit => vec!["log", "-1", "--format=%H%x00%s%x00%an%x00%aI"],
        GitQuery::Unpushed => vec![
            "log",
            "@{upstream}..HEAD",
            "-n",
            "50",
            "--format=%h%x00%s%x00%aI%x00",
        ],
        GitQuery::RecentBranches => vec![
            "for-each-ref",
            "--sort=-committerdate",
            "--count=8",
            "--format=%(refname:short)%00%(committerdate:iso-strict)%00%(upstream:track)%00",
            "refs/heads",
        ],
        GitQuery::UserEmail => vec!["config", "--get", "user.email"],
        GitQuery::RecentCommits { days } => {
            if !(1..=400).contains(days) {
                return Err("Invalid period.".into());
            }
            return Ok([
                "log".to_string(),
                "--all".into(),
                "--no-merges".into(),
                format!("--since={days}.days.ago"),
                "-n".into(),
                "5000".into(),
                "--format=%H%x00%aI%x00%ae%x00".into(),
            ]
            .to_vec());
        }
        GitQuery::LocalOnlyCommits => vec![
            "log",
            "--branches",
            "--not",
            "--remotes",
            "--no-merges",
            "-n",
            "500",
            "--format=%H%x00%aI%x00%ae%x00%s%x00",
        ],
        GitQuery::FileDiff { file, untracked } => {
            let file = safe_relative(file)?;
            let mut args: Vec<String> = if *untracked {
                vec![
                    "diff",
                    "--no-index",
                    "--no-color",
                    "--no-ext-diff",
                    "--no-textconv",
                    "--",
                    "/dev/null",
                ]
            } else {
                vec![
                    "diff",
                    "HEAD",
                    "--no-color",
                    "--no-ext-diff",
                    "--no-textconv",
                    "--",
                ]
            }
            .into_iter()
            .map(String::from)
            .collect();
            args.push(file.to_string());
            return Ok(args);
        }
    };
    Ok(args.into_iter().map(String::from).collect())
}

/// git from Homebrew or the system: apps started from the Dock get a short PATH.
fn git_binary() -> &'static str {
    [
        "/opt/homebrew/bin/git",
        "/usr/local/bin/git",
        "/usr/bin/git",
    ]
    .into_iter()
    .find(|p| Path::new(p).exists())
    .unwrap_or("git")
}

async fn run_git(repo: &Path, args: &[String]) -> Result<GitOutput, String> {
    let mut child = tokio::process::Command::new(git_binary())
        // Read-only and harmless in any repository: no fsmonitor hook, no
        // pager, no prompts, no index lock that would get in your way.
        .args([
            "-c",
            "core.fsmonitor=false",
            "-c",
            "core.pager=cat",
            "--no-optional-locks",
        ])
        .args(args)
        .current_dir(repo)
        .env("GIT_OPTIONAL_LOCKS", "0")
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("LC_ALL", "C")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true)
        .spawn()
        .map_err(|e| format!("Couldn't run git: {e}"))?;
    let mut stdout = child.stdout.take().ok_or("no stdout")?;
    let mut stderr = child.stderr.take().ok_or("no stderr")?;
    let work = async {
        // stderr in the background, so a full stderr pipe can't block git.
        let errors = tokio::spawn(async move {
            let mut err = Vec::new();
            let _ = (&mut stderr).take(64 * 1024).read_to_end(&mut err).await;
            err
        });
        // One byte past the limit tells that the output was cut.
        let mut out = Vec::new();
        (&mut stdout)
            .take(MAX_OUTPUT as u64 + 1)
            .read_to_end(&mut out)
            .await
            .map_err(|e| e.to_string())?;
        let truncated = out.len() > MAX_OUTPUT;
        if truncated {
            // Don't wait for git to finish writing a diff nobody reads.
            out.truncate(MAX_OUTPUT);
            let _ = child.kill().await;
        }
        let status = child.wait().await.map_err(|e| e.to_string())?;
        let err = errors.await.unwrap_or_default();
        Ok::<_, String>((out, err, status, truncated))
    };
    let (out, err, status, truncated) = tokio::time::timeout(GIT_TIMEOUT, work)
        .await
        .map_err(|_| "git took too long.".to_string())??;
    // `git diff --no-index` exits with 1 when the files differ.
    let is_diff = args.first().map(String::as_str) == Some("diff");
    Ok(GitOutput {
        ok: truncated || status.success() || (is_diff && status.code() == Some(1)),
        stdout: String::from_utf8_lossy(&out).into_owned(),
        stderr: String::from_utf8_lossy(&err).into_owned(),
        truncated,
    })
}

/// Runs one of the fixed git queries in a repository of the added folders.
#[tauri::command]
pub async fn local_git(app: AppHandle, repo: String, query: GitQuery) -> Result<GitOutput, String> {
    let folders = read_folders(&app)?.folders;
    let repo = allowed_repo(&folders, &repo)?;
    let args = git_args(&query)?;
    run_git(&repo, &args).await
}

/// Shows a repository in Finder (Explorer…) or opens a terminal there.
#[tauri::command]
pub async fn local_open(app: AppHandle, repo: String, target: OpenTarget) -> Result<(), String> {
    let folders = read_folders(&app)?.folders;
    let repo = allowed_repo(&folders, &repo)?;
    match target {
        OpenTarget::Finder => {
            use tauri_plugin_opener::OpenerExt;
            app.opener()
                .open_path(repo.to_string_lossy(), None::<&str>)
                .map_err(|e| e.to_string())
        }
        OpenTarget::Terminal => {
            #[cfg(target_os = "macos")]
            {
                std::process::Command::new("open")
                    .args(["-a", "Terminal"])
                    .arg(&repo)
                    .spawn()
                    .map(|_| ())
                    .map_err(|e| e.to_string())
            }
            #[cfg(not(target_os = "macos"))]
            {
                Err("Opening a terminal is only supported on macOS.".into())
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn file_paths_stay_inside_the_repository() {
        assert!(safe_relative("src/main.rs").is_ok());
        assert!(safe_relative("./README.md").is_ok());
        assert!(safe_relative("../secret").is_err());
        assert!(safe_relative("src/../../secret").is_err());
        assert!(safe_relative("/etc/passwd").is_err());
        assert!(safe_relative("").is_err());
    }

    #[test]
    fn file_diffs_put_the_path_after_the_separator() {
        let args = git_args(&GitQuery::FileDiff {
            file: "--output=/tmp/x".into(),
            untracked: false,
        })
        .unwrap();
        let sep = args.iter().position(|a| a == "--").unwrap();
        assert_eq!(args.last().unwrap(), "--output=/tmp/x");
        assert!(sep < args.len() - 1);
        assert!(git_args(&GitQuery::FileDiff {
            file: "../x".into(),
            untracked: true
        })
        .is_err());
    }

    #[test]
    fn periods_are_bounded() {
        assert!(git_args(&GitQuery::RecentCommits { days: 84 })
            .unwrap()
            .contains(&"--since=84.days.ago".to_string()));
        assert!(git_args(&GitQuery::RecentCommits { days: 0 }).is_err());
        assert!(git_args(&GitQuery::RecentCommits { days: 5000 }).is_err());
        let q: GitQuery = serde_json::from_str(r#"{"kind":"recent-commits","days":28}"#).unwrap();
        assert_eq!(q, GitQuery::RecentCommits { days: 28 });
    }

    #[test]
    fn queries_parse_from_the_webview_shape() {
        let q: GitQuery =
            serde_json::from_str(r#"{"kind":"file-diff","file":"a.ts","untracked":true}"#).unwrap();
        assert_eq!(
            q,
            GitQuery::FileDiff {
                file: "a.ts".into(),
                untracked: true
            }
        );
        let q: GitQuery = serde_json::from_str(r#"{"kind":"status"}"#).unwrap();
        assert_eq!(q, GitQuery::Status);
        assert!(serde_json::from_str::<GitQuery>(r#"{"kind":"push"}"#).is_err());
    }

    #[test]
    fn only_repositories_inside_added_folders_are_allowed() {
        let base = std::env::temp_dir().join(format!("pd-local-{}", std::process::id()));
        let repo = base.join("work/app");
        let other = base.join("elsewhere/app");
        std::fs::create_dir_all(repo.join(".git")).unwrap();
        std::fs::create_dir_all(other.join(".git")).unwrap();
        let work = std::fs::canonicalize(base.join("work")).unwrap();

        assert!(allowed_repo(std::slice::from_ref(&work), repo.to_str().unwrap()).is_ok());
        assert!(allowed_repo(std::slice::from_ref(&work), other.to_str().unwrap()).is_err());
        let sneaky = format!("{}/../../elsewhere/app", repo.to_str().unwrap());
        assert!(allowed_repo(std::slice::from_ref(&work), &sneaky).is_err());
        assert!(allowed_repo(std::slice::from_ref(&work), work.to_str().unwrap()).is_err());
        assert_eq!(find_repos(&work), vec![work.join("app")]);

        std::fs::remove_dir_all(&base).unwrap();
    }

    #[tokio::test(flavor = "current_thread")]
    async fn runs_git_read_only_in_a_real_repository() {
        // This source tree is a git repository.
        let repo = std::fs::canonicalize(concat!(env!("CARGO_MANIFEST_DIR"), "/../../..")).unwrap();
        let status = run_git(&repo, &git_args(&GitQuery::Status).unwrap())
            .await
            .unwrap();
        assert!(status.ok, "{}", status.stderr);
        assert!(status.stdout.starts_with("# branch.oid "));
        let last = run_git(&repo, &git_args(&GitQuery::LastCommit).unwrap())
            .await
            .unwrap();
        assert!(last.ok);
        assert_eq!(last.stdout.split('\0').count(), 4);
        let diff = run_git(
            &repo,
            &git_args(&GitQuery::FileDiff {
                file: "no-such-file".into(),
                untracked: false,
            })
            .unwrap(),
        )
        .await
        .unwrap();
        assert!(diff.ok, "{}", diff.stderr);
    }
}
