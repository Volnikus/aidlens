use aidlens::{check_pages, extract};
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
    let Ok(body) = Limited::new(req.into_body(), MAX_BODY).collect().await else {
        return reply(413, "upload is too large");
    };
    let Ok(upload) = serde_json::from_slice::<Upload>(&body.to_bytes()) else {
        return reply(400, "expected JSON like {\"pages\": [\"data:image/png;base64,...\"]}");
    };
    if let Err(msg) = check_pages(&upload.pages) {
        return reply(400, &msg);
    }
    let Some(key) = std::env::var("XAI_API_KEY").ok().filter(|k| !k.is_empty()) else {
        return reply(503, "AI reading is not set up yet. Try a sample letter or enter yours by hand.");
    };
    match extract(&reqwest::Client::new(), &key, &upload.pages).await {
        Ok(letter) if letter.college_name.is_empty() && letter.aid.is_empty() => {
            reply(422, "This doesn't look like a financial aid letter.")
        }
        Ok(letter) => json_response(200, json!(letter)),
        Err(e) => {
            eprintln!("extract failed: {e}");
            reply(502, "Couldn't read the letter. Try a clearer photo or enter it by hand.")
        }
    }
}

fn reply(status: u16, error: &str) -> Result<Response<Value>, Error> {
    json_response(status, json!({ "error": error }))
}

fn json_response(status: u16, body: Value) -> Result<Response<Value>, Error> {
    Ok(Response::builder()
        .status(status)
        .header("content-type", "application/json")
        .body(body)?)
}
