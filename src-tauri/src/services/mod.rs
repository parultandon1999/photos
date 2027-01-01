//! Phase 3+ — Background worker orchestration, job cancellation, and indexing services.

pub mod duplicates;
pub mod indexer;
pub mod motion_photo;
pub mod video_thumb;
pub mod watcher;
pub mod window_chrome;
pub mod windows_actions;
pub mod windows_ai;
pub mod windows_integration;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

#[derive(Clone, Default)]
pub struct ScanController {
    cancel_flag: Arc<AtomicBool>,
}

impl ScanController {
    pub fn reset(&self) {
        self.cancel_flag.store(false, Ordering::Relaxed);
    }

    pub fn cancel(&self) {
        self.cancel_flag.store(true, Ordering::Relaxed);
    }

    pub fn flag(&self) -> Arc<AtomicBool> {
        Arc::clone(&self.cancel_flag)
    }
}
