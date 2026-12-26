import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";

export type Tab<T extends string> = {
    id: T;
    label: string;
    icon: ReactNode;
    /** Short text after the label, such as a count. */
    detail?: string;
    /** Marks that there is something new inside. */
    dot?: boolean;
};

type Props<T extends string> = {
    label: string;
    tabs: Tab<T>[];
    value: T;
    onChange: (id: T) => void;
    /** Shows the tabs in a column on the left instead of a row on top. */
    vertical?: boolean;
    /** Content of the open tab. */
    children: ReactNode;
};

export default function Tabs<T extends string>({ label, tabs, value, onChange, vertical = false, children }: Props<T>) {
    const baseId = useId();
    const buttons = useRef(new Map<T, HTMLButtonElement>());

    // Only the open tab is in the Tab key order; arrow keys move between tabs.
    const onKeyDown = (e: KeyboardEvent) => {
        const index = tabs.findIndex((tab) => tab.id === value);
        const next = {
            [vertical ? "ArrowDown" : "ArrowRight"]: (index + 1) % tabs.length,
            [vertical ? "ArrowUp" : "ArrowLeft"]: (index - 1 + tabs.length) % tabs.length,
            Home: 0,
            End: tabs.length - 1,
        }[e.key];
        if (next === undefined) return;
        e.preventDefault();
        onChange(tabs[next].id);
        buttons.current.get(tabs[next].id)?.focus();
    };

    return (
        <div className={`flex min-h-0 flex-1 ${vertical ? "" : "flex-col"}`}>
            <div
                role="tablist"
                aria-label={label}
                aria-orientation={vertical ? "vertical" : "horizontal"}
                onKeyDown={onKeyDown}
                className={`flex shrink-0 gap-1 border-white/10 p-2 select-none ${vertical ? "w-40 flex-col border-r" : "border-b"}`}
            >
                {tabs.map((tab) => {
                    const selected = tab.id === value;
                    return (
                        <button
                            key={tab.id}
                            ref={(el) => {
                                if (el) buttons.current.set(tab.id, el);
                                else buttons.current.delete(tab.id);
                            }}
                            role="tab"
                            id={`${baseId}-${tab.id}`}
                            aria-selected={selected}
                            aria-controls={`${baseId}-panel`}
                            tabIndex={selected ? 0 : -1}
                            onClick={() => onChange(tab.id)}
                            className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${vertical ? "" : "flex-1 justify-center"} ${selected ? "bg-white/15 text-white" : "text-white/70 hover:bg-white/10 hover:text-white"}`}
                        >
                            {tab.icon}
                            {tab.label}
                            {tab.detail && <span className="text-xs tabular-nums text-white/70">{tab.detail}</span>}
                            {tab.dot && (
                                <span className={`h-2 w-2 rounded-full bg-sky-400 ${vertical ? "ml-auto" : ""}`}>
                                    <span className="sr-only">New</span>
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>

            {/* The key starts each tab scrolled to the top. */}
            <div
                key={value}
                role="tabpanel"
                id={`${baseId}-panel`}
                aria-labelledby={`${baseId}-${value}`}
                className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4 [scrollbar-color:rgb(255_255_255/0.3)_transparent]"
            >
                {children}
            </div>
        </div>
    );
}
