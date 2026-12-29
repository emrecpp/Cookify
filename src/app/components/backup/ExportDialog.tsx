import {BackupPicker} from "@/app/components/backup/BackupPicker";
import {Button} from "@/components/ui/button";
import {Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from "@/components/ui/dialog";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {BackupData, buildExport} from "@/lib/backup";
import {packBackup} from "@/lib/backup-file";
import {backupGroups, itemIds, selectBackup} from "@/lib/backup-selection";
import {FormEvent, useMemo, useState} from "react";
import toast from "react-hot-toast";

function download(file: Uint8Array) {
    const url = URL.createObjectURL(new Blob([file], {type: "application/octet-stream"}));
    const link = document.createElement("a");
    link.href = url;
    link.download = `cookify-export-${new Date().toISOString().slice(0, 10)}.cookify`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The last step of an export. Empty means no password. */
function PasswordDialog({onExport, onBack}: { onExport: (password: string) => Promise<void>; onBack: () => void }) {
    const [password, setPassword] = useState("");
    const [repeat, setRepeat] = useState("");
    const [busy, setBusy] = useState(false);
    const mismatch = !!password && password !== repeat;

    const handleSubmit = async (event: FormEvent) => {
        event.preventDefault();
        if (mismatch || busy) return;
        setBusy(true);
        try {
            await onExport(password);
        } catch (error) {
            toast.error(`Export failed: ${(error as Error).message}`);
            setBusy(false);
        }
    };

    return (
        <Dialog open onOpenChange={(open) => !open && onBack()}>
            <DialogContent className="max-w-sm">
                <DialogHeader className="text-left">
                    <DialogTitle>Add a password?</DialogTitle>
                    <DialogDescription>
                        {password ? "If you forget it, the file can't be opened." : "Optional. Without one, anyone can read the file."}
                    </DialogDescription>
                </DialogHeader>
                <form id="export-form" className="space-y-3" onSubmit={(event) => void handleSubmit(event)}>
                    <div className="space-y-1.5">
                        <Label htmlFor="export-password">Password</Label>
                        <Input id="export-password" type="password" autoComplete="new-password" autoFocus value={password}
                               onChange={(event) => setPassword(event.target.value)}/>
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="export-password-repeat">Repeat password</Label>
                        <Input id="export-password-repeat" type="password" autoComplete="new-password" disabled={!password} value={password && repeat}
                               aria-invalid={!!repeat && mismatch} onChange={(event) => setRepeat(event.target.value)}/>
                        {/* keeps its line when empty, so the buttons stay in place */}
                        <p className="h-4 text-xs text-destructive">{repeat && mismatch && "The passwords don't match."}</p>
                    </div>
                </form>
                <DialogFooter className="flex-row justify-end gap-2">
                    <Button variant="outline" onClick={onBack}>Back</Button>
                    <Button type="submit" form="export-form" className="min-w-28" disabled={mismatch || busy}>{busy ? "Exporting…" : "Export"}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/** Asks what goes into the file, then for a password. */
export function ExportDialog({data, onClose}: { data: BackupData; onClose: () => void }) {
    const groups = useMemo(() => backupGroups(data), [data]);
    const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set(itemIds(groups)));
    const [askPassword, setAskPassword] = useState(false);

    const handleExport = async (password: string) => {
        download(await packBackup(buildExport(selectBackup(data, selected)), password));
        onClose();
    };

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="flex h-[min(600px,calc(100vh-16px))] max-w-[584px] flex-col gap-3 p-4">
                <DialogHeader className="text-left">
                    <DialogTitle>Export Cookify data</DialogTitle>
                    <DialogDescription className="sr-only">Select what goes into the file.</DialogDescription>
                </DialogHeader>
                <BackupPicker groups={groups} selected={selected} onChange={setSelected}/>
                <DialogFooter className="flex-row justify-end gap-2">
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button className="min-w-28 tabular-nums" disabled={!selected.size} onClick={() => setAskPassword(true)}>Export ({selected.size})</Button>
                </DialogFooter>
                {askPassword && <PasswordDialog onExport={handleExport} onBack={() => setAskPassword(false)}/>}
            </DialogContent>
        </Dialog>
    );
}
