'use client'
import {useEffect} from 'react'
import {create} from 'zustand'
import {ArrowLeftRight} from 'lucide-react'
import TimeAgo from './TimeAgo'
import {Tip} from '@/components/Tip'
import {Toggle} from '@/components/ui/toggle'
import {fmtDateTime} from '@/lib/format'

// every timestamp shows the ago | date pair, the toggle only picks the timezone
type Mode = 'utc' | 'local'
const LABEL: Record<Mode, string> = {utc: 'Age | Date (UTC)', local: 'Age | Date (Local)'}

const useTimeMode = create<{mode: Mode; setLocal: (local: boolean) => void}>(set => ({
    mode: 'utc',
    setLocal: local => {
        const mode: Mode = local ? 'local' : 'utc'
        try {
            localStorage.setItem('timeMode', mode)
        } catch {}
        set({mode})
    },
}))

let loaded = false
const loadPref = () => {
    if (loaded) return
    loaded = true
    try {
        if (localStorage.getItem('timeMode') === 'local') useTimeMode.setState({mode: 'local'})
    } catch {}
}

export function resetTimeMode() {
    loaded = false
    useTimeMode.setState(useTimeMode.getInitialState())
}

const QUIET = "h-auto min-w-0 gap-1 rounded-none p-0 text-[length:inherit] hover:bg-transparent aria-pressed:bg-transparent data-pressed:bg-transparent [&_svg:not([class*='size-'])]:size-[1em]"

export function TimeModeButton() {
    const m = useTimeMode(s => s.mode)
    const setMode = useTimeMode(s => s.setLocal)
    useEffect(loadPref, [])
    return (
        <Tip text="Switch timezone">
            <Toggle size="sm" pressed={m === 'local'} onPressedChange={setMode} aria-label="Switch timezone" className={`${QUIET} font-medium text-primary hover:text-primary hover:underline data-pressed:text-primary`}>
                {LABEL[m]}
                <ArrowLeftRight />
            </Toggle>
        </Tip>
    )
}

// compact timezone toggle for named timestamp columns like Deployed On
export function TimeZoneToggle() {
    const m = useTimeMode(s => s.mode)
    const setMode = useTimeMode(s => s.setLocal)
    useEffect(loadPref, [])
    return (
        <Tip text="Switch timezone">
            <Toggle size="sm" pressed={m === 'local'} onPressedChange={setMode} aria-label="Switch timezone" className={`${QUIET} font-medium text-primary hover:text-primary hover:underline data-pressed:text-primary`}>
                <span suppressHydrationWarning>({m === 'utc' ? 'UTC' : 'Local'})</span>
                <ArrowLeftRight />
            </Toggle>
        </Tip>
    )
}

// passive timezone suffix synced with TimeZoneToggle for sibling timestamp columns
export function TimeZoneLabel() {
    const m = useTimeMode(s => s.mode)
    useEffect(loadPref, [])
    return <span suppressHydrationWarning>({m === 'utc' ? 'UTC' : 'Local'})</span>
}

// table cells sit under a TimeModeButton header that already names the
// timezone, standalone rows carry the suffix themselves
export function TimeCell({iso, cycle = false}: {iso: string | null; cycle?: boolean}) {
    const m = useTimeMode(s => s.mode)
    const setMode = useTimeMode(s => s.setLocal)
    useEffect(loadPref, [])
    if (iso == null) return '—'
    return (
        <span>
            <TimeAgo iso={iso} />{' '}
            {/* a narrow box moves the date to a line of its own before splitting the timezone off it */}
            <span className="inline-block">
                <span className="whitespace-nowrap">
                    <span className="text-dim">|</span> <span suppressHydrationWarning>{fmtDateTime(iso, m === 'utc')}</span>
                </span>
                {cycle && (
                    <>
                        {' '}
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                            <span suppressHydrationWarning>({m === 'utc' ? 'UTC' : 'Local'})</span>
                            <Tip text="Switch timezone">
                                <Toggle size="sm" pressed={m === 'local'} onPressedChange={setMode} aria-label="Switch timezone" className={`${QUIET} text-dim hover:text-primary data-pressed:text-dim`}>
                                    <ArrowLeftRight />
                                </Toggle>
                            </Tip>
                        </span>
                    </>
                )}
            </span>
        </span>
    )
}
