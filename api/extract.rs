use aidlens::read::{ReadError, check_pages, extract};
use aidlens::{error_response as reply, from_another_site, http, json_response};
use http_body_util::{BodyExt, Limited};
use serde::Deserialize;
use serde_json::{Value, json};
use vercel_runtime::{Error, Request, Response, run, service_fn};

/// Vercel refuses request bodies over 4.5 MB anyway
const MAX_BODY: usize = 4_500_000;

#[derive(Deserialize)]
struct Upload {
    pages: Vec<String>,
}

#[tokio::main]
async fn main() -> Result<(), Error> {
    run(service_fn(handler)).await
}

async fn handler(req: Request) -> Result<Response<Value>, Error> {
    if req.method() != "POST" {
        return reply(405, "use POST");
    }
    if from_another_site(&req) {
        return reply(403, "use AidLens from its own page");
    }
    let Ok(body) = Limited::new(req.into_body(), MAX_BODY).collect().await else {
        return reply(413, "upload is too large");
    };
    let Ok(upload) = serde_json::from_slice::<Upload>(&body.to_bytes()) else {
        return reply(400, "expected JSON like {\"pages\": [\"data:image/png;base64,...\"]}");
    };
    if let Err(msg) = check_pages(&upload.pages) {
        return reply(400, &msg);
    }
    let result = match std::env::var("XAI_API_KEY") {
        Ok(key) if !key.trim().is_empty() => extract(http(), key.trim(), &upload.pages).await,
        _ => Err(ReadError::Off),
    };
    match result {
        Ok(letter) => json_response(200, json!(letter)),
        Err(e) => {
            eprintln!("extract failed: {e:?}");
            let (status, message) = e.reply();
            reply(status, message)
        }
    }
}
