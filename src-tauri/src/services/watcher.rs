use crate::database::Database;
use crate::image_engine::formats::is_known_image_extension;
use crate::services::indexer::scan_folder;
use crate::services::ScanController;
use notify::{Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use std::path::PathBuf;
use std::sync::mpsc;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use tauri::AppHandle;

const DEBOUNCE_WINDOW: Duration = Duration::from_millis(1200);

/// Manages live recursive filesystem watching across all connected library folders.
/// Changes are debounced and trigger an incremental SQLite rescan off the UI thread.
pub struct FolderWatcher {
    watcher: Mutex<Option<RecommendedWatcher>>,
    watched_paths: Mutex<Vec<PathBuf>>,
    notify_tx: mpsc::Sender<()>,
}

impl FolderWatcher {
    pub fn start(app: AppHandle, db: Arc<Database>, scan_controller: ScanController) -> Arc<Self> {
        let (tx, rx) = mpsc::channel::<()>();
        let fw = Arc::new(Self {
            watcher: Mutex::new(None),
            watched_paths: Mutex::new(Vec::new()),
            notify_tx: tx,
        });

        // Debounce worker thread
        let db_bg = Arc::clone(&db);
        let app_bg = app.clone();
        let ctrl_bg = scan_controller.clone();
        thread::spawn(move || {
            let mut dirty_since: Option<Instant> = None;
            loop {
                let wait = if dirty_since.is_some() {
                    Duration::from_millis(300)
                } else {
                    Duration::from_secs(60)
                };

                match rx.recv_timeout(wait) {
                    Ok(()) => {
                        dirty_since = Some(Instant::now());
                    }
                    Err(mpsc::RecvTimeoutError::Timeout) => {
                        if let Some(since) = dirty_since {
                            if since.elapsed() >= DEBOUNCE_WINDOW {
                                dirty_since = None;
                                if let Ok(folders) = db_bg.list_folders() {
                                    ctrl_bg.reset();
                                    let cancel = ctrl_bg.flag();
                                    for folder in folders {
                                        if cancel.load(std::sync::atomic::Ordering::Relaxed) {
                                            break;
                                        }
                                        let _ = scan_folder(
                                            &app_bg,
                                            &db_bg,
                                            folder.id,
                                            &PathBuf::from(&folder.path),
                                            &folder.label,
                                            &cancel,
                                        );
                                    }
                                }
                            }
                        }
                    }
                    Err(mpsc::RecvTimeoutError::Disconnected) => break,
                }
            }
        });

        // Attach initial watcher
        fw.sync_folders(&db);
        fw
    }

    pub fn sync_folders(&self, db: &Database) {
        let Ok(folders) = db.list_folders() else {
            return;
        };

        let tx_event = self.notify_tx.clone();
        let watcher_res = notify::recommended_watcher(move |res: Result<Event, notify::Error>| {
            let Ok(event) = res else { return };
            let relevant = matches!(
                event.kind,
                EventKind::Create(_) | EventKind::Remove(_) | EventKind::Modify(_)
            );
            if !relevant {
                return;
            }
            let touches_image = event.paths.iter().any(|p| {
                p.extension()
                    .and_then(|e| e.to_str())
                    .map(is_known_image_extension)
                    .unwrap_or(true)
            });
            if touches_image {
                let _ = tx_event.send(());
            }
        });

        let Ok(mut new_watcher) = watcher_res else {
            return;
        };

        let mut active_paths = Vec::new();
        for folder in folders {
            let path = PathBuf::from(&folder.path);
            if path.exists() && path.is_dir() && new_watcher.watch(&path, RecursiveMode::Recursive).is_ok() {
                active_paths.push(path);
            }
        }

        if let Ok(mut guard) = self.watcher.lock() {
            *guard = Some(new_watcher);
        }
        if let Ok(mut pguard) = self.watched_paths.lock() {
            *pguard = active_paths;
        }
    }
}
