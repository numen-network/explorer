import {ArrowDown, ArrowDownUp, ArrowUp} from 'lucide-react'
import {cn} from 'cn'
import HelpTip from '@/components/HelpTip'
import Link from '@/components/Link'
import ShareBar from '@/components/ShareBar'
import {Tip} from '@/components/Tip'
import {DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger} from '@/components/ui/dropdown-menu'
import type {ValidatorListRow, ValidatorWeights} from '@/lib/gql'
import type {ValidatorSorting} from './table'

const text = {voting: 'Voting weight', reward: 'Reward weight'}

export function WeightHead({sorting}: {sorting: ValidatorSorting}) {
    const {sort, weightOrders} = sorting
    const current = weightOrders.find(o => o.by === sort?.by && o.dir === sort.dir)
    const Icon = current?.dir === 'asc' ? ArrowUp : current ? ArrowDown : ArrowDownUp
    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger className={cn('inline-flex cursor-pointer items-center gap-1 hover:text-foreground', current && 'text-foreground')} aria-label={current ? `Sort by weight, ${text[current.by]}, ${current.dir === 'asc' ? 'ascending' : 'descending'}` : 'Sort by weight'}>
                    Weight<Icon className={cn('size-3', current && 'text-primary')} />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-fit">
                    {weightOrders.map(o => (
                        <DropdownMenuItem key={o.href} render={<Link href={o.href} scroll={false} />} className={cn('justify-between', o === current && 'text-primary')}>
                            {text[o.by]} {o.dir === 'asc' ? <ArrowUp aria-label="Ascending" /> : <ArrowDown aria-label="Descending" />}
                        </DropdownMenuItem>
                    ))}
                </DropdownMenuContent>
            </DropdownMenu>
            <HelpTip text="Voting weight is the share of the active GRANDPA set. Reward weight is the share of the paid weight at session start. Equal shares appear once. A validator can vote without earning rewards." />
        </>
    )
}

function share(part: string | null, whole: string | null) {
    return part != null && whole != null && BigInt(whole) > 0n ? {part, whole} : null
}

export function Weight({row, totals, sort}: {row: ValidatorListRow; totals: ValidatorWeights; sort: ValidatorSorting['sort']}) {
    const voting = share(row.votingWeight, totals.totalVotingWeight)
    const reward = share(row.paidWeight, totals.totalPaidWeight)
    if (!voting && !reward) return '—'
    if (voting && reward && BigInt(voting.part) * BigInt(reward.whole) === BigInt(reward.part) * BigInt(voting.whole)) {
        return <Tip text="Voting and reward shares are equal."><span><ShareBar {...voting} /></span></Tip>
    }
    return (
        <div className="grid grid-cols-[auto_3.875rem] items-center justify-end gap-x-1.5 gap-y-1.5 text-[11px] md:gap-x-2">
            {(['voting', 'reward'] as const).map(key => {
                const ratio = key === 'voting' ? voting : reward
                const label = <span className={key === sort?.by ? 'text-primary' : 'text-muted-foreground'}>{key === 'voting' ? 'Voting' : 'Reward'}</span>
                return ratio
                    ? <ShareBar key={key} {...ratio} label={label} />
                    : <div key={key} className="col-span-full grid grid-cols-subgrid items-center text-left">{label}<span className="text-right">—</span></div>
            })}
        </div>
    )
}
