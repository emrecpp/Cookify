import {Lock, LockOpen} from "lucide-react";
import {tokenInfo, tokenNames} from "../request";
import {apiStore} from "../state";
import {useStore} from "../store";
import {useTick} from "../time";
import {openAuthDialog} from "./AuthDialog";

/**
 * Who the requests are sent as, in the header of every page: quiet while all is well, tinted when the token is about
 * to expire or missing for the open endpoint. A click opens the token dialog.
 */
export function SessionButton({required}: { required: boolean }) {
    const token = useStore(apiStore, (s) => s.token);
    const label = useStore(apiStore, (s) => s.tokenLabel);
    useTick(token ? 30_000 : null);   // the remaining time of the token

    const info = token ? tokenInfo(token, label) : null;
    const pressing = info?.state === "expired" || info?.state === "expiring";
    const tone = info ? (info.state === "expired" ? "err" : pressing ? "warn" : "ok") : required ? "warn" : "none";
    const names = info && tokenNames(info.name, label);
    const title = names ? `Requests are sent as ${names.alias}${names.owner ? ` (${names.owner})` : ""}` : required ? "This endpoint needs a token" : "Choose a token";
    return (
        <button className={`cf-auth-flag is-${tone}`} title={`${title}. Click to ${info ? "switch or log out" : "sign in"}.`} onClick={() => openAuthDialog()}>
            {info ? <Lock size={13} strokeWidth={2.25}/> : <LockOpen size={13} strokeWidth={2.25}/>}
            <span className="cf-auth-alias">{names?.alias ?? "Not signed in"}</span>
            {names?.owner && <span className="cf-auth-owner">{names.owner}</span>}
            {pressing && <span className="cf-auth-exp">{info?.expiry}</span>}
        </button>
    );
}
