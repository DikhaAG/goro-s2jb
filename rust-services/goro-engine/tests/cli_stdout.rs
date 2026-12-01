//! The Next.js CLI fallback parses the engine's whole stdout as one JSON document,
//! so logs must never land on stdout.

use std::process::Command;

#[test]
fn cli_mode_writes_only_json_to_stdout() {
    let output = Command::new(env!("CARGO_BIN_EXE_goro-engine"))
        .args(["--image", "/nonexistent/evidence.jpg", "--expected-name", "x"])
        .env_remove("RUST_LOG")
        .output()
        .expect("failed to run goro-engine");

    let stdout = String::from_utf8(output.stdout).expect("stdout is not UTF-8");
    let parsed: serde_json::Value = serde_json::from_str(stdout.trim())
        .unwrap_or_else(|e| panic!("stdout is not pure JSON ({e}):\n{stdout}"));
    assert!(parsed.get("success").is_some());
}
