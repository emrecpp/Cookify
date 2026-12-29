import {BackupPicker} from "@/app/components/backup/BackupPicker";
import {Button} from "@/components/ui/button";
import {Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from "@/components/ui/dialog";
import {BackupData, ImportedFile, ImportMode} from "@/lib/backup";
import {backupGroups, itemIds, selectBackup} from "@/lib/backup-selection";
import {ImportChoice, ImportChoices, ImportPlan, itemsToMerge, selectedConflicts} from "@/lib/import-plan";
import {cn} from "@/lib/utils";
import {useMemo, useState} from "react";

const MODES: { mode: ImportMode; title: string; description: string }[] = [
    {mode: "merge", title: "Merge", description: "Keep my data and add from the file"},
    {mode: "replace", title: "Replace", description: "Delete my data, then take the file's"},
];

interface ImportDialogProps {
    file: ImportedFile;
    plan: ImportPlan;
    onImport: (data: BackupData, mode: ImportMode) => void;
    onClose: () => void;
}

/** What to take from a file, and for a merge which version to keep of the items that are here in another version. */
export function ImportDialog({file, plan, onImport, onClose}: ImportDialogProps) {
    const groups = useMemo(() => backupGroups(file.snapshot), [file]);
    const [mode, setMode] = useState<ImportMode>("merge");
    const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set(itemIds(groups)));
    const [choices, setChoices] = useState<ImportChoices>({});

    const merging = mode === "merge";
    const conflicts = selectedConflicts(plan, selected);
    const undecided = merging ? conflicts.filter((id) => !choices[id]).length : 0;
    const taken = merging ? itemsToMerge(plan, selected, choices) : selected;
    const replaced = groups.filter((group) => group.items.some((item) => selected.has(item.id))).map((group) => group.label);

    const chooseAll = (choice: ImportChoice) => setChoices({...choices, ...Object.fromEntries(conflicts.map((id) => [id, choice]))});

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="flex h-[min(600px,calc(100vh-16px))] max-w-[584px] flex-col gap-3 p-4">
                <DialogHeader className="text-left">
                    <DialogTitle>Import Cookify data</DialogTitle>
                    <DialogDescription className={file.hasSecrets ? "sr-only" : undefined}>
                        {file.hasSecrets ? "Select what to take from the file." : "This file was exported without tokens, cookie values and saved logins."}
                    </DialogDescription>
                </DialogHeader>
                <div role="radiogroup" aria-label="How to import" className="grid grid-cols-2 gap-2">
                    {MODES.map((option) => (
                        <button key={option.mode} type="button" role="radio" aria-checked={mode === option.mode} onClick={() => setMode(option.mode)}
                                className={cn("rounded-md border px-3 py-2 text-left hover:bg-accent", mode === option.mode ? "border-primary bg-accent" : "border-input")}>
                            <span className="block text-sm font-medium">{option.title}</span>
                            <span className="block text-xs text-muted-foreground">{option.description}</span>
                        </button>
                    ))}
                </div>
                {/* always there, so the list below stays in place whatever is ticked */}
                <div className="flex min-h-8 shrink-0 items-center gap-2 text-xs">
                    {merging && conflicts.length > 0 && (
                        <>
                            <span className="mr-auto text-amber-700 dark:text-amber-300">
                                {conflicts.length} {conflicts.length === 1 ? "item is" : "items are"} different in the file. Choose which to keep.
                            </span>
                            <Button variant="outline" size="sm" className="h-7 px-2" onClick={() => chooseAll("mine")}>Keep all mine</Button>
                            <Button variant="outline" size="sm" className="h-7 px-2" onClick={() => chooseAll("file")}>Use all from file</Button>
                        </>
                    )}
                    {merging && !conflicts.length && <p className="text-muted-foreground">Nothing you ticked conflicts with your data.</p>}
                    {!merging && replaced.length > 0 && (
                        <p className="text-destructive">Everything you have now in these is deleted first: {replaced.join(", ")}.</p>
                    )}
                </div>
                <BackupPicker groups={groups} selected={selected} onChange={setSelected}
                              merge={merging ? {plan, choices, onChoose: (id, choice) => setChoices({...choices, [id]: choice})} : undefined}/>
                <DialogFooter className="flex-row items-center justify-end gap-2">
                    {undecided > 0 && <span className="mr-auto text-xs text-muted-foreground">{undecided} {undecided === 1 ? "conflict" : "conflicts"} left to decide</span>}
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button variant={merging ? "default" : "destructive"} className="min-w-28 tabular-nums" disabled={!taken.size || undecided > 0}
                            onClick={() => onImport(selectBackup(file.snapshot, taken), mode)}>
                        {merging ? "Merge" : "Replace"}{taken.size > 0 && !undecided && ` (${taken.size})`}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
