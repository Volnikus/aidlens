use serde_json::{Value, json};
use vercel_runtime::{Error, Request, run, service_fn};

#[tokio::main]
async fn main() -> Result<(), Error> {
    run(service_fn(handler)).await
}

// reports whether the Grok key is configured, never the key itself
async fn handler(_req: Request) -> Result<Value, Error> {
    let grok_key_set = std::env::var("XAI_API_KEY").is_ok_and(|k| !k.is_empty());
    Ok(json!({ "ok": true, "grok_key_set": grok_key_set }))
}
