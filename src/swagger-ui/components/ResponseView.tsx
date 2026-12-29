import {useMemo, useRef, useState} from "react";
import {CircleAlert, CircleCheck, Copy, CornerUpRight, KeyRound, ServerCrash, WifiOff, X} from "lucide-react";
import {actions, apiStore, notify, SentResponse} from "../state";
import {useStore} from "../store";
import {useSpec} from "../context";
import {prettyBody} from "../pretty";
import {documentedResponse, ResponseInfo, schemaLookups} from "../openapi";
import {findTokenInResponse, formatBytes, tokenInfo} from "../request";
import {rememberLogin} from "../session";
import {copyText} from "../clipboard";
import {SECONDS_STEP, timeAgo, useTick} from "../time";
import {CodeTools, IconLabel, JsonCode, JsonCodeHandle} from "./JsonCode";
import {useDelayed, WaitingResponse} from "./SnakeLoader";

export function statusClass(status: number): string {
    if (!status) return "is-err";
    if (status < 300) return "is-ok";
    if (status < 400) return "is-info";
    return "is-err";
}

/** Status glyph: success, redirect, client error, server error, or no response at all (network / CORS). */
export function StatusIcon({status, size = 15}: { status: number; size?: number }) {
    const Icon = !status ? WifiOff : status < 300 ? CircleCheck : status < 400 ? CornerUpRight : status < 500 ? CircleAlert : ServerCrash;
    return <Icon size={size} strokeWidth={2.25} className="cf-status-icon"/>;
}

/** When the response arrived: "29 Dec 2026, 13:05:12 (05 sec ago)", kept current while it is on screen. */
function ReceivedAt({at}: { at: number }) {
    const age = Date.now() - at;
    useTick(age < 60_000 ? SECONDS_STEP * 1000 : 30_000);
    const date = new Date(at);
    const text = `${date.toLocaleString([], {dateStyle: "medium", timeStyle: "medium"})} (${timeAgo(age)})`;
    return <time className="cf-metric" dateTime={date.toISOString()} title={`Arrived ${text}`}>{text}</time>;
}

/** Below a login response: signs in with the token it contains. */
function FoundToken({opKey, bodyText, token}: { opKey: string; bodyText?: string; token: string }) {
    const {spec} = useSpec();
    const inUse = useStore(apiStore, (s) => s.token === token);
    const {name, expiry} = tokenInfo(token);
    const apply = () => {
        const login = rememberLogin(spec, opKey, bodyText, token);
        actions.setToken(token, login?.label ?? name);
        notify(login ? "Signed in. This login is remembered and replayed when the token expires." : "Token applied to secured endpoints", "ok");
    };
    return (
        <div className="cf-found-token">
            {inUse ? <CircleCheck size={16}/> : <KeyRound size={16}/>}
            <b>{inUse ? "Signed in with this token" : "This response has a token"}</b>
            <span className="cf-found-token-who">{[name !== "token" && name, expiry].filter(Boolean).join(" · ")}</span>
            <span className="cf-flex"/>
            {!inUse && <button className="cf-btn" title="Use the token from this response for all secured endpoints" onClick={apply}>Use token</button>}
        </div>
    );
}

const SNAKE_DELAY = 250;

export function ResponseView({opKey, response, responses, loading}: {
    opKey: string; response: SentResponse; responses: ResponseInfo[]; loading?: boolean;
}) {
    const {spec} = useSpec();
    // the response documented for this status, so its fields show their types like the request body's
    const schema = useMemo(() => schemaLookups(spec.raw, documentedResponse(responses, response.status)?.schema), [spec.raw, responses, response.status]);
    const [tab, setTab] = useState<"body" | "headers">("body");
    const code = useRef<JsonCodeHandle>(null);
    const pretty = useMemo(() => prettyBody(response.bodyText ?? "", response.contentType), [response.bodyText, response.contentType]);
    const token = useMemo(() => findTokenInResponse(response.bodyText), [response.bodyText]);
    const isImage = /^image\//i.test(response.contentType);
    // A slow request swaps the old body for the snake, so the previous answer is not mistaken for the new one.
    const waiting = useDelayed(!!loading, SNAKE_DELAY);
    if (waiting) return <WaitingResponse waited={SNAKE_DELAY}/>;

    return (
        <div className="cf-response">
            <div className="cf-response-bar">
                <span className={`cf-status is-lg ${statusClass(response.status)}`}>
                    <StatusIcon status={response.status}/>
                    {response.status || "Error"}{response.statusText ? ` ${response.statusText}` : ""}
                </span>
                <span className="cf-metric">{response.ms} ms</span>
                <span className="cf-metric">{formatBytes(response.size)}</span>
                <ReceivedAt at={response.at + response.ms}/>
                {loading && <span className="cf-metric">Sending…</span>}
                <span className="cf-flex"/>
                {response.bodyText !== undefined && (
                    <button className="cf-text-btn" title="Copy the response body" onClick={async () => {
                        if (await copyText(response.bodyText ?? "")) notify("Response copied", "ok");
                    }}>
                        <IconLabel icon={<Copy size={12}/>}>Copy</IconLabel>
                    </button>
                )}
                <button className="cf-text-btn is-danger" title="Clear the response" onClick={() => actions.setResponse(opKey, undefined)}>
                    <IconLabel icon={<X size={13}/>}>Clear</IconLabel>
                </button>
            </div>
            <div className="cf-response-tools">
                <div className="cf-seg">
                    <button className={tab === "body" ? "is-on" : ""} onClick={() => setTab("body")}>Body</button>
                    <button className={tab === "headers" ? "is-on" : ""} onClick={() => setTab("headers")}>Headers ({response.headers.length})</button>
                </div>
                <span className="cf-flex"/>
                {tab === "body" && !response.error && !response.blobUrl && pretty.text && <CodeTools code={code} foldable={pretty.isJson}/>}
            </div>
            {response.error && <div className="cf-error">{response.error}</div>}
            {tab === "body" && !response.error && (
                response.blobUrl ? (
                    <div className="cf-blob">
                        {isImage && <img src={response.blobUrl} alt="response"/>}
                        <a className="cf-btn" href={response.blobUrl} download>Download {response.contentType}</a>
                    </div>
                ) : (
                    pretty.text
                        ? <JsonCode ref={code} value={pretty.text} language={pretty.isJson ? "json" : "text"} readOnly lineNumbers fill externalTools
                                    error={response.status >= 400} schema={schema}/>
                        : <div className="cf-placeholder">(empty body)</div>
                )
            )}
            {tab === "headers" && (
                <div className="cf-kv">
                    {response.headers.map(([k, v]) => (
                        <div key={k} className="cf-kv-row">
                            <span>{k}</span>
                            <span>{v}</span>
                            <button className="cf-kv-copy" title={`Copy the value of ${k}`} onClick={async () => {
                                if (await copyText(v)) notify(`Copied ${k}`, "ok");
                            }}>
                                <Copy size={12}/>
                            </button>
                        </div>
                    ))}
                </div>
            )}
            {token && <FoundToken opKey={opKey} bodyText={response.bodyText} token={token}/>}
        </div>
    );
}
