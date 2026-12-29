import {ConflictChoice} from "@/app/components/backup/ConflictChoice";
import {ProjectAvatar} from "@/components/ui/project-avatar";
import {BackupGroup, BackupItem, byProject, ProjectItems} from "@/lib/backup-selection";
import {ImportChoice, ImportChoices, ImportPlan} from "@/lib/import-plan";
import {cn} from "@/lib/utils";
import {ChevronDown} from "lucide-react";
import {ReactNode, useState} from "react";

interface BackupPickerProps {
    groups: BackupGroup[];
    selected: ReadonlySet<string>;
    onChange: (selected: Set<string>) => void;
    /** What a merge does with each item: shown next to it, with the two versions of a conflict to choose from. */
    merge?: { plan: ImportPlan; choices: ImportChoices; onChoose: (id: string, choice: ImportChoice) => void };
}

const STATUS = {
    new: {rank: 1, label: "New", className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"},
    conflict: {rank: 0, label: "Conflict", className: "bg-amber-500/15 text-amber-700 dark:text-amber-300"},
    same: {rank: 2, label: "Already here", className: "text-muted-foreground"},
};

function Checkbox({checked, mixed = false, disabled, label, onChange}: {
    checked: boolean; mixed?: boolean; disabled?: boolean; label: string; onChange: (checked: boolean) => void;
}) {
    return (
        <input
            type="checkbox"
            className="h-4 w-4 shrink-0 cursor-pointer accent-primary disabled:cursor-default disabled:opacity-50"
            aria-label={label}
            checked={checked}
            disabled={disabled}
            ref={(input) => {
                if (input) input.indeterminate = mixed;
            }}
            onChange={(event) => onChange(event.target.checked)}
        />
    );
}

/**
 * The line of a kind or a project: its checkbox, and next to it a button that opens and closes what is below.
 * `undecided` counts the conflicts in there that still need a choice: they can be out of sight.
 */
function Heading({checkbox, open, undecided, className, children, onToggle}: {
    checkbox: ReactNode; open: boolean; undecided: number; className?: string; children: ReactNode; onToggle: (heading: HTMLElement) => void;
}) {
    return (
        <div className={cn("flex items-center gap-2", className)}>
            {checkbox}
            <button type="button" aria-expanded={open} title={open ? "Collapse" : "Expand"} onClick={(event) => onToggle(event.currentTarget)}
                    className="flex min-w-0 flex-1 items-center gap-2 self-stretch pr-3 text-left">
                {children}
                <span className="ml-auto"/>
                {undecided > 0 && <span className={cn("whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium", STATUS.conflict.className)}>{undecided} {undecided === 1 ? "conflict" : "conflicts"}</span>}
                <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", !open && "-rotate-90")}/>
            </button>
        </div>
    );
}

const projectKey = (group: BackupGroup, project?: string) => `${group.id}:${project ?? ""}`;
const hasProjects = (group: BackupGroup) => group.items.some((item) => item.project);

/**
 * Every cookie, token and API of an export or import with a checkbox, under one for its project and one for its
 * whole kind. Fills the height it is given, so opening and closing groups moves nothing around the list.
 */
export function BackupPicker({groups, selected, onChange, merge}: BackupPickerProps) {
    const listed = groups.filter((group) => !group.single);
    // "Collapse all" closes the projects and leaves their headings, to pick whole projects from
    const innermost = listed.flatMap((group) => (hasProjects(group) ? byProject(group.items).map(({project}) => ({group, key: projectKey(group, project)})) : [{group, key: group.id}]));
    const allKeys = innermost.map(({key}) => key);
    const [closed, setClosed] = useState<ReadonlySet<string>>(() => new Set(allKeys));
    const allClosed = innermost.every(({group, key}) => closed.has(group.id) || closed.has(key));
    const toggleOpen = (id: string) => {
        const next = new Set(closed);
        if (!next.delete(id)) next.add(id);
        setClosed(next);
    };
    const toggleGroup = (id: string, heading: HTMLElement) => {
        // Scrolled into the group: its heading would leave with the rows above it, instead of staying under the mouse.
        const section = heading.closest("section");
        const list = section?.parentElement;
        if (!closed.has(id) && section && list) list.scrollTop = Math.min(list.scrollTop, section.offsetTop);
        toggleOpen(id);
    };

    const statusOf = (item: BackupItem) => merge?.plan[item.id]?.status;
    // a merge has nothing to do for items that are here already
    const selectable = (items: BackupItem[]) => items.filter((item) => statusOf(item) !== "same").map((item) => item.id);
    const all = selectable(groups.flatMap((group) => group.items));
    const allSelected = all.every((id) => selected.has(id));

    const toggle = (ids: string[], on: boolean) => {
        const next = new Set(selected);
        ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
        onChange(next);
    };

    /** The checkbox of several items: ticked, partly ticked or empty, with their count for the text next to it. */
    const checkAll = (label: string, items: BackupItem[]) => {
        const ids = selectable(items);
        const count = ids.filter((id) => selected.has(id)).length;
        return {
            empty: !ids.length,
            undecided: merge ? ids.filter((id) => selected.has(id) && merge.plan[id]?.status === "conflict" && !merge.choices[id]).length : 0,
            count: ids.length ? `${count} of ${ids.length}` : "nothing new",
            checkbox: <Checkbox label={label} checked={count > 0 && count === ids.length} mixed={count > 0 && count < ids.length} disabled={!ids.length} onChange={(on) => toggle(ids, on)}/>,
        };
    };

    const row = (item: BackupItem, inProject: boolean) => {
        const status = statusOf(item);
        const plan = merge?.plan[item.id];
        const checked = status !== "same" && selected.has(item.id);
        return (
            <div key={item.id}>
                <label className={cn("grid items-center gap-2 py-1 pr-3", inProject ? "pl-[3.75rem]" : "pl-9", merge ? "grid-cols-[1rem_1fr_11rem_5.5rem]" : "grid-cols-[1rem_1fr_14rem]", status === "same" ? "text-muted-foreground" : "cursor-pointer hover:bg-accent")}>
                    <Checkbox label={item.label} checked={checked} disabled={status === "same"} onChange={(on) => toggle([item.id], on)}/>
                    <span className="min-w-0 truncate" title={item.label}>{item.label}</span>
                    <span className="min-w-0 truncate text-xs text-muted-foreground" title={item.detail}>{item.detail}</span>
                    {status && <span className={cn("justify-self-start whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium", STATUS[status].className)}>{STATUS[status].label}</span>}
                </label>
                {checked && merge && plan?.status === "conflict" && (
                    <ConflictChoice name={item.label} conflict={plan} choice={merge.choices[item.id]} onChoose={(choice) => merge.onChoose(item.id, choice)}/>
                )}
            </div>
        );
    };

    const projectRows = (group: BackupGroup, {project, items}: ProjectItems) => {
        const name = project ?? "No project";
        const key = projectKey(group, project);
        const open = !closed.has(key);
        const {checkbox, count, empty, undecided} = checkAll(`${group.label}: ${name}`, items);
        return (
            <div key={key} role="group" aria-label={name}>
                <Heading checkbox={checkbox} open={open} undecided={undecided} className={cn("h-7 pl-9 hover:bg-accent", empty && "text-muted-foreground")} onToggle={() => toggleOpen(key)}>
                    {project && <ProjectAvatar projectName={project} size="sm" className="!h-4 !w-4 shrink-0 !text-[8px]"/>}
                    <span className="truncate font-medium">{name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{count}</span>
                </Heading>
                {open && items.map((item) => row(item, true))}
            </div>
        );
    };

    const groupRows = (group: BackupGroup) => {
        const projects = byProject(group.items, (item) => STATUS[statusOf(item) ?? "new"].rank);
        return hasProjects(group)
            ? projects.map((project) => projectRows(group, project))
            : projects.flatMap(({items}) => items.map((item) => row(item, false)));
    };

    return (
        <div className="flex min-h-0 flex-1 select-none flex-col rounded-md border text-sm">
            <div className="flex shrink-0 items-center justify-between border-b px-3 py-1.5 text-xs text-muted-foreground">
                <span className="mr-auto">{all.filter((id) => selected.has(id)).length} of {all.length} selected</span>
                {listed.length > 0 && (
                    <button type="button" className="mr-2 min-w-[4.5rem] text-right hover:text-foreground hover:underline" onClick={() => setClosed(new Set(allClosed ? [] : allKeys))}>
                        {allClosed ? "Expand all" : "Collapse all"}
                    </button>
                )}
                <button type="button" className="min-w-[4.5rem] text-right font-medium text-foreground hover:underline" onClick={() => toggle(all, !allSelected)}>
                    {allSelected ? "Select none" : "Select all"}
                </button>
            </div>
            <div className="relative min-h-0 flex-1 overflow-y-auto pb-1 [scrollbar-gutter:stable]">
                {groups.map((group) => {
                    const {checkbox, count, empty, undecided} = checkAll(group.label, group.items);
                    const open = !closed.has(group.id);
                    const title = (
                        <>
                            <span className="font-semibold">{group.label}</span>
                            <span className="truncate text-xs text-muted-foreground">{group.single ? group.items[0].detail : count}</span>
                        </>
                    );
                    return (
                        <section key={group.id} className="border-b last:border-b-0">
                            {group.single ? (
                                <label className={cn("flex items-center gap-2 px-3 py-1.5", !empty && "cursor-pointer")}>{checkbox}{title}</label>
                            ) : (
                                <Heading checkbox={checkbox} open={open} undecided={undecided} className="sticky top-0 z-10 h-8 bg-background pl-3" onToggle={(heading) => toggleGroup(group.id, heading)}>{title}</Heading>
                            )}
                            {!group.single && open && groupRows(group)}
                        </section>
                    );
                })}
            </div>
        </div>
    );
}
