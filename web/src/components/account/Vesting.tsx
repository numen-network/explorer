import {cn} from 'cn'
import type {ReactNode} from 'react'
import {BlockLink} from '@/components/links'
import StatTile from '@/components/StatTile'
import {Card} from '@/components/ui/card'
import {chainDbHead, type ChainProps} from '@/lib/chain'
import {fmtBalance, fmtPct, pctToNum} from '@/lib/format'
import {vestingSplit, type Schedule, type ScheduleSplit} from './shared'

const PARTS: {key: keyof ScheduleSplit; label: string; tone: string}[] = [
    {key: 'unlocked', label: 'Unlocked *', tone: 'bg-primary/40'},
    {key: 'unlockable', label: 'Unlockable *', tone: 'bg-primary'},
    {key: 'stillVesting', label: 'Still vesting *', tone: 'bg-dim'},
]

function VestingBar({split, whole}: {split: ScheduleSplit; whole: bigint}) {
    const shown = PARTS.filter(p => split[p.key] > 0n)
    return (
        <div data-slot="vesting-bar" className="mt-2.5 flex h-2 gap-[3px] overflow-hidden rounded-full">
            {shown.length === 0 ? (
                <div className="flex-1 bg-border" />
            ) : (
                shown.map(p => <div key={p.key} className={`min-w-1 basis-0 ${p.tone}`} style={{flexGrow: pctToNum(split[p.key], whole)}} />)
            )}
        </div>
    )
}

// the pallet rewrites the lock only when vest runs, so whatever vested since
// then is still in it
export default async function Vesting({vest, inLock, chain}: {vest: Schedule[]; inLock: bigint; chain: ChainProps}) {
    const {height} = await chainDbHead()
    const bal = (v: bigint) => fmtBalance(v, chain.decimals, chain.symbol)
    const splits = vestingSplit(vest, inLock, height)
    const vesting = splits.reduce((n, s) => n + s.stillVesting, 0n)
    const unlockable = inLock > vesting ? inLock - vesting : 0n
    return (
        <div className="space-y-3">
            <StatTile
                label="In lock"
                value={bal(inLock)}
                beside={[
                    {label: 'Unlockable *', value: bal(unlockable)},
                    {label: 'Still vesting *', value: bal(vesting)},
                ]}
                even
                className="[&_[data-slot=card-title]]:text-base [&_[data-slot=card-title]]:font-medium"
            />
            {vest.map((v, i) => {
                const split = splits[i]
                const done = split.unlocked + split.unlockable
                const meta: [string, ReactNode][] = [
                    ['Per block', bal(v.perBlock)],
                    ['Starts at', <BlockLink key="s" height={v.start} />],
                    ['Fully vested at', <BlockLink key="e" height={v.end} />],
                ]
                return (
                    <Card key={i} size="flush" className="px-4 py-4 sm:px-5 sm:py-4.5">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                            <span className="min-w-0 text-sm font-medium wrap-anywhere">{bal(v.locked)}</span>
                            <span className="text-xs text-muted-foreground">{fmtPct(done, v.locked)} vested</span>
                        </div>
                        <VestingBar split={split} whole={v.locked} />
                        <dl className="mt-3.5 grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-2.5 lg:grid-cols-3 lg:gap-y-3">
                            {PARTS.map(p => (
                                <div key={p.key} className="flex min-w-0 flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-4 lg:flex-col lg:items-stretch lg:gap-1">
                                    <dt className="flex shrink-0 items-center gap-2 text-xs leading-snug sm:w-44 lg:w-auto">
                                        <span className="inline-flex items-center gap-1.5">
                                            <span className={cn('size-2 shrink-0 rounded-full', p.tone)} />
                                            <span className="text-muted-foreground">{p.label}</span>
                                        </span>
                                        <span className="text-muted-foreground tabular-nums">{fmtPct(split[p.key], v.locked)}</span>
                                    </dt>
                                    <dd className="min-w-0 font-mono text-sm wrap-anywhere">{bal(split[p.key])}</dd>
                                </div>
                            ))}
                        </dl>
                        <dl className="mt-3.5 grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-2 border-t pt-3 lg:grid-cols-3 lg:gap-y-2.5">
                            {meta.map(([label, value]) => (
                                <div key={label} className="flex min-w-0 flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-4 lg:flex-col lg:items-stretch lg:gap-1">
                                    <dt className="shrink-0 text-xs leading-snug text-muted-foreground sm:w-44 lg:w-auto">{label}</dt>
                                    <dd className="min-w-0 font-mono text-sm wrap-anywhere">{value}</dd>
                                </div>
                            ))}
                        </dl>
                    </Card>
                )
            })}
            <div className="px-1 text-xs text-dim">* computed from on-chain data, not raw on-chain data</div>
        </div>
    )
}
