use crate::database::models::MediaItem;
use crate::image_engine::decoder::DecoderRegistry;
use crate::image_engine::formats::detect_format;
use image::imageops::FilterType;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::fs::File;
use std::io::Read;
use std::path::Path;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DuplicateGroup {
    pub kind: String, // "exact" | "similar"
    pub signature: String,
    pub items: Vec<MediaItem>,
}

/// Fast exact SHA-256 content hash, computed only for files that share the same byte size.
pub fn find_exact_duplicates(items: &[MediaItem]) -> Vec<DuplicateGroup> {
    let mut by_size: HashMap<i64, Vec<&MediaItem>> = HashMap::new();
    for item in items {
        if item.size_bytes > 0 {
            by_size.entry(item.size_bytes).or_default().push(item);
        }
    }

    let mut groups = Vec::new();
    for (_size, bucket) in by_size {
        if bucket.len() < 2 {
            continue;
        }
        let mut by_hash: HashMap<String, Vec<MediaItem>> = HashMap::new();
        for item in bucket {
            if let Ok(hash) = sha256_file(Path::new(&item.path)) {
                by_hash.entry(hash).or_default().push(item.clone());
            }
        }
        for (hash, dupes) in by_hash {
            if dupes.len() >= 2 {
                groups.push(DuplicateGroup {
                    kind: "exact".to_string(),
                    signature: hash[..12].to_string(),
                    items: dupes,
                });
            }
        }
    }

    groups
}

/// Compute a 64-bit difference hash (dHash) from a 9x8 grayscale downsample.
pub fn compute_dhash(path: &Path) -> Option<u64> {
    let detected = detect_format(path).ok()?;
    let registry = DecoderRegistry::default();
    let img = registry.decode(path, &detected, Some(64)).ok()?;
    let gray = img.resize_exact(9, 8, FilterType::Triangle).to_luma8();

    let mut hash = 0u64;
    let mut bit = 0u32;
    for y in 0..8 {
        for x in 0..8 {
            let left = gray.get_pixel(x, y).0[0];
            let right = gray.get_pixel(x + 1, y).0[0];
            if left > right {
                hash |= 1u64 << bit;
            }
            bit += 1;
        }
    }
    Some(hash)
}

pub fn find_similar_images(items: &[MediaItem], max_hamming: u32) -> Vec<DuplicateGroup> {
    let supported: Vec<&MediaItem> = items
        .iter()
        .filter(|i| i.support_status == "supported")
        .take(600) // Bounded for responsive scan
        .collect();

    let hashed: Vec<(&MediaItem, u64)> = supported
        .into_iter()
        .filter_map(|item| compute_dhash(Path::new(&item.path)).map(|h| (item, h)))
        .collect();

    let mut visited = vec![false; hashed.len()];
    let mut groups = Vec::new();

    for i in 0..hashed.len() {
        if visited[i] {
            continue;
        }
        visited[i] = true;
        let mut cluster = vec![hashed[i].0.clone()];
        let h_i = hashed[i].1;

        for j in (i + 1)..hashed.len() {
            if visited[j] {
                continue;
            }
            let h_j = hashed[j].1;
            if (h_i ^ h_j).count_ones() <= max_hamming {
                visited[j] = true;
                cluster.push(hashed[j].0.clone());
            }
        }

        if cluster.len() >= 2 {
            groups.push(DuplicateGroup {
                kind: "similar".to_string(),
                signature: format!("{h_i:016x}"),
                items: cluster,
            });
        }
    }

    groups
}

fn sha256_file(path: &Path) -> Result<String, std::io::Error> {
    let mut file = File::open(path)?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 64 * 1024];
    loop {
        let n = file.read(&mut buf)?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    let digest = hasher.finalize();
    let mut hex = String::with_capacity(64);
    for b in digest {
        use std::fmt::Write;
        let _ = write!(&mut hex, "{b:02x}");
    }
    Ok(hex)
}
