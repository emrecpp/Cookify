import {useMemo, useRef, useState} from "react";
import {useSpec} from "../context";
import {mainResponse, ResponseInfo, sampleFromSchema, schemaLookups} from "../openapi";
import {CodeTools, JsonCode, JsonCodeHandle} from "./JsonCode";
import {statusClass, StatusIcon} from "./ResponseView";
import {SchemaView} from "./SchemaView";
import {TypeHint} from "./TypeInfo";

/** 200 for "200" and "2XX"; 0 for "default". */
const statusFamily = (status: string) => Number(status[0]) * 100 || 0;
const toneOf = (status: string) => (statusFamily(status) ? statusClass(statusFamily(status)) : "is-info");

/**
 * The documented responses, one at a time. Laid out like ResponseView (status line, tools, code box with line
 * numbers), so switching between Response and Documented moves nothing.
 */
export function DocumentedResponses({responses}: { responses: ResponseInfo[] }) {
    const {spec} = useSpec();
    const [status, setStatus] = useState<string>();
    const [mode, setMode] = useState<"example" | "schema">("schema");
    const code = useRef<JsonCodeHandle>(null);
    const response = responses.find((r) => r.status === status) ?? mainResponse(responses);
    const example = useMemo(() => {
        if (!response.schema) return "";
        const value = response.example !== undefined ? response.example : sampleFromSchema(spec.raw, response.schema);
        return JSON.stringify(value, null, 2);
    }, [response, spec.raw]);
    const schema = useMemo(() => schemaLookups(spec.raw, response.schema), [response.schema, spec.raw]);
    const tone = toneOf(response.status);

    return (
        <div className="cf-response">
            <div className="cf-response-bar">
                {responses.length > 1 ? (
                    <div className="cf-seg is-status" role="tablist" aria-label="Documented responses">
                        {responses.map((r) => (
                            <button key={r.status} role="tab" aria-selected={r === response} className={r === response ? "is-on" : ""} title={r.description} onClick={() => setStatus(r.status)}>
                                <span className={`cf-status ${toneOf(r.status)}`}>{r.status}</span>
                            </button>
                        ))}
                    </div>
                ) : (
                    <span className={`cf-status is-lg ${tone}`}>
                        {statusFamily(response.status) > 0 && <StatusIcon status={statusFamily(response.status)}/>}
                        {response.status}
                    </span>
                )}
                <span className={`cf-doc-desc ${tone}`} title={response.description}>{response.description}</span>
                {response.schema && <TypeHint spec={spec.raw} schema={response.schema} className="cf-doc-type"/>}
            </div>
            {response.schema ? (
                <>
                    <div className="cf-response-tools">
                        <div className="cf-seg">
                            <button className={mode === "example" ? "is-on" : ""} onClick={() => setMode("example")}>Example</button>
                            <button className={mode === "schema" ? "is-on" : ""} onClick={() => setMode("schema")}>Schema</button>
                        </div>
                        <span className="cf-flex"/>
                        {mode === "example" && <CodeTools code={code}/>}
                    </div>
                    {mode === "example"
                        ? <JsonCode key={response.status} ref={code} value={example} readOnly lineNumbers fill externalTools schema={schema}/>
                        : <SchemaView key={response.status} spec={spec.raw} schema={response.schema}/>}
                </>
            ) : (
                <div className="cf-placeholder is-row">This response has no body.</div>
            )}
        </div>
    );
}
