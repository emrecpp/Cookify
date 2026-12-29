// The page a tab gets instead of Chrome's error page when the server of a docs page is down (see lib/offline.ts).
import {docsUrlOf} from "@/lib/offline";
import {bootstrapOffline} from "@/swagger-ui/mount";
import {standInFor} from "@/swagger-ui/page";

const docsUrl = docsUrlOf(location.search);
if (docsUrl) {
    document.title = new URL(docsUrl).host;   // with the port: several local servers are told apart by it
    standInFor(docsUrl);
    void bootstrapOffline();
}
