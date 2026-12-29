import {CloudOff, ServerCog} from "lucide-react";
import {useEffect, useState} from "react";
import {errorOf} from "@/lib/offline";
import {hostOf, isReachable} from "../apis";
import {pageLocation} from "../page";
import {flushApiState} from "../state";
import {ErrorPage} from "./ErrorPage";

const CHECK_EVERY_MS = 4000;
/** Between the server answering and the live page opening: long enough to see why the page changes. */
const OPEN_AFTER_SECONDS = 3;

/** Whether the server of the docs page answers again: checked every few seconds while the tab is in front. */
function useServerBack(): boolean {
    const [back, setBack] = useState(false);
    useEffect(() => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        let stopped = false;
        const check = async () => {
            const up = !document.hidden && await isReachable(pageLocation().href);
            if (stopped) return;
            setBack((was) => (document.hidden ? was : up));
            timer = setTimeout(() => void check(), CHECK_EVERY_MS);
        };
        void check();
        return () => {
            stopped = true;
            clearTimeout(timer);
        };
    }, []);
    return back;
}

/** Leaves the offline page for the real one. Tabs, drafts and the token are the same there. */
async function openLivePage() {
    await flushApiState();
    location.replace(pageLocation().href);
}

const savedOn = (at: number) => new Date(at).toLocaleString([], {dateStyle: "medium", timeStyle: "short"});

/** Instead of Chrome's error page, and just like it: with a button that opens the view. The docs page opens by itself once it can. */
export function OfflineOffer({savedAt, onOpen}: { savedAt?: number; onOpen?: () => void }) {
    const back = useServerBack();
    useEffect(() => {
        if (back) void openLivePage();
    }, [back]);
    return <ErrorPage host={pageLocation().hostname} error={errorOf(location.search)} savedOn={savedAt ? savedOn(savedAt) : undefined} onOpen={onOpen}/>;
}

/** Counts down to the live page, which then opens by itself. Unmounted (and so called off) if the server goes away again. */
function OpeningLive() {
    const [seconds, setSeconds] = useState(OPEN_AFTER_SECONDS);
    useEffect(() => {
        if (seconds === 0) {
            void openLivePage();
            return;
        }
        const timer = setTimeout(() => setSeconds(seconds - 1), 1000);
        return () => clearTimeout(timer);
    }, [seconds]);
    return (
        <>
            <span>Opening the live page in {seconds} sec. Your tabs and drafts come along.</span>
            <button className="cf-btn" onClick={() => void openLivePage()}>Open now</button>
        </>
    );
}

/** Above the view while it stands in for the docs page. */
export function OfflineBar({savedAt}: { savedAt: number }) {
    const back = useServerBack();
    const host = hostOf(pageLocation().href);
    return (
        <div className={`cf-offline ${back ? "is-back" : ""}`} role="status">
            {back ? <ServerCog size={14}/> : <CloudOff size={14}/>}
            <b>{back ? `${host} is back` : `${host} is not responding`}</b>
            {back ? <OpeningLive/> : <span>Showing the API definition saved on {savedOn(savedAt)}. Requests will fail until the server runs.</span>}
        </div>
    );
}
