import {useState} from "react";
// inlined like in App.tsx: the view has no file of the extension to load
import logoUrl from "../../../public/icon/16.png?inline";

interface Texts {
    title: string;
    refused: string;
    timedOut: string;
    notFound: string;
    noAnswer: string;
    try: string;
    checkConnection: string;
    checkProxy: string;
    reload: string;
    open: string;
    openTitle: (savedOn: string) => string;
    showDetails: string;
    hideDetails: string;
    details: [title: string, text: string][];
}

// Worded like Chrome's own page, in the language of the browser.
const EN: Texts = {
    title: "This site can’t be reached",
    refused: "refused to connect.",
    timedOut: "took too long to respond.",
    notFound: "could not be found.",
    noAnswer: "didn’t respond.",
    try: "Try:",
    checkConnection: "Checking the connection",
    checkProxy: "Checking the proxy and the firewall",
    reload: "Reload",
    open: "Open in Cookify",
    openTitle: (savedOn) => `Browse this API and prepare requests with the definition saved on ${savedOn}`,
    showDetails: "Details",
    hideDetails: "Hide details",
    details: [
        ["Check your Internet connection", "Check any cables and reboot any routers, modems, or other network devices you may be using."],
        ["Allow Chrome to access the network in your firewall or antivirus settings.", "If it is already listed as a program allowed to access the network, try removing it from the list and adding it again."],
        ["If you use a proxy server…", "Check the proxy settings of your computer, or turn the proxy off if you don’t need one."],
    ],
};

const TR: Texts = {
    title: "Bu siteye ulaşılamıyor",
    refused: "bağlanmayı reddetti.",
    timedOut: "çok uzun sürede yanıt verdi.",
    notFound: "bulunamadı.",
    noAnswer: "yanıt vermedi.",
    try: "Aşağıdakileri deneyin:",
    checkConnection: "Bağlantınızı kontrol etme",
    checkProxy: "Proxy'yi ve güvenlik duvarını kontrol etme",
    reload: "Yeniden Yükle",
    open: "Cookify ile aç",
    openTitle: (savedOn) => `Bu API'yi ${savedOn} tarihinde kaydedilen tanımıyla gez, istekleri hazırla`,
    showDetails: "Ayrıntılar",
    hideDetails: "Ayrıntıları gizle",
    details: [
        ["İnternet bağlantınızı kontrol edin", "Kabloları kontrol edin ve kullandığınız yönlendiricileri, modemleri veya diğer ağ cihazlarını yeniden başlatın."],
        ["Güvenlik duvarınızın veya virüsten korunma programınızın ayarlarından, Chrome'un ağa erişmesine izin verin.", "Ağa erişmesine izin verilmiş bir program olarak zaten listeleniyorsa, listeden kaldırıp tekrar eklemeyi deneyin."],
        ["Proxy sunucu kullanıyorsanız…", "Bilgisayarınızın proxy ayarlarını kontrol edin veya ihtiyacınız yoksa proxy'yi kapatın."],
    ],
};

const texts = (): Texts => (chrome.i18n.getUILanguage().startsWith("tr") ? TR : EN);

function reason(t: Texts, error: string): string {
    if (error === "ERR_CONNECTION_REFUSED") return t.refused;
    if (error.endsWith("TIMED_OUT")) return t.timedOut;
    if (error === "ERR_NAME_NOT_RESOLVED") return t.notFound;
    return t.noAnswer;
}

/**
 * Looks like Chrome's own "This site can't be reached" page (measured there, light and dark), which extensions can't
 * add anything to, with one more button: open the API in Cookify.
 */
export function ErrorPage({host, error, savedOn, onOpen}: { host: string; error: string; savedOn?: string; onOpen?: () => void }) {
    const [details, setDetails] = useState(false);
    const t = texts();
    return (
        <div className="cf-error-page">
            <main>
                <svg className="cf-error-icon" viewBox="0 0 72 72" shapeRendering="crispEdges" aria-hidden><path d="M0 30h27v3h-27zM0 33h3v39h-3zM18 33h3v12h-3zM27 33h3v3h-3zM30 36h3v36h-3zM9 39h3v6h-3zM21 42h9v3h-9zM12 57h10v3h-10zM9 60h3v3h-3zM22 60h3v3h-3zM3 69h27v3h-27z"/></svg>
                <h1>{t.title}</h1>
                <p><strong>{host}</strong> {reason(t, error)}</p>
                <p className="is-list">{t.try}</p>
                <ul>
                    <li>{t.checkConnection}</li>
                    <li><button className="is-link" onClick={() => setDetails(true)}>{t.checkProxy}</button></li>
                </ul>
                <div className="cf-error-code">{error}</div>
                <div className="cf-error-buttons">
                    <button className="is-blue" onClick={() => location.reload()}>{t.reload}</button>
                    {savedOn && <button title={t.openTitle(savedOn)} onClick={onOpen}><img src={logoUrl} alt=""/>{t.open}</button>}
                    <button className="is-details" aria-expanded={details} onClick={() => setDetails(!details)}>{details ? t.hideDetails : t.showDetails}</button>
                </div>
                {details && t.details.map(([title, text]) => (
                    <div key={title} className="cf-error-detail"><b>{title}</b><span>{text}</span></div>
                ))}
            </main>
        </div>
    );
}
