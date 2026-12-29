import {useMemo, useState} from "react";
import {useSpec} from "../context";
import {oauthPasswordLogin} from "../request";
import {notify} from "../state";

/** Username and password of an API with an OAuth2 password flow; nothing for other APIs. */
export function OAuthLogin({onLogin}: { onLogin: (token: string, username: string) => void }) {
    const {spec} = useSpec();
    const tokenUrl = useMemo(() => {
        for (const scheme of Object.values(spec.securitySchemes)) {
            const url = scheme?.flows?.password?.tokenUrl ?? (scheme?.type === "oauth2" && scheme?.flow === "password" ? scheme.tokenUrl : undefined);
            if (url) return new URL(url, spec.servers[0] + "/").href;
        }
        return null;
    }, [spec]);
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [busy, setBusy] = useState(false);
    if (!tokenUrl) return null;

    const login = async () => {
        setBusy(true);
        try {
            onLogin(await oauthPasswordLogin(tokenUrl, username, password), username);
        } catch (error) {
            notify((error as Error).message, "err");
        } finally {
            setBusy(false);
        }
    };
    return (
        <div className="cf-login">
            <input className="cf-input" placeholder="Username" value={username} onChange={(e) => setUsername(e.target.value)}/>
            <input className="cf-input" placeholder="Password" type="password" value={password}
                   onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && username && void login()}/>
            <button className="cf-btn" onClick={() => void login()} disabled={busy || !username}>{busy ? "Logging in…" : "Log in"}</button>
        </div>
    );
}
