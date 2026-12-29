import {ImportChoice, ItemConflict} from "@/lib/import-plan";
import {cn} from "@/lib/utils";
import {Circle, CircleCheck} from "lucide-react";

const VERSIONS: { choice: ImportChoice; label: string }[] = [
    {choice: "mine", label: "Keep mine"},
    {choice: "file", label: "Use the file's"},
];

/** The two versions of an item side by side, only with what differs; a click picks one. */
export function ConflictChoice({name, conflict, choice, onChoose}: {
    name: string;
    conflict: ItemConflict;
    choice?: ImportChoice;
    onChoose: (choice: ImportChoice) => void;
}) {
    return (
        <div role="radiogroup" aria-label={`Version of ${name}`} className="grid grid-cols-2 gap-2 pb-2 pl-8 pr-3 pt-0.5">
            {VERSIONS.map((version) => {
                const active = choice === version.choice;
                const Icon = active ? CircleCheck : Circle;
                return (
                    <button
                        key={version.choice}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={cn("min-w-0 rounded-md border px-2.5 py-1.5 text-left text-xs hover:bg-accent", active ? "border-primary bg-accent" : "border-input", choice && !active && "text-muted-foreground")}
                        onClick={() => onChoose(version.choice)}
                    >
                        <span className="flex items-center gap-1.5 font-medium">
                            <Icon className="h-3.5 w-3.5 shrink-0"/>
                            {version.label}
                            {conflict.newer === version.choice && <span className="ml-auto text-[11px] font-normal text-muted-foreground">newer</span>}
                        </span>
                        {conflict.changes.map((change) => (
                            <span key={change.label} className="mt-1 block [overflow-wrap:anywhere]">
                                <span className="text-muted-foreground">{change.label}: </span>{change[version.choice]}
                            </span>
                        ))}
                    </button>
                );
            })}
        </div>
    );
}
