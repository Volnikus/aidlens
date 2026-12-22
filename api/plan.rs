use aidlens::plan::{PlanOutcome, PlanRequest, fetch_plan};
use aidlens::{error_response, from_another_site, http, json_response};
use http_body_util::{BodyExt, Limited};
use serde_json::Value;
use vercel_runtime::{Error, Request, Response, run, service_fn};

/// a checked letter is a few kilobytes
const MAX_BODY: usize = 64_000;

#[tokio::main]
async fn main() -> Result<(), Error> {
    run(service_fn(handler)).await
}

async fn handler(req: Request) -> Result<Response<Value>, Error> {
    if req.method() != "POST" {
        return error_response(405, "use POST");
    }
    if from_another_site(&req) {
        return error_response(403, "use AidLens from its own page");
    }
    let Ok(body) = Limited::new(req.into_body(), MAX_BODY).collect().await else {
        return error_response(413, "request is too large");
    };
    let Ok(plan) = serde_json::from_slice::<PlanRequest>(&body.to_bytes()) else {
        return error_response(400, "expected the checked letter, home_state and major");
    };
    if let Err(msg) = plan.check() {
        return error_response(400, &msg);
    }
    match fetch_plan(http(), &plan).await {
        Ok(PlanOutcome::Plan(view)) => json_response(200, view),
        Ok(PlanOutcome::Pick(pick)) => json_response(422, pick),
        Ok(PlanOutcome::Refused(reason)) => error_response(422, &reason),
        Err(e) => {
            eprintln!("plan failed: {e}");
            error_response(502, "GradBuddy couldn't make a plan right now. Try again in a minute.")
        }
    }
}
